"""Prepared reads preserve source evidence without full-source decryption."""
import base64
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch, MagicMock

import numpy as np
import pyedflib
from sqlalchemy.pool import StaticPool
from sqlmodel import SQLModel, Session, create_engine

from backend.app.services.storage_service import SessionStorage, StorageError
from backend.app.services.signal_service import _source_preview
from backend.app.services.waveform_service import prepare_waveform, read_prepared_waveform, read_waveform_overview


class PreparedWaveformTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.env = patch.dict(os.environ, {"APP_ENV": "development", "MDS01_STORAGE_KEY": base64.b64encode(b"k"*32).decode()})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.storage = SessionStorage(root=Path(self.temp.name)/"sessions")
        self.session = SimpleNamespace(session_id="SES-PREPARED", owner_user_id=1)
        self.record = SimpleNamespace(record_id="REC-PREPARED", duration_seconds=25.0, waveform_state="not_prepared", waveform_manifest_path=None)
        self.db = MagicMock()
        self.source = Path(self.temp.name)/"source.edf"
        rate = 256
        samples = np.sin(np.arange(25*rate)*.2)*40
        writer = pyedflib.EdfWriter(str(self.source), 1, file_type=pyedflib.FILETYPE_EDFPLUS)
        writer.setSignalHeaders([{"label":"FP1", "dimension":"uV", "sample_frequency":rate, "physical_min":-100, "physical_max":100, "digital_min":-32768, "digital_max":32767, "transducer":"", "prefilter":""}])
        writer.writeSamples([samples])
        writer.close()
        copy = Path(self.temp.name)/"copy.edf"
        copy.write_bytes(self.source.read_bytes())
        self.record.original_artifact_path = str(self.storage.store_encrypted_artifact(self.session.session_id, copy, "REC-PREPARED.source.edf"))

    def test_edf_read_matches_original_across_section_boundary(self):
        old = _source_preview(self.session,self.record,self.storage,10.001,12,10000)
        self.assertTrue(prepare_waveform(self.db,self.session,self.record,self.storage))
        with patch.object(self.storage,"materialize_retained_artifact",wraps=self.storage.materialize_retained_artifact) as decrypt:
            new=read_prepared_waveform(self.session,self.record,self.storage,10.001,12,10000)
        self.assertFalse(any(str(call.args[1])==self.record.original_artifact_path for call in decrypt.call_args_list))
        np.testing.assert_allclose(new["channels"][0]["samples"],old["channels"][0]["samples"],rtol=0,atol=1e-15)
        self.assertEqual(new["time_seconds"],old["time_seconds"])
        self.assertEqual(new["segments"],old["segments"])
        overview=read_waveform_overview(self.session,self.record,self.storage)
        self.assertLessEqual(len(overview["buckets"]),2048)
        self.assertEqual(len(overview["channels"]),1)
        self.assertEqual(list((self.storage.root/self.session.session_id/"work").glob("*")),[])

    def test_tampered_section_fails_closed(self):
        self.assertTrue(prepare_waveform(self.db,self.session,self.record,self.storage))
        tile=next((self.storage.root/self.session.session_id/"retained").glob("*.0.tile.enc"))
        data=bytearray(tile.read_bytes()); data[-1]^=1; tile.write_bytes(data)
        with self.assertRaises(StorageError):
            read_prepared_waveform(self.session,self.record,self.storage,0,12,10000)

    def test_preparation_failure_keeps_original(self):
        with patch("backend.app.services.signal_service._read_source_path",side_effect=ValueError("private detail")):
            self.assertFalse(prepare_waveform(self.db,self.session,self.record,self.storage))
        self.assertEqual(self.record.waveform_state,"failed")
        self.assertTrue(Path(self.record.original_artifact_path).exists())
        self.assertIsNone(self.record.waveform_manifest_path)

    def test_nicolet_readers_preserve_gaps_and_low_rate_channels(self):
        for suffix in ("e","data"):
            with self.subTest(format=suffix):
                record=SimpleNamespace(**vars(self.record)); record.record_id="REC-"+suffix; record.duration_seconds=36.; record.waveform_state="not_prepared"
                record.original_artifact_path=str(Path(self.record.original_artifact_path).with_suffix("."+suffix+".enc"))
                def read(path,kind,rid,start,duration,max_points,**kwargs):
                    times=np.arange(start,start+duration,.5)
                    times=times[(times<8)|(times>=26)]
                    return {"channels":[{"label":"ECG","sampling_rate":2.,"samples":times.tolist()}] if len(times) else [],"time_seconds":times.tolist(),"sampling_rate":2.,"segments":[{"source_start_seconds":float(times[0]),"source_end_seconds":float(times[-1]+.5)}] if len(times) else []}
                with patch("backend.app.services.signal_service._read_source_path",side_effect=read):
                    self.assertTrue(prepare_waveform(self.db,self.session,record,self.storage,source_path=self.source))
                payload=read_prepared_waveform(self.session,record,self.storage,0,36,10000)
                times=payload["time_seconds"]
                self.assertFalse(any(8<=t<26 for t in times))
                self.assertEqual(payload["channels"][0]["samples"],times)
                self.assertIsNone(payload["display_filter"])

    def test_overview_does_not_combine_across_a_short_gap(self):
        self.record.duration_seconds=12.
        self.record.original_artifact_path=str(Path(self.record.original_artifact_path).with_suffix(".e.enc"))
        def read(*args, **kwargs):
            times=np.arange(12000,dtype=np.float64)/1000
            times=times[(times<6.001)|(times>=6.002)]
            return {"channels":[{"label":"ECG","sampling_rate":1000.,"samples":times.tolist()}],"time_seconds":times.tolist(),"sampling_rate":1000.,"segments":[{"source_start_seconds":0.,"source_end_seconds":6.001},{"source_start_seconds":6.002,"source_end_seconds":12.}]}
        with patch("backend.app.services.signal_service._read_source_path",side_effect=read):
            self.assertTrue(prepare_waveform(self.db,self.session,self.record,self.storage,source_path=self.source))
        overview=read_waveform_overview(self.session,self.record,self.storage)
        bucket=next(i for i,b in enumerate(overview["buckets"]) if b["start_seconds"]<=6.0015<b["end_seconds"])
        self.assertIsNone(overview["channels"][0]["min"][bucket])
        self.assertIsNone(overview["channels"][0]["max"][bucket])

    def test_retry_removes_orphans_and_published_artifacts_survive(self):
        from backend.app.services.waveform_service import cleanup_incomplete_waveforms
        orphan=self.storage.directory(self.session.session_id,"retained")/"REC-PREPARED.waveform-orphan.tile.enc"
        orphan.write_bytes(b"orphan")
        self.assertTrue(prepare_waveform(self.db,self.session,self.record,self.storage))
        self.assertFalse(orphan.exists())
        manifest=Path(self.record.waveform_manifest_path)
        self.assertTrue(cleanup_incomplete_waveforms(self.storage,self.session,self.record))
        self.assertTrue(manifest.exists())

    def test_deferred_orphan_cleanup_can_be_retried(self):
        from backend.app.services.waveform_service import cleanup_incomplete_waveforms
        orphan=self.storage.directory(self.session.session_id,"retained")/"REC-PREPARED.waveform-orphan.tile.enc"
        orphan.write_bytes(b"orphan")
        with self.storage.read_lease(self.session.session_id):
            self.assertFalse(cleanup_incomplete_waveforms(self.storage,self.session,self.record))
            self.assertFalse(prepare_waveform(self.db,self.session,self.record,self.storage))
        self.assertEqual(self.record.waveform_state,"failed")
        self.assertTrue(orphan.exists())
        self.assertTrue(prepare_waveform(self.db,self.session,self.record,self.storage))
        self.assertFalse(orphan.exists())

    def test_vectorized_filter_matches_independent_rows_with_gaps_and_mixed_rates(self):
        from copy import deepcopy
        from backend.scripts.benchmark_prepared_waveform import _original_display_filter
        from backend.app.services.signal_service import _apply_source_display_filter
        times=np.concatenate((np.arange(1024)/256,8+np.arange(1024)/256))
        high=np.concatenate((np.arange(2048)/512,8+np.arange(2048)/512))
        payload={"sampling_rate":256.,"time_seconds":times.tolist(),"channels":[{"label":"a","sampling_rate":256.,"samples":np.sin(times).tolist()},{"label":"b","sampling_rate":256.,"samples":np.cos(times).tolist()},{"label":"c","sampling_rate":512.,"samples":np.sin(high).tolist(),"time_seconds":high.tolist()},{"label":"trend","sampling_rate":1.,"samples":[1.,2.,3.],"time_seconds":[0.,1.,2.]}]}
        old,new=deepcopy(payload),deepcopy(payload)
        self.assertEqual(_original_display_filter(old),_apply_source_display_filter(new))
        for before,after in zip(old["channels"],new["channels"],strict=True):
            np.testing.assert_array_equal(before["samples"],after["samples"])

    def test_bad_source_section_is_not_published_as_an_acquisition_gap(self):
        from backend.app.services.signal_service import _read_source_path, SignalPreviewUnavailable
        def read(*args, **kwargs):
            if args[3] >= 12:
                raise SignalPreviewUnavailable("EDF physical units are unsupported.")
            return _read_source_path(*args, **kwargs)
        with patch("backend.app.services.signal_service._read_source_path", side_effect=read):
            self.assertFalse(prepare_waveform(self.db, self.session, self.record, self.storage))
        self.assertEqual(self.record.waveform_state, "failed")
        self.assertIsNone(self.record.waveform_manifest_path)
        self.assertTrue(Path(self.record.original_artifact_path).exists())
