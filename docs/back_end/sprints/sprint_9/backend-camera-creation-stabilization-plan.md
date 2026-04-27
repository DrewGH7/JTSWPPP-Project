# Backend Camera Creation Stabilization Plan

## Objective

Stabilize camera onboarding so operators can create and assign multiple Reolink cameras across one or many jobsites without the create flow depending on a single legacy connection pattern.

The immediate target is consistent camera creation and verification for Reolink cameras, including newer models such as `RLC-823S1` on firmware `v3.1.0.4885_25051904_v1.0.0146`.

## Baseline Signposts

Baseline commit before this planning pass:

1. `7b86cad44a0b573050d9ae137102b3c546944aa6`

Local return-point tag created on that commit:

1. `camera-creation-baseline-2026-04-15`

Known pre-existing local edits outside this plan:

1. `docs/back_end/sprints/sprint_8/backend-sprint-8-status-checkpoint.md`
2. `docs/front_end/sprints/sprint_8/frontend-sprint-8-status-checkpoint.md`

Interpretation:

1. the tag is the code baseline
2. the two modified Sprint 8 docs are already dirty in the working tree and should not be treated as part of the camera-creation work

## Current State

The current architecture is close to the right shape, but the camera creation path is narrower than the data model suggests.

What already scales:

1. the app can store many cameras across many sites in `app/api/cameras/route.ts`
2. each camera row already carries provider and transport metadata such as `provider_type`, `network_host`, `network_port`, `logical_channel`, `snapshot_method`, `stream_protocol`, and `credential_secret_ref`
3. the app stores per-camera credentials in protected backend storage and resolves them server-side before calling the worker

What does not scale yet:

1. `camera-worker` only supports `provider_type="reolink"`
2. `camera-worker` always uses one Reolink CGI login plus one `Snap` request shape
3. the create flow still treats initial snapshot capture as part of the operator experience immediately after persistence
4. `media-relay` is intentionally a one-camera live-view proof path and is not the right place to solve create-time camera compatibility

## Current Camera Creation Flow

Today the create behavior works like this:

1. the management UI posts the new camera metadata to `POST /api/cameras`
2. the camera row is inserted and credentials are stored
3. if the provider is `reolink`, snapshots are enabled, and `network_host` is present, the UI immediately calls `POST /api/cameras/:id/snapshot`
4. the snapshot route forwards host, port, channel, snapshot method, and credentials to `camera-worker`
5. the worker builds `http://<host>:<port>` or `https://<host>:<port>` using a global `REOLINK_USE_HTTPS` flag
6. the worker posts to `/cgi-bin/api.cgi?cmd=Login`
7. the worker then requests `/cgi-bin/api.cgi?cmd=Snap`

This means a "camera create error" is often not a database create failure. It is usually a snapshot bootstrap failure that happens immediately after the row already exists.

## Why The RLC-823S1 Failure Happens

The reported error:

`Reolink token login request failed: HTTPConnectionPool(host='92.112.51.133', port=8080): Max retries exceeded with url: /cgi-bin/api.cgi?cmd=Login (Caused by NewConnectionError("HTTPConnection(host='92.112.51.133', port=8080): Failed to establish a new connection: [Errno 111] Connection refused"))`

This connection takes place because the worker is trying to reach the Reolink web/CGI endpoint for snapshot capture, not the RTSP live-stream path.

What the error means:

1. the failure occurs before credentials or model-specific JSON handling matter
2. the TCP connection to `92.112.51.133:8080` was refused
3. the first problem is reachability or endpoint selection, not bad username/password

Likely causes for a newer camera on a different router:

1. wrong public host or public port saved on the camera row
2. router port-forward missing or mapped to the wrong LAN device
3. camera web interface expects `https` but the worker is forcing `http`
4. HTTP/HTTPS port is disabled on the camera
5. the site does not have a truly inbound-reachable public IP
6. after reachability is fixed, the worker may still be using the wrong snapshot URL variant for the model

## Architecture Gaps

### 1. Camera creation is coupled to immediate snapshot bootstrap

The database supports camera inventory creation. The user workflow still feels fragile because the UI immediately verifies the camera through snapshot capture and surfaces that as part of create success or failure.

Impact:

1. create-time errors blur together persistence problems and camera reachability problems
2. onboarding a site with many cameras becomes noisy and confusing
3. operators do not get a clean "camera saved, verification pending" state

