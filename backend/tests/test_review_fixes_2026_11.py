"""Regression tests for the November 2026 review follow-ups.

Covers the EDF memory budget (A01), complete demo storage accounting (A02),
the stable calibration sigmoid (A03), cleanup candidate selection (A04),
demo account expiry, and the optional frontend edge secret (SEC-02).
"""

from __future__ import annotations

import asyncio
import io
import math
import os
import random
import struct
import tempfile
import zipfile
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
import unittest

import numpy as np
from fastapi import Request, UploadFile
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from backend.app.core import config, edge_trust
from backend.app.core.security import require_api_auth, require_owner_auth
from backend.app.database.db import get_session
from backend.app.database.models.auth import AuthSession, User
from backend.app.database.models.case_source_report import CaseSourceReport
from backend.app.database.models.eeg import (
    AnalysisStatus,
    EEGRecording,
    EEGSession,
    RecordingStatus,
    UploadDraft,
)
from backend.app.eeg import edf_io
from backend.app.eeg.contracts import EEGInputContractError
from backend.app.eeg.legacy_nicolet import LegacyNicoletError, LegacyNicoletReader
from backend.app.main import app
from backend.app.ml.h5_inference import _stable_sigmoid
from backend.app.services import (
    auth_service,
    case_source_report_service,
    demo_account_service,
    demo_quota,
    processing_service,
    session_service,
)
from backend.app.services.storage_service import SessionStorage
from backend.app.services.validation_service import ValidationError, validate_edf


def _memory_engine():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    return engine


def _edf_reader(sample_count: int, channels: int = 18) -> MagicMock:
    reader = MagicMock()
    reader.getSignalLabels.return_value = [f"EEG {index}" for index in range(channels)]
    reader.getSampleFrequencies.return_value = np.full(channels, 256.0)
    reader.getNSamples.return_value = np.full(channels, sample_count, dtype=np.int64)
    reader.signals_in_file = channels
    reader.getFileDuration.return_value = sample_count / 256
    reader.readSignal.side_effect = lambda channel: np.full(sample_count, float(channel))
    return reader


class EdfSampleBudgetTests(unittest.TestCase):
    """A01: oversized EDF headers are refused before any signal allocation."""

    def test_validation_rejects_an_oversized_header_without_reading_signals(self) -> None:
        reader = _edf_reader(25_000_000)
        with patch("backend.app.services.validation_service.pyedflib.EdfReader", return_value=reader), patch(
            "backend.app.services.validation_service.reject_discontinuous_edf"
        ):
            with self.assertRaises(ValidationError) as caught:
                validate_edf(Path("synthetic.edf"))

        self.assertEqual(str(caught.exception), edf_io.EDF_TOO_LARGE_MESSAGE)
        reader.readSignal.assert_not_called()
        reader.close.assert_called_once()

    def test_reader_rejects_an_oversized_header_without_reading_signals(self) -> None:
        reader = _edf_reader(25_000_000)
        with patch.object(edf_io.pyedflib, "EdfReader", return_value=reader), patch.object(
            edf_io, "reject_discontinuous_edf"
        ):
            with self.assertRaises(EEGInputContractError):
                edf_io.read_uniform_edf("synthetic.edf")

        reader.readSignal.assert_not_called()

    def test_boundary_sized_input_is_accepted_and_read_into_one_array(self) -> None:
        reader = _edf_reader(1_000, channels=4)
        with patch.object(edf_io, "MAX_EDF_TOTAL_SAMPLES", 4_000), patch.object(
            edf_io.pyedflib, "EdfReader", return_value=reader
        ), patch.object(edf_io, "reject_discontinuous_edf"):
            signals, rate, labels = edf_io.read_uniform_edf("synthetic.edf")

        self.assertEqual(signals.shape, (4, 1_000))
        self.assertEqual(signals.dtype, np.float64)
        self.assertTrue(np.all(signals[3] == 3.0))
        self.assertEqual(rate, 256)
        self.assertEqual(len(labels), 4)

    def test_one_sample_over_the_budget_is_refused(self) -> None:
        with patch.object(edf_io, "MAX_EDF_TOTAL_SAMPLES", 4_000):
            self.assertEqual(edf_io.require_edf_sample_budget([1_000] * 4), 4_000)
            with self.assertRaises(EEGInputContractError):
                edf_io.require_edf_sample_budget([1_000, 1_000, 1_000, 1_001])


