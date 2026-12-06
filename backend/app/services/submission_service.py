"""EEG admission and exactly-once background handoff for both upload paths."""

from fastapi import BackgroundTasks, UploadFile
from sqlmodel import Session

from backend.app.database.models.eeg import EEGSession
from backend.app.database.repository import get_session_by_upload_draft_id
from backend.app.services.processing_capacity import processing_capacity
from backend.app.services.session_service import (
    cleanup_expired_drafts,
    create_session,
    finalize_upload_draft,
)
from backend.app.services.storage_service import SessionStorage


async def submit_archive(
    db: Session, archive: UploadFile, privacy_profile: str, background_tasks: BackgroundTasks,
    *, owner_user_id: int | None = None, case_id: str | None = None,
) -> EEGSession:
    """Accept an archive and hand its reservation to the background processor."""
    create_kwargs = {}
    if owner_user_id is not None:
        create_kwargs["owner_user_id"] = owner_user_id
    if case_id:
        create_kwargs["case_id"] = case_id
    closed = False
    try:
        with processing_capacity.submission(background_tasks) as handoff:
            try:
                session = await create_session(
                    db, SessionStorage(), archive, privacy_profile,
                    **create_kwargs,
                )
            finally:
                closed = True
                await archive.close()
            handoff(session.session_id)
            return session
    finally:
        # Admission can reject before the inner close is reached.
        if not closed:
            await archive.close()


def submit_draft(
    db: Session, draft_id: str, privacy_profile: str, background_tasks: BackgroundTasks,
    *, owner_user_id: int | None = None, case_id: str | None = None,
) -> EEGSession:
    """Replay existing finalizations without reserving or enqueueing twice."""
    existing = get_session_by_upload_draft_id(db, draft_id, owner_user_id)
    if existing is not None:
        return existing
    with processing_capacity.submission(background_tasks) as handoff:
        storage = SessionStorage()
        cleanup_expired_drafts(db, storage)
        finalization = finalize_upload_draft(
            db, storage, draft_id, privacy_profile,
            owner_user_id=owner_user_id, case_id=case_id,
        )
        if finalization.created:
            handoff(finalization.session.session_id)
        return finalization.session
