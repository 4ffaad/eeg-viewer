"""Regression tests for fixes from docs/security/audit-2026-11.md."""

from __future__ import annotations

import asyncio
import io
import os
import tempfile
import threading
import time
import unittest
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import UploadFile

from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from backend.app.core.config import validate_public_demo_profile
from backend.app.core.security import require_api_auth, require_owner_auth
from backend.app.database.db import get_session
from backend.app.database.models.auth import User
from backend.app.main import app
from backend.app.services import auth_service
from backend.app.database.models.eeg import EEGSession, UploadDraft
from backend.app.services import demo_quota, session_service
from backend.app.services.auth_rate_limiter import AuthRateLimiter
from backend.app.services.storage_service import SessionStorage


ORIGIN = {"Origin": "http://localhost:3000"}


class _OverrideMixin(unittest.TestCase):
    def setUp(self) -> None:
        env = patch.dict(os.environ, {"APP_ENV": "test", "AUTH_MODE": "local-accounts"})
        env.start()
        self.addCleanup(env.stop)
        self.user = User(id=7, public_id="USR-AUDIT", email="audit@example.test")
        app.dependency_overrides[require_api_auth] = lambda: self.user
        app.dependency_overrides[require_owner_auth] = lambda: self.user
        app.dependency_overrides[get_session] = lambda: iter([None])
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)


class VideoPreflightGateTests(_OverrideMixin):
    """SEC-01: preflight must not decode video when detection is disabled."""

    def test_preflight_is_refused_before_reading_video_when_detection_disabled(self) -> None:
        with patch.dict(os.environ, {"VIDEO_DETECTION_ENABLED": "false"}), patch(
            "backend.app.api.video_detection.service.preflight_video_upload",
            new=AsyncMock(return_value={"accepted": True}),
        ) as preflight, patch(
            "backend.app.api.video_detection.request_video_upload"
        ) as read_upload:
            response = self.client.post(
                "/api/video-detection/preflight",
                content=b"not-a-video",
                headers={**ORIGIN, "Content-Type": "application/octet-stream", "X-Video-Format": "mp4"},
            )

        self.assertEqual(response.status_code, 503)
        read_upload.assert_not_called()
        preflight.assert_not_awaited()

    def test_preflight_still_runs_when_detection_enabled(self) -> None:
        with patch.dict(os.environ, {"VIDEO_DETECTION_ENABLED": "true"}), patch(
            "backend.app.api.video_detection.service.preflight_video_upload",
            new=AsyncMock(return_value={"accepted": True}),
        ) as preflight:
            response = self.client.post(
                "/api/video-detection/preflight",
                content=b"x",
                headers={**ORIGIN, "Content-Type": "application/octet-stream", "X-Video-Format": "mp4"},
            )

        self.assertEqual(response.status_code, 200, response.text)
        preflight.assert_awaited_once()


class SignalErrorDisclosureTests(_OverrideMixin):
    """SEC-03: waveform errors must not reflect private storage paths."""

    def test_missing_file_error_does_not_leak_storage_path(self) -> None:
        secret_path = "/app/backend/storage/sessions/SES-SECRET/work/REC-1.preview.edf"
        record = SimpleNamespace(id=1, session_db_id=1, record_id="REC-1")
        with patch("backend.app.api.recordings._get_record", return_value=record), patch(
            "backend.app.api.recordings._audit_record_access"
        ), patch(
            "backend.app.api.recordings.get_session_by_database_id",
            return_value=SimpleNamespace(session_id="SES-SECRET"),
        ), patch(
            "backend.app.api.recordings.build_signal_preview",
            side_effect=FileNotFoundError(2, "No such file or directory", secret_path),
        ):
            response = self.client.get("/api/recordings/REC-1/signal")

        self.assertEqual(response.status_code, 404)
        self.assertNotIn("/app/backend", response.text)
        self.assertNotIn("SES-SECRET", response.text)
        self.assertNotIn("Errno", response.text)


class LoginTimingTests(unittest.TestCase):
    """SEC-04: unknown accounts must pay the same scrypt cost as known ones."""

    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        SQLModel.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)

    def test_unknown_email_runs_password_verification(self) -> None:
        with Session(self.engine) as db, patch.object(
            auth_service, "verify_password", wraps=auth_service.verify_password
        ) as verify:
            with self.assertRaises(auth_service.InvalidCredentials):
                auth_service.authenticate_local_user(db, "nobody@example.test", "wrong-password")

        verify.assert_called_once()
        self.assertTrue(verify.call_args.args[1].startswith("scrypt$"))

    def test_known_account_still_authenticates(self) -> None:
        with Session(self.engine) as db:
            auth_service.register_user(db, "known@example.test", "correct-horse-battery")
            user, token = auth_service.authenticate_local_user(
                db, "known@example.test", "correct-horse-battery"
            )
            self.assertEqual(user.email, "known@example.test")
            self.assertTrue(token)
            with self.assertRaises(auth_service.InvalidCredentials):
                auth_service.authenticate_local_user(db, "known@example.test", "wrong-password!")


