from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(default="JT-SWPPP Camera Worker", alias="CAMERA_WORKER_APP_NAME")
    camera_worker_token: str | None = Field(default=None, alias="CAMERA_WORKER_TOKEN")

    reolink_host: str | None = Field(default=None, alias="REOLINK_HOST")
    reolink_port: int | None = Field(default=None, alias="REOLINK_PORT")
    reolink_username: str | None = Field(default=None, alias="REOLINK_USERNAME")
    reolink_password: str | None = Field(default=None, alias="REOLINK_PASSWORD")
    camera_credentials_json: dict[str, dict[str, str]] = Field(
        default_factory=dict,
        alias="CAMERA_CREDENTIALS_JSON",
    )
    reolink_channel: int = Field(default=0, alias="REOLINK_CHANNEL")
    reolink_use_https: bool = Field(default=False, alias="REOLINK_USE_HTTPS")
    reolink_timeout_seconds: float = Field(default=15.0, alias="REOLINK_TIMEOUT_SECONDS")
    reolink_login_retry_attempts: int = Field(default=4, alias="REOLINK_LOGIN_RETRY_ATTEMPTS")
    reolink_login_retry_backoff_seconds: float = Field(
        default=0.35,
        alias="REOLINK_LOGIN_RETRY_BACKOFF_SECONDS",
    )
    reolink_login_retry_max_backoff_seconds: float = Field(
        default=1.5,
        alias="REOLINK_LOGIN_RETRY_MAX_BACKOFF_SECONDS",
    )
    reolink_allow_credential_query_fallback: bool = Field(
        default=False,
        alias="REOLINK_ALLOW_CREDENTIAL_QUERY_FALLBACK",
    )
    reolink_ptz_pan_tilt_speed: int = Field(default=25, alias="REOLINK_PTZ_PAN_TILT_SPEED")
    reolink_ptz_pan_tilt_duration_ms: int = Field(
        default=700,
        alias="REOLINK_PTZ_PAN_TILT_DURATION_MS",
    )
    reolink_ptz_zoom_speed: int = Field(default=60, alias="REOLINK_PTZ_ZOOM_SPEED")
    reolink_ptz_zoom_duration_ms: int = Field(
        default=500,
        alias="REOLINK_PTZ_ZOOM_DURATION_MS",
    )
    reolink_ptz_preset_speed: int = Field(default=60, alias="REOLINK_PTZ_PRESET_SPEED")

    snapshot_storage_bucket: str | None = Field(default=None, alias="SNAPSHOT_STORAGE_BUCKET")
    storage_key_prefix: str = Field(default="dev", alias="STORAGE_KEY_PREFIX")
    aws_access_key_id: str | None = Field(default=None, alias="AWS_ACCESS_KEY_ID")
    aws_secret_access_key: str | None = Field(default=None, alias="AWS_SECRET_ACCESS_KEY")
    aws_region: str | None = Field(default=None, alias="AWS_REGION")
    s3_endpoint_url: str | None = Field(default=None, alias="S3_ENDPOINT_URL")
    s3_force_path_style: bool = Field(default=False, alias="S3_FORCE_PATH_STYLE")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
