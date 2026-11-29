"""Opt-in PostgreSQL race test for the demo account cap.

Two separate processes register at the same moment with ``DEMO_MAX_ACCOUNTS=1``.
Separate processes do not share the in-process lock, so only the
transaction-scoped ``pg_advisory_xact_lock`` can keep the second sign-up out.
Run with ``MDS01_RUN_DISPOSABLE_POSTGRES_TESTS=1`` and a running Docker daemon.
"""

from __future__ import annotations

import multiprocessing
import os
import unittest

from sqlmodel import Session, select

from backend.app.database.models.auth import User
# Imported as a module so unittest does not collect and rerun its tests here.
from backend.tests import test_upload_draft_postgres_concurrency as draft_races


def _register_worker(database_url: str, email: str, start, result_queue) -> None:
    import time
    from unittest.mock import patch

    from sqlmodel import Session, create_engine

    from backend.app.services import auth_service

    os.environ["APP_ENV"] = "demo"
    os.environ["DEMO_MAX_ACCOUNTS"] = "1"
    original_count = auth_service._count_users

    def slow_count(db):
        value = original_count(db)
        # Without the advisory lock both processes count zero before either inserts.
        time.sleep(0.5)
        return value

    engine = create_engine(database_url, pool_pre_ping=True)
    try:
        with patch.object(auth_service, "_count_users", side_effect=slow_count):
            if not start.wait(30):
                result_queue.put("timeout")
                return
            with Session(engine) as db:
                try:
                    auth_service.register_user(db, email, "correct-horse-battery")
                    result_queue.put("created")
                except auth_service.RegistrationClosed:
                    result_queue.put("closed")
    except Exception as exc:  # noqa: BLE001 - reported to the coordinator
        result_queue.put(f"error:{type(exc).__name__}")
    finally:
        engine.dispose()


@unittest.skipUnless(
    os.environ.get("MDS01_RUN_DISPOSABLE_POSTGRES_TESTS") == "1",
    "set MDS01_RUN_DISPOSABLE_POSTGRES_TESTS=1 to run disposable PostgreSQL races",
)
class DemoAccountCapPostgresTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        draft_races.UploadDraftPostgresConcurrencyTests.setUpClass.__func__(cls)  # type: ignore[attr-defined]

    @classmethod
    def tearDownClass(cls) -> None:
        draft_races.UploadDraftPostgresConcurrencyTests.tearDownClass.__func__(cls)  # type: ignore[attr-defined]

    def test_concurrent_sign_ups_from_two_processes_respect_the_cap(self) -> None:
        context = multiprocessing.get_context("spawn")
        start = context.Event()
        results = context.Queue()
        workers = [
            context.Process(
                target=_register_worker,
                args=(self.database_url, f"pg-racer-{index}@example.test", start, results),
            )
            for index in range(2)
        ]
        for worker in workers:
            worker.start()
        start.set()
        outcomes = sorted(results.get(timeout=60) for _ in workers)
        for worker in workers:
            worker.join(timeout=30)

        self.assertEqual(outcomes, ["closed", "created"])
        with Session(self.engine) as db:
            emails = [user.email for user in db.exec(select(User)).all()]
        self.assertEqual(len([email for email in emails if email.startswith("pg-racer-")]), 1)


if __name__ == "__main__":
    unittest.main()
