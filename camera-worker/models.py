from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class CaptureSnapshotRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    camera_id: str
    site_id: str
    report_id: str | None = None
    capture_source: str = "manual"
    provider_type: str = "reolink"
    network_host: str | None = None
    network_port: int | None = None
    logical_channel: int | None = None
    snapshot_method: str | None = None
    credential_secret_ref: str | None = None
    credential_username: str | None = None
    credential_password: str | None = None


class CaptureSnapshotResponse(BaseModel):
    storage_key: str
    storage_bucket: str
    mime_type: str = "image/jpeg"
    captured_at: datetime
    width: int | None = None
    height: int | None = None
    sha256: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class HealthResponse(BaseModel):
    message: str


class ControlPtzRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    camera_id: str
    site_id: str
    provider_type: str = "reolink"
    network_host: str | None = None
    network_port: int | None = None
    logical_channel: int | None = None
    credential_secret_ref: str | None = None
    credential_username: str | None = None
    credential_password: str | None = None
    action: str


class ControlPtzResponse(BaseModel):
    action: str
    applied_at: datetime
    metadata: dict[str, Any] = Field(default_factory=dict)