class StableSigmoidTests(unittest.TestCase):
    """A03: calibrated probabilities never overflow for valid temperatures."""

    FITTED_TEMPERATURE = 0.006737946999105055

    @staticmethod
    def _calibrate(score: float, temperature: float) -> float:
        clipped = min(max(score, 1e-6), 1 - 1e-6)
        return _stable_sigmoid(math.log(clipped / (1 - clipped)) / temperature)

    def test_small_fitted_temperature_does_not_overflow(self) -> None:
        for score in (0.0, 1e-9, 0.001, 0.5, 0.999, 1.0):
            probability = self._calibrate(score, self.FITTED_TEMPERATURE)
            self.assertTrue(0.0 <= probability <= 1.0)
        self.assertLess(self._calibrate(0.001, self.FITTED_TEMPERATURE), 1e-100)
        self.assertGreater(self._calibrate(0.999, self.FITTED_TEMPERATURE), 1 - 1e-12)

    def test_matches_the_plain_formula_where_it_is_defined(self) -> None:
        for value in (-30.0, -2.5, 0.0, 1.0, 30.0):
            self.assertAlmostEqual(_stable_sigmoid(value), 1 / (1 + math.exp(-value)), places=15)

    def test_h5_adapter_uses_the_stable_form(self) -> None:
        source = Path(processing_service.__file__).parents[1] / "ml" / "h5_inference.py"
        self.assertNotIn("math.exp(-logit", source.read_text())


class CleanupCandidateTests(unittest.TestCase):
    """A04: retained history is skipped; real leftovers are still cleaned."""

    def setUp(self) -> None:
        self.engine = _memory_engine()
        self.addCleanup(self.engine.dispose)
        directory = tempfile.TemporaryDirectory(prefix="cleanup-candidates-")
        self.addCleanup(directory.cleanup)
        self.storage = SessionStorage(Path(directory.name) / "sessions", b"c" * 32)
        with Session(self.engine) as db:
            session = EEGSession(
                session_id="SES-RETAINED-CLEAN",
                case_id="CASE-ABCDEF12",
                status=AnalysisStatus.COMPLETED,
                retention_policy="until-deletion",
                original_path="retained",
            )
            db.add(session)
            db.commit()
            db.refresh(session)
            db.add(
                EEGRecording(
                    record_id="REC-RETAINED-1",
                    session_db_id=session.id,
                    original_filename="",
                    status=RecordingStatus.INFERRED,
                    retained_artifact_path="retained-artifact",
                )
            )
            db.commit()
        original = self.storage.directory("SES-RETAINED-CLEAN", "original") / "upload.zip.enc"
        original.write_bytes(b"ciphertext")
        self.original = original

    def _sweep(self) -> MagicMock:
        spy = MagicMock(wraps=self.storage.cleanup_session)
        with patch.object(processing_service, "engine", self.engine), patch.object(
            processing_service, "SessionStorage", return_value=self.storage
        ), patch.object(self.storage, "cleanup_session", spy):
            processing_service.sweep_interrupted_sessions(reconcile_active=False)
        return spy

    def test_clean_retained_session_is_not_revisited(self) -> None:
        self.assertEqual(self._sweep().call_count, 0)
        self.assertEqual(self._sweep().call_count, 0)
        self.assertTrue(self.original.exists())

    def test_leftover_plaintext_on_disk_is_still_cleaned(self) -> None:
        leftover = self.storage.directory("SES-RETAINED-CLEAN", "work") / "upload.zip"
        leftover.write_bytes(b"plaintext")

        self.assertEqual(self._sweep().call_count, 1)
        self.assertFalse(leftover.exists())
        self.assertTrue(self.original.exists())
        self.assertEqual(self._sweep().call_count, 0)

    def test_files_kept_by_a_held_read_lease_are_retried(self) -> None:
        leftover = self.storage.directory("SES-RETAINED-CLEAN", "extracted") / "a.edf"
        leftover.write_bytes(b"plaintext")
        with patch.object(self.storage, "_cleanup_session"):
            # A held lease makes cleanup return without deleting anything.
            self._sweep()
        self.assertTrue(leftover.exists())

        self.assertEqual(self._sweep().call_count, 1)
        self.assertFalse(leftover.exists())

    def test_transient_database_paths_are_still_cleaned(self) -> None:
        with Session(self.engine) as db:
            record = db.exec(select(EEGRecording)).one()
            record.extracted_path = "work/a.edf"
            db.add(record)
            db.commit()

        self.assertEqual(self._sweep().call_count, 1)
        with Session(self.engine) as db:
            self.assertIsNone(db.exec(select(EEGRecording)).one().extracted_path)


