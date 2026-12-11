"""Transactional outbox for deleting private S3 objects after row deletion."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlmodel import Session

from backend.app.database import private_storage_deletion_repository as repository
from backend.app.services.object_storage import ObjectStorageError, S3ObjectStorage

LOGGER = logging.getLogger(__name__)
_BATCH_SIZE = 100
_ORPHAN_GRACE_SECONDS = 60 * 60


def enqueue_private_prefix_deletion(
    db: Session,
    storage: S3ObjectStorage,
    object_prefix: str,
) -> None:
    """Record a validated prefix for cleanup in the caller's SQL transaction."""

    storage.validate_prefix(object_prefix)
    repository.enqueue(db, object_prefix, delete_prefix=True)


def enqueue_private_object_deletion(
    db: Session,
    storage: S3ObjectStorage,
    object_key: str,
) -> None:
    """Record one exact object for cleanup in the caller's SQL transaction."""

    storage.validate_key(object_key)
    repository.enqueue(db, object_key, delete_prefix=False)


def drain_private_prefix_deletions(db: Session) -> int:
    """Delete committed prefixes and keep failed work for the next retry."""

    from backend.app.services.object_storage import get_object_storage

    try:
        storage = get_object_storage()
    except ObjectStorageError:
        LOGGER.exception("Private object cleanup is unavailable.")
        return 0
    if storage is None:
        return 0

    rows = repository.list_pending(db, limit=_BATCH_SIZE)
    deleted = 0
    for row in rows:
        try:
            if row.delete_prefix:
                storage.delete_prefix(row.target)
            else:
                storage.delete(row.target)
        except ObjectStorageError:
            LOGGER.warning("Private object cleanup will be retried.")
            continue
        repository.delete_pending(db, row)
        deleted += 1
    if deleted:
        try:
            db.commit()
        except Exception:
            db.rollback()
            # Remote deletion is idempotent, so a retained outbox row is safe
            # to retry after an ambiguous SQL commit.
            LOGGER.exception("Private object cleanup state could not be committed.")
            return 0
    return deleted


def enqueue_orphaned_session_objects(
    db: Session,
    *,
    older_than_seconds: int = _ORPHAN_GRACE_SECONDS,
) -> int:
    """Queue old session objects with no matching session, job, or draft row."""

    from backend.app.services.object_storage import get_object_storage

    if older_than_seconds < 0:
        raise ValueError("Orphan age must be non-negative.")
    try:
        storage = get_object_storage()
    except ObjectStorageError:
        LOGGER.exception("Private object listing is unavailable.")
        return 0
    if storage is None:
        return 0

    active_ids = repository.list_active_storage_ids(db)
    newest_by_prefix: dict[str, datetime] = {}
    try:
        for item in storage.list_objects(storage.key("session-files")):
            parts = item.key.split("/")
            if len(parts) == 5 and parts[1:3] == ["session-files", "drafts"]:
                owner_id = parts[3]
                object_prefix = storage.key("session-files", "drafts", owner_id)
                if not owner_id.startswith("UPL-"):
                    continue
            elif len(parts) >= 5 and parts[1] == "session-files":
                owner_id = parts[2]
                object_prefix = storage.key("session-files", owner_id)
                if not owner_id.startswith(("SES-", "VID-")):
                    continue
            else:
                continue
            current = newest_by_prefix.get(object_prefix)
            if current is None or item.last_modified > current:
                newest_by_prefix[object_prefix] = item.last_modified
    except ObjectStorageError:
        LOGGER.exception("Private object listing is unavailable.")
        return 0

    cutoff = datetime.now(timezone.utc) - timedelta(seconds=older_than_seconds)
    queued = 0
    for object_prefix, newest in newest_by_prefix.items():
        owner_id = object_prefix.rsplit("/", 1)[-1]
        if owner_id in active_ids or newest > cutoff:
            continue
        enqueue_private_prefix_deletion(db, storage, object_prefix)
        queued += 1
    if queued:
        db.commit()
    return queued