### 2. Per-camera transport settings are incomplete

The model stores host, port, and channel, but the worker still relies on global compatibility settings such as `REOLINK_USE_HTTPS`.

Impact:

1. one camera can require `http:8080` while another requires `https:443` or `https:8081`
2. multi-site onboarding becomes brittle because one worker-wide flag controls all cameras

### 3. `snapshot_method` is not implemented as a real adapter choice

The app and sprint docs already treat `snapshot_method` as meaningful, but the worker does not branch on it yet.

Impact:

1. selecting `rtsp_frame` or `manual` does not change worker behavior
2. newer camera models cannot fall back cleanly when CGI is unavailable or shaped differently

### 4. The worker uses only one CGI snapshot request shape

The worker currently requests `cmd=Snap` with a physical `channel` only. Reolink's current browser-capture guidance recommends logical-channel snapshot URLs first and keeps the simpler physical-channel style as a compatibility path for some earlier models.

Impact:

1. newer or multi-lens models may need a different request structure
2. recorder-attached cameras may need channel interpretation that differs from direct standalone cameras

### 5. There is no explicit camera verification contract

The app can create a camera and can request a snapshot, but there is no separate diagnostic endpoint or structured preflight result for:

1. network reachability
2. HTTP versus HTTPS mismatch
3. bad credentials
4. unsupported CGI behavior
5. fallback-path eligibility

Impact:

1. operators receive generic failures
2. engineers lose clear evidence on whether the problem is network, credentials, or model compatibility

### 6. Test coverage does not protect the compatibility surface

The existing create-route coverage checks inserted defaults, but it does not protect:

1. per-camera scheme selection
2. create-with-bootstrap-failure behavior
3. logical-channel snapshot paths
4. `rtsp_frame` fallback behavior

### 7. `media-relay` is a separate, deferred track

`media-relay` remains correct for the current live-view proof path, but it is one-camera by design today.

Impact:

1. it should not block camera creation fixes
2. multi-camera live relay is its own future task after creation and snapshot verification are stable

## Priority Task List

### P0. Preserve the current return point

1. keep using tag `camera-creation-baseline-2026-04-15` as the implementation rollback anchor
2. record follow-on checkpoints after each milestone, for example:
   `camera-create-p1-decoupled`
   `camera-create-p2-connection-profile`
   `camera-create-p3-reolink-adapter`

### P1. Decouple persistence from verification

Goal:

Camera creation must succeed when the row and credentials are valid, even if verification fails.

Tasks:

1. keep `POST /api/cameras` focused on persistence and assignment
2. move initial verification into an explicit post-create step or background action
3. show UI states such as `created`, `verification_failed`, and `verification_pending`
4. store the last verification result separately from create success

Why first:

1. it immediately improves operator experience
2. it prevents one connectivity issue from feeling like the camera record was never created

### P2. Add a per-camera connection profile

Goal:

Every camera must be able to describe how the worker should talk to it without relying on worker-global transport guesses.

Tasks:

1. add per-camera scheme support such as `http` or `https`
2. keep explicit web port and RTSP port values per camera
3. keep the existing `logical_channel`
4. add a model-profile or device-mode concept where needed, for example:
   `standalone_camera`
   `nvr_channel`
   `home_hub_channel`
5. stop depending on global `REOLINK_USE_HTTPS` for camera-specific access

Why second:

1. the current RLC-823S1 issue can be caused by scheme and port mismatch before any deeper model logic matters

### P3. Make `camera-worker` a real Reolink adapter layer

Goal:

The worker must support a stable Reolink compatibility matrix instead of one hard-coded CGI path.

Tasks:

1. implement `snapshot_method` branching
2. support preferred logical-channel CGI snapshot requests for newer-compatible models
3. keep the physical-channel CGI request as a compatibility fallback
4. add `rtsp_frame` fallback inside the worker only
5. treat `manual` as "store but do not auto-verify"
6. normalize structured error categories returned to the app

Why third:

1. this is the main compatibility layer for newer Reolink cameras while keeping Reolink as the product mainstay

### P4. Add an explicit verification and diagnostics endpoint

Goal:

Operators and engineers should be able to test a camera connection without conflating that with create persistence.

Tasks:

1. add a camera verification route that runs staged checks
2. report whether the failure is:
   `connect_refused`
   `connect_timeout`
   `scheme_mismatch`
   `bad_credentials`
   `cgi_unsupported`
   `snapshot_not_available`
