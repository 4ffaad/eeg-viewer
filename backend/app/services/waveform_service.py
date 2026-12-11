"""Prepared source waveform sections: encrypted at rest, bounded reads in memory."""
from __future__ import annotations

from contextlib import contextmanager
import json
import fcntl
import logging
import os
import math
from pathlib import Path
import secrets

import numpy as np

from backend.app.services.storage_service import StorageError

SECTION_SECONDS = 12
OVERVIEW_BUCKETS = 2048
LOGGER = logging.getLogger(__name__)


@contextmanager
def _plaintext(storage, session_id, encrypted, suffix):
    path = storage.materialize_retained_artifact(
        session_id, Path(encrypted), f"waveform-{secrets.token_hex(16)}{suffix}"
    )
    try:
        yield path
    finally:
        path.unlink(missing_ok=True)


def _store(storage, session_id, payload, name):
    path = storage.directory(session_id, "work") / f"{name}.json"
    try:
        path.write_text(json.dumps(payload, allow_nan=False), encoding="utf-8")
        return storage.store_encrypted_artifact(session_id, path, name)
    finally:
        path.unlink(missing_ok=True)


def _store_tile(storage, session_id, payload, name):
    path = storage.directory(session_id, "work") / f"{name}.npz"
    metadata = {key: value for key, value in payload.items() if key not in {"channels", "time_seconds"}}
    metadata["channels"] = [{"label": channel["label"], "sampling_rate": channel["sampling_rate"]} for channel in payload["channels"]]
    arrays = {}
    shared_times = []
    for index, channel in enumerate(payload["channels"]):
        arrays[f"samples{index}"] = np.asarray(channel["samples"], dtype=np.float64)
        times = np.asarray(channel.get("time_seconds", payload["time_seconds"]), dtype=np.float64)
        time_index = next((i for i, previous in enumerate(shared_times) if np.array_equal(previous, times)), len(shared_times))
        if time_index == len(shared_times):
            shared_times.append(times)
            arrays[f"times{time_index}"] = times
        metadata["channels"][index]["time_index"] = time_index
    arrays["metadata"] = np.asarray(json.dumps(metadata, allow_nan=False))
    try:
        np.savez(path, **arrays)
        return storage.store_encrypted_artifact(session_id, path, name)
    finally:
        path.unlink(missing_ok=True)


def _load_tile(storage, session_id, encrypted):
    with _plaintext(storage, session_id, encrypted, ".npz") as path:
        with np.load(path, allow_pickle=False) as arrays:
            payload = json.loads(str(arrays["metadata"]))
            shared_times = {}
            for index, channel in enumerate(payload["channels"]):
                channel["samples"] = arrays[f"samples{index}"]
                time_index = channel.pop("time_index")
                if time_index not in shared_times:
                    shared_times[time_index] = arrays[f"times{time_index}"]
                channel["time_seconds"] = shared_times[time_index]
            payload["time_seconds"] = payload["channels"][0]["time_seconds"]
            return payload


def _load(storage, session_id, encrypted):
    with _plaintext(storage, session_id, encrypted, ".json") as path:
        return json.loads(path.read_text(encoding="utf-8"))


def _manifest(session, record, storage):
    if not record.waveform_manifest_path:
        raise StorageError("Prepared waveform is unavailable.")
    manifest = _load(storage, session.session_id, record.waveform_manifest_path)
    if manifest.get("version") != 1 or manifest.get("record_id") != record.record_id:
        raise StorageError("Prepared waveform is invalid.")
    return manifest


def read_waveform_overview(session, record, storage):
    with storage.read_lease(session.session_id):
        manifest = _manifest(session, record, storage)
        return _load(storage, session.session_id, Path(record.waveform_manifest_path).parent / manifest["overview"])


def cleanup_incomplete_waveforms(storage, session, record, *, db=None):
    """Remove crash-leftover prepared artifacts, never a published generation."""
    if record.waveform_state == "ready":
        return True
    root = storage.session_dir(session.session_id)
    descriptor = os.open(root / ".read.lock", os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600)
    try:
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return False
        if db is not None:
            # A publisher commits ready while holding its shared lease. Reload
            # only after taking the exclusive lease so stale sweeps cannot erase it.
            db.refresh(record)
            if record.waveform_state == "ready":
                return True
        for path in storage.list_retained_artifacts(
            session.session_id, f"{record.record_id}.waveform-"
        ):
            storage.delete_retained_artifact(path, db=db)
        return True
    finally:
        os.close(descriptor)


