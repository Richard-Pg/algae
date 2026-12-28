"""Object storage helpers (S3 API on Neon).

Raw uploads live in a private bucket and are served through short-lived
signed URLs. Images only move to the public bucket when an admin approves a
contribution for the open database.
"""

import hashlib
import io
import logging
import secrets
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Iterable, Optional
from urllib.parse import quote

import boto3
import httpx
from botocore.config import Config

from app.config import get_settings
from app.db import get_db

log = logging.getLogger(__name__)
# httpx logs every address it calls, and a signed link is a secret while it lasts.
logging.getLogger("httpx").setLevel(logging.WARNING)


class SignedLinkClient:
    """Storage without a stored key: the `images` function on Neon signs each link.

    Offers the few boto3 calls this module uses. Every request to the function
    carries a one-time ticket recorded in the database (see neon/functions/images).
    """

    def __init__(self, signer_url: str) -> None:
        self._signer = signer_url
        self._http = httpx.Client(timeout=httpx.Timeout(30, connect=10), transport=httpx.HTTPTransport(retries=2))
        self._views: dict = {}  # (bucket, key) -> (url, reuse until)
        self._lock = threading.Lock()

    def _sign(self, links: list) -> list:
        ticket = secrets.token_urlsafe(48)
        get_db().table("storage_tickets").insert({
            "hash": hashlib.sha256(ticket.encode()).hexdigest(),
            "links": links,
            "expires_at": datetime.now(timezone.utc) + timedelta(minutes=2),
        }).execute()
        response = self._http.post(self._signer, headers={"Authorization": f"Bearer {ticket}"})
        response.raise_for_status()
        return response.json()["urls"]

    def _call(self, method: str, bucket: str, key: str, **options) -> httpx.Response:
        url = self._sign([{"method": method, "bucket": bucket, "key": key, "expires": 120}])[0]
        response = self._http.request(method, url, **options)
        if response.is_error:  # raise_for_status would put the signed link in the logs
            raise RuntimeError(f"Storage answered {response.status_code} to {method} {bucket}/{key}")
        return response

    def put_object(self, Bucket, Key, Body, ContentType, CacheControl=None):
        headers = {"Content-Type": ContentType}
        if CacheControl:
            headers["Cache-Control"] = CacheControl
        self._call("PUT", Bucket, Key, content=Body, headers=headers)

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self._call("GET", Bucket, Key).content)}

    def delete_object(self, Bucket, Key):
        self._call("DELETE", Bucket, Key)

    def view_urls(self, bucket: str, keys: list, expires: int) -> dict:
        """Links for several images in one call, reused for half their life."""
        now = time.time()
        with self._lock:
            self._views = {k: v for k, v in self._views.items() if v[1] > now}
            found = {k: self._views[(bucket, k)][0] for k in keys if (bucket, k) in self._views}
        missing = [k for k in keys if k not in found]
        if missing:
            urls = self._sign([{"method": "GET", "bucket": bucket, "key": k, "expires": expires} for k in missing])
            found.update(zip(missing, urls))
            with self._lock:
                self._views.update({(bucket, k): (u, now + expires / 2) for k, u in zip(missing, urls)})
        return found

    def generate_presigned_url(self, _operation, Params, ExpiresIn):
        return self.view_urls(Params["Bucket"], [Params["Key"]], ExpiresIn)[Params["Key"]]


@lru_cache
def _client():
    settings = get_settings()
    if not (settings.s3_key_id and settings.s3_secret):
        return SignedLinkClient(settings.images_signer_url)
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
    """Sign several paths; returns {path: url}."""
    unique = [p for p in dict.fromkeys(paths) if p]
    client = _client()
    if unique and isinstance(client, SignedLinkClient):
        settings = get_settings()
        try:
            return client.view_urls(settings.uploads_bucket, unique, settings.signed_url_ttl)
        except Exception as exc:
            log.warning("Could not sign %s images: %s", len(unique), exc)
            return {}
    return {p: url for p in unique if (url := signed_url(p))}


def display_url(row: dict, signed: Optional[dict] = None) -> Optional[str]:
    """Best URL to show for a row that has image_path (private) and/or image_url (legacy public)."""
    path = row.get("image_path")
    if path:
        return signed.get(path) if signed is not None else signed_url(path)
    return row.get("image_url")
