# Camera Worker

Internal FastAPI service for JT-SWPPP camera capture.

## Purpose

This worker owns backend-only camera access.

Current MVP scope:

1. authenticate app-to-worker calls with a shared bearer token
2. capture one JPEG snapshot from a Reolink camera
3. upload the snapshot to S3-compatible storage
4. return normalized snapshot metadata to the web app
5. remove stored snapshot objects when the web app deletes transient review-queue captures

## Start command

Use a Railway service with:

1. root directory: `camera-worker`
2. `camera-worker/railway.toml` as the service-level Railway config
3. install command: `pip install -r requirements.txt`
4. start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`

Builder note:

1. the service config now uses `RAILPACK`
2. Railway documents `Nixpacks` as deprecated and in maintenance mode
3. `Railpack` is the current preferred builder for this worker service

## Environment

Copy `.env.example` to `.env` for local worker testing.

Important:

1. keep worker credentials out of the web app browser surface
2. keep the shared `CAMERA_WORKER_TOKEN` aligned between the web app and this worker
3. set `SNAPSHOT_STORAGE_BUCKET` plus S3-compatible credentials before expecting uploads to work
4. leave `REOLINK_ALLOW_CREDENTIAL_QUERY_FALLBACK=false` unless a specific camera requires it for compatibility testing
5. prefer encrypted per-camera credentials stored by the web app over service-level worker aliases
6. keep `CAMERA_CREDENTIALS_JSON` only for bootstrap or fallback cases where the app has not yet stored a per-camera secret
7. if PTZ login or movement needs tuning, use the worker-side `REOLINK_LOGIN_RETRY_*` and `REOLINK_PTZ_*` env vars instead of editing code constants

### Credential flow

The preferred Sprint 7 flow is now:

1. an admin or super admin creates or edits a camera in the web app
2. the app stores the raw username and password in protected encrypted backend storage
3. the camera row keeps only `credential_secret_ref`
4. the snapshot route resolves and decrypts the camera secret server-side
5. the worker receives the resolved credentials over the private app-to-worker call
6. the worker still accepts `CAMERA_CREDENTIALS_JSON` as a fallback/bootstrap alias map

That means `credential_secret_ref` remains the worker-facing contract, but the normal operator workflow no longer depends on manually editing Railway secrets for each camera.

### Fallback aliases

`credential_secret_ref` is still treated as the worker-side alias key when the worker needs to fall back to `CAMERA_CREDENTIALS_JSON`.

Recommended fallback pattern:

1. store the alias on the camera record, for example `north_entrance_primary`
2. define the actual secret pair in `CAMERA_CREDENTIALS_JSON`
3. let the worker resolve that alias at request time
4. leave the alias blank when a camera should use the worker default `REOLINK_USERNAME` and `REOLINK_PASSWORD`

Example:

```env
CAMERA_CREDENTIALS_JSON='{"north_entrance_primary":{"username":"admin","password":"replace-with-camera-password"}}'
```

Why the new preferred contract is better:

1. the browser never receives camera secrets
2. Postgres no longer stores raw credentials on the `cameras` row
3. admins can onboard a camera in one workflow instead of editing Railway secrets after every create
4. the worker still stays stateless and provider-focused because the web app resolves protected secrets before the worker call
5. `CAMERA_CREDENTIALS_JSON` still exists for bootstrap and recovery scenarios

## Current capture method

The MVP worker uses the official Reolink CGI `Snap` endpoint for still-image capture.

Why:

1. it is the most deterministic still-image path for the first capture MVP
2. it matches the app's snapshot-first AI evidence strategy
3. it keeps PTZ and stream transport concerns out of the first milestone

The `reolinkapi` package is included in the worker dependencies so the service can evolve toward library-backed PTZ and preset control in later phases.

## PTZ tuning

The worker now supports env-driven PTZ tuning for Sprint 8 hardening.

Available controls:

1. `REOLINK_LOGIN_RETRY_ATTEMPTS`
2. `REOLINK_LOGIN_RETRY_BACKOFF_SECONDS`
3. `REOLINK_LOGIN_RETRY_MAX_BACKOFF_SECONDS`
4. `REOLINK_PTZ_PAN_TILT_SPEED`
5. `REOLINK_PTZ_PAN_TILT_DURATION_MS`
6. `REOLINK_PTZ_ZOOM_SPEED`
7. `REOLINK_PTZ_ZOOM_DURATION_MS`
8. `REOLINK_PTZ_PRESET_SPEED`

Recommended use:

1. increase login retry settings when the camera or network intermittently refuses `8080` connections
2. shorten pan/tilt duration for finer movement nudges
3. adjust speeds only after the source stream itself has been tuned well enough that PTZ feedback is readable

## Security posture

Current MVP hardening choices:

1. the worker only accepts `provider_type="reolink"`
2. bearer-token app-to-worker auth is supported through `CAMERA_WORKER_TOKEN`
3. the less-safe Reolink credential-query fallback is disabled by default
4. snapshot uploads are written to durable S3-compatible storage rather than local disk
5. the app can now store encrypted per-camera credentials and pass them to the worker privately at request time
6. alias-based worker env credentials remain available as fallback/bootstrap only
