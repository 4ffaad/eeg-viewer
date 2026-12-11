"""Encrypted temporary upload-draft endpoints."""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Request, status
from sqlmodel import Session

from backend.app.core.config import UPLOAD_DRAFT_TTL_SECONDS
from backend.app.core.security import require_owner_auth
from backend.app.core.stream_upload import UnsupportedRawUpload, request_stream_upload
from backend.app.database.db import get_session
from backend.app.database.models.auth import User
from backend.app.api.upload_contracts import binary_upload_openapi
from backend.app.database.repository import (
    get_upload_draft,
)
from backend.app.database.models.eeg import utc_now
from backend.app.services.session_service import (
    cleanup_expired_drafts,
    create_upload_draft,
    DRAFT_UPLOAD_LOCK,
    DRAFT_LIFECYCLE_LOCK,
)
from backend.app.services.storage_service import SessionStorage, StorageError
from backend.app.services.demo_quota import StorageQuotaExceeded
from backend.app.services.processing_capacity import ProcessingUnavailable
from backend.app.services.submission_service import submit_draft
from backend.app.privacy.methods import (
    SIGNAL_OBFUSCATION,
    canonical_privacy_profile,
    normalize_privacy_methods,
)
from backend.app.services.case_service import CaseReferenceError


router = APIRouter(prefix="/api/uploads", tags=["uploads"])


def _public_draft(draft) -> dict:
    """Serialize staged-upload metadata without exposing its storage path."""

    return {
        "draft_id": draft.draft_id,
        "status": "staged",
        "created_at": draft.created_at.isoformat(),
        "expires_at": draft.expires_at.isoformat(),
    }


@router.post(
    "/drafts",
    status_code=status.HTTP_201_CREATED,
    openapi_extra=binary_upload_openapi(),
)
async def stage_upload(
    request: Request,
    db: Session = Depends(get_session),
    current_user: User = Depends(require_owner_auth),
) -> dict:
    """Encrypt a ZIP into a short-lived draft before privacy selection.

    Parameters
    ----------
    request : starlette.requests.Request
        Raw ZIP request body, streamed directly into encrypted storage.
    db : sqlmodel.Session
        Request-scoped database session.

    Returns
    -------
    dict
        Opaque draft ID, status, and expiry timestamp.

    Raises
    ------
    fastapi.HTTPException
        Raised with 400 for invalid files or 503 for storage failures.
    """

    try:
        archive = request_stream_upload(
            request,
            filename="recordings.zip",
            content_type="application/zip",
        )
    except UnsupportedRawUpload as exc:
        raise HTTPException(status_code=415, detail=str(exc)) from exc
    storage = SessionStorage()
    expires_at = utc_now() + timedelta(seconds=UPLOAD_DRAFT_TTL_SECONDS)
    try:
        async with DRAFT_UPLOAD_LOCK:
            cleanup_expired_drafts(db, storage)
            draft = await create_upload_draft(
                db, storage, archive, expires_at, current_user.id
            )
    except StorageError as exc:
        raise HTTPException(status_code=503, detail="Private EEG storage is temporarily unavailable.") from exc
    finally:
        await archive.close()
    return _public_draft(draft)


@router.get("/drafts/{draft_id}")
def get_staged_upload(
    draft_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(require_owner_auth),
) -> dict:
    """Return safe status for one staged upload."""

    storage = SessionStorage()
    cleanup_expired_drafts(db, storage)
    draft = get_upload_draft(db, draft_id, current_user.id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Upload draft was not found or has expired.")
    return _public_draft(draft)


@router.post("/drafts/{draft_id}/finalize", status_code=status.HTTP_202_ACCEPTED)
def finalize_staged_upload(
    draft_id: str,
    background_tasks: BackgroundTasks,
    privacy_method: str | None = Form(None),
    privacy_methods: str | None = Form(None),
    case_id: str | None = Form(None),
    db: Session = Depends(get_session),
    current_user: User = Depends(require_owner_auth),
) -> dict:
    """Create and queue one analysis session from an encrypted draft.

    Parameters
    ----------
    draft_id : str
        Opaque staged-upload identifier.
    privacy_method : str
        Supported method selected by the user.
    background_tasks : fastapi.BackgroundTasks
        FastAPI task registry used to start processing after the response.
    db : sqlmodel.Session
        Request-scoped database session.

    Returns
    -------
    dict
        HTTP 202 payload containing the session associated with this draft.

    Raises
    ------
    fastapi.HTTPException
        Raised with 400 for unsupported methods, 404 for missing drafts, or
        503 when the staged archive cannot be promoted.
    """

    case_id = case_id if isinstance(case_id, str) and case_id else None
    try:
        selected_methods = normalize_privacy_methods(
            privacy_methods if isinstance(privacy_methods, str) else None,
            privacy_method if isinstance(privacy_method, str) else None,
        )
        privacy_profile = canonical_privacy_profile(selected_methods)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if SIGNAL_OBFUSCATION in selected_methods:
        raise HTTPException(
            status_code=400,
            detail="Signal obfuscation is unavailable for new patient analyses.",
        )
    try:
        session = submit_draft(
            db, draft_id, privacy_profile, background_tasks,
            owner_user_id=current_user.id, case_id=case_id,
        )
    except ProcessingUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except CaseReferenceError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except StorageQuotaExceeded as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except StorageError as exc:
        raise HTTPException(status_code=503, detail="Private EEG storage is temporarily unavailable.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"session_id": session.session_id, "case_id": session.case_id, "status": session.status.value}


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_staged_upload(
    draft_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(require_owner_auth),
) -> None:
    """Delete one staged upload before it becomes an analysis session."""

    with DRAFT_LIFECYCLE_LOCK:
        storage = SessionStorage()
        draft = get_upload_draft(db, draft_id, current_user.id)
        if draft is None:
            raise HTTPException(status_code=404, detail="Upload draft was not found.")
        storage.delete_draft(draft.draft_id, db=db)
        db.delete(draft)
        db.commit()
        from backend.app.services.private_storage_deletion_service import (
            drain_private_prefix_deletions,
        )

        drain_private_prefix_deletions(db)
