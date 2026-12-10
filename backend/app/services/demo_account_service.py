"""Expire public-demo accounts and everything they uploaded.

The public demo (``APP_ENV=demo``) has a fixed account cap. Without expiry,
that cap would close sign-up for good once it filled. Each account older than
``DEMO_ACCOUNT_TTL_HOURS`` (default 24) has its cases
removed through the normal owner-scoped case deletion, then its drafts, login
sessions and the account itself. Accounts with processing still running are
retried on a later sweep. Nothing here logs emails or identifiers.
"""

from __future__ import annotations

import asyncio
import logging
import os
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, inspect
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from backend.app.core.config import CLEANUP_INTERVAL_SECONDS
from backend.app.database.db import engine
from backend.app.database.models.auth import AuthSession, User
from backend.app.database.models.case_source_report import CaseSourceReport
from backend.app.database.models.eeg import EEGSession, UploadDraft
from backend.app.database.models.video import VideoPrivacyJob
from backend.app.database.models.video_detection import VideoDetectionJob
from backend.app.services.auth_service import DEMO_ADMIN_PUBLIC_ID
from backend.app.services.case_deletion_service import (
    CaseDeletionInProgress,
    CaseDeletionNotFound,
    delete_case,
)
from backend.app.services.case_service import legacy_case_id
from backend.app.services.case_source_report_service import delete_case_source_report
from backend.app.services.storage_service import SessionStorage
from backend.app.services.video_storage_service import VideoStorage


LOGGER = logging.getLogger(__name__)
DEFAULT_DEMO_ACCOUNT_TTL_HOURS = 24


def demo_account_ttl() -> timedelta | None:
    """Return the demo account lifetime, or ``None`` outside the demo."""

    if os.getenv("APP_ENV", "development").strip().lower() != "demo":
        return None
    raw = os.getenv("DEMO_ACCOUNT_TTL_HOURS", "").strip()
    if not raw:
        return timedelta(hours=DEFAULT_DEMO_ACCOUNT_TTL_HOURS)
    if not raw.isdigit() or int(raw) <= 0:
        raise RuntimeError("DEMO_ACCOUNT_TTL_HOURS must be a positive integer.")
    return timedelta(hours=int(raw))


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def _owned_case_ids(db: Session, owner_user_id: int) -> set[str]:
    """Return the case IDs that ``delete_case`` uses for this owner's media."""

    case_ids: set[str] = set()
    for model, identifier in (
        (EEGSession, EEGSession.session_id),
        (VideoDetectionJob, VideoDetectionJob.job_id),
        (VideoPrivacyJob, VideoPrivacyJob.job_id),
    ):
        rows = db.exec(select(model.case_id, identifier).where(model.owner_user_id == owner_user_id)).all()
        # Pre-case rows have no case ID; delete_case groups them by suffix.
        case_ids.update(case_id or legacy_case_id(public_id) for case_id, public_id in rows)
    return case_ids


def _owns_media(db: Session, owner_user_id: int) -> bool:
    return any(
        db.exec(select(model.id).where(model.owner_user_id == owner_user_id).limit(1)).first() is not None
        for model in (EEGSession, VideoDetectionJob, VideoPrivacyJob, UploadDraft)
    )


def _delete_account(
    db: Session,
    user: User,
    eeg_storage: SessionStorage,
    video_storage: VideoStorage,
) -> bool:
    """Delete one expired account; return ``False`` when it must be retried."""

    owner_user_id = user.id
    if owner_user_id is None:
        return False
    for case_id in sorted(_owned_case_ids(db, owner_user_id)):
        try:
            delete_case(
                db,
                case_id=case_id,
                owner_user_id=owner_user_id,
                eeg_storage=eeg_storage,
                video_storage=video_storage,
            )
        except CaseDeletionNotFound:
            continue
        except CaseDeletionInProgress:
            db.rollback()
            return False
    # Leftovers that case deletion cannot reach: reports on cases without
    # media, staged drafts, and login sessions.
    for case_id in db.exec(
        select(CaseSourceReport.case_id).where(CaseSourceReport.owner_user_id == owner_user_id)
    ).all():
        delete_case_source_report(db, case_id=case_id, owner_user_id=owner_user_id)
    for draft in db.exec(select(UploadDraft).where(UploadDraft.owner_user_id == owner_user_id)).all():
        eeg_storage.delete_draft(draft.draft_id, db=db)
        db.delete(draft)
    db.exec(delete(AuthSession).where(AuthSession.user_id == owner_user_id))  # type: ignore[call-overload]
    db.commit()
    from backend.app.services.private_storage_deletion_service import (
        drain_private_prefix_deletions,
    )

    drain_private_prefix_deletions(db)
    db.refresh(user)
    if _owns_media(db, owner_user_id):
        # Never orphan files: a row case deletion could not reach stays with a
        # disabled account until an operator removes it.
        user.active = False
        db.add(user)
        db.commit()
        LOGGER.warning("Expired demo account kept disabled; some media could not be removed.")
        return False
    try:
        db.delete(user)
        db.commit()
    except IntegrityError:
        # Some owner-scoped row outside the case lifecycle still references the
        # account. Disable it so it can no longer sign in or count toward the cap.
        db.rollback()
        user = db.get(User, owner_user_id) or user
        user.active = False
        db.add(user)
        db.commit()
    return True


def expire_demo_accounts(
    db: Session,
    *,
    now: datetime | None = None,
    eeg_storage: SessionStorage | None = None,
    video_storage: VideoStorage | None = None,
) -> int:
    """Remove every demo account older than its lifetime; return how many."""

    ttl = demo_account_ttl()
    if ttl is None:
        return 0
    cutoff = (now or datetime.now(timezone.utc)) - ttl
    eeg_storage = eeg_storage or SessionStorage()
    video_storage = video_storage or VideoStorage()
    candidates = db.exec(
        select(User).where(
            User.public_id != DEMO_ADMIN_PUBLIC_ID,
            User.is_admin == False,  # noqa: E712
        )
    ).all()
    removed = 0
    for user in candidates:
        if _aware(user.created_at) > cutoff:
            continue
        try:
            if _delete_account(db, user, eeg_storage, video_storage):
                removed += 1
        except Exception:
            db.rollback()
            LOGGER.warning("Expired demo account cleanup deferred; retrying later.")
    return removed


def _sweep() -> None:
    with Session(engine) as db:
        bind = db.get_bind()
        if bind is None or not inspect(bind).has_table(str(User.__tablename__)):
            return
        expire_demo_accounts(db)


async def demo_account_retention_loop() -> None:
    """Expire public-demo accounts in the background."""

    while True:
        await asyncio.sleep(CLEANUP_INTERVAL_SECONDS)
        try:
            await asyncio.to_thread(_sweep)
        except Exception:
            LOGGER.warning("Demo account retention sweep failed; retrying.")
