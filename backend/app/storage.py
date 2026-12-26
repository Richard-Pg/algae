"""Object storage helpers (S3 API on Neon).

Raw uploads live in a private bucket and are served through short-lived
signed URLs. Images only move to the public bucket when an admin approves a
contribution for the open database.
"""

import logging
import uuid
from functools import lru_cache
from typing import Iterable, Optional
from urllib.parse import quote

import boto3
from botocore.config import Config

from app.config import get_settings

log = logging.getLogger(__name__)


class StorageNotConfigured(RuntimeError):
    pass


@lru_cache
def _client():
    settings = get_settings()
    if not (settings.s3_endpoint and settings.s3_key_id and settings.s3_secret):
        raise StorageNotConfigured("AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be set")
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_key_id,
        aws_secret_access_key=settings.s3_secret,
        config=Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
            connect_timeout=10,
            read_timeout=30,
            retries={"max_attempts": 3},
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )


def _put(bucket: str, path: str, data: bytes, content_type: str, **extra) -> None:
    _client().put_object(Bucket=bucket, Key=path, Body=data, ContentType=content_type, **extra)


def upload_private(prefix: str, data: bytes, content_type: str = "image/jpeg") -> str:
    """Upload to the private bucket and return the object path."""
    path = f"{prefix.strip('/')}/{uuid.uuid4()}.jpg"
    _put(get_settings().uploads_bucket, path, data, content_type)
    return path


def download_private(path: str) -> bytes:
    return _client().get_object(Bucket=get_settings().uploads_bucket, Key=path)["Body"].read()


def delete_private(path: str) -> None:
    _client().delete_object(Bucket=get_settings().uploads_bucket, Key=path)


def publish(data: bytes, prefix: str = "species") -> str:
    """Upload to the public bucket and return its public URL."""
    settings = get_settings()
    path = f"{prefix.strip('/')}/{uuid.uuid4()}.jpg"
    _put(settings.public_bucket, path, data, "image/jpeg", CacheControl="public, max-age=31536000, immutable")
    return f"{settings.s3_endpoint}/{settings.public_bucket}/{quote(path)}"


def signed_url(path: Optional[str]) -> Optional[str]:
    if not path:
        return None
    settings = get_settings()
    try:
        return _client().generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.uploads_bucket, "Key": path},
            ExpiresIn=settings.signed_url_ttl,
        )
    except Exception as exc:
        log.warning("Could not sign %s: %s", path, exc)
        return None


def signed_urls(paths: Iterable[Optional[str]]) -> dict:
    """Sign several paths; returns {path: url}. Signing is local, so this is cheap."""
    unique = [p for p in dict.fromkeys(paths) if p]
    return {p: url for p in unique if (url := signed_url(p))}


def display_url(row: dict, signed: Optional[dict] = None) -> Optional[str]:
    """Best URL to show for a row that has image_path (private) and/or image_url (legacy public)."""
    path = row.get("image_path")
    if path:
        if signed is not None and path in signed:
            return signed[path]
        return signed_url(path)
    return row.get("image_url")
