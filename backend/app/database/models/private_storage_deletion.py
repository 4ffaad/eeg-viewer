"""Retryable deletion records for private S3 objects."""

from datetime import datetime, timezone
from typing import Any

from sqlmodel import Field, SQLModel


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PrivateStorageDeletion(SQLModel, table=True):
    """One private object prefix scheduled for post-commit deletion."""

    __tablename__: Any = "private_storage_deletions"

    target: str = Field(primary_key=True, max_length=512)
    delete_prefix: bool = Field(default=True, nullable=False)
    created_at: datetime = Field(default_factory=utc_now, index=True)
