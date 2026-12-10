"""Provider-independent tests for private object storage and reports."""

from __future__ import annotations

import base64
import asyncio
from datetime import datetime, timedelta, timezone
import io
import os
from pathlib import Path
import shutil
import re
import tempfile
import unittest
from unittest.mock import patch

from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select
from fastapi import UploadFile

from backend.app.core import config
from backend.app.database.models.auth import User
from backend.app.database.models.case_source_report import CaseSourceReport
from backend.app.services import case_source_report_service as reports
from backend.app.services.object_storage import (
    ObjectStorageError,
    S3ObjectStorage,
    StoredObjectInfo,
    get_object_storage,
    validate_object_storage_configuration,
)
from backend.app.services.storage_service import SessionStorage
from backend.app.database.models.private_storage_deletion import PrivateStorageDeletion
from backend.app.database.models.eeg import EEGSession, UploadDraft
from backend.app.services.private_storage_deletion_service import (
    drain_private_prefix_deletions,
    enqueue_orphaned_session_objects,
    enqueue_private_object_deletion,
    enqueue_private_prefix_deletion,
)


SYNTHETIC_PDF = b"%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
REPLACEMENT_PDF = b"%PDF-1.7\n2 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
STORAGE_KEY = base64.b64encode(b"r" * 32).decode("ascii")


class FakeS3Error(RuntimeError):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.response = {"Error": {"Code": code}}


class FakeS3Client:
    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, datetime]] = {}

    def put_object(
        self,
        *,
        Bucket: str,
        Key: str,
        Body,
        ContentType: str,
        ContentLength: int | None = None,
    ) -> None:
        value = Body if isinstance(Body, bytes) else Body.read()
        if ContentLength is not None and len(value) != ContentLength:
            raise ValueError("content length mismatch")
        self.objects[Key] = (value, datetime.now(timezone.utc))

    def get_object(self, *, Bucket: str, Key: str, Range: str | None = None) -> dict:
        if Key not in self.objects:
            raise FakeS3Error("NoSuchKey")
        value = self.objects[Key][0]
        if Range is None:
            return {"Body": io.BytesIO(value), "ContentLength": len(value)}
        match = re.fullmatch(r"bytes=(\d+)-(\d+)", Range)
        if match is None:
            raise ValueError("invalid range")
        start, end = (int(part) for part in match.groups())
        partial = value[start : end + 1]
        return {
            "Body": io.BytesIO(partial),
            "ContentLength": len(partial),
            "ContentRange": f"bytes {start}-{start + len(partial) - 1}/{len(value)}",
        }

    def head_object(self, *, Bucket: str, Key: str) -> dict:
        if Key not in self.objects:
            raise FakeS3Error("404")
        return {"ContentLength": len(self.objects[Key][0])}

    def delete_object(self, *, Bucket: str, Key: str) -> None:
        self.objects.pop(Key, None)

    def delete_objects(self, *, Bucket: str, Delete: dict) -> dict:
        for item in Delete["Objects"]:
            self.objects.pop(item["Key"], None)
        return {"Deleted": Delete["Objects"]}

    def list_objects_v2(self, *, Bucket: str, Prefix: str, MaxKeys: int, **_kwargs) -> dict:
        return {
            "Contents": [
                {
                    "Key": key,
                    "Size": len(value),
                    "LastModified": modified,
                }
                for key, (value, modified) in sorted(self.objects.items())
                if key.startswith(Prefix)
            ],
            "IsTruncated": False,
        }


