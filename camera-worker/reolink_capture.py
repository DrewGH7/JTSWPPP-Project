from __future__ import annotations

import hashlib
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from io import BytesIO
from typing import Any

import requests
from PIL import Image

from config import Settings
from models import CaptureSnapshotRequest


DEFAULT_LOGIN_RETRY_DELAYS_SECONDS = (0.0, 0.35, 0.75)


@dataclass(slots=True)
class ReolinkCredentials:
    username: str
    password: str


@dataclass(slots=True)
class ReolinkConnection:
    host: str
    port: int
    use_https: bool
    channel: int
    timeout_seconds: float

    @property
    def scheme(self) -> str:
        return "https" if self.use_https else "http"

    @property
    def base_url(self) -> str:
        return f"{self.scheme}://{self.host}:{self.port}"


@dataclass(slots=True)
class CapturedSnapshot:
    payload: bytes
    mime_type: str
    captured_at: datetime
    width: int | None
    height: int | None
    sha256: str
    metadata: dict[str, Any]


def resolve_connection(request: CaptureSnapshotRequest, settings: Settings) -> ReolinkConnection:
    host = request.network_host or settings.reolink_host
    if not host:
        raise RuntimeError("No Reolink host was provided by the app or environment.")

    use_https = settings.reolink_use_https
    port = request.network_port or settings.reolink_port or (443 if use_https else 80)
    channel = request.logical_channel if request.logical_channel is not None else settings.reolink_channel

    return ReolinkConnection(
        host=host,
        port=port,
        use_https=use_https,
        channel=channel,
        timeout_seconds=settings.reolink_timeout_seconds,
    )


def resolve_credentials(
    request: CaptureSnapshotRequest,
    settings: Settings,
) -> tuple[ReolinkCredentials, str]:
    inline_username = (request.credential_username or "").strip()
    inline_password = (request.credential_password or "").strip()
    if inline_username or inline_password:
        if not inline_username or not inline_password:
            raise RuntimeError(
                "Inline camera credentials must include both username and password.",
            )

        return (
            ReolinkCredentials(
                username=inline_username,
                password=inline_password,
            ),
            (request.credential_secret_ref or "").strip() or "inline_request",
        )

    credential_alias = (request.credential_secret_ref or "").strip()
    if credential_alias:
        alias_payload = settings.camera_credentials_json.get(credential_alias)
        if not alias_payload:
            raise RuntimeError(
                f"credential_secret_ref '{credential_alias}' was not found in CAMERA_CREDENTIALS_JSON.",
            )

        username = (alias_payload.get("username") or "").strip()
        password = (alias_payload.get("password") or "").strip()
        if not username or not password:
            raise RuntimeError(
                f"credential_secret_ref '{credential_alias}' must define both username and password.",
            )

        return (
            ReolinkCredentials(
                username=username,
                password=password,
            ),
            credential_alias,
        )

    if not settings.reolink_username or not settings.reolink_password:
        raise RuntimeError("REOLINK_USERNAME and REOLINK_PASSWORD must be configured on the worker.")

    return (
        ReolinkCredentials(
            username=settings.reolink_username,
            password=settings.reolink_password,
        ),
        "worker_default",
    )


def build_retry_delays(
    retry_attempts: int,
    initial_backoff_seconds: float,
    max_backoff_seconds: float,
) -> tuple[float, ...]:
    safe_attempts = max(1, retry_attempts)
    safe_initial_backoff = max(0.0, initial_backoff_seconds)
    safe_max_backoff = max(safe_initial_backoff, max_backoff_seconds)

    delays = [0.0]
    current_backoff = safe_initial_backoff

    for _ in range(1, safe_attempts):
        delays.append(min(current_backoff, safe_max_backoff))
        current_backoff = current_backoff * 2 if current_backoff > 0 else 0.0

    return tuple(delays)


def resolve_login_retry_delays(settings: Settings) -> tuple[float, ...]:
    return build_retry_delays(
        retry_attempts=settings.reolink_login_retry_attempts,
        initial_backoff_seconds=settings.reolink_login_retry_backoff_seconds,
        max_backoff_seconds=settings.reolink_login_retry_max_backoff_seconds,
    )


