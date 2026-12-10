"""Private S3-compatible object storage for encrypted artifacts.

The filesystem remains the default. S3 mode is an explicit, fail-closed
configuration used by services that have completed their own object-key,
encryption, authorization, and cleanup migration.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache
import os
from pathlib import PurePosixPath
import re
from typing import Any, Protocol
from urllib.parse import urlparse

from backend.app.core.config import APP_ENV, STORAGE_KEY_ENV
from backend.app.privacy.crypto import CryptoError, read_base64_key


class ObjectStorageError(RuntimeError):
    """Generic object-store failure safe for service boundaries."""


@dataclass(frozen=True)
class StoredObjectInfo:
    """Non-sensitive metadata for one object under the configured prefix."""

    key: str
    size: int
    last_modified: datetime


class ObjectStorage(Protocol):
    """The small private-object contract used by backend services."""

    prefix: str

    def key(self, *parts: str) -> str: ...

    def put_bytes(self, key: str, value: bytes, *, replace: bool) -> None: ...

    def get_bytes(self, key: str, *, max_bytes: int) -> bytes: ...

    def head_size(self, key: str) -> int | None: ...

    def delete(self, key: str) -> None: ...

    def list_objects(self, prefix: str) -> list[StoredObjectInfo]: ...

    def check_available(self) -> None: ...


_BUCKET_RE = re.compile(r"^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$")
_PREFIX_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,62}$")
_KEY_PART_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def _error_code(error: BaseException) -> str | None:
    response = getattr(error, "response", None)
    if not isinstance(response, dict):
        return None
    details = response.get("Error")
    if not isinstance(details, dict):
        return None
    code = details.get("Code")
    return str(code) if code is not None else None


def _is_missing(error: BaseException) -> bool:
    return _error_code(error) in {"404", "NoSuchKey", "NotFound"}


class S3ObjectStorage:
    """S3-compatible private bucket adapter with an injected boto3 client."""

    def __init__(self, client: Any, *, bucket: str, prefix: str) -> None:
        if not _BUCKET_RE.fullmatch(bucket):
            raise ObjectStorageError("Object-storage bucket configuration is invalid.")
        if not _PREFIX_RE.fullmatch(prefix):
            raise ObjectStorageError("Object-storage prefix configuration is invalid.")
        self.client = client
        self.bucket = bucket
        self.prefix = prefix

    @classmethod
    def from_environment(cls) -> "S3ObjectStorage":
        """Create an S3 client from explicit runtime environment settings."""

        endpoint = os.getenv("AWS_ENDPOINT_URL_S3", "").strip()
        access_key = os.getenv("AWS_ACCESS_KEY_ID", "").strip()
        secret_key = os.getenv("AWS_SECRET_ACCESS_KEY", "").strip()
        region = os.getenv("AWS_REGION", "").strip()
        bucket = os.getenv("MDS01_OBJECT_STORAGE_BUCKET", "").strip()
        prefix = os.getenv("MDS01_OBJECT_STORAGE_PREFIX", "mds01").strip()

        parsed_endpoint = urlparse(endpoint)
        local_endpoint = parsed_endpoint.hostname in {"localhost", "127.0.0.1", "::1"}
        scheme_allowed = parsed_endpoint.scheme == "https" or (
            APP_ENV in {"development", "test"}
            and parsed_endpoint.scheme == "http"
            and local_endpoint
        )
        if (
            not scheme_allowed
            or not parsed_endpoint.hostname
            or parsed_endpoint.username
            or parsed_endpoint.password
            or parsed_endpoint.query
            or parsed_endpoint.fragment
            or not access_key
            or not secret_key
            or not region
        ):
            raise ObjectStorageError("Object-storage configuration is incomplete or invalid.")

        if not _BUCKET_RE.fullmatch(bucket):
            raise ObjectStorageError("Object-storage bucket configuration is invalid.")
        if not _PREFIX_RE.fullmatch(prefix):
            raise ObjectStorageError("Object-storage prefix configuration is invalid.")

        try:
            import boto3
            from botocore.config import Config

            client = boto3.client(
                "s3",
                region_name=region,
                endpoint_url=endpoint,
                aws_access_key_id=access_key,
                aws_secret_access_key=secret_key,
                config=Config(
                    signature_version="s3v4",
                    s3={"addressing_style": "path"},
                    connect_timeout=5,
                    read_timeout=30,
                    retries={"max_attempts": 4, "mode": "standard"},
                ),
            )
        except Exception as exc:
            raise ObjectStorageError("Object-storage client could not be initialized.") from exc
        return cls(client, bucket=bucket, prefix=prefix)

    def key(self, *parts: str) -> str:
        """Build an object key from fixed internal path segments only."""

        if not parts or any(not _KEY_PART_RE.fullmatch(part) for part in parts):
            raise ObjectStorageError("Object key is invalid.")
        return "/".join((self.prefix, *parts))

    def _validate_key(self, key: str) -> str:
        if not isinstance(key, str):
            raise ObjectStorageError("Object key is invalid.")
        try:
            path = PurePosixPath(key)
        except (TypeError, ValueError) as exc:
            raise ObjectStorageError("Object key is invalid.") from exc
        if (
            path.is_absolute()
            or not path.parts
            or any(part in {"", ".", ".."} for part in path.parts)
            or path.parts[0] != self.prefix
            or any(not _KEY_PART_RE.fullmatch(part) for part in path.parts[1:])
            or path.as_posix() != key
        ):
            raise ObjectStorageError("Object key is invalid.")
        return key

    def put_bytes(self, key: str, value: bytes, *, replace: bool = False) -> None:
        key = self._validate_key(key)
        if not isinstance(value, bytes):
            raise ObjectStorageError("Object payload is invalid.")
        if not replace and self.head_size(key) is not None:
            raise ObjectStorageError("Object already exists.")
        try:
            self.client.put_object(
                Bucket=self.bucket,
                Key=key,
                Body=value,
                ContentType="application/octet-stream",
            )
        except Exception as exc:
            raise ObjectStorageError("Encrypted object could not be stored.") from exc

    def get_bytes(self, key: str, *, max_bytes: int) -> bytes:
        key = self._validate_key(key)
        if max_bytes <= 0:
            raise ObjectStorageError("Object read limit is invalid.")
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
            body = response["Body"]
            try:
                chunks: list[bytes] = []
                remaining = max_bytes + 1
                while remaining:
                    chunk = body.read(min(1024 * 1024, remaining))
                    if not chunk:
                        break
                    chunks.append(chunk)
                    remaining -= len(chunk)
                value = b"".join(chunks)
            finally:
                close = getattr(body, "close", None)
                if close is not None:
                    close()
        except Exception as exc:
            raise ObjectStorageError("Encrypted object is unavailable.") from exc
        if len(value) > max_bytes:
            raise ObjectStorageError("Encrypted object exceeds its size limit.")
        return value

    def head_size(self, key: str) -> int | None:
        key = self._validate_key(key)
        try:
            response = self.client.head_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if _is_missing(exc):
                return None
            raise ObjectStorageError("Encrypted object metadata is unavailable.") from exc
        size = response.get("ContentLength")
        if not isinstance(size, int) or size < 0:
            raise ObjectStorageError("Encrypted object metadata is invalid.")
        return size

    def delete(self, key: str) -> None:
        key = self._validate_key(key)
        try:
            self.client.delete_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            raise ObjectStorageError("Encrypted object cleanup failed.") from exc

    def list_objects(self, prefix: str) -> list[StoredObjectInfo]:
        if prefix != self.prefix:
            try:
                self._validate_key(prefix)
            except ObjectStorageError as exc:
                raise ObjectStorageError("Object listing prefix is invalid.") from exc
        if not prefix.startswith(self.prefix + "/") and prefix != self.prefix:
            raise ObjectStorageError("Object listing prefix is invalid.")
        key_prefix = prefix.rstrip("/")
        result: list[StoredObjectInfo] = []
        continuation: str | None = None
        try:
            while True:
                request: dict[str, Any] = {
                    "Bucket": self.bucket,
                    "Prefix": key_prefix + "/",
                    "MaxKeys": 1000,
                }
                if continuation is not None:
                    request["ContinuationToken"] = continuation
                page = self.client.list_objects_v2(**request)
                for item in page.get("Contents", []):
                    key = self._validate_key(str(item["Key"]))
                    size = item.get("Size")
                    modified = item.get("LastModified")
                    if not isinstance(size, int) or size < 0 or not isinstance(modified, datetime):
                        raise ObjectStorageError("Object listing metadata is invalid.")
                    if modified.tzinfo is None:
                        modified = modified.replace(tzinfo=timezone.utc)
                    result.append(StoredObjectInfo(key, size, modified))
                if not page.get("IsTruncated"):
                    break
                continuation = page.get("NextContinuationToken")
                if not continuation:
                    raise ObjectStorageError("Object listing pagination is invalid.")
        except ObjectStorageError:
            raise
        except Exception as exc:
            raise ObjectStorageError("Encrypted object listing is unavailable.") from exc
        return result

    def total_size(self) -> int:
        """Sum bytes below this application's private prefix."""

        return sum(item.size for item in self.list_objects(self.prefix))

    def check_available(self) -> None:
        """Confirm that credentials can list this private bucket prefix."""

        try:
            self.client.list_objects_v2(
                Bucket=self.bucket,
                Prefix=self.prefix + "/",
                MaxKeys=1,
            )
        except Exception as exc:
            raise ObjectStorageError("Object storage is unavailable.") from exc


@lru_cache(maxsize=1)
def get_object_storage() -> S3ObjectStorage | None:
    """Return the configured provider, or filesystem mode when unset."""

    backend = os.getenv("MDS01_OBJECT_STORAGE_BACKEND", "filesystem").strip().lower()
    if backend == "filesystem":
        return None
    if backend != "s3":
        raise ObjectStorageError("MDS01_OBJECT_STORAGE_BACKEND must be filesystem or s3.")
    return S3ObjectStorage.from_environment()


def validate_object_storage_configuration(*, check_connection: bool = True) -> None:
    """Validate the opt-in backend and stable encryption key at application startup."""

    storage = get_object_storage()
    if storage is None:
        return
    try:
        read_base64_key(STORAGE_KEY_ENV)
    except (CryptoError, ValueError) as exc:
        raise ObjectStorageError("S3 storage requires a stable MDS01_STORAGE_KEY.") from exc
    if check_connection:
        storage.check_available()
