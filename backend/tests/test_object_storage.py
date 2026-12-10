"""Provider-independent tests for private object storage and reports."""

from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import io
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from sqlalchemy.exc import OperationalError
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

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

    def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str) -> None:
        self.objects[Key] = (Body, datetime.now(timezone.utc))

    def get_object(self, *, Bucket: str, Key: str) -> dict:
        if Key not in self.objects:
            raise FakeS3Error("NoSuchKey")
        return {"Body": io.BytesIO(self.objects[Key][0])}

    def head_object(self, *, Bucket: str, Key: str) -> dict:
        if Key not in self.objects:
            raise FakeS3Error("404")
        return {"ContentLength": len(self.objects[Key][0])}

    def delete_object(self, *, Bucket: str, Key: str) -> None:
        self.objects.pop(Key, None)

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

    def key(self, *parts: str) -> str:
        return "/".join((self.prefix, *parts))

    def put_bytes(self, key: str, value: bytes, *, replace: bool) -> None:
        if not replace and key in self.objects:
            raise ObjectStorageError("exists")
        self.objects[key] = (value, datetime.now(timezone.utc))
        if self.fail_put_after_write:
            self.fail_put_after_write = False
            raise ObjectStorageError("write response was lost")

    def get_bytes(self, key: str, *, max_bytes: int) -> bytes:
        value = self.objects[key][0]
        if len(value) > max_bytes:
            raise ObjectStorageError("too large")
        return value

    def head_size(self, key: str) -> int | None:
        value = self.objects.get(key)
        return len(value[0]) if value is not None else None

    def delete(self, key: str) -> None:
        if self.fail_deletes:
            self.fail_deletes -= 1
            raise ObjectStorageError("temporary delete failure")
        self.objects.pop(key, None)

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