def prepare_waveform(db, session, record, storage, source_path=None):
    """Prepare once without rerunning inference; a failure never erases scores."""
    from backend.app.services.signal_service import _read_source_path, SignalPreviewUnavailable
    from backend.app.services.demo_quota import demo_storage_guard, enforce_demo_storage_quota

    if record.waveform_state == "ready":
        return True
    record.waveform_state = "preparing"
    db.add(record)
    db.commit()
    generation = f"{record.record_id}.waveform-{secrets.token_hex(12)}"
    created = []
    original = None
    header = None
    try:
        if not cleanup_incomplete_waveforms(storage, session, record, db=db):
            raise StorageError("Waveform preparation is waiting for an active read.")
        duration = float(record.duration_seconds or 0)
        if not math.isfinite(duration) or duration <= 0 or duration > SECTION_SECONDS * 100_000 or not record.original_artifact_path:
            raise StorageError("Source waveform is unavailable.")
        artifact = Path(record.original_artifact_path)
        suffix = artifact.name.removesuffix(".enc").split(".")[-1]
        with storage.read_lease(session.session_id):
            if source_path is None:
                original = storage.materialize_retained_artifact(session.session_id, artifact, f"{generation}.source.{suffix}")
                source_path = original
                if suffix == "data":
                    header = storage.materialize_retained_artifact(session.session_id, artifact.with_name(f"{record.record_id}.source.head.enc"), original.with_suffix(".head").name)
            count = min(OVERVIEW_BUCKETS, max(1, math.ceil(duration * 256)))
            overview = {"duration_seconds": duration, "buckets": [{"start_seconds": i * duration / count, "end_seconds": (i + 1) * duration / count} for i in range(count)], "channels": [], "segments": []}
            channels = {}
            tiles = []
            for index in range(math.ceil(duration / SECTION_SECONDS)):
                start = index * SECTION_SECONDS
                end = min(duration, start + SECTION_SECONDS)
                try:
                    payload = _read_source_path(Path(source_path), suffix, record.record_id, start, end-start, 2**31-1, filter_display=False)
                except SignalPreviewUnavailable as exc:
                    if str(exc) != "No source signal overlaps the requested interval.":
                        raise
                    tiles.append(None)
                    continue
                if not payload["channels"] or not any(len(channel["samples"]) for channel in payload["channels"]):
                    tiles.append(None)
                    continue
                # Independent float64 sections bound decryption and parsing work.
                name = f"{generation}.{index}.tile"
                created.append(_store_tile(storage, session.session_id, payload, name))
                tiles.append(created[-1].name)
                for segment in payload.get("segments", []):
                    if overview["segments"] and overview["segments"][-1]["source_end_seconds"] == segment["source_start_seconds"]:
                        overview["segments"][-1]["source_end_seconds"] = segment["source_end_seconds"]
                    else:
                        overview["segments"].append(dict(segment))
                for channel_index, channel in enumerate(payload["channels"]):
                    label = channel["label"]
                    entry = channels.setdefault((channel_index, label), {"label": label, "min": [None]*count, "max": [None]*count})
                    samples = np.asarray(channel["samples"], dtype=np.float64)
                    times = np.asarray(channel.get("time_seconds", payload["time_seconds"]), dtype=np.float64)
                    bins = np.clip((times / duration * count).astype(np.int64), 0, count-1)
                    for bucket in np.unique(bins):
                        values = samples[bins == bucket]
                        low, high = float(np.min(values)), float(np.max(values))
                        entry["min"][bucket] = low if entry["min"][bucket] is None else min(low, entry["min"][bucket])
                        entry["max"][bucket] = high if entry["max"][bucket] is None else max(high, entry["max"][bucket])
                with demo_storage_guard(db):
                    enforce_demo_storage_quota(db, storage, session.owner_user_id)
                    db.commit()
            # A coarse bucket spanning a gap is unknown, never a synthetic
            # summary that merges evidence from opposite sides of that gap.
            for bucket_index, bucket in enumerate(overview["buckets"]):
                acquired = any(segment["source_start_seconds"] <= bucket["start_seconds"] and segment["source_end_seconds"] >= bucket["end_seconds"] for segment in overview["segments"])
                if not acquired:
                    for entry in channels.values():
                        entry["min"][bucket_index] = None
                        entry["max"][bucket_index] = None
            overview["channels"] = list(channels.values())
            if not tiles or not any(tiles):
                raise StorageError("Source waveform is unavailable.")
            created.append(_store(storage, session.session_id, overview, f"{generation}.overview"))
            manifest = {"version": 1, "record_id": record.record_id, "duration_seconds": duration, "source_format": suffix, "segments": overview["segments"], "tiles": tiles, "overview": created[-1].name}
            created.append(_store(storage, session.session_id, manifest, f"{generation}.manifest"))
            with demo_storage_guard(db):
                enforce_demo_storage_quota(db, storage, session.owner_user_id)
                record.waveform_manifest_path = str(created[-1])
                record.waveform_state = "ready"
                db.add(record)
                db.commit()
        return True
    except Exception:
        db.rollback()
        for path in created:
            try:
                storage.delete_retained_artifact(path, db=db)
            except Exception:
                LOGGER.warning("Incomplete encrypted waveform cleanup will be retried.")
        record.waveform_manifest_path = None
        record.waveform_state = "failed"
        db.add(record)
        db.commit()
        return False
    finally:
        if original is not None:
            original.unlink(missing_ok=True)
        if header is not None:
            header.unlink(missing_ok=True)