class _DemoStorageCase(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = _memory_engine()
        self.addCleanup(self.engine.dispose)
        directory = tempfile.TemporaryDirectory(prefix="demo-storage-")
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.storage = SessionStorage(self.directory / "sessions", b"d" * 32)
        with Session(self.engine) as db:
            owner = User(public_id="USR-STAGE", email="stage@example.test", password_hash="synthetic-only")
            db.add(owner)
            db.commit()
            db.refresh(owner)
            self.owner_id = owner.id

    @staticmethod
    def _archive(size: int = 4096) -> UploadFile:
        return UploadFile(filename="synthetic.zip", file=io.BytesIO(b"PK\x03\x04" + b"s" * size))

    def _draft(self, db: Session) -> UploadDraft:
        return asyncio.run(
            session_service.create_upload_draft(
                db,
                self.storage,
                self._archive(),
                datetime.now(timezone.utc) + timedelta(minutes=30),
                owner_user_id=self.owner_id,
            )
        )


class DemoStagingQuotaTests(_DemoStorageCase):
    """A02: draft staging is checked against both demo quotas."""

    def test_staging_over_the_service_quota_is_refused_and_removed(self) -> None:
        with Session(self.engine) as db, patch.dict(
            os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_TOTAL": "1000"}
        ):
            with self.assertRaises(demo_quota.StorageQuotaExceeded) as caught:
                self._draft(db)

            self.assertEqual(caught.exception.scope, "service")
            self.assertEqual(db.exec(select(UploadDraft)).all(), [])
        drafts_root = self.storage.root / "_drafts"
        self.assertEqual(list(drafts_root.iterdir()) if drafts_root.exists() else [], [])

    def test_staging_over_the_account_quota_is_refused(self) -> None:
        with Session(self.engine) as db, patch.dict(
            os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT": "1000"}
        ):
            with self.assertRaises(demo_quota.StorageQuotaExceeded) as caught:
                self._draft(db)

        self.assertEqual(caught.exception.scope, "account")

    def test_staging_within_quota_succeeds(self) -> None:
        with Session(self.engine) as db, patch.dict(os.environ, {"APP_ENV": "demo"}):
            draft = self._draft(db)

        self.assertGreater(self.storage.draft_size(draft.draft_id), 0)


class DemoProcessingHeadroomTests(_DemoStorageCase):
    """A02: processing refuses work whose expansion would pass a quota."""

    def _zip(self, member_bytes: int) -> Path:
        path = self.directory / "archive.zip"
        with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_STORED) as archive:
            archive.writestr("a.edf", os.urandom(member_bytes))
        return path

    def test_declared_bytes_come_from_the_central_directory(self) -> None:
        self.assertEqual(self.storage.archive_declared_bytes(self._zip(200_000)), 200_000)

    def test_large_archive_is_refused_before_extraction(self) -> None:
        declared = self.storage.archive_declared_bytes(self._zip(2_000_000))
        with Session(self.engine) as db, patch.dict(
            os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT": "1000000"}
        ):
            with self.assertRaises(demo_quota.StorageQuotaExceeded) as caught:
                demo_quota.enforce_demo_processing_headroom(
                    db, self.storage, self.owner_id, declared_bytes=declared
                )

        self.assertEqual(caught.exception.scope, "account")
        self.assertEqual(
            processing_service._safe_error(caught.exception), demo_quota.ACCOUNT_STORAGE_FULL_MESSAGE
        )

    def test_service_headroom_counts_the_processing_peak(self) -> None:
        with Session(self.engine) as db, patch.dict(
            os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_TOTAL": "2500"}
        ):
            demo_quota.enforce_demo_processing_headroom(db, self.storage, self.owner_id, declared_bytes=800)
            with self.assertRaises(demo_quota.StorageQuotaExceeded):
                demo_quota.enforce_demo_processing_headroom(
                    db, self.storage, self.owner_id, declared_bytes=900
                )

    def test_no_headroom_check_outside_the_demo(self) -> None:
        with Session(self.engine) as db, patch.dict(
            os.environ, {"APP_ENV": "development", "DEMO_STORAGE_QUOTA_BYTES_TOTAL": "1"}
        ):
            demo_quota.enforce_demo_processing_headroom(
                db, self.storage, self.owner_id, declared_bytes=10**12
            )