def login_for_token(
    session: requests.Session,
    connection: ReolinkConnection,
    credentials: ReolinkCredentials,
    retry_delays: tuple[float, ...] | None = None,
) -> tuple[str | None, str | None]:
    payload = [
        {
            "cmd": "Login",
            "action": 0,
            "param": {
                "User": {
                    "userName": credentials.username,
                    "password": credentials.password,
                },
            },
        },
    ]

    last_failure_reason: str | None = None

    for delay_seconds in retry_delays or DEFAULT_LOGIN_RETRY_DELAYS_SECONDS:
        if delay_seconds > 0:
            time.sleep(delay_seconds)

        try:
            response = session.post(
                f"{connection.base_url}/cgi-bin/api.cgi?cmd=Login",
                json=payload,
                timeout=connection.timeout_seconds,
            )
            response.raise_for_status()
            result = response.json()
        except requests.RequestException as exc:
            last_failure_reason = f"Reolink token login request failed: {exc}"
            continue
        except ValueError as exc:
            last_failure_reason = f"Reolink token login returned invalid JSON: {exc}"
            continue

        if not isinstance(result, list) or not result:
            last_failure_reason = "Reolink token login returned an empty payload."
            continue

        first_result = result[0]
        if not isinstance(first_result, dict):
            last_failure_reason = "Reolink token login returned an invalid payload."
            continue

        token_name = (
            first_result
            .get("value", {})
            .get("Token", {})
            .get("name")
        )
        if isinstance(token_name, str) and token_name.strip():
            return token_name, None

        code = first_result.get("code")
        error_detail = (
            first_result.get("error", {})
            .get("detail")
        )
        if isinstance(error_detail, str) and error_detail.strip():
            last_failure_reason = (
                f"Reolink token login failed with code {code}: {error_detail.strip()}"
            )
        elif code not in (0, "0", None):
            last_failure_reason = f"Reolink token login failed with code {code}."
        else:
            last_failure_reason = "Reolink token login returned no token."

    return None, last_failure_reason


def logout_token(
    session: requests.Session,
    connection: ReolinkConnection,
    token: str | None,
) -> None:
    if not token:
        return

    try:
        response = session.post(
            f"{connection.base_url}/cgi-bin/api.cgi",
            params={"cmd": "Logout", "token": token},
            json=[{"cmd": "Logout", "action": 0, "param": {}}],
            timeout=connection.timeout_seconds,
        )
        response.raise_for_status()
    except requests.RequestException:
        # Logout is best-effort. We do not want cleanup failures to mask the
        # original camera action result, but successful requests should still
        # release their token sessions when possible.
        return


def fetch_snapshot_bytes(
    connection: ReolinkConnection,
    credentials: ReolinkCredentials,
    settings: Settings,
) -> tuple[bytes, str, dict[str, Any]]:
    params: dict[str, Any] = {
        "cmd": "Snap",
        "channel": connection.channel,
        "rs": secrets.token_urlsafe(8),
    }

    token: str | None = None
    auth_mode = "token"
    try:
        with requests.Session() as session:
            token, login_failure_reason = login_for_token(
                session,
                connection,
                credentials,
                retry_delays=resolve_login_retry_delays(settings),
            )
            if token:
                params["token"] = token
            else:
                auth_mode = "credential_query"
                if not settings.reolink_allow_credential_query_fallback:
                    raise RuntimeError(
                        login_failure_reason
                        or "Token login failed and credential-query fallback is disabled.",
                    )
                params["user"] = credentials.username
                params["password"] = credentials.password

            try:
                response = session.get(
                    f"{connection.base_url}/cgi-bin/api.cgi",
                    params=params,
                    timeout=connection.timeout_seconds,
                )
                response.raise_for_status()
            finally:
                logout_token(session, connection, token)
    except requests.RequestException as exc:
        if settings.reolink_allow_credential_query_fallback:
            auth_mode = "credential_query"
        else:
            raise RuntimeError(
                f"Snapshot capture failed during Reolink token flow: {exc}",
            ) from exc

    if auth_mode == "credential_query" and "user" not in params:
        if not settings.reolink_allow_credential_query_fallback:
            raise RuntimeError("Credential-query fallback is disabled.")
        params["user"] = credentials.username
        params["password"] = credentials.password
        with requests.Session() as session:
            response = session.get(
                f"{connection.base_url}/cgi-bin/api.cgi",
                params=params,
                timeout=connection.timeout_seconds,
            )
            response.raise_for_status()

    content_type = response.headers.get("Content-Type", "image/jpeg").split(";")[0].strip() or "image/jpeg"
    return response.content, content_type, {"auth_mode": auth_mode}


def capture_reolink_snapshot(
    request: CaptureSnapshotRequest,
    settings: Settings,
) -> CapturedSnapshot:
    connection = resolve_connection(request, settings)
    credentials, credential_reference = resolve_credentials(request, settings)
    snapshot_bytes, mime_type, metadata = fetch_snapshot_bytes(connection, credentials, settings)

    image = Image.open(BytesIO(snapshot_bytes))
    width, height = image.size
    captured_at = datetime.now(timezone.utc)

    return CapturedSnapshot(
        payload=snapshot_bytes,
        mime_type=mime_type,
        captured_at=captured_at,
        width=width,
        height=height,
        sha256=hashlib.sha256(snapshot_bytes).hexdigest(),
        metadata={
            **metadata,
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
            "snapshot_method": request.snapshot_method or "cgi",
        },
    )


def inline_username_or_password_present(request: CaptureSnapshotRequest) -> bool:
    return bool((request.credential_username or "").strip() or (request.credential_password or "").strip())