3. persist last verified status and last error summary on the camera record or related status table
4. expose the diagnostic result in the management UI

Why fourth:

1. it shortens troubleshooting time for field setup
2. it gives a path to support more than one router, site, and model reliably

### P5. Expand automated coverage around the real failure surface

Goal:

Protect the new multi-camera creation behavior from regression.

Tasks:

1. route tests for create success even when verification fails
2. worker tests for HTTP and HTTPS per-camera resolution
3. worker tests for logical-channel CGI and physical-channel fallback
4. worker tests for `rtsp_frame` fallback dispatch
5. UI tests for create feedback states

### P6. Defer multi-camera live relay to a separate track

Goal:

Keep live-view scalability work out of the critical path for fixing camera creation.

Tasks:

1. leave `media-relay` as the Sprint 8 one-camera proof path for now
2. open a separate task later for replacing `MEDIA_RELAY_CAMERA_ID` with a multi-camera mapping strategy
3. do not block snapshot onboarding on relay changes

## Suggested First Implementation Slice

The first implementation slice should stay narrow:

1. decouple create persistence from snapshot verification
2. add per-camera `connection_scheme`
3. update `camera-worker` to respect the per-camera scheme
4. add structured verification results for connection refused, timeout, and bad credentials

This slice is enough to make multi-camera onboarding materially more reliable before deeper Reolink model branching is added.

## Implementation Pickup Point

When this work resumes, implementation should begin here and in this order:

1. keep `camera-creation-baseline-2026-04-15` as the rollback anchor
2. do not start with `media-relay`
3. first refactor the app create flow so camera persistence is complete before verification is attempted
4. then add per-camera connection scheme support to the shared camera model and worker request contract
5. then make the worker return structured verification failures instead of generic string-only `502` errors
6. only after that add broader Reolink adapter branching such as logical-channel CGI and `rtsp_frame` fallback

Recommended first implementation surface:

1. `app/dashboard/management/page.tsx`
2. `app/api/cameras/route.ts`
3. `app/api/cameras/[id]/snapshot/route.ts`
4. `lib/types.ts`
5. `camera-worker/models.py`
6. `camera-worker/reolink_capture.py`
7. `camera-worker/app.py`

Recommended first checkpoint after code changes:

1. create camera succeeds with no verification dependency
2. verify action can fail without invalidating the camera row
3. one camera can use `http` while another uses `https`
4. the worker reports a structured `connect_refused` or `bad_credentials` style result

Rationale for this sequence:

1. it removes the largest operator-facing problem first
2. it replaces worker-global transport assumptions with per-camera configuration
3. it creates a stable diagnostic surface before deeper camera-model branching is introduced
4. it avoids mixing camera-create stabilization with live-relay refactoring

## Acceptance Criteria

The first stabilization milestone should be considered complete when:

1. a camera row can be created and assigned to a jobsite even if its verification fails
2. two Reolink cameras on different sites can use different host, port, and scheme settings without changing worker-global transport behavior
3. the UI clearly distinguishes camera creation success from camera verification failure
4. the worker returns structured failure reasons instead of a single generic `502` detail
5. the management workflow provides a repeatable verify or retry action after create

## RTSPS Note

Using RTSPS instead of RTSP is not expected to improve picture quality by itself.

Why:

1. picture quality comes from the source encoding profile, bitrate, frame rate, keyframe interval, and relay transcoding decisions
2. RTSP versus RTSPS changes the transport security layer, not the encoded video quality
3. any quality improvement would have to come from changing stream settings or relay handling, not from encrypting the same stream

Expected effect in this architecture:

1. RTSPS could matter for transport security requirements
2. RTSPS may add compatibility work because the current relay entrypoint defaults to plain `rtsp://...`
3. RTSPS should be treated as an optional follow-on transport feature, not as the fix for inconsistent camera creation

## External Product Notes

Official Reolink guidance currently indicates:

1. non-battery cameras in the "all other cameras" family support CGI, RTSP, and ONVIF either standalone or through NVR/Home Hub
2. HTTP or HTTPS ports must be enabled and must match the URL used
3. logical-channel snapshot URLs are the recommended snapshot form for compatible models, with physical-channel style retained as a compatibility option for some earlier models

These external constraints reinforce the internal direction above: the fix is not a new one-off hard-coded camera configuration, but a clearer per-camera connection profile plus a stronger Reolink adapter in `camera-worker`.