class SourceReportQuotaTests(_DemoStorageCase):
    """Item 5: source reports count toward the account quota."""

    def test_owner_report_bytes_are_counted(self) -> None:
        artifact_id = "a" * 32
        with patch.object(config, "STORAGE_DIR", self.directory):
            root = self.directory / "case-source-reports"
            root.mkdir(mode=0o700)
            (root / f"{artifact_id}.enc").write_bytes(b"r" * 1234)
            with Session(self.engine) as db:
                db.add(
                    CaseSourceReport(
                        case_id="CASE-REPORT01",
                        owner_user_id=self.owner_id,
                        artifact_id=artifact_id,
                    )
                )
                db.commit()
                self.assertEqual(case_source_report_service.owner_source_report_bytes(db, self.owner_id), 1234)
                self.assertEqual(case_source_report_service.owner_source_report_bytes(db, 999), 0)
                self.assertEqual(demo_quota.owner_retained_bytes(db, self.storage, self.owner_id), 1234)

    def test_service_total_counts_everything_under_private_storage(self) -> None:
        (self.directory / "case-source-reports").mkdir()
        (self.directory / "case-source-reports" / "x.enc").write_bytes(b"r" * 500)
        self.assertEqual(demo_quota.service_retained_bytes(self.storage), 500)


class _ClientCase(unittest.TestCase):
    def setUp(self) -> None:
        env = patch.dict(os.environ, {"APP_ENV": "test", "AUTH_MODE": "local-accounts"})
        env.start()
        self.addCleanup(env.stop)
        self.user = User(id=11, public_id="USR-REVIEW", email="review@example.test")
        app.dependency_overrides[require_api_auth] = lambda: self.user
        app.dependency_overrides[require_owner_auth] = lambda: self.user
        app.dependency_overrides[get_session] = lambda: iter([None])
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)


class SourceReportQuotaRouteTests(_ClientCase):
    def test_report_upload_over_quota_returns_413_without_saving(self) -> None:
        error = demo_quota.StorageQuotaExceeded(demo_quota.ACCOUNT_STORAGE_FULL_MESSAGE, scope="account")
        with patch("backend.app.api.cases._require_owned_case"), patch(
            "backend.app.api.cases._bounded_source_report_body", new=AsyncMock(return_value=b"%PDF-1.4")
        ), patch("backend.app.api.cases.demo_storage_guard", return_value=nullcontext()), patch(
            "backend.app.api.cases.enforce_demo_storage_quota", side_effect=error
        ), patch("backend.app.api.cases.save_case_source_report") as save, patch(
            "backend.app.api.cases.lock_owner_case_mutations"
        ):
            response = self.client.put(
                "/api/cases/CASE-ABCDEF12/report",
                content=b"%PDF-1.4",
                headers={"Origin": "http://localhost:3000", "Content-Type": "application/pdf"},
            )

        self.assertEqual(response.status_code, 413, response.text)
        self.assertEqual(response.json()["detail"], demo_quota.ACCOUNT_STORAGE_FULL_MESSAGE)
        save.assert_not_called()