def read_prepared_waveform(session, record, storage, start, duration, max_points):
    from backend.app.services.signal_service import _downsample, _apply_source_display_filter, SignalPreviewUnavailable
    manifest = _manifest(session, record, storage)
    end = min(start + duration, manifest["duration_seconds"])
    grouped = {}
    segments = []
    first = max(0, int(start // SECTION_SECONDS))
    last = min(len(manifest["tiles"]), math.ceil(end / SECTION_SECONDS))
    root = Path(record.waveform_manifest_path).parent
    for index in range(first, last):
        name = manifest["tiles"][index]
        if name is None:
            continue
        if Path(name).name != name:
            raise StorageError("Prepared waveform is invalid.")
        payload = _load_tile(storage, session.session_id, root / name)
        for segment in payload.get("segments", []):
            left, right = max(start, segment["source_start_seconds"]), min(end, segment["source_end_seconds"])
            if right > left:
                if segments and segments[-1]["source_end_seconds"] == left:
                    segments[-1]["source_end_seconds"] = right
                else:
                    segments.append({"source_start_seconds": left, "source_end_seconds": right})
        for channel_index, channel in enumerate(payload["channels"]):
            times = np.asarray(channel.get("time_seconds", payload["time_seconds"]), dtype=np.float64)
            values = np.asarray(channel["samples"], dtype=np.float64)
            rate = float(channel["sampling_rate"])
            if manifest.get("source_format") in {"edf", "data"}:
                left = math.floor(start * rate) / rate
                right = math.floor(end * rate) / rate
            else:
                left, right = start - 1 / rate, end + 1 / rate
            keep = (times >= left) & (times < right)
            if keep.any():
                entry = grouped.setdefault((channel_index, channel["label"]), {"label": channel["label"], "sampling_rate": channel["sampling_rate"], "samples": [], "time_seconds": []})
                entry["samples"].append(values[keep])
                entry["time_seconds"].append(times[keep])
    channels = []
    for entry in grouped.values():
        values = np.concatenate(entry["samples"])
        times = np.concatenate(entry["time_seconds"])
        if manifest.get("source_format") == "e":
            selected_values, selected_times = [], []
            rate = float(entry["sampling_rate"])
            for segment in manifest.get("segments", []):
                left, right = max(start, segment["source_start_seconds"]), min(end, segment["source_end_seconds"])
                count = round((right-left)*rate)
                if count <= 0:
                    continue
                target = segment["source_start_seconds"] + round((left-segment["source_start_seconds"])*rate)/rate
                first_sample = int(np.argmin(np.abs(times-target)))
                last_sample = first_sample+count
                if last_sample > len(values):
                    raise StorageError("Prepared waveform is incomplete.")
                selected_values.append(values[first_sample:last_sample])
                selected_times.append(left+np.arange(count,dtype=np.float64)/rate)
            if not selected_values:
                continue
            values, times = np.concatenate(selected_values), np.concatenate(selected_times)
        values, times = _downsample(values[None, :], times, max_points)
        entry["samples"], entry["time_seconds"] = values[0].tolist(), times.tolist()
        channels.append(entry)
    if not channels:
        raise SignalPreviewUnavailable("No source signal overlaps the requested interval.")
    payload = {"record_id": record.record_id, "representation": "original-source", "channels": channels, "sampling_rate": channels[0]["sampling_rate"], "time_seconds": channels[0]["time_seconds"], "segments": segments, "flagged_intervals": [], "display_filter": None}
    if _apply_source_display_filter(payload):
        payload["display_filter"] = "0.5–70 Hz · 50 Hz notch"
    return payload