class GlobalAuthLimitTests(unittest.TestCase):
    """SEC-02: limits that a forged X-Forwarded-For cannot rotate around."""

    def setUp(self) -> None:
        env = patch.dict(os.environ, {"APP_ENV": "development"})
        env.start()
        self.addCleanup(env.stop)

    def test_registrations_from_rotating_addresses_hit_the_global_cap(self) -> None:
        limiter = AuthRateLimiter(max_registrations=100, max_global_registrations=2)

        self.assertTrue(limiter.allow("register", "198.51.100.1", "a@example.test"))
        self.assertTrue(limiter.allow("register", "198.51.100.2", "b@example.test"))
        self.assertFalse(limiter.allow("register", "198.51.100.3", "c@example.test"))
        # Logins have their own global budget.
        self.assertTrue(limiter.allow("login", "198.51.100.4", "d@example.test"))

    def test_login_spraying_from_rotating_addresses_hits_the_global_cap(self) -> None:
        limiter = AuthRateLimiter(max_attempts=100, max_global_attempts=3)

        for index in range(3):
            self.assertTrue(limiter.allow("login", f"203.0.113.{index}", f"u{index}@example.test"))
        self.assertFalse(limiter.allow("login", "203.0.113.99", "u99@example.test"))

    def test_bucket_trimming_cannot_evict_the_global_budget(self) -> None:
        limiter = AuthRateLimiter(max_attempts=100, max_buckets=4, max_global_attempts=5)

        allowed = sum(
            limiter.allow("login", f"192.0.2.{index}", f"spray-{index}@example.test")
            for index in range(50)
        )

        self.assertEqual(allowed, 5)

    def test_global_window_expires(self) -> None:
        limiter = AuthRateLimiter(max_registrations=100, max_global_registrations=1)
        now = [100.0]
        limiter._clock = lambda: now[0]

        self.assertTrue(limiter.allow("register", "192.0.2.1", "a@example.test"))
        self.assertFalse(limiter.allow("register", "192.0.2.2", "b@example.test"))
        now[0] = 161.0
        self.assertTrue(limiter.allow("register", "192.0.2.3", "c@example.test"))

    def test_global_limits_are_read_from_the_environment(self) -> None:
        with patch.dict(os.environ, {"AUTH_GLOBAL_REGISTER_LIMIT_PER_MINUTE": "7"}):
            self.assertEqual(AuthRateLimiter().max_global_registrations, 7)
        with patch.dict(os.environ, {"AUTH_GLOBAL_LOGIN_LIMIT_PER_MINUTE": "0"}):
            with self.assertRaises(ValueError):
                AuthRateLimiter()


class DemoAccountCapTests(unittest.TestCase):
    """SEC-05: the open demo stops creating accounts at a fixed total."""

    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        SQLModel.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)

    def test_demo_refuses_registration_at_the_cap(self) -> None:
        with patch.dict(os.environ, {"APP_ENV": "demo", "DEMO_MAX_ACCOUNTS": "2"}), Session(
            self.engine
        ) as db:
            auth_service.register_user(db, "one@example.test", "correct-horse-1")
            auth_service.register_user(db, "two@example.test", "correct-horse-2")
            with self.assertRaises(auth_service.RegistrationClosed):
                auth_service.register_user(db, "three@example.test", "correct-horse-3")

    def test_cap_does_not_apply_outside_the_demo(self) -> None:
        with patch.dict(os.environ, {"APP_ENV": "development", "DEMO_MAX_ACCOUNTS": "1"}), Session(
            self.engine
        ) as db:
            auth_service.register_user(db, "one@example.test", "correct-horse-1")
            auth_service.register_user(db, "two@example.test", "correct-horse-2")

    def test_demo_uses_a_default_cap(self) -> None:
        with patch.dict(os.environ, {"APP_ENV": "demo"}):
            os.environ.pop("DEMO_MAX_ACCOUNTS", None)
            self.assertEqual(auth_service.demo_account_cap(), auth_service.DEFAULT_DEMO_MAX_ACCOUNTS)

    def test_demo_startup_rejects_an_invalid_cap(self) -> None:
        with patch.dict(
            os.environ,
            {"APP_ENV": "demo", "MODEL_RUNTIME": "stub", "DEMO_MAX_ACCOUNTS": "lots"},
        ):
            with self.assertRaises(RuntimeError):
                validate_public_demo_profile()


