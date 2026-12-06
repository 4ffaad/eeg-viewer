"""A stale cleanup sweep must not delete a newly published waveform generation."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from sqlmodel import Session, SQLModel, create_engine

from backend.app.database.models.eeg import EEGRecording, EEGSession
from backend.app.services.storage_service import SessionStorage
from backend.app.services.waveform_service import cleanup_incomplete_waveforms


class WaveformRecoveryTests(unittest.TestCase):
    def test_stale_failed_record_preserves_generation_published_by_another_session(self):
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            engine = create_engine(f"sqlite:///{root / 'test.db'}")
            try:
                SQLModel.metadata.create_all(engine)
                storage = SessionStorage(root=root / "sessions")
                with Session(engine) as sweep:
                    session = EEGSession(session_id="SES-RECOVERY")
                    sweep.add(session)
                    sweep.commit()
                    record = EEGRecording(record_id="REC-RECOVERY", session_db_id=session.id,
                        original_filename="", waveform_state="failed")
                    sweep.add(record)
                    sweep.commit()
                    sweep.refresh(record)
                    record_id = record.id
                    self.assertEqual(record.waveform_state, "failed")
                    retained = storage.directory(session.session_id, "retained")
                    tile = retained / "REC-RECOVERY.waveform-published.0.tile.enc"
                    manifest = retained / "REC-RECOVERY.waveform-published.manifest.enc"
                    tile.write_bytes(b"published-ciphertext")
                    manifest.write_bytes(b"published-manifest")
                    with Session(engine) as publisher:
                        current = publisher.get(EEGRecording, record_id)
                        current.waveform_state = "ready"
                        current.waveform_manifest_path = str(manifest)
                        publisher.add(current)
                        publisher.commit()
                    self.assertEqual(record.waveform_state, "failed")
                    self.assertTrue(cleanup_incomplete_waveforms(storage, session, record, db=sweep))
                    self.assertEqual(record.waveform_state, "ready")
                    self.assertEqual(tile.read_bytes(), b"published-ciphertext")
                    self.assertTrue(manifest.is_file())
            finally:
                engine.dispose()
