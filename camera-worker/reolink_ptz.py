from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import requests

from config import Settings
from models import ControlPtzRequest
from reolink_capture import (
    ReolinkConnection,
    inline_username_or_password_present,
    login_for_token,
    logout_token,
    resolve_connection,
    resolve_credentials,
    resolve_login_retry_delays,
)


PTZ_ACTIONS = {
    "pan_left",
    "pan_right",
    "tilt_up",
    "tilt_down",
    "zoom_in",
    "zoom_out",
    "preset_1",
    "preset_2",
    "preset_3",
    "stop",
}


@dataclass(slots=True)
class AppliedPtzAction:
    action: str
    applied_at: datetime
    metadata: dict[str, Any]


@dataclass(frozen=True, slots=True)
class TimedPtzAction:
    operation: str
    speed: int
    duration_ms: int


PRESET_ACTION_INDEX: dict[str, int] = {
    "preset_1": 1,
    "preset_2": 2,
    "preset_3": 3,
}


def build_timed_ptz_actions(settings: Settings) -> dict[str, TimedPtzAction]:
    return {
        "pan_left": TimedPtzAction(
            operation="Left",
            speed=settings.reolink_ptz_pan_tilt_speed,
            duration_ms=settings.reolink_ptz_pan_tilt_duration_ms,
        ),
        "pan_right": TimedPtzAction(
            operation="Right",
            speed=settings.reolink_ptz_pan_tilt_speed,
            duration_ms=settings.reolink_ptz_pan_tilt_duration_ms,
        ),
        "tilt_up": TimedPtzAction(
            operation="Up",
            speed=settings.reolink_ptz_pan_tilt_speed,
            duration_ms=settings.reolink_ptz_pan_tilt_duration_ms,
        ),
        "tilt_down": TimedPtzAction(
            operation="Down",
            speed=settings.reolink_ptz_pan_tilt_speed,
            duration_ms=settings.reolink_ptz_pan_tilt_duration_ms,
        ),
        "zoom_in": TimedPtzAction(
            operation="ZoomInc",
            speed=settings.reolink_ptz_zoom_speed,
            duration_ms=settings.reolink_ptz_zoom_duration_ms,
        ),
        "zoom_out": TimedPtzAction(
            operation="ZoomDec",
            speed=settings.reolink_ptz_zoom_speed,
            duration_ms=settings.reolink_ptz_zoom_duration_ms,
        ),
    }


def ensure_successful_reolink_response(response: requests.Response) -> list[dict[str, Any]]:
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, list) or not payload:
        raise RuntimeError("Reolink PTZ command returned an unexpected payload.")

    first_result = payload[0]
    if not isinstance(first_result, dict):
        raise RuntimeError("Reolink PTZ command returned an invalid result.")

    code = first_result.get("code")
    if code not in (0, "0"):
        raise RuntimeError(f"Reolink PTZ command failed with code {code}.")

    return payload


def send_ptz_operation(
    session: requests.Session,
    connection: ReolinkConnection,
    token: str,
    operation: str,
    speed: int | None = None,
    preset_index: int | None = None,
) -> list[dict[str, Any]]:
    param: dict[str, Any] = {
        "channel": connection.channel,
        "op": operation,
    }
    if speed is not None:
        param["speed"] = speed
    if preset_index is not None:
        param["id"] = preset_index

    response = session.post(
        f"{connection.base_url}/cgi-bin/api.cgi",
        params={"cmd": "PtzCtrl", "token": token},
        json=[{"cmd": "PtzCtrl", "action": 0, "param": param}],
        timeout=connection.timeout_seconds,
    )
    return ensure_successful_reolink_response(response)


def run_timed_ptz_operation(
    session: requests.Session,
    connection: ReolinkConnection,
    token: str,
    action: TimedPtzAction,
) -> None:
    send_ptz_operation(
        session=session,
        connection=connection,
        token=token,
        operation=action.operation,
        speed=action.speed,
    )
    # Reolink PTZ movement is open-loop: the action runs until a follow-up Stop command is sent.
    time.sleep(action.duration_ms / 1000)
    send_ptz_operation(
        session=session,
        connection=connection,
        token=token,
        operation="Stop",
    )


def control_reolink_ptz(
    request: ControlPtzRequest,
    settings: Settings,
) -> AppliedPtzAction:
    action = (request.action or "").strip()
    if action not in PTZ_ACTIONS:
        raise RuntimeError(f"Unsupported PTZ action '{action}'.")

    connection = resolve_connection(request, settings)
    credentials, credential_reference = resolve_credentials(request, settings)
    timed_ptz_actions = build_timed_ptz_actions(settings)
    applied_action_metadata: dict[str, Any] = {}

    with requests.Session() as session:
        token, login_failure_reason = login_for_token(
            session,
            connection,
            credentials,
            retry_delays=resolve_login_retry_delays(settings),
        )
        if not token:
            raise RuntimeError(
                login_failure_reason
                or "PTZ control requires a successful Reolink token login.",
            )

        try:
            if action in timed_ptz_actions:
                timed_action = timed_ptz_actions[action]
                run_timed_ptz_operation(
                    session=session,
                    connection=connection,
                    token=token,
                    action=timed_action,
                )
                applied_action_metadata = {
                    "operation": timed_action.operation,
                    "speed": timed_action.speed,
                    "duration_ms": timed_action.duration_ms,
                }
            elif action in PRESET_ACTION_INDEX:
                preset_index = PRESET_ACTION_INDEX[action]
                send_ptz_operation(
                    session=session,
                    connection=connection,
                    token=token,
                    operation="ToPos",
                    speed=settings.reolink_ptz_preset_speed,
                    preset_index=preset_index,
                )
                applied_action_metadata = {
                    "operation": "ToPos",
                    "speed": settings.reolink_ptz_preset_speed,
                    "preset_index": preset_index,
                }
            elif action == "stop":
                send_ptz_operation(
                    session=session,
                    connection=connection,
                    token=token,
                    operation="Stop",
                )
                applied_action_metadata = {
                    "operation": "Stop",
                }
        finally:
            logout_token(session, connection, token)

    return AppliedPtzAction(
        action=action,
        applied_at=datetime.now(timezone.utc),
        metadata={
            "channel": connection.channel,
            "credential_reference": credential_reference,
            "credential_source": (
                "inline"
                if inline_username_or_password_present(request)
                else "alias"
                if credential_reference != "worker_default"
                else "worker_default"
            ),
            "host": connection.host,
            "port": connection.port,
            "provider_type": request.provider_type,
            "login_retry_attempts": len(resolve_login_retry_delays(settings)),
            **applied_action_metadata,
        },
    )