class RegistrationClosedRouteTests(_OverrideMixin):
    def test_register_returns_503_when_the_demo_is_full(self) -> None:
        with patch(
            "backend.app.api.auth.register_user",
            side_effect=auth_service.RegistrationClosed("The public demo is not accepting new accounts right now."),
        ):
            response = self.client.post(
                "/api/auth/register",
                json={"email": "new@example.test", "password": "correct-horse-battery"},
                headers=ORIGIN,
            )

        self.assertEqual(response.status_code, 503, response.text)
        self.assertNotIn("new@example.test", response.text)


class DemoAccountCapConcurrencyTests(unittest.TestCase):
    """SEC-05 follow-up: two concurrent sign-ups cannot both pass the cap."""

    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory(prefix="demo-cap-race-")
        self.addCleanup(directory.cleanup)
        self.engine = create_engine(
            f"sqlite:///{Path(directory.name) / 'cap.sqlite'}",
            connect_args={"check_same_thread": False, "timeout": 30},
        )
        SQLModel.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)

    def _race(self) -> tuple[int, list[BaseException]]:
        """Run two sign-ups whose count steps overlap without serialization."""

        original_count = auth_service._count_users
        both_counting = threading.Barrier(2, timeout=1.0)

        def slow_count(db: Session) -> int:
            value = original_count(db)
            try:
                # Without the lock both threads reach here before either inserts.
                both_counting.wait()
            except threading.BrokenBarrierError:
                pass
            time.sleep(0.05)
            return value

        errors: list[BaseException] = []

        def sign_up(index: int) -> None:
            try:
                with Session(self.engine) as db:
                    auth_service.register_user(db, f"racer{index}@example.test", "correct-horse-battery")
            except BaseException as exc:  # noqa: BLE001 - collected for assertions
                errors.append(exc)

        with patch.dict(os.environ, {"APP_ENV": "demo", "DEMO_MAX_ACCOUNTS": "1"}), patch.object(
            auth_service, "_count_users", side_effect=slow_count
        ):
            threads = [threading.Thread(target=sign_up, args=(index,)) for index in range(2)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)
        with Session(self.engine) as db:
            return auth_service._count_users(db), errors

    def test_concurrent_sign_ups_respect_the_cap(self) -> None:
        users, errors = self._race()

        self.assertEqual(users, 1)
        self.assertEqual(len(errors), 1)
        self.assertIsInstance(errors[0], auth_service.RegistrationClosed)

    def test_race_is_reproducible_without_the_lock(self) -> None:
        """Guards the test above: removing the lock lets both sign-ups through."""

        with patch.object(demo_quota, "quota_lock", lambda db, name: nullcontext()):
            users, errors = self._race()

        self.assertEqual(users, 2, errors)

    def test_postgresql_takes_a_transaction_advisory_lock(self) -> None:
        db = MagicMock()
        db.get_bind.return_value.dialect.name = "postgresql"

        with demo_quota.quota_lock(db, "demo-account-cap"):
            pass

        statement = db.exec.call_args.args[0]
        self.assertIn("pg_advisory_xact_lock", str(statement))


