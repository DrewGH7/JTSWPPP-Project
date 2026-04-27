from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import boto3
from botocore.client import Config as BotoConfig

from config import Settings


@dataclass(slots=True)
class UploadedObject:
    bucket: str
    key: str


@dataclass(slots=True)
class DownloadedObject:
    bucket: str
    key: str
    payload: bytes
    content_type: str


class SnapshotStorage:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client = None

    def _build_client(self):
        if not self._settings.snapshot_storage_bucket:
            raise RuntimeError("SNAPSHOT_STORAGE_BUCKET is not configured.")

        if not self._settings.aws_access_key_id or not self._settings.aws_secret_access_key:
            raise RuntimeError(
                "AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY must be configured for snapshot uploads.",
            )

        session = boto3.session.Session()
        return session.client(
            "s3",
            region_name=self._settings.aws_region,
            endpoint_url=self._settings.s3_endpoint_url,
            aws_access_key_id=self._settings.aws_access_key_id,
            aws_secret_access_key=self._settings.aws_secret_access_key,
            config=BotoConfig(s3={"addressing_style": "path" if self._settings.s3_force_path_style else "auto"}),
        )

    def _get_client(self):
        if self._client is None:
            self._client = self._build_client()
        return self._client

    def upload_bytes(
        self,
        *,
        key: str,
        payload: bytes,
        content_type: str,
        metadata: dict[str, str] | None = None,
    ) -> UploadedObject:
        client = self._get_client()
        client.put_object(
            Bucket=self._settings.snapshot_storage_bucket,
            Key=key,
            Body=payload,
            ContentType=content_type,
            Metadata=metadata or {},
        )
        return UploadedObject(bucket=self._settings.snapshot_storage_bucket, key=key)

    def download_bytes(
        self,
        *,
        key: str,
        bucket: str | None = None,
    ) -> DownloadedObject:
        target_bucket = bucket or self._settings.snapshot_storage_bucket
        if not target_bucket:
            raise RuntimeError("SNAPSHOT_STORAGE_BUCKET is not configured.")

        client = self._get_client()
        response = client.get_object(
            Bucket=target_bucket,
            Key=key,
        )
        body = response.get("Body")
        if body is None:
            raise RuntimeError("Snapshot storage response did not include an object body.")

        payload = body.read()
        if not isinstance(payload, bytes):
            raise RuntimeError("Snapshot storage returned a non-bytes object payload.")

        return DownloadedObject(
            bucket=target_bucket,
            key=key,
            payload=payload,
            content_type=(response.get("ContentType") or "application/octet-stream").strip(),
        )

    def delete_object(
        self,
        *,
        key: str,
        bucket: str | None = None,
    ) -> None:
        target_bucket = bucket or self._settings.snapshot_storage_bucket
        if not target_bucket:
            raise RuntimeError("SNAPSHOT_STORAGE_BUCKET is not configured.")

        client = self._get_client()
        client.delete_object(
            Bucket=target_bucket,
            Key=key,
        )
