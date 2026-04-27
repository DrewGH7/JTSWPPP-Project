from __future__ import annotations

from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response, status

from config import Settings, get_settings
from models import (
    CaptureSnapshotRequest,
    CaptureSnapshotResponse,
    ControlPtzRequest,
    ControlPtzResponse,
    HealthResponse,
)
from reolink_capture import capture_reolink_snapshot
from reolink_ptz import control_reolink_ptz
from storage import SnapshotStorage


app = FastAPI(title="JT-SWPPP Camera Worker")


def require_worker_token(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    expected_token = settings.camera_worker_token
    if not expected_token:
        return

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing worker authorization token.",
        )

    received_token = authorization.removeprefix("Bearer ").strip()
    if received_token != expected_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid worker authorization token.",
        )


@app.get("/", response_model=HealthResponse)
def read_root(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(message=f"{settings.app_name} is online")


@app.get(
    "/snapshots/object",
    dependencies=[Depends(require_worker_token)],
)
def read_snapshot_object(
    key: str = Query(..., min_length=1),
    bucket: str | None = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> Response:
    try:
        storage = SnapshotStorage(settings)
        downloaded = storage.download_bytes(key=key, bucket=bucket)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return Response(
        content=downloaded.payload,
        media_type=downloaded.content_type or "application/octet-stream",
        headers={
            "Cache-Control": "private, max-age=60",
        },
    )


@app.delete(
    "/snapshots/object",
    dependencies=[Depends(require_worker_token)],
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_snapshot_object(
    key: str = Query(..., min_length=1),
    bucket: str | None = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> Response:
    try:
        storage = SnapshotStorage(settings)
        storage.delete_object(key=key, bucket=bucket)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/capture/reolink",
    response_model=CaptureSnapshotResponse,
    dependencies=[Depends(require_worker_token)],
)
def capture_reolink(
    payload: CaptureSnapshotRequest,
    settings: Settings = Depends(get_settings),
) -> CaptureSnapshotResponse:
    if payload.provider_type != "reolink":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported provider_type for the Reolink camera worker.",
        )

    try:
        captured = capture_reolink_snapshot(payload, settings)
        storage = SnapshotStorage(settings)
        storage_key = (
            f"{settings.storage_key_prefix}/sites/{payload.site_id}/cameras/{payload.camera_id}/"
            f"snapshots/{uuid4()}.jpg"
        )
        uploaded = storage.upload_bytes(
            key=storage_key,
            payload=captured.payload,
            content_type=captured.mime_type,
            metadata={
                "camera_id": payload.camera_id,
                "site_id": payload.site_id,
                **({"report_id": payload.report_id} if payload.report_id else {}),
            },
        )
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return CaptureSnapshotResponse(
        storage_key=uploaded.key,
        storage_bucket=uploaded.bucket,
        mime_type=captured.mime_type,
        captured_at=captured.captured_at,
        width=captured.width,
        height=captured.height,
        sha256=captured.sha256,
        metadata=captured.metadata,
    )


@app.post(
    "/ptz/reolink",
    response_model=ControlPtzResponse,
    dependencies=[Depends(require_worker_token)],
)
def control_reolink_camera_ptz(
    payload: ControlPtzRequest,
    settings: Settings = Depends(get_settings),
) -> ControlPtzResponse:
    if payload.provider_type != "reolink":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported provider_type for the Reolink camera worker.",
        )

    try:
        applied = control_reolink_ptz(payload, settings)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return ControlPtzResponse(
        action=applied.action,
        applied_at=applied.applied_at,
        metadata=applied.metadata,
    )