class DemoStorageQuotaTests(unittest.TestCase):
    """SEC-05 follow-up: demo accounts and the service have retained-byte quotas."""

    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        SQLModel.metadata.create_all(self.engine)
        self.addCleanup(self.engine.dispose)
        directory = tempfile.TemporaryDirectory(prefix="demo-storage-quota-")
        self.addCleanup(directory.cleanup)
        self.storage = SessionStorage(Path(directory.name) / "sessions", b"q" * 32)
        with Session(self.engine) as db:
            owner = User(public_id="USR-QUOTA", email="quota@example.test", password_hash="synthetic-only")
            db.add(owner)
            db.commit()
            db.refresh(owner)
            self.owner_id = owner.id

    @staticmethod
    def _archive(size: int = 4096) -> UploadFile:
        return UploadFile(filename="synthetic.zip", file=io.BytesIO(b"PK\x03\x04" + b"s" * size))

    def _upload(self, db: Session) -> EEGSession:
        return asyncio.run(session_service.create_session(db, self.storage, self._archive(), owner_user_id=self.owner_id))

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

    def _session_count(self, db: Session) -> int:
        return len(db.exec(select(EEGSession)).all())

    def test_direct_upload_over_account_quota_is_refused_and_removed(self) -> None:
        with Session(self.engine) as db:
            with patch.dict(os.environ, {"APP_ENV": "demo"}):
                self._upload(db)
                used = demo_quota.owner_retained_bytes(db, self.storage, self.owner_id)
            sessions_before = sorted(path.name for path in self.storage.root.iterdir())
            with patch.dict(
                os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT": str(used + 100)}
            ):
                with self.assertRaises(demo_quota.StorageQuotaExceeded) as caught:
                    self._upload(db)

            self.assertEqual(caught.exception.scope, "account")
            self.assertEqual(self._session_count(db), 1)
            self.assertEqual(sorted(path.name for path in self.storage.root.iterdir()), sessions_before)

    def test_finalize_over_account_quota_is_refused_and_keeps_the_draft(self) -> None:
        with Session(self.engine) as db:
            with patch.dict(os.environ, {"APP_ENV": "demo"}):
                self._upload(db)
                retained = demo_quota.owner_retained_bytes(db, self.storage, self.owner_id)
                draft = self._draft(db)
            with patch.dict(
                os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT": str(retained + 100)}
            ):
                with self.assertRaises(demo_quota.StorageQuotaExceeded):
                    session_service.finalize_upload_draft(
                        db, self.storage, draft.draft_id, owner_user_id=self.owner_id
                    )

            self.assertEqual(self._session_count(db), 1)
            self.assertGreater(self.storage.draft_size(draft.draft_id), 0)

    def test_finalize_within_quota_still_succeeds(self) -> None:
        with Session(self.engine) as db, patch.dict(os.environ, {"APP_ENV": "demo"}):
            draft = self._draft(db)
            result = session_service.finalize_upload_draft(
                db, self.storage, draft.draft_id, owner_user_id=self.owner_id
            )

            self.assertTrue(result.created)
            self.assertEqual(self._session_count(db), 1)

    def test_service_total_quota_applies_across_accounts(self) -> None:
        with Session(self.engine) as db:
            with patch.dict(os.environ, {"APP_ENV": "demo"}):
                self._upload(db)
            total = self.storage.total_bytes()
            with patch.dict(
                os.environ, {"APP_ENV": "demo", "DEMO_STORAGE_QUOTA_BYTES_TOTAL": str(total + 100)}
            ):
                with self.assertRaises(demo_quota.StorageQuotaExceeded) as caught:
                    self._upload(db)

            self.assertEqual(caught.exception.scope, "service")
            self.assertEqual(self._session_count(db), 1)

    def test_no_quota_outside_the_demo(self) -> None:
        with Session(self.engine) as db, patch.dict(
            os.environ,
            {
                "APP_ENV": "development",
                "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT": "1",
                "DEMO_STORAGE_QUOTA_BYTES_TOTAL": "1",
            },
        ):
            self._upload(db)
            self._upload(db)

            self.assertEqual(self._session_count(db), 2)

    def test_demo_startup_rejects_an_invalid_quota(self) -> None:
        with patch.dict(
            os.environ,
            {"APP_ENV": "demo", "MODEL_RUNTIME": "stub", "DEMO_STORAGE_QUOTA_BYTES_TOTAL": "-5"},
        ):
            with self.assertRaises(RuntimeError):
                validate_public_demo_profile()


class StorageQuotaRouteTests(_OverrideMixin):
    def test_direct_upload_returns_413_with_the_quota_message(self) -> None:
        error = demo_quota.StorageQuotaExceeded(demo_quota.ACCOUNT_STORAGE_FULL_MESSAGE, scope="account")
        with patch("backend.app.services.submission_service.create_session", new=AsyncMock(side_effect=error)), patch(
            "backend.app.services.submission_service.processing_capacity.reserve", return_value=True
        ), patch(
            "backend.app.services.submission_service.processing_capacity.release"
        ) as release:
            response = self.client.post(
                "/api/sessions/upload",
                content=b"PK\x03\x04synthetic",
                headers={**ORIGIN, "Content-Type": "application/octet-stream"},
            )

        self.assertEqual(response.status_code, 413, response.text)
        self.assertEqual(response.json()["detail"], demo_quota.ACCOUNT_STORAGE_FULL_MESSAGE)
        release.assert_called_once_with()


if __name__ == "__main__":
    unittest.main()
