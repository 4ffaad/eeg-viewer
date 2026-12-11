"""Serialized quota checks for the public synthetic-data demo.

The public demo (``APP_ENV=demo``) caps the number of accounts and the encrypted
EEG bytes each account and the whole service may retain. Every cap is a
check-then-write sequence, so the check and the write must run under one lock:

* PostgreSQL: a transaction-scoped advisory lock (``pg_advisory_xact_lock``),
  released by the caller's commit or rollback, which also serializes separate
  worker processes.
* Every backend: a process-level lock, which serializes threads in the single
  native SQLite process, where ``SELECT ... FOR UPDATE`` is a no-op.

Callers must commit or roll back before leaving :func:`quota_lock`.
"""

from __future__ import annotations

import hashlib
import os
import threading
from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import text
from sqlmodel import Session

from backend.app.database.repository import list_sessions, list_upload_drafts_for_owner
from backend.app.services.case_source_report_service import owner_source_report_bytes
from backend.app.services.object_storage import ObjectStorageError, get_object_storage
from backend.app.services.storage_service import SessionStorage, StorageError


DEFAULT_DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT = 512 * 1024**2
DEFAULT_DEMO_STORAGE_QUOTA_BYTES_TOTAL = 4 * 1024**3
# Processing keeps an encrypted copy of every extracted source recording and,
# while it runs, holds roughly three plaintext/ciphertext copies at once
# (extracted file, work copy, de-identified copy).
PROCESSING_RETAINED_FACTOR = 1
PROCESSING_PEAK_FACTOR = 3
ACCOUNT_STORAGE_FULL_MESSAGE = (
    "This demo account has reached its storage limit. Delete a case to upload another recording."
)
SERVICE_STORAGE_FULL_MESSAGE = "The public demo is out of storage. Try again later."

_PROCESS_LOCKS: dict[str, threading.Lock] = {}
_PROCESS_LOCKS_GUARD = threading.Lock()


class StorageQuotaExceeded(StorageError):
    """Raised when a demo upload would exceed an account or service quota."""

    def __init__(self, message: str, *, scope: str) -> None:
        super().__init__(message)
        self.scope = scope


def _is_demo() -> bool:
    return os.getenv("APP_ENV", "development").strip().lower() == "demo"


def _positive_env_int(name: str, default: int) -> int:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    if not raw.isdigit() or int(raw) <= 0:
        raise RuntimeError(f"{name} must be a positive integer.")
    return int(raw)


def demo_storage_limits() -> tuple[int, int] | None:
    """Return ``(per_account_bytes, total_bytes)`` in the demo, else ``None``."""

    if not _is_demo():
        return None
    return (
        _positive_env_int(
            "DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT", DEFAULT_DEMO_STORAGE_QUOTA_BYTES_PER_ACCOUNT
        ),
        _positive_env_int("DEMO_STORAGE_QUOTA_BYTES_TOTAL", DEFAULT_DEMO_STORAGE_QUOTA_BYTES_TOTAL),
    )


def _process_lock(name: str) -> threading.Lock:
    with _PROCESS_LOCKS_GUARD:
        return _PROCESS_LOCKS.setdefault(name, threading.Lock())


def _advisory_key(name: str) -> int:
    digest = hashlib.sha256(f"mds01:{name}".encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big", signed=True)


@contextmanager
def quota_lock(db: Session, name: str) -> Iterator[None]:
    """Serialize one named check-then-write sequence across threads and workers."""

    lock = _process_lock(name)
    with lock:
        bind = db.get_bind()
        if bind is not None and bind.dialect.name == "postgresql":
            db.exec(text("SELECT pg_advisory_xact_lock(:key)").bindparams(key=_advisory_key(name)))  # type: ignore[call-overload]
        yield


def owner_retained_bytes(db: Session, storage: SessionStorage, owner_user_id: int | None) -> int:
    """Return one owner's encrypted session, staged-draft and report bytes on disk."""

    retained = sum(storage.session_bytes(session.session_id) for session in list_sessions(db, owner_user_id))
    staged = sum(storage.draft_size(draft.draft_id) for draft in list_upload_drafts_for_owner(db, owner_user_id))
    return retained + staged + owner_source_report_bytes(db, owner_user_id)


def service_retained_bytes(storage: SessionStorage) -> int:
    """Return every byte below the private storage directory.

    ``storage.root`` is the ``sessions`` directory; its parent also holds the
    source-report and video stores, so the service ceiling counts all of them.
    """

    try:
        object_storage = get_object_storage()
        if object_storage is not None:
            # The object store is authoritative for ciphertext. Local session
            # files are caches, so count only transient work beside remote data.
            return object_storage.total_size() + storage.local_transient_bytes()
    except ObjectStorageError as exc:
        raise StorageError("Private object-storage quota is unavailable.") from exc
    return SessionStorage._tree_bytes(storage.root.parent)


@contextmanager
def demo_storage_guard(db: Session) -> Iterator[None]:
    """Hold the demo storage lock from the quota check through the commit.

    Outside the demo this does nothing. Inside it, a failure rolls back so the
    PostgreSQL advisory lock is released with the transaction.
    """

    if demo_storage_limits() is None:
        yield
        return
    with quota_lock(db, "demo-storage-quota"):
        try:
            yield
        except BaseException:
            db.rollback()
            raise


def enforce_demo_storage_quota(
    db: Session,
    storage: SessionStorage,
    owner_user_id: int | None,
    *,
    incoming_bytes: int = 0,
    already_written: bool = True,
) -> None:
    """Reject an upload that would push the demo over a storage quota.

    ``incoming_bytes`` counts data not yet linked to a database row: a direct
    upload's new session directory (``already_written=True``, so the service
    total already includes it) or a report about to be written
    (``already_written=False``). Call this inside :func:`demo_storage_guard`
    and commit before leaving it.
    """

    _enforce(
        db,
        storage,
        owner_user_id,
        account_growth=incoming_bytes,
        service_growth=incoming_bytes,
        written=already_written,
    )


def enforce_demo_processing_headroom(
    db: Session,
    storage: SessionStorage,
    owner_user_id: int | None,
    *,
    declared_bytes: int,
) -> None:
    """Reject processing whose expected storage growth would pass a quota.

    ``declared_bytes`` is the archive's uncompressed member total. The original
    upload is already retained; this only refuses the extra work.
    """

    _enforce(
        db,
        storage,
        owner_user_id,
        account_growth=declared_bytes * PROCESSING_RETAINED_FACTOR,
        service_growth=declared_bytes * PROCESSING_PEAK_FACTOR,
        written=False,
    )


def _enforce(
    db: Session,
    storage: SessionStorage,
    owner_user_id: int | None,
    *,
    account_growth: int,
    service_growth: int,
    written: bool,
) -> None:
    limits = demo_storage_limits()
    if limits is None:
        return
    per_account, total = limits
    if owner_retained_bytes(db, storage, owner_user_id) + account_growth > per_account:
        raise StorageQuotaExceeded(ACCOUNT_STORAGE_FULL_MESSAGE, scope="account")
    # Bytes already written for this request are on disk and counted once.
    service_used = service_retained_bytes(storage) + (0 if written else service_growth)
    if service_used > total:
        raise StorageQuotaExceeded(SERVICE_STORAGE_FULL_MESSAGE, scope="service")