class DemoAccountExpiryTests(unittest.TestCase):
    """Item 4: demo accounts and their data expire after their lifetime."""

    def setUp(self) -> None:
        self.engine = _memory_engine()
        self.addCleanup(self.engine.dispose)
        directory = tempfile.TemporaryDirectory(prefix="demo-expiry-")
        self.addCleanup(directory.cleanup)
        self.storage = SessionStorage(Path(directory.name) / "sessions", b"e" * 32)
        self.video_storage = MagicMock()
        env = patch.dict(os.environ, {"APP_ENV": "demo", "DEMO_ACCOUNT_TTL_HOURS": "24"})
        env.start()
        self.addCleanup(env.stop)
        storage_dir = patch.object(config, "STORAGE_DIR", Path(directory.name))
        storage_dir.start()
        self.addCleanup(storage_dir.stop)
        self.now = datetime.now(timezone.utc)

    def _user(self, db: Session, name: str, *, age_hours: float, **fields) -> User:
        user = User(
            public_id=f"USR-{name.upper()}",
            email=f"{name}@example.test",
            password_hash="synthetic-only",
            created_at=self.now - timedelta(hours=age_hours),
            **fields,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    def _session(self, db: Session, owner: User, status: AnalysisStatus) -> str:
        session_id = f"SES-{owner.public_id[4:]}"
        db.add(
            EEGSession(
                session_id=session_id,
                owner_user_id=owner.id,
                case_id=f"CASE-{owner.id:08X}",
                status=status,
                retention_policy="until-deletion",
            )
        )
        db.commit()
        (self.storage.directory(session_id, "original") / "upload.zip.enc").write_bytes(b"c")
        return session_id

    def _expire(self, db: Session) -> int:
        return demo_account_service.expire_demo_accounts(
            db, now=self.now, eeg_storage=self.storage, video_storage=self.video_storage
        )

    def test_old_accounts_and_their_files_are_removed(self) -> None:
        with Session(self.engine) as db:
            old = self._user(db, "old", age_hours=25)
            old_id = old.id
            fresh = self._user(db, "fresh", age_hours=1)
            admin = self._user(db, "admin", age_hours=100, is_admin=True)
            old_session = self._session(db, old, AnalysisStatus.COMPLETED)
            fresh_session = self._session(db, fresh, AnalysisStatus.COMPLETED)
            db.add(AuthSession(token_hash="t" * 64, user_id=old_id, expires_at=self.now + timedelta(hours=1)))
            db.commit()

            self.assertEqual(self._expire(db), 1)

            remaining = {user.email for user in db.exec(select(User)).all()}
            self.assertEqual(remaining, {fresh.email, admin.email})
            self.assertEqual(db.exec(select(AuthSession)).all(), [])
            self.assertEqual(
                [row.session_id for row in db.exec(select(EEGSession)).all()], [fresh_session]
            )
        self.assertFalse((self.storage.root / old_session).exists())
        self.assertTrue((self.storage.root / fresh_session).exists())

    def test_account_with_running_analysis_is_retried_later(self) -> None:
        with Session(self.engine) as db:
            busy = self._user(db, "busy", age_hours=30)
            self._session(db, busy, AnalysisStatus.INFERENCE)

            self.assertEqual(self._expire(db), 0)
            self.assertEqual(len(db.exec(select(User)).all()), 1)

    def test_no_expiry_outside_the_demo(self) -> None:
        with Session(self.engine) as db, patch.dict(os.environ, {"APP_ENV": "development"}):
            self._user(db, "old", age_hours=1000)
            self.assertEqual(self._expire(db), 0)
            self.assertEqual(len(db.exec(select(User)).all()), 1)

    def test_disabled_accounts_do_not_count_toward_the_cap(self) -> None:
        with Session(self.engine) as db, patch.dict(os.environ, {"DEMO_MAX_ACCOUNTS": "1"}):
            self._user(db, "gone", age_hours=1, active=False)
            auth_service.register_user(db, "new@example.test", "correct-horse-battery")
            with self.assertRaises(auth_service.RegistrationClosed):
                auth_service.register_user(db, "newer@example.test", "correct-horse-battery")


def _request(headers: dict[str, str], path: str = "/api/auth/login", client: str = "198.51.100.7") -> Request:
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": path,
            "headers": [(key.lower().encode(), value.encode()) for key, value in headers.items()],
            "client": (client, 1234),
            "query_string": b"",
            "server": ("test", 80),
            "scheme": "http",
        }
    )