class FakeObjectStorage:
    prefix = "test-prefix"

    def __init__(self) -> None:
        self.objects: dict[str, tuple[bytes, datetime]] = {}
        self.fail_deletes = 0
        self.fail_put_after_write = False
        self.range_reads = 0
        self.file_reads = 0

    def key(self, *parts: str) -> str:
        return "/".join((self.prefix, *parts))

    def validate_prefix(self, prefix: str) -> str:
        if prefix != self.prefix and not prefix.startswith(self.prefix + "/"):
            raise ObjectStorageError("invalid prefix")
        return prefix

    def validate_key(self, key: str) -> str:
        if not key.startswith(self.prefix + "/"):
            raise ObjectStorageError("invalid key")
        return key

    def put_bytes(self, key: str, value: bytes, *, replace: bool) -> None:
        if not replace and key in self.objects:
            raise ObjectStorageError("exists")
        self.objects[key] = (value, datetime.now(timezone.utc))
        if self.fail_put_after_write:
            self.fail_put_after_write = False
            raise ObjectStorageError("write response was lost")

    def put_file(self, key: str, source: os.PathLike[str] | str, *, replace: bool) -> None:
        self.put_bytes(key, Path(source).read_bytes(), replace=replace)

    def get_bytes(self, key: str, *, max_bytes: int) -> bytes:
        value = self.objects[key][0]
        if len(value) > max_bytes:
            raise ObjectStorageError("too large")
        return value

    def get_file(
        self, key: str, destination: os.PathLike[str] | str, *, max_bytes: int
    ) -> int:
        value = self.get_bytes(key, max_bytes=max_bytes)
        Path(destination).write_bytes(value)
        self.file_reads += 1
        return len(value)

    def get_range(self, key: str, start: int, end: int) -> bytes:
        self.range_reads += 1
        value = self.objects[key][0]
        if start < 0 or end < start or end >= len(value):
            raise ObjectStorageError("invalid range")
        return value[start : end + 1]

    def head_size(self, key: str) -> int | None:
        value = self.objects.get(key)
        return len(value[0]) if value is not None else None

    def delete(self, key: str) -> None:
        if self.fail_deletes:
            self.fail_deletes -= 1
            raise ObjectStorageError("temporary delete failure")
        self.objects.pop(key, None)

    def delete_prefix(self, prefix: str) -> None:
        keys = [
            key for key in self.objects
            if key.startswith(prefix.rstrip("/") + "/")
        ]
        for key in keys:
            self.delete(key)

    def list_objects(self, prefix: str) -> list[StoredObjectInfo]:
        return [
            StoredObjectInfo(key, len(value), modified)
            for key, (value, modified) in self.objects.items()
            if key.startswith(prefix.rstrip("/") + "/")
        ]

    def total_size(self) -> int:
        return sum(len(value) for value, _modified in self.objects.values())

    def check_available(self) -> None:
        return None


