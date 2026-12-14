"""Owner-scoped, capacity-bounded preparation of historical waveform views."""
from sqlalchemy import update
from sqlmodel import Session

from backend.app.database.db import engine
from backend.app.database.models.eeg import AnalysisStatus, EEGRecording, EEGSession
from backend.app.database.repository import get_recording_by_public_id, get_session_by_database_id
from backend.app.services.case_service import lock_owner_case_mutations
from backend.app.services.processing_capacity import processing_capacity
from backend.app.services.storage_service import SessionStorage


class WaveformPreparationConflict(ValueError):
    pass


def claim_waveform_preparation(db: Session, record: EEGRecording, session: EEGSession) -> bool:
    """Claim once before scheduling; ready and already-running requests are idempotent."""
    lock_owner_case_mutations(db, session.owner_user_id)
    db.refresh(record)
    if record.waveform_state in {"ready", "preparing"}:
        return False
    if session.status not in {
        AnalysisStatus.COMPLETED, AnalysisStatus.COMPLETED_WITH_ERRORS, AnalysisStatus.FAILED,
    }:
        raise WaveformPreparationConflict("Wait until analysis finishes before preparing the waveform.")
    if session.retention_policy != "until-deletion" or not record.original_artifact_path:
        raise WaveformPreparationConflict("A retained source is required to prepare this waveform.")
    if not processing_capacity.reserve():
        raise WaveformPreparationConflict("Processing is at capacity. Try again later.")
    try:
        changed = db.exec(update(EEGRecording).where(
            EEGRecording.id == record.id,
            EEGRecording.waveform_state.in_(["not_prepared", "failed"]),
        ).values(waveform_state="preparing")).rowcount
        db.commit()
        if not changed:
            processing_capacity.release()
            return False
        return True
    except BaseException:
        db.rollback()
        processing_capacity.release()
        raise


def prepare_recording_waveform(record_id: str, owner_user_id: int) -> None:
    """Background task owns its database session and always returns its slot."""
    from backend.app.services.waveform_service import prepare_waveform
    try:
        with Session(engine) as db:
            record = get_recording_by_public_id(db, record_id, owner_user_id)
            if record is None:
                return
            session = get_session_by_database_id(db, record.session_db_id, owner_user_id)
            if session is not None:
                prepare_waveform(db, session, record, SessionStorage())
    finally:
        processing_capacity.release()


def schedule_waveform_preparation(db, record, session, background_tasks):
    """Transfer the reserved slot to the task or undo the claim on handoff failure."""
    if not claim_waveform_preparation(db, record, session):
        return
    try:
        background_tasks.add_task(prepare_recording_waveform, record.record_id, session.owner_user_id)
    except BaseException:
        try:
            record.waveform_state = "failed"
            db.add(record)
            db.commit()
        finally:
            processing_capacity.release()
        raise
