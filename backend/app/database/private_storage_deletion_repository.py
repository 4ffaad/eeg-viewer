"""Database access for retryable private-object deletion records."""

from __future__ import annotations

from sqlmodel import Session, select

from backend.app.database.models.eeg import EEGSession, UploadDraft
from backend.app.database.models.private_storage_deletion import PrivateStorageDeletion
from backend.app.database.models.video import VideoPrivacyJob
from backend.app.database.models.video_detection import VideoDetectionJob


def enqueue(db: Session, target: str, *, delete_prefix: bool) -> None:
    """Add one cleanup request to the caller's current SQL transaction."""

    existing = db.get(PrivateStorageDeletion, target)
    if existing is None:
        db.add(PrivateStorageDeletion(target=target, delete_prefix=delete_prefix))


def list_pending(db: Session, *, limit: int) -> list[PrivateStorageDeletion]:
    """Return the oldest committed cleanup requests for one drain pass."""

    return list(
        db.exec(
            select(PrivateStorageDeletion)
            .order_by(PrivateStorageDeletion.created_at)
            .limit(limit)
        ).all()
    )


def delete_pending(db: Session, row: PrivateStorageDeletion) -> None:
    """Remove a successfully processed cleanup request from the transaction."""

    db.delete(row)


def list_active_storage_ids(db: Session) -> set[str]:
    """Return opaque session/job/draft IDs that still own storage objects."""

    return {
        str(value)
        for model, field_name in (
            (EEGSession, "session_id"),
            (VideoDetectionJob, "job_id"),
            (VideoPrivacyJob, "job_id"),
            (UploadDraft, "draft_id"),
        )
        for value in db.exec(select(getattr(model, field_name))).all()
    }
