"""Preparation admission, owner isolation and deletion regression coverage."""
import unittest
from unittest.mock import patch
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select
from fastapi.testclient import TestClient

from backend.app.database.models.auth import User
from backend.app.database.models.clinical_access_event import ClinicalAccessEvent
from backend.app.database.models.eeg import EEGRecording, EEGSession, AnalysisStatus
from backend.app.database.db import get_session
from backend.app.core.security import require_api_auth, require_owner_auth
from backend.app.main import app
from backend.app.services.waveform_jobs import claim_waveform_preparation, WaveformPreparationConflict
from backend.app.services.case_deletion_service import delete_case, CaseDeletionInProgress


class WaveformJobsTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        SQLModel.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)
        self.db = Session(self.engine)
        self.addCleanup(self.db.close)
        self.user = User(public_id='USR-WAVE', email='wave@example.test')
        self.db.add(self.user)
        self.db.commit()
        self.db.refresh(self.user)
        self.session = EEGSession(session_id='SES-WAVE', case_id='CASE-1234567890ABCDEF', owner_user_id=self.user.id,
            status=AnalysisStatus.COMPLETED, retention_policy='until-deletion')
        self.db.add(self.session)
        self.db.commit()
        self.record = EEGRecording(record_id='REC-WAVE', session_db_id=self.session.id, original_filename='',
            original_artifact_path='/private/source.edf.enc')
        self.db.add(self.record)
        self.db.commit()
        self.db.refresh(self.record)

    def test_claim_is_idempotent_and_reserves_only_once(self):
        with patch('backend.app.services.waveform_jobs.processing_capacity.reserve', return_value=True) as reserve:
            self.assertTrue(claim_waveform_preparation(self.db, self.record, self.session))
            self.assertFalse(claim_waveform_preparation(self.db, self.record, self.session))
        reserve.assert_called_once()
        self.assertEqual(self.record.waveform_state, 'preparing')

    def test_active_analysis_cannot_start_second_preparation(self):
        self.session.status = AnalysisStatus.INFERENCE
        with patch('backend.app.services.waveform_jobs.processing_capacity.reserve') as reserve:
            with self.assertRaises(WaveformPreparationConflict):
                claim_waveform_preparation(self.db, self.record, self.session)
        reserve.assert_not_called()

    def test_case_deletion_refused_while_preparation_runs(self):
        self.record.waveform_state = 'preparing'
        self.db.add(self.record)
        self.db.commit()
        with self.assertRaises(CaseDeletionInProgress):
            delete_case(self.db, case_id=self.session.case_id, owner_user_id=self.user.id)

    def test_overview_never_exposes_manifest_path_and_is_owner_scoped(self):
        def database():
            with Session(self.engine) as db:
                yield db
        app.dependency_overrides[get_session] = database
        app.dependency_overrides[require_api_auth] = lambda: self.user
        app.dependency_overrides[require_owner_auth] = lambda: self.user
        self.addCleanup(app.dependency_overrides.clear)
        client = TestClient(app, raise_server_exceptions=True)
        self.addCleanup(client.close)
        with patch.dict('os.environ', {'APP_ENV': 'test', 'AUTH_MODE':'local-accounts', 'EDGE_SHARED_SECRET':''}):
            response = client.get('/api/recordings/REC-WAVE/signal/overview')
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json(), {'state':'not_prepared','overview':None})
            self.assertNotIn('/private', response.text)
            app.dependency_overrides[require_owner_auth] = lambda: User(id=self.user.id+100, public_id='USR-OTHER', email='other@example.test')
            response = client.get('/api/recordings/REC-WAVE/signal/overview')
            self.assertEqual(response.status_code, 404)

    def test_task_registration_failure_marks_failed_and_releases_capacity(self):
        from backend.app.services.waveform_jobs import schedule_waveform_preparation
        from unittest.mock import Mock
        tasks = Mock()
        tasks.add_task.side_effect = RuntimeError("registration failed")
        with patch('backend.app.services.waveform_jobs.processing_capacity.reserve', return_value=True), patch('backend.app.services.waveform_jobs.processing_capacity.release') as release:
            with self.assertRaises(RuntimeError):
                schedule_waveform_preparation(self.db, self.record, self.session, tasks)
        release.assert_called_once()
        self.db.refresh(self.record)
        self.assertEqual(self.record.waveform_state, 'failed')

    def test_background_database_open_failure_marks_preparation_failed(self):
        from backend.app.services import waveform_jobs

        self.record.waveform_state = 'preparing'
        self.db.add(self.record)
        self.db.commit()
        real_session = Session
        calls = 0

        def open_session(engine):
            nonlocal calls
            calls += 1
            if calls == 1:
                raise RuntimeError('synthetic database connection failure')
            return real_session(engine)

        with patch.object(waveform_jobs, 'engine', self.engine), \
             patch.object(waveform_jobs, 'Session', side_effect=open_session), \
             patch.object(waveform_jobs.processing_capacity, 'release') as release:
            waveform_jobs.prepare_recording_waveform(self.record.record_id, self.user.id)

        self.assertEqual(calls, 2)
        release.assert_called_once()
        self.db.refresh(self.record)
        self.assertEqual(self.record.waveform_state, 'failed')

    def test_prepare_endpoint_records_clinical_access_event(self):
        def database():
            with Session(self.engine) as db:
                yield db

        app.dependency_overrides[get_session] = database
        app.dependency_overrides[require_api_auth] = lambda: self.user
        app.dependency_overrides[require_owner_auth] = lambda: self.user
        self.addCleanup(app.dependency_overrides.clear)
        client = TestClient(app, raise_server_exceptions=True)
        self.addCleanup(client.close)

        with patch.dict('os.environ', {'APP_ENV': 'test', 'AUTH_MODE': 'local-accounts', 'EDGE_SHARED_SECRET': ''}), \
             patch('backend.app.api.recordings.ENABLE_SIGNAL_PREVIEW', True), \
             patch('backend.app.services.waveform_jobs.schedule_waveform_preparation'):
            response = client.post('/api/recordings/REC-WAVE/signal/prepare')

        self.assertEqual(response.status_code, 202, response.text)
        with Session(self.engine) as db:
            events = db.exec(select(ClinicalAccessEvent)).all()
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0].actor_user_id, self.user.id)
        self.assertEqual(events[0].recording_db_id, self.record.id)
        self.assertEqual(events[0].action, 'waveform_prepare')
