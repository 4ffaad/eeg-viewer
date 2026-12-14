"""Native SQLite must serialize waveform preparation and destructive case work."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from sqlalchemy import update
from sqlalchemy.exc import OperationalError
from sqlmodel import Session, SQLModel, create_engine

from backend.app.database.models.auth import User
from backend.app.database.models.eeg import AnalysisStatus, EEGRecording, EEGSession
from backend.app.services.case_service import lock_owner_case_mutations
from backend.app.services.session_service import delete_session
from backend.app.services.waveform_jobs import claim_waveform_preparation


class SQLiteOwnerLockingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="owner-write-lock-")
        self.addCleanup(self.temp.cleanup)
        self.engine = create_engine(
            f"sqlite:///{Path(self.temp.name) / 'test.db'}",
            connect_args={"timeout": 0.01},
        )
        self.addCleanup(self.engine.dispose)
        SQLModel.metadata.create_all(self.engine)
        with Session(self.engine) as db:
            owner = User(public_id="USR-LOCK", email="lock@example.test", display_name="Test owner")
            db.add(owner)
            db.commit()
            self.owner_id = owner.id
            session = EEGSession(
                session_id="SES-LOCK", owner_user_id=owner.id,
                case_id="CASE-ABCDEF12", status=AnalysisStatus.COMPLETED,
                retention_policy="until-deletion",
            )
            db.add(session)
            db.commit()
            self.session_id = session.id
            recording = EEGRecording(
                record_id="REC-LOCK", session_db_id=session.id,
                original_filename="", original_artifact_path="synthetic.enc",
            )
            db.add(recording)
            db.commit()
            self.recording_id = recording.id

    def test_lock_does_not_change_any_user_values(self):
        with Session(self.engine) as db:
            before = db.get(User, self.owner_id).model_dump()
            lock_owner_case_mutations(db, self.owner_id)
            db.commit()
            after = db.get(User, self.owner_id).model_dump()
        self.assertEqual(before, after)

    def test_preparation_write_prevents_deletion_before_storage_is_touched(self):
        storage = MagicMock()
        with Session(self.engine) as preparing, Session(self.engine) as deleting:
            stale_session = deleting.get(EEGSession, self.session_id)
            lock_owner_case_mutations(preparing, self.owner_id)
            preparing.exec(update(EEGRecording).where(
                EEGRecording.id == self.recording_id
            ).values(waveform_state="preparing"))
            with self.assertRaisesRegex(OperationalError, "database is locked"):
                delete_session(deleting, storage, stale_session)
            storage.delete_session.assert_not_called()
            deleting.rollback()
            preparing.commit()
            # Once the competing writer commits, the guard must inspect its new state.
            with self.assertRaisesRegex(ValueError, "waveform preparation"):
                delete_session(deleting, storage, deleting.get(EEGSession, self.session_id))
            storage.delete_session.assert_not_called()

    def test_deletion_write_prevents_preparation_before_capacity_is_reserved(self):
        with Session(self.engine) as deleting, Session(self.engine) as preparing:
            session = preparing.get(EEGSession, self.session_id)
            record = preparing.get(EEGRecording, self.recording_id)
            lock_owner_case_mutations(deleting, self.owner_id)
            with patch("backend.app.services.waveform_jobs.processing_capacity.reserve") as reserve:
                with self.assertRaisesRegex(OperationalError, "database is locked"):
                    claim_waveform_preparation(preparing, record, session)
                reserve.assert_not_called()
            preparing.rollback()
            deleting.rollback()