class S3ObjectStorageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = FakeS3Client()
        self.storage = S3ObjectStorage(
            self.client,
            bucket="private-eeg-files",
            prefix="test-prefix",
        )

    def test_private_key_round_trip_and_bounded_read(self) -> None:
        key = self.storage.key("case-source-reports", "a" * 32 + ".enc")
        ciphertext = b"encrypted bytes only"

        self.storage.put_bytes(key, ciphertext, replace=False)

        self.assertEqual(self.storage.head_size(key), len(ciphertext))
        self.assertEqual(self.storage.get_bytes(key, max_bytes=64), ciphertext)
        self.assertEqual(self.storage.total_size(), len(ciphertext))
        self.assertEqual(len(self.storage.list_objects(self.storage.key("case-source-reports"))), 1)
        with self.assertRaises(ObjectStorageError):
            self.storage.get_bytes(key, max_bytes=2)

    def test_streamed_file_round_trip_is_bounded_and_private(self) -> None:
        key = self.storage.key("sessions", "SES-SYNTHETIC", "original", "source.enc")
        ciphertext = b"encrypted synthetic bytes" * 100
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.enc"
            destination = Path(directory) / "download.enc"
            source.write_bytes(ciphertext)

            self.storage.put_file(key, source, replace=False)
            count = self.storage.get_file(key, destination, max_bytes=len(ciphertext))

            self.assertEqual(count, len(ciphertext))
            self.assertEqual(destination.read_bytes(), ciphertext)
            self.assertEqual(destination.stat().st_mode & 0o777, 0o600)
            with self.assertRaises(ObjectStorageError):
                self.storage.get_file(key, Path(directory) / "too-large.enc", max_bytes=2)
            existing = Path(directory) / "existing.enc"
            existing.write_bytes(b"keep this file")
            with self.assertRaises(ObjectStorageError):
                self.storage.get_file(key, existing, max_bytes=len(ciphertext))
            self.assertEqual(existing.read_bytes(), b"keep this file")

    def test_bounded_range_read_and_prefix_deletion(self) -> None:
        first = self.storage.key("sessions", "SES-SYNTHETIC", "retained", "a.enc")
        sibling = self.storage.key("sessions", "SES-OTHER", "retained", "b.enc")
        self.storage.put_bytes(first, b"0123456789", replace=False)
        self.storage.put_bytes(sibling, b"private other bytes", replace=False)

        self.assertEqual(self.storage.get_range(first, 3, 6), b"3456")
        with self.assertRaises(ObjectStorageError):
            self.storage.get_range(first, 9, 10)

        self.storage.delete_prefix(self.storage.key("sessions", "SES-SYNTHETIC"))

        self.assertIsNone(self.storage.head_size(first))
        self.assertEqual(self.storage.head_size(sibling), len(b"private other bytes"))

    def test_range_download_rejects_a_provider_that_ignores_range(self) -> None:
        key = self.storage.key("sessions", "SES-SYNTHETIC", "retained", "a.enc")
        self.storage.put_bytes(key, b"0123456789", replace=False)
        self.client.get_object = lambda **_kwargs: {
            "Body": io.BytesIO(b"3456"),
            "ContentLength": 4,
            "ContentRange": "bytes 0-3/10",
        }

        with self.assertRaisesRegex(ObjectStorageError, "range metadata"):
            self.storage.get_range(key, 3, 6)

    def test_invalid_or_cross_prefix_keys_are_rejected(self) -> None:
        for key in (
            "/test-prefix/private/file.enc",
            "other-prefix/private/file.enc",
            "test-prefix/../private/file.enc",
            "test-prefix/private//file.enc",
            "test-prefix/private/file?download=1",
        ):
            with self.subTest(key=key), self.assertRaises(ObjectStorageError):
                self.storage.head_size(key)

    def test_missing_object_is_idempotent_for_head_and_delete(self) -> None:
        key = self.storage.key("case-source-reports", "b" * 32 + ".enc")
        self.assertIsNone(self.storage.head_size(key))
        self.storage.delete(key)


class DurableSessionStorageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tempdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tempdir.name) / "sessions"
        self.remote = FakeObjectStorage()
        self.provider_patch = patch(
            "backend.app.services.storage_service.get_object_storage",
            return_value=self.remote,
        )
        self.provider_patch.start()
        self.storage = SessionStorage(self.root, storage_key=b"r" * 32)

    def tearDown(self) -> None:
        self.provider_patch.stop()
        self.tempdir.cleanup()

    def test_encrypted_upload_restores_after_local_files_are_lost(self) -> None:
        payload = b"synthetic ZIP bytes that stay encrypted at rest"
        encrypted_path = asyncio.run(
            self.storage.save_upload(
                "SES-DURABLE",
                UploadFile(filename="synthetic.zip", file=io.BytesIO(payload)),
            )
        )
        key = self.storage._object_key(encrypted_path)

        self.assertNotEqual(self.remote.objects[key][0], payload)
        self.assertTrue(self.storage.artifacts_exist([encrypted_path])[str(encrypted_path)])
        self.assertEqual(self.storage.session_bytes("SES-DURABLE"), len(self.remote.objects[key][0]))
        shutil.rmtree(self.root / "SES-DURABLE")

        restored = self.storage.materialize_archive("SES-DURABLE", encrypted_path)

        self.assertEqual(restored.read_bytes(), payload)
        self.assertTrue(encrypted_path.is_file())
        self.assertEqual(self.storage.artifact_size(encrypted_path), len(self.remote.objects[key][0]))

    def test_chunked_video_range_reads_use_remote_ranges_without_full_download(self) -> None:
        plaintext = bytes(range(251)) * 700
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "synthetic-video.mp4"
            source.write_bytes(plaintext)
            encrypted_path = self.storage.store_chunked_artifact(
                "VID-DURABLE",
                source,
                "video.playback.mp4",
                chunk_bytes=64 * 1024,
            )
        expected = plaintext[65_530:65_551]
        encrypted_path.unlink()

        actual = b"".join(self.storage.iter_decrypted_range(encrypted_path, 65_530, 65_550))

        self.assertEqual(actual, expected)
        self.assertEqual(self.remote.file_reads, 0)
        self.assertEqual(self.remote.range_reads, 3)

    def test_remote_ciphertext_replaces_a_same_size_stale_local_cache(self) -> None:
        payload = b"synthetic ZIP bytes"
        encrypted_path = asyncio.run(
            self.storage.save_upload(
                "SES-CACHE",
                UploadFile(filename="synthetic.zip", file=io.BytesIO(payload)),
            )
        )
        key = self.storage._object_key(encrypted_path)
        encrypted_path.write_bytes(b"x" * len(self.remote.objects[key][0]))

        restored = self.storage.materialize_archive("SES-CACHE", encrypted_path)

        self.assertEqual(restored.read_bytes(), payload)
        self.assertEqual(encrypted_path.read_bytes(), self.remote.objects[key][0])

    def test_retained_eeg_artifact_restores_and_deletes_through_outbox(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.edf"
            source.write_bytes(b"synthetic retained EEG source")
            encrypted_path = self.storage.store_encrypted_artifact(
                "SES-RETAINED", source, "REC-SYNTHETIC.source.edf"
            )
        key = self.storage._object_key(encrypted_path)
        self.assertNotIn(b"synthetic retained", self.remote.objects[key][0])
        encrypted_path.unlink()
        restored = self.storage.materialize_retained_artifact(
            "SES-RETAINED", encrypted_path, "temporary-source.edf"
        )
        self.assertEqual(restored.read_bytes(), b"synthetic retained EEG source")


class PrivateStorageDeletionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SQLModel.metadata.create_all(self.engine)
        self.store = FakeObjectStorage()
        self.storage_patch = patch(
            "backend.app.services.storage_service.get_object_storage",
            return_value=self.store,
        )
        self.storage_patch.start()
        self.provider_patch = patch(
            "backend.app.services.object_storage.get_object_storage",
            return_value=self.store,
        )
        self.provider_patch.start()
        self.prefix = self.store.key("session-files", "SES-DELETE")
        self.object_key = self.store.key("session-files", "SES-DELETE", "original", "upload.zip.enc")
        self.other_key = self.store.key("session-files", "SES-DELETE-OTHER", "original", "upload.zip.enc")
        self.store.put_bytes(self.object_key, b"encrypted case bytes", replace=False)
        self.store.put_bytes(self.other_key, b"other encrypted bytes", replace=False)

    def tearDown(self) -> None:
        self.provider_patch.stop()
        self.storage_patch.stop()
        self.engine.dispose()

    def test_committed_delete_outbox_removes_only_its_prefix(self) -> None:
        with Session(self.engine) as db:
            enqueue_private_prefix_deletion(db, self.store, self.prefix)
            enqueue_private_prefix_deletion(db, self.store, self.prefix)
            db.commit()

            deleted = drain_private_prefix_deletions(db)

            self.assertEqual(deleted, 1)
            self.assertIsNone(self.store.head_size(self.object_key))
            self.assertEqual(self.store.head_size(self.other_key), len(b"other encrypted bytes"))
            self.assertEqual(db.exec(select(PrivateStorageDeletion)).all(), [])

    def test_failed_provider_delete_remains_queued_for_retry(self) -> None:
        with Session(self.engine) as db:
            enqueue_private_prefix_deletion(db, self.store, self.prefix)
            db.commit()
            self.store.fail_deletes = 1

            self.assertEqual(drain_private_prefix_deletions(db), 0)
            self.assertEqual(len(db.exec(select(PrivateStorageDeletion)).all()), 1)
            self.assertIsNotNone(self.store.head_size(self.object_key))

            self.assertEqual(drain_private_prefix_deletions(db), 1)
            self.assertIsNone(self.store.head_size(self.object_key))
            self.assertEqual(db.exec(select(PrivateStorageDeletion)).all(), [])

    def test_orphan_sweep_preserves_objects_for_live_sessions(self) -> None:
        self.store.objects.clear()
        active_key = self.store.key("session-files", "SES-ACTIVE", "original", "source.enc")
        orphan_key = self.store.key("session-files", "SES-ORPHAN", "original", "source.enc")
        self.store.put_bytes(active_key, b"active encrypted data", replace=False)
        self.store.put_bytes(orphan_key, b"orphan encrypted data", replace=False)
        with Session(self.engine) as db:
            db.add(EEGSession(session_id="SES-ACTIVE", original_path=""))
            db.commit()

            self.assertEqual(enqueue_orphaned_session_objects(db, older_than_seconds=0), 1)
            self.assertEqual(drain_private_prefix_deletions(db), 1)

            self.assertIsNotNone(self.store.head_size(active_key))
            self.assertIsNone(self.store.head_size(orphan_key))

    def test_session_delete_queues_remote_cleanup_until_commit(self) -> None:
        with tempfile.TemporaryDirectory() as directory, Session(self.engine) as db:
            prefix = self.store.key("session-files", "SES-TRANSACTIONAL")
            key = self.store.key("session-files", "SES-TRANSACTIONAL", "original", "upload.zip.enc")
            self.store.put_bytes(key, b"encrypted source", replace=False)
            storage = SessionStorage(Path(directory) / "sessions", storage_key=b"q" * 32)

            storage.delete_session("SES-TRANSACTIONAL", db=db)

            self.assertIsNotNone(self.store.head_size(key))
            self.assertIsNotNone(db.get(PrivateStorageDeletion, prefix))
            db.commit()
            drain_private_prefix_deletions(db)
            self.assertIsNone(self.store.head_size(key))

    def test_finalized_draft_cleanup_uses_a_committed_outbox_record(self) -> None:
        with tempfile.TemporaryDirectory() as directory, Session(self.engine) as db:
            from backend.app.services.session_service import (
                create_upload_draft,
                finalize_upload_draft,
            )

            storage = SessionStorage(Path(directory) / "sessions", storage_key=b"q" * 32)
            draft = asyncio.run(
                create_upload_draft(
                    db,
                    storage,
                    UploadFile(
                        filename="synthetic.zip",
                        file=io.BytesIO(b"PK\x03\x04synthetic archive"),
                    ),
                    datetime.now(timezone.utc) + timedelta(minutes=30),
                )
            )
            key = storage._object_key(Path(draft.encrypted_path))
            prefix = self.store.key(
                "session-files", "drafts", draft.draft_id
            )
            self.store.fail_deletes = 1

            result = finalize_upload_draft(db, storage, draft.draft_id)

            self.assertEqual(result.session.upload_draft_id, draft.draft_id)
            self.assertIsNotNone(
                db.exec(
                    select(EEGSession).where(
                        EEGSession.upload_draft_id == draft.draft_id
                    )
                ).first()
            )
            self.assertIsNone(
                db.exec(
                    select(UploadDraft).where(UploadDraft.draft_id == draft.draft_id)
                ).first()
            )
            self.assertIsNotNone(self.store.head_size(key))
            db.rollback()
            with Session(self.engine) as committed_db:
                self.assertIsNotNone(committed_db.get(PrivateStorageDeletion, prefix))
                self.assertIsNotNone(
                    committed_db.exec(
                        select(EEGSession).where(
                            EEGSession.upload_draft_id == draft.draft_id
                        )
                    ).first()
                )
                self.assertIsNone(
                    committed_db.exec(
                        select(UploadDraft).where(
                            UploadDraft.draft_id == draft.draft_id
                        )
                    ).first()
                )
            self.assertEqual(drain_private_prefix_deletions(db), 1)
            self.assertIsNone(self.store.head_size(key))

    def test_exact_artifact_delete_does_not_remove_sibling_artifacts(self) -> None:
        sibling = self.store.key(
            "session-files", "SES-DELETE", "retained", "other.enc"
        )
        self.store.put_bytes(sibling, b"sibling", replace=False)
        with Session(self.engine) as db:
            enqueue_private_object_deletion(db, self.store, self.object_key)
            db.commit()

            self.assertEqual(drain_private_prefix_deletions(db), 1)

            self.assertIsNone(self.store.head_size(self.object_key))
            self.assertIsNotNone(self.store.head_size(sibling))


class ObjectStorageConfigurationTests(unittest.TestCase):
    def tearDown(self) -> None:
        get_object_storage.cache_clear()

    def test_filesystem_is_the_default(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            get_object_storage.cache_clear()
            self.assertIsNone(get_object_storage())

    def test_unknown_backend_fails_closed(self) -> None:
        with patch.dict(os.environ, {"MDS01_OBJECT_STORAGE_BACKEND": "unknown"}, clear=True):
            get_object_storage.cache_clear()
            with self.assertRaises(ObjectStorageError):
                get_object_storage()

    def test_s3_backend_rejects_incomplete_credentials_before_client_creation(self) -> None:
        with patch.dict(os.environ, {"MDS01_OBJECT_STORAGE_BACKEND": "s3"}, clear=True):
            get_object_storage.cache_clear()
            with self.assertRaises(ObjectStorageError):
                get_object_storage()

    def test_s3_startup_requires_a_stable_encryption_key(self) -> None:
        with patch.dict(os.environ, {"MDS01_STORAGE_KEY": "not-a-base64-32-byte-key"}, clear=True):
            with patch(
                "backend.app.services.object_storage.get_object_storage",
                return_value=FakeObjectStorage(),
            ):
                with self.assertRaisesRegex(ObjectStorageError, "stable MDS01_STORAGE_KEY"):
                    validate_object_storage_configuration(check_connection=False)

    def test_public_s3_mode_rejects_ephemeral_sqlite_database(self) -> None:
        with patch.dict(os.environ, {"MDS01_STORAGE_KEY": STORAGE_KEY}, clear=True):
            with patch(
                "backend.app.services.object_storage.get_object_storage",
                return_value=FakeObjectStorage(),
            ), patch("backend.app.services.object_storage.APP_ENV", "demo"), patch(
                "backend.app.services.object_storage.DATABASE_URL",
                "sqlite:////tmp/ephemeral-demo.db",
            ):
                with self.assertRaisesRegex(ObjectStorageError, "also requires PostgreSQL"):
                    validate_object_storage_configuration(check_connection=False)


class DurableCaseSourceReportTests(unittest.TestCase):
    def setUp(self) -> None:
        self.environment = patch.dict(
            os.environ,
            {"APP_ENV": "test", "MDS01_STORAGE_KEY": STORAGE_KEY},
        )
        self.environment.start()
        self.tempdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tempdir.name)
        self.storage_patch = patch.object(config, "STORAGE_DIR", self.root)
        self.storage_patch.start()
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        SQLModel.metadata.create_all(self.engine)
        self.store = FakeObjectStorage()
        self.store_patch = patch.object(reports, "get_object_storage", return_value=self.store)
        self.store_patch.start()
        with Session(self.engine) as db:
            owner = User(
                public_id="public-owner-1",
                email="owner@example.test",
                password_hash="synthetic-test-hash",
            )
            other = User(
                public_id="public-owner-2",
                email="other@example.test",
                password_hash="synthetic-test-hash",
            )
            db.add(owner)
            db.add(other)
            db.commit()
            db.refresh(owner)
            db.refresh(other)
            self.owner_id = owner.id
            self.other_owner_id = other.id
        self.case_id = "CASE-SYNTHETIC1"

    def tearDown(self) -> None:
        self.store_patch.stop()
        self.engine.dispose()
        self.storage_patch.stop()
        self.tempdir.cleanup()
        self.environment.stop()

    def test_report_is_encrypted_remote_and_owner_scoped_after_local_restart(self) -> None:
        assert self.owner_id is not None and self.other_owner_id is not None
        with Session(self.engine) as db:
            reports.save_case_source_report(
                db,
                case_id=self.case_id,
                owner_user_id=self.owner_id,
                pdf_bytes=SYNTHETIC_PDF,
            )
            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            self.assertIsNotNone(row.artifact_id)
            self.assertEqual(
                reports.owner_source_report_bytes(db, self.owner_id),
                self.store.total_size(),
            )
            self.assertIsNone(reports.load_case_source_report(
                db, case_id=self.case_id, owner_user_id=self.other_owner_id
            ))

        self.assertFalse((self.root / "case-source-reports").exists())
        self.assertEqual(len(self.store.objects), 1)
        stored = next(iter(self.store.objects.values()))[0]
        self.assertNotIn(SYNTHETIC_PDF, stored)
        self.assertTrue(stored.startswith(reports._MAGIC))

        with Session(self.engine) as db:
            self.assertEqual(
                reports.load_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                ),
                SYNTHETIC_PDF,
            )

    def test_legacy_local_report_remains_readable_in_filesystem_mode(self) -> None:
        assert self.owner_id is not None
        with patch.object(reports, "get_object_storage", return_value=None):
            with Session(self.engine) as db:
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=SYNTHETIC_PDF,
                )

            with Session(self.engine) as db:
                self.assertEqual(
                    reports.load_case_source_report(
                        db, case_id=self.case_id, owner_user_id=self.owner_id
                    ),
                    SYNTHETIC_PDF,
                )

    def test_s3_mode_never_falls_back_to_stale_local_report_after_replacement(self) -> None:
        assert self.owner_id is not None
        with patch.object(reports, "get_object_storage", return_value=None):
            with Session(self.engine) as db:
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=SYNTHETIC_PDF,
                )

        with Session(self.engine) as db:
            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            old_artifact_id = row.artifact_id
            assert old_artifact_id is not None
            local_path = self.root / "case-source-reports" / f"{old_artifact_id}.enc"
            local_ciphertext = local_path.read_bytes()
            self.store.fail_deletes = 1
            reports.save_case_source_report(
                db,
                case_id=self.case_id,
                owner_user_id=self.owner_id,
                pdf_bytes=REPLACEMENT_PDF,
            )

            db.refresh(row)
            self.assertNotEqual(row.artifact_id, old_artifact_id)
            self.assertEqual(row.cleanup_artifact_id, old_artifact_id)
            self.assertTrue(local_path.exists())
            self.assertEqual(local_path.read_bytes(), local_ciphertext)
            self.assertEqual(
                reports.load_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                ),
                REPLACEMENT_PDF,
            )

            remote_key = self.store.key(
                "case-source-reports", f"{row.artifact_id}.enc"
            )
            self.store.objects.pop(remote_key)
            with self.assertRaises(reports.CaseSourceReportStorageError):
                reports.load_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                )
            self.assertTrue(local_path.exists())

            reports.cleanup_orphaned_case_source_reports(db, older_than_seconds=0)
            db.refresh(row)
            self.assertIsNone(row.cleanup_artifact_id)
            self.assertFalse(local_path.exists())

    def test_lost_s3_put_response_keeps_the_previous_report_active(self) -> None:
        assert self.owner_id is not None
        with patch.object(reports, "get_object_storage", return_value=None):
            with Session(self.engine) as db:
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=SYNTHETIC_PDF,
                )

        with Session(self.engine) as db:
            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            old_artifact_id = row.artifact_id
            assert old_artifact_id is not None
            old_path = self.root / "case-source-reports" / f"{old_artifact_id}.enc"
            old_key = self.store.key(
                "case-source-reports", f"{old_artifact_id}.enc"
            )
            self.store.objects[old_key] = (
                old_path.read_bytes(),
                datetime.now(timezone.utc),
            )
            self.store.fail_put_after_write = True

            with self.assertRaises(reports.CaseSourceReportStorageError):
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=REPLACEMENT_PDF,
                )

            db.refresh(row)
            self.assertEqual(row.artifact_id, old_artifact_id)
            self.assertIsNone(row.cleanup_artifact_id)
            self.assertEqual(
                reports.load_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                ),
                SYNTHETIC_PDF,
            )
            self.assertEqual(len(self.store.objects), 2)

            reports.cleanup_orphaned_case_source_reports(db, older_than_seconds=0)
            self.assertEqual(set(self.store.objects), {old_key})

    def test_postcommit_old_artifact_cleanup_database_failure_keeps_new_report_successful(
        self,
    ) -> None:
        assert self.owner_id is not None
        with patch.object(reports, "get_object_storage", return_value=None):
            with Session(self.engine) as db:
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=SYNTHETIC_PDF,
                )

        original_find = reports._find_report
        find_calls = 0

        def fail_cleanup_read(db, *, case_id, owner_user_id, for_update=False):
            nonlocal find_calls
            find_calls += 1
            if find_calls == 2:
                raise OperationalError(
                    "synthetic post-commit DB outage", {}, RuntimeError()
                )
            return original_find(
                db,
                case_id=case_id,
                owner_user_id=owner_user_id,
                for_update=for_update,
            )

        with Session(self.engine) as db:
            with patch.object(
                reports, "_find_report", side_effect=fail_cleanup_read
            ):
                reports.save_case_source_report(
                    db,
                    case_id=self.case_id,
                    owner_user_id=self.owner_id,
                    pdf_bytes=REPLACEMENT_PDF,
                )

            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            self.assertIsNotNone(row.artifact_id)
            self.assertIsNotNone(row.cleanup_artifact_id)
            self.assertEqual(
                reports.load_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                ),
                REPLACEMENT_PDF,
            )

    def test_delete_tombstone_retries_provider_failure(self) -> None:
        assert self.owner_id is not None
        with Session(self.engine) as db:
            reports.save_case_source_report(
                db,
                case_id=self.case_id,
                owner_user_id=self.owner_id,
                pdf_bytes=SYNTHETIC_PDF,
            )
            self.store.fail_deletes = 1
            with self.assertRaises(reports.CaseSourceReportStorageError):
                reports.delete_case_source_report(
                    db, case_id=self.case_id, owner_user_id=self.owner_id
                )

            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            self.assertIsNone(row.artifact_id)
            self.assertIsNotNone(row.cleanup_artifact_id)

            reports.cleanup_orphaned_case_source_reports(db)
            self.assertIsNone(
                db.exec(
                    select(CaseSourceReport).where(
                        CaseSourceReport.case_id == self.case_id,
                        CaseSourceReport.owner_user_id == self.owner_id,
                    )
                ).first()
            )
        self.assertEqual(self.store.objects, {})

    def test_orphan_sweep_keeps_referenced_remote_object(self) -> None:
        assert self.owner_id is not None
        with Session(self.engine) as db:
            reports.save_case_source_report(
                db,
                case_id=self.case_id,
                owner_user_id=self.owner_id,
                pdf_bytes=SYNTHETIC_PDF,
            )
            orphan_id = "a" * 32
            orphan_key = self.store.key("case-source-reports", orphan_id + ".enc")
            self.store.objects[orphan_key] = (
                b"encrypted orphan",
                datetime.now(timezone.utc) - timedelta(days=2),
            )
            reports.cleanup_orphaned_case_source_reports(db, older_than_seconds=3600)

            row = db.exec(
                select(CaseSourceReport).where(
                    CaseSourceReport.case_id == self.case_id,
                    CaseSourceReport.owner_user_id == self.owner_id,
                )
            ).one()
            self.assertIn(
                self.store.key("case-source-reports", f"{row.artifact_id}.enc"),
                self.store.objects,
            )
            self.assertNotIn(orphan_key, self.store.objects)