class EdgeSecretTests(unittest.TestCase):
    """SEC-02: with an edge secret, only the site's proxy may reach the API."""

    SECRET = "s" * 40

    def setUp(self) -> None:
        env = patch.dict(os.environ, {"APP_ENV": "test", "AUTH_MODE": "local-accounts", "EDGE_SHARED_SECRET": self.SECRET})
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)

    def test_direct_request_without_the_secret_is_refused(self) -> None:
        response = self.client.get("/api/auth/session")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.headers["cache-control"], "no-store, private")

    def test_wrong_secret_is_refused(self) -> None:
        response = self.client.get("/api/auth/session", headers={edge_trust.EDGE_SECRET_HEADER: "x" * 40})
        self.assertEqual(response.status_code, 403)

    def test_request_with_the_secret_reaches_the_api(self) -> None:
        with patch("backend.app.api.auth.resolve_optional_user", return_value=None):
            app.dependency_overrides[get_session] = lambda: iter([None])
            self.addCleanup(app.dependency_overrides.clear)
            response = self.client.get(
                "/api/auth/session", headers={edge_trust.EDGE_SECRET_HEADER: self.SECRET}
            )
        self.assertEqual(response.status_code, 200, response.text)

    def test_health_check_stays_open(self) -> None:
        self.assertNotEqual(self.client.get("/health").status_code, 403)

    def test_client_address_comes_from_the_edge_only_with_the_secret(self) -> None:
        forged = _request({edge_trust.CLIENT_IP_HEADER: "203.0.113.9"})
        self.assertEqual(edge_trust.client_address(forged), "198.51.100.7")
        verified = _request(
            {edge_trust.EDGE_SECRET_HEADER: self.SECRET, edge_trust.CLIENT_IP_HEADER: "203.0.113.9"}
        )
        self.assertEqual(edge_trust.client_address(verified), "203.0.113.9")
        garbage = _request({edge_trust.EDGE_SECRET_HEADER: self.SECRET, edge_trust.CLIENT_IP_HEADER: "not-an-ip"})
        self.assertEqual(edge_trust.client_address(garbage), "198.51.100.7")

    def test_unset_secret_keeps_previous_behaviour(self) -> None:
        with patch.dict(os.environ, {"EDGE_SHARED_SECRET": ""}):
            request = _request({edge_trust.CLIENT_IP_HEADER: "203.0.113.9"})
            self.assertTrue(edge_trust.edge_request_allowed(request))
            self.assertEqual(edge_trust.client_address(request), "198.51.100.7")

    def test_short_secret_is_rejected_at_startup(self) -> None:
        with patch.dict(os.environ, {"EDGE_SHARED_SECRET": "short"}):
            with self.assertRaises(RuntimeError):
                edge_trust.validate_edge_secret_configuration()


class LegacyNicoletMutationFuzzTests(unittest.TestCase):
    """SEC-08: malformed Nicolet headers fail with the parser's own error.

    A deterministic mutation fuzz over a structurally plausible seed that
    reaches the tag table, index chain and signal metadata. Any exception type
    other than ``LegacyNicoletError`` (or a parsed header) is a parser bug.
    """

    INDEX_OFFSET = 200_000
    SECTION_OFFSET = 180_000
    SIZE = 210_000

    def _seed(self) -> bytearray:
        data = bytearray(self.SIZE)
        struct.pack_into("<I", data, 24, self.INDEX_OFFSET)
        struct.pack_into("<I", data, 172, 2)
        for slot, (tag, section_id) in enumerate((("TSGUID", 1), ("SIGNALINFOGUID", 2))):
            start = 176 + slot * 84
            encoded = tag.encode("utf-16-le")
            data[start : start + len(encoded)] = encoded
            struct.pack_into("<I", data, start + 80, section_id)
        struct.pack_into("<I", data, 172208, 2)
        struct.pack_into("<Q", data, self.INDEX_OFFSET, 2)
        struct.pack_into("<QQQ", data, self.INDEX_OFFSET + 8, 1, self.SECTION_OFFSET, 1024 << 32)
        struct.pack_into("<QQQ", data, self.INDEX_OFFSET + 32, 2, self.SECTION_OFFSET + 2048, 512 << 32)
        struct.pack_into("<Q", data, self.INDEX_OFFSET + 56, 0)
        struct.pack_into("<Q", data, self.SECTION_OFFSET + 16, 800)
        return data

    def test_mutated_headers_raise_only_parser_errors(self) -> None:
        generator = random.Random(20261128)
        hot_ranges = (
            (0, 32),
            (172, 176 + 2 * 84),
            (172208, 172212),
            (self.INDEX_OFFSET, self.INDEX_OFFSET + 64),
            (self.SECTION_OFFSET, self.SECTION_OFFSET + 1024),
        )
        with tempfile.TemporaryDirectory(prefix="nicolet-fuzz-") as directory:
            path = Path(directory) / "sample.e"
            for _iteration in range(400):
                data = self._seed()
                for _mutation in range(generator.randint(1, 6)):
                    start, end = generator.choice(hot_ranges)
                    position = generator.randrange(start, end)
                    data[position] = generator.randrange(256)
                path.write_bytes(bytes(data))
                try:
                    LegacyNicoletReader(path).read_header()
                except LegacyNicoletError:
                    continue
                except Exception as exc:  # noqa: BLE001 - this is the assertion
                    self.fail(f"Nicolet parser raised {type(exc).__name__} on mutated input")


if __name__ == "__main__":
    unittest.main()
