# Sprint 8 Backend Live Stream Delivery Strategy

## Scope

Sprint 8 live stream work should deliver browser-safe operational viewing for the individual jobsite hero.

It should not:

1. replace the current snapshot-first evidence pipeline
2. feed AI evidence directly from live frames
3. move report generation onto a streaming dependency

The backend must preserve the current rule:

1. live view is a display concern
2. saved snapshots are the report-safe evidence concern

This also means a single created camera may support both behaviors at the same time, but through separate backend paths:

1. live view should flow through a relay-backed browser delivery contract
2. snapshot capture should continue to flow through the existing `camera-worker`
3. report evidence should continue to depend on saved snapshots, not live frames

## Current Backend Baseline

The current architecture already has the correct service boundaries for Sprint 8:

1. the web app owns auth, RBAC, and app-facing routes
2. `camera-worker` already owns provider-specific camera operations such as snapshot capture and PTZ
3. camera metadata already includes `CameraLink`, `stream_protocol`, snapshot method, and capability flags
4. the jobsite hero already understands `streamUrl` plus saved-snapshot fallback

The missing piece is not a new camera model. The missing piece is a production-safe live-stream relay and delivery contract.

Recent carryover cleanup completed before Sprint 8 kickoff:

1. public QR codes now resolve against a canonical deployment host instead of request-local origins such as localhost
2. the public jobsite portal is already anonymously reachable and returns a stable empty-state payload when no finalized published reports exist
3. authenticated jobsite report downloads are now filtered to finalized rows with a real `report_path`
4. Sprint 8 can therefore treat public-report delivery and finalized-artifact filtering as solved baseline behavior rather than open backend blockers

## Recommended Backend Architecture

Use a dedicated media relay service and keep it separate from the current `camera-worker`.

Recommended runtime split:

1. `web`
   - authenticates the user
   - validates camera and site access
   - exposes app-controlled live-view endpoints to the browser
2. `camera-worker`
   - snapshot capture
   - PTZ
   - provider-specific command handling
3. `media-relay`
   - ingests RTSP or other camera-native stream input
   - emits browser-safe HLS output

Recommended first-camera behavior:

1. use the Reolink camera's RTSP stream as relay ingest
2. prefer the Reolink substream for live monitoring where possible
3. keep snapshot capture on the existing CGI snapshot path
4. do not derive report evidence from relay frames in Sprint 8

## Recommended Technology Choice

### Primary recommendation

1. `MediaMTX` as the media relay
2. HLS as the first browser delivery format

Why this is the preferred backend choice:

1. it cleanly separates long-lived media processes from the current request-response camera worker
2. it supports RTSP ingest and HLS output well
3. it avoids forcing the app to own low-level transcoding logic in Next routes
4. it can evolve later toward WebRTC if low-latency viewing becomes necessary

Additional rationale from the current Reolink integration:

1. the existing worker already talks to Reolink cameras through short-lived CGI/token requests for snapshots and PTZ
2. `reolinkapipy` can consume RTSP inside Python, but it still produces a backend-side RTSP/OpenCV workflow rather than a browser-safe stream
3. Reolink officially documents RTSP/CGI support and also warns about stability issues when the same camera is accessed by multiple third-party clients at the same time
4. a relay fan-out model is therefore safer than allowing multiple app viewers or services to hit the camera directly

### Acceptable short-term proof option

1. `go2rtc`

Why it can be acceptable:

1. it is lightweight
2. it can validate the single-camera proof path quickly

Why it is not my first recommendation:

1. `MediaMTX` is the cleaner long-term operational relay choice for a production-facing app service boundary

## Why This Architecture Is More Viable Than Alternatives

### Dedicated relay versus custom FFmpeg inside `camera-worker`

Dedicated relay is better because:

1. live media is a long-lived workload
2. `camera-worker` is currently structured as a short-request service for capture and PTZ
3. mixing those workloads makes the worker harder to scale, debug, and secure

### Dedicated relay versus Python streaming inside `camera-worker`

Dedicated relay is better because:

1. `reolinkapipy` is useful for stream probing and backend diagnostics, but not as a browser-delivery plane
2. Python/OpenCV frame consumption is not the same thing as running a resilient multi-viewer media relay
3. the existing worker should remain available for PTZ and snapshot requests even if live streaming is degraded

### Dedicated relay versus direct browser-to-camera streaming

Dedicated relay is better because:

1. the browser should not see camera credentials
2. the browser should not depend on vendor-specific transport quirks
3. the app should remain the authority for access control

### HLS-first versus WebRTC-first

HLS-first is better for Sprint 8 because:

1. the current product need is operational visibility, not sub-second latency
2. WebRTC requires signaling, TURN, and more difficult infrastructure decisions
3. the current hero portal can deliver user value without that extra complexity

### HLS-first versus MJPEG proxy

HLS-first is better because:

1. MJPEG is inefficient for sustained viewing
2. MJPEG is a weaker path for growth beyond a trivial prototype
3. HLS fits better with browser expectations and future media relay expansion

## Proposed Delivery Contract

The browser should not directly consume raw camera RTSP.

Recommended contract:

1. browser requests live view for a camera through app-controlled routes
2. web app validates the actor can access the site and camera
3. web app returns or proxies a browser-safe HLS manifest path
4. HLS segments are served through the relay path under app control or through tightly scoped internal delivery rules

Recommended first contract:

1. each camera keeps its provider-facing connection details private to backend services
2. the web app exposes an authenticated live manifest route per camera
3. that route maps the selected camera to a relay path
4. the relay handles fan-out to viewers
5. saved snapshot routes remain unchanged

Two viable implementation patterns:

### Pattern A: full app proxy

1. Next routes proxy manifest and segment requests
2. browser only talks to the JT-SWPPP app host

Pros:

1. simplest security story
2. strongest control over access decisions

Cons:

1. more app traffic overhead
2. more pressure on the web service

### Pattern B: app-issued controlled relay URL

1. Next validates access
2. Next returns a short-lived or tightly-scoped relay URL

Pros:

1. reduces proxy load on the web app
2. keeps the relay in the hot media path

Cons:

1. slightly more complex security design
2. requires tighter coordination between app and relay URL policy

For Sprint 8 MVP, Pattern A is the safer first implementation unless performance immediately proves insufficient.

## Single Camera Dual-Mode Operating Model

One camera can and should support both:

1. operational live monitoring
2. saved snapshot evidence capture

The delineation must be explicit in backend behavior:

1. live monitoring path:
   - camera -> media relay -> app-controlled HLS route -> browser
2. snapshot path:
   - app -> `camera-worker` -> camera CGI snapshot -> storage -> app snapshot APIs

This separation matters because:

1. it prevents report evidence from depending on relay uptime
2. it keeps the live path stateless from the report workflow's point of view
3. it allows the same camera to remain useful even if one behavior is degraded

Recommended operational rule for the first Reolink rollout:

1. use the relay for continuous live viewing
2. use direct snapshot capture for still evidence
3. keep PTZ routed through `camera-worker`
4. do not let the frontend confuse relay health with evidence health

## Concrete Backend Rollout

### Step 1: characterize the real Reolink source

1. confirm the camera model and whether it is standalone or NVR-backed
2. confirm RTSP availability and credentials
3. confirm whether main and sub streams are H.264 or H.265
4. choose the first live-view profile, with substream preferred for MVP

### Step 2: stand up the relay service

1. add a dedicated `media-relay` service, preferably MediaMTX
2. configure one named path for one test camera
3. restrict relay exposure to internal/private networking first
4. verify the relay can ingest the camera continuously without involving the browser yet

### Step 3: prove browser-safe output

1. verify the relay emits HLS for the test path
2. verify the HLS path can be consumed by a browser-safe player
3. confirm that the relay path does not leak raw camera credentials

### Step 4: add app-controlled live routes

1. add authenticated Next routes for live manifest access
2. validate actor access to the site and camera before returning stream data
3. choose either:
   - full proxy for MVP
   - or a tightly-scoped issued relay URL if proxy load becomes a problem

### Step 5: preserve the existing snapshot path

1. leave `camera-worker` snapshot capture unchanged
2. leave PTZ unchanged
3. confirm a single camera can still capture snapshots while live view is enabled
4. confirm report evidence still comes only from saved snapshots

### Step 6: add observability and operational guards

1. record whether the camera has a configured live source
2. record whether relay ingest is healthy
3. record whether browser playback has been verified
4. keep these states separate from snapshot verification state

### Step 7: evaluate scale before broadening scope

1. measure whether one relay ingest can support expected concurrent viewers
2. assess whether hero-only live playback is enough
3. only then consider grid playback, multi-camera simultaneous viewing, or WebRTC follow-up

## Sprint 8 Backend Stages

### Stage 1: source validation

1. identify the first camera's real stream source
2. confirm whether that source is RTSP, vendor HLS, or NVR-backed
3. verify the stream can be ingested reliably by the relay

### Stage 2: relay deployment

1. deploy `MediaMTX` as an internal service
2. configure one tested source
3. confirm HLS output is healthy inside the Railway/private network boundary

### Stage 3: app-facing live routes

1. add authenticated live-view routes under the web app
2. validate actor access to `site_id` and `camera_id`
3. proxy or issue the HLS manifest contract

### Stage 4: operational readiness

1. add relay-health and stream-health checks
2. expose enough state for the frontend to distinguish:
   - stream configured
   - stream relay reachable
   - browser playback verified

### Stage 5: post-MVP review

1. measure latency and load
2. decide whether hero-only HLS is sufficient
3. only then evaluate whether WebRTC is worth the extra complexity

## Sprint 8 Backend Acceptance Criteria

1. one tested camera can be viewed from the jobsite hero through an authenticated, browser-safe stream path
2. no browser receives raw camera credentials
3. no AI pipeline depends on live-stream success
4. the existing snapshot capture and PTZ paths continue to work unchanged
5. the saved-snapshot fallback remains available when live playback fails
6. one camera can provide both live monitoring and snapshot capture without collapsing those into the same backend contract

## Deferred By Design

1. multi-camera simultaneous live view as a first-class requirement
2. AI analysis from live frames
3. capture-report evidence directly from the relay output

## Current PTZ Control Path Review

The current Reolink PTZ path is still intentionally simple:

1. the web app sends a PTZ request to the authenticated app route
2. the app route forwards that request to `camera-worker`
3. `camera-worker` performs a fresh Reolink token login
4. `camera-worker` sends the PTZ command
5. timed PTZ actions sleep for a fixed duration and then send `Stop`
6. `camera-worker` logs out the token

In the current worker implementation:

1. pan/tilt, zoom, and preset movement now have worker-side environment defaults instead of code-only constants
2. token login now uses configurable retry/backoff defaults instead of a fixed inline retry tuple only
3. each PTZ action still performs a fresh login, command execution, and logout cycle

This means the control path itself adds some overhead, but it does not fully explain a 20-30 second visual delay in the hero. The much larger source of visible lag is still the HLS playback path and the upstream stream quality/stability.

## Reolink API And Support-Doc Takeaways

Relevant takeaways from Reolink's Python client and support docs:

1. `reolinkapipy` exposes PTZ helpers such as preset movement and calibration-oriented methods, which confirms that Reolink supports more than the minimal `move` and `stop` operations used today
2. `reolinkapipy` also exposes RTSP streaming helpers, but those are backend-side OpenCV/RTSP tools, not browser delivery mechanisms
3. Reolink support explicitly recommends TCP for third-party RTSP stability work
4. Reolink support also recommends tuning stream/quality settings and avoiding access from too many simultaneous clients
5. Reolink calibration is specifically recommended when preset points drift or pan/tilt movement becomes inaccurate

## Current Backend Gaps

1. the worker does a fresh login/logout cycle for every PTZ action
2. the control path does not currently expose or verify calibration state
3. the app-facing relay path is now intentionally video-only for the Sprint 8 hero
4. the Reolink source still shows intermittent RTSP instability over the current network path
5. the HLS transport is good enough for monitoring, but not ideal for precision PTZ visual feedback

## Immediate Optimization Backlog

### 1. Camera-side tuning first

1. keep the live hero on the Reolink substream
2. confirm the substream remains H.264 rather than H.265
3. lower bitrate if needed
4. lower FPS if needed
5. shorten the camera i-frame / keyframe interval so HLS segments can form more consistently

Why first:

1. the relay is already configured for short HLS segments, but the actual segment durations are drifting far beyond that target
2. that usually means the source stream cadence is still the main limiter

### 2. Keep the live hero path video-only

1. the current relay logs show `H264, MPEG-4 Audio`
2. audio is not currently a stated product need for the jobsite hero
3. the relay now repackages the source into a video-only app-facing path
4. keeping audio out of the browser contract reduces muxing churn and removes one more live-playback failure surface

### 2a. Retry transient playlist misses in the app live proxy

1. when the relay briefly loses the RTSP source, MediaMTX can destroy and recreate the HLS muxer
2. during that window, downstream playlist requests such as `main_stream.m3u8` can temporarily return `404`
3. the app live proxy should treat short-lived playlist `404`, `502`, `503`, and `504` responses as transient and retry upstream before surfacing failure to the browser

Why this matters:

1. it lets the app bridge short relay rebuild windows
2. it reduces unnecessary snapshot fallback for outages that are already self-healing
3. it complements frontend HLS recovery instead of making the browser solve every transient relay restart alone

### 3. Make PTZ controls more configurable

1. PTZ speed and duration are now exposed as worker-side environment settings
2. shorter "nudge" durations for fine pan/tilt movement can now be tested without editing code
3. continue to prefer preset movement where possible, because presets are more deterministic than repeated timed nudges

### 4. Add PTZ resilience

1. worker-side Reolink login retry/backoff is now configurable instead of fixed-only
2. intermittent `8080` connection-refused events can now be handled more conservatively by increasing retry/backoff without code edits
3. keep PTZ and snapshot paths independent from relay health

### 5. Evaluate calibration support

1. if the deployed Reolink model supports calibration, add an admin-only maintenance action or at least an operational runbook step
2. use calibration when preset positions drift or movement accuracy degrades

## Architecture Implication Of The 30-Second PTZ Visual Delay

The current delay should be understood correctly:

1. it does not mean PTZ commands are waiting 30 seconds to execute
2. it means the operator is often seeing buffered HLS output that lags the camera's current physical position

That distinction matters.

Under the current architecture:

1. PTZ command latency can be improved somewhat by reducing login overhead, using retries, and tuning command durations
2. visual feedback latency is mostly governed by source stability, keyframe cadence, relay behavior, and HLS buffering

Therefore the correct optimization order is:

1. tune the Reolink source
2. tune the relay path
3. harden PTZ control retries
4. only then decide whether the product requires a lower-latency hero transport such as WebRTC

## Recommended Next Backend Tasks

1. verify and tune the Reolink substream settings in the Reolink client
2. validate the permanently video-only relay path on Railway after camera-side tuning
3. tune the new worker-side PTZ retry/backoff settings against the live Helios camera
4. tune the new PTZ speed/duration settings against real operator movement needs
5. document or add calibration as a maintenance step for PTZ accuracy

## Current Post-Merge Posture On `e2i-dev`

As of `2026-04-20`:

1. `origin/e2i-dev` now points at `6d6f6c8`, the reconciled merge commit that brought the current Sprint 8 working branch onto the shared baseline
2. `origin/handoff/feature-sprint-8-stabilization-2026-04-20` is fully contained in `origin/e2i-dev`
3. the older `origin/feature/sprint-8-jobsite-streaming` ref is still stale relative to the promoted baseline, with `origin/e2i-dev` `3` commits ahead and `5` behind that older branch tip
4. lint and unit tests passed on the reconciliation branch before `e2i-dev` was promoted

Git-level conclusion:

1. the catch-up work is complete for the current working Sprint 8 branch content
2. future live-stream work should start from updated `e2i-dev` or from a fresh feature branch cut from updated `e2i-dev`
3. the remaining divergence is now mostly historical branch drift rather than missing baseline functionality

Product-level conclusion:

1. `e2i-dev` now carries working report-artifact, camera snapshot and PTZ, and env-gated live-view proof code
2. the live relay is still a narrow one-camera proof path and should not be described as a finished multi-camera rollout
3. the baseline branch should still describe streaming as controlled/config-gated rather than as a production-hardened rollout
4. the remaining blockers are runtime source-quality risk and operational hardening, not missing code landing on `e2i-dev`

## Next Session Pickup Point

Recommended next order:

1. tune the Reolink substream settings in the Reolink client:
   - confirm H.264
   - reduce bitrate and/or FPS if needed
   - shorten i-frame / keyframe interval
2. soak-test the video-only relay path after camera-side tuning
3. add retry/backoff around Reolink PTZ login failures in `camera-worker`
4. make PTZ speed and duration configurable instead of hard-coded
5. if HLS still leaves unacceptable PTZ visual lag after source tuning, evaluate WebRTC for the hero only
6. do not spend effort yet on WebRTC/TURN as the default Sprint 8 path
7. do not spend effort yet on full NVR and cross-provider abstraction before the first single-camera proof is tuned

## Implemented Sprint 8 Proof Path

The current Sprint 8 branch now includes a working first-pass relay-backed live-stream proof for the Helios Reolink camera.

Implemented backend/runtime pieces:

1. a dedicated `media-relay` service scaffold now lives in repo under `media-relay/`
2. the relay service is intentionally separate from `camera-worker`
3. the relay is configured to ingest one Reolink RTSP source and emit HLS
4. the web app now exposes authenticated camera live routes under `/api/cameras/[id]/live/...`
5. the web app currently gates the proof path to one configured camera through env
6. the existing snapshot and PTZ flows remain on `camera-worker`

Implemented deployment contract:

1. the web app uses:
   - `MEDIA_RELAY_URL`
   - `MEDIA_RELAY_CAMERA_ID`
   - `MEDIA_RELAY_PATH`
2. the relay service uses:
   - `MEDIA_RELAY_PATH`
   - either `MEDIA_RELAY_SOURCE_URL`
   - or the `MEDIA_RELAY_REOLINK_*` constructor variables
3. the first proof camera is the Helios Reolink camera already used for snapshots

Why this backend structure was chosen:

1. it preserves the existing snapshot/PTZ service boundary in `camera-worker`
2. it keeps long-lived media transport outside the request-response worker
3. it lets the web app remain the access-control boundary
4. it reduces the chance of multiple browsers hitting the camera directly

## Issues Encountered And Resolutions

### 1. Railway could not find the relay service root

Cause:

1. the service was initially pointing at incorrect root/config paths
2. the remote feature branch did not yet contain the new `media-relay` directory

Resolution:

1. use repo-relative Railway paths:
   - `media-relay`
   - `media-relay/railway.toml`
2. commit and push the Sprint 8 branch before redeploying Railway

### 2. The initial MediaMTX image failed to build and launch the wrapper

Cause:

1. `bluenviron/mediamtx:latest` is intentionally minimal
2. it did not support the shell-dependent wrapper flow used by the relay entrypoint

Resolution:

1. switch the relay image to `bluenviron/mediamtx:1-ffmpeg`
2. remove the shell-based build-time chmod step
3. make the entrypoint resolve the actual MediaMTX binary path in-container

Why this was the right fix:

1. the relay still uses the official MediaMTX image family
2. the wrapper can keep generating the one-camera config at startup
3. the service stays simple while remaining deployable on Railway

### 3. The Reolink source path and transport needed tuning

Cause:

1. the first relay constructor used an RTSP path assumption that did not match the final working source behavior cleanly
2. the relay path also needed explicit RTSP/TCP behavior

Resolution:

1. align the Reolink fallback constructor with the intended preview path format
2. pin RTSP ingest to TCP
3. standardize the relay on normal HLS rather than low-latency HLS for the first proof

Why this was the right tradeoff:

1. the product need is operational viewing, not ultra-low-latency media
2. standard HLS is a better fit for a first Railway-hosted proof path

### 3a. The relay republish path still showed repeated DTS churn after source tuning

Cause:

1. the app-facing video-only republish path was still receiving jittery or out-of-order timestamps from the upstream RTSP source
2. those timestamp jumps lined up with browser `404 main_stream.m3u8` windows when the HLS muxer could not maintain a stable public manifest

Resolution:

1. add FFmpeg timestamp-hardening flags to the republish step:
   - `-fflags +genpts+igndts+discardcorrupt`
   - `-use_wallclock_as_timestamps 1`
   - `-copytb 1`
2. keep the republish step video-only and copy-based so the transport remains lightweight

Why this was the right next backend move:

1. the branch had already isolated audio out of the app-facing stream
2. the remaining warnings were now dominated by timestamp churn rather than auth/session failures
3. this is a smaller and safer next step than adding more frontend recovery logic before the relay path is stabilized

### 3b. Copy-based republish still produced visible clock jumps and unstable continuity

Cause:

1. even after timestamp-hardening flags, the copy-based app-facing path still reflected irregular source cadence
2. operators could see the camera timestamp pause and then jump forward several seconds, which means the hero was still receiving unevenly timed frames and segments

Resolution:

1. move the app-facing republish path from `-c:v copy` to a light H.264 normalization encode
2. keep the path video-only
3. force a stable output cadence with configurable `fps` and GOP length
4. keep the source path unchanged so the raw ingest remains available to the relay itself

Tradeoff:

1. this costs more CPU than copy-based republish
2. it may add some latency
3. but for a one-camera Sprint 8 proof it is the more defensible way to test whether the continuity problem is caused by unstable source timing rather than by the hero/player contract alone

### 3c. Normalized republish reduced browser-side failures but did not fully solve cadence jitter

Observed result:

1. after the normalization encode was deployed, the hero could run multiple minutes without the earlier `404 main_stream.m3u8` and `NS_BINDING_ABORTED` pattern
2. the visible camera clock still showed uneven cadence, with brief pauses followed by multi-second jumps
3. relay logs now show the normalized output holding close to real time (`speed` around `0.98x-1.0x`), which is healthier than the earlier muxer-reset pattern but still leaves little margin for encode or source hiccups

Interpretation:

1. the current relay path is materially better than the earlier copy-based path
2. the remaining issue is no longer primarily playlist disappearance
3. the remaining issue is output cadence stability, which should be treated as a relay/source timing and encode-headroom problem before changing more app behavior

### 3d. `hlsAlwaysRemux` was also keeping an unnecessary source-path HLS muxer alive

Cause:

1. the relay config was forcing HLS muxers to stay active for every path, including the internal `helios-reolink-live-source` path
2. that source-path muxer was logging DTS extraction failures even though the browser never needs to read HLS directly from the internal source path

Resolution:

1. switch `hlsAlwaysRemux` back to `no`
2. keep HLS generation on-demand so only actually requested paths pay the muxing cost

Why this is the right correction:

1. the web app only needs the public `helios-reolink-live` path
2. keeping an unnecessary HLS muxer alive on the source path adds load and noise without helping the browser contract
3. MediaMTX documents that HLS is generated only when requested unless `hlsAlwaysRemux` is enabled, so using on-demand remux is the cleaner fit for this one-camera proof

### 4. The live proxy route was dropping to `401` after the short-lived access token aged out

Cause:

1. the route originally depended on the normal authenticated app session only
2. HLS subrequests do not naturally participate in the app's normal browser refresh/retry behavior

Resolution:

1. add a dedicated live-stream session route
2. mint a camera-scoped live-stream cookie before playback begins
3. let the live proxy route accept either a normal authenticated session or that scoped stream cookie
4. exempt the live route from the generic proxy auth gate so it can apply the streaming auth contract itself

Why this was the right fix:

1. it avoids making the live route public
2. it avoids weakening the main auth/session model across the rest of the app
3. it is better suited to long-running HLS playback than the normal short-lived access cookie alone

## Current Backend Status

Current observed backend state:

1. the relay service is launching successfully on Railway
2. the relay is able to bring the Helios stream online and produce HLS
3. the web app is now serving the authenticated live proxy contract from the Sprint 8 branch
4. the earlier one-minute auth dropout has been addressed in code through the scoped live-stream session path
5. transient live-route playlist failures now retry before surfacing to the browser
6. the focused live-route test coverage now matches the current session-based auth design
7. `camera-worker` now supports configurable Reolink login retry/backoff settings
8. `camera-worker` now supports configurable PTZ pan/tilt, zoom, and preset movement settings
9. `media-relay` now republishes a permanently video-only app-facing path for the hero stream
10. the relay republish step now applies timestamp-hardening FFmpeg flags to better tolerate unstable upstream RTSP timing
11. the app-facing relay path now uses a light H.264 normalization encode so the public HLS stream gets steadier frame cadence and keyframe spacing
12. the normalized path appears to have reduced the earlier browser `404` / binding-error pattern, but cadence jitter is still visible in the rendered camera clock
13. the relay keeps on-demand HLS enabled, but currently publishes normalized FFmpeg output directly into the app-facing path after the internal `*-publish` split regressed into repeated `404` / no-stream failures on Railway

Current remaining backend risk:

1. the relay logs still show real upstream instability from the Reolink/network path:
   - request timeouts
   - connection refused events
   - TCP timeouts
   - packet loss and RTP fragmentation warnings

Interpretation:

1. the auth/session issue and the source-stability issue are distinct
2. if the stream now survives the prior auth window but still drops later, the next work should target the camera/network/media settings rather than app auth

## Current Recommended Next Tuning Order

If further instability remains after the stream-session fix is verified:

1. keep the Reolink proof on the substream
2. verify the live stream is H.264, not H.265
3. shorten the camera/NVR keyframe interval and tune bitrate/FPS
4. validate the normalized, timestamp-hardened, permanently video-only relay path against the tuned camera source
5. then tune the new PTZ retry/backoff and motion settings against the live device
6. continue treating the snapshot workflow as independent and authoritative for evidence

## External Reolink Tuning Checklist

The next highest-impact task remains outside the repo.

Target Reolink/NVR changes for the Helios proof camera:

1. keep the live-view profile on the substream / Fluent stream
2. confirm the selected profile is `H.264`, not `H.265`
3. keep the substream resolution at `640x360`
4. lower substream bitrate if the current stream still produces unstable RTSP delivery
5. reduce FPS if needed
6. shorten the i-frame / keyframe interval to roughly `1-2 seconds` so the HLS path can stay closer to live edge
7. disable audio on the substream itself if the camera or NVR exposes that control
8. avoid multiple simultaneous third-party clients hitting the camera while the relay proof is being evaluated

Why this is still the highest-priority prerequisite:

1. it affects drift, muxer rebuild frequency, and PTZ visual lag more than further UI changes
2. it gives the new repo-side hardening work a fair source stream to operate against

## Reolink Tuning Procedure

Use the Reolink Client or NVR monitor for the Helios proof camera:

1. open `Device Settings > Device > Stream`
2. open the `Fluent` / substream settings for the active camera
3. keep resolution at `640x360`
4. confirm `Encoding Format` is `H.264`
5. lower the substream bitrate in small steps until RTP loss and HLS drift improve
6. lower FPS only if bitrate reduction alone is not enough
7. set the `I-frame Interval` / interframe space so a keyframe appears roughly every `1-2 seconds`
8. if the device exposes `Record Audio` or a substream audio toggle, disable it for the live-view substream
9. save the settings and let the camera/NVR restart that stream if needed

Relevant Reolink references:

1. stream settings are configured under `Device > Stream`, with separate `Clear` and `Fluent` controls
2. `I-frame Interval` can be tuned separately for the `Fluent` stream
3. `Bitrate Mode` is configurable in the same general stream settings area
4. Reolink support recommends TCP for third-party RTSP and reducing bitrate / using the fluent stream when frozen or unstable video appears

## Post-Tuning Soak Test

After camera-side tuning:

1. redeploy nothing in the repo first; test the tuned camera against the existing Sprint 8 branch
2. soak-test the Helios hero for at least `15-20 minutes`
3. record whether the relay still logs:
   - `TCP timeout`
   - repeated RTP packet loss
   - repeated `Non-monotonic DTS`
   - large HLS segment-duration drift
4. verify whether PTZ visual delay shrinks materially after the tuned source is in place

## Post-Tuning Relay Decision Gate

Only after the tuned-source soak test:

1. if drift and DTS warnings drop to an acceptable level, keep the current relay wrapper unchanged
2. if the stream is still online but FFmpeg continues to emit repeated timestamp warnings even after the current hardening pass, reassess the exact FFmpeg output cadence settings or the need for an even stricter re-encode profile
3. if the stream still suffers frequent RTSP timeouts and muxer rebuilds, continue source/network tuning before adding more frontend complexity

The next repo-side relay hardening candidate, if needed, is:

1. refine the FFmpeg output cadence settings on the normalized relay path
2. consider making the normalized output explicitly constant-frame-rate (`CFR`) instead of relying on the current normalization pass alone
3. consider shortening the public GOP length from `2s` to `1s` if cadence is steadier but the hero still drifts too far between keyframes
4. if relay `speed` continues hovering too close to `1.0x`, consider lowering encoder cost with `MEDIA_RELAY_OUTPUT_PRESET=ultrafast`
5. keep those as follow-up steps only if the tuned source still produces persistent cadence jitter after the current hardening pass

## Current Cadence-Focused Optimization Direction

## Failure Correlation Map

The current Sprint 8 stream failures are not independent. They form a mostly linear chain:

1. upstream RTSP instability shows up first as `connect refused`, `TCP timeout`, and `RTP packets lost`
2. once packets are lost or delayed, the relay receives incomplete or damaged video units, which then surface as `decode error` and `corrupt decoded frame`
3. damaged or out-of-order frames then disturb timestamp order, which surfaces as `Non-monotonic DTS`
4. unstable DTS and reordered frames then make it harder for MediaMTX and FFmpeg to build a clean HLS timeline, which surfaces as:
   - `muxer error: unable to extract DTS: too many reordered frames`
   - `segment duration changed from Xs to Ys`
5. once the public HLS timeline becomes inconsistent enough, the browser starts seeing playlist misses like `404 main_stream.m3u8`
6. once the playlist or segment contract breaks, the browser cancels in-flight segment requests, which surfaces as `NS_BINDING_ABORTED`, frozen last-frame playback, or forced player restart

Direct correlations:

1. `RTP packets lost` is the clearest upstream source-path problem and is a direct precursor to `decode error` and `corrupt decoded frame`
2. `TCP timeout` and `connect refused` are higher-severity variants of the same upstream instability and often force muxer rebuilds or stream re-entry
3. `Non-monotonic DTS` and `too many reordered frames` are usually not separate root causes; they are the relay-visible effect of unstable incoming frame order and timing
4. `segment duration changed` is a downstream result of unstable keyframe cadence and timestamp order, not usually the first thing to fix directly
5. browser `404` and `NS_BINDING_ABORTED` are last-mile symptoms of the upstream/relay timeline becoming inconsistent

Operational interpretation:

1. if `RTP packets lost`, `TCP timeout`, and `decode error` remain active, browser-side fixes alone will not make the stream reliable
2. if relay `speed` hovers too close to `1.0x` or falls below it while the source is already unstable, the normalization path has too little headroom and becomes more likely to amplify cadence problems instead of smoothing them
3. that means source delivery stability and relay headroom should be addressed before adding more browser complexity

## Ordered Task Priority For Current Streaming Instability

Treat the remaining work in this order:

1. reduce upstream source instability first
   - keep evaluation on the `Fluent` / substream path
   - keep `H.264`
   - keep audio off
   - keep concurrent third-party viewers off the same camera while testing
   - continue bitrate / keyframe tuning because `RTP packets lost`, `TCP timeout`, and `connect refused` are still the earliest root-cause signals in the chain
2. restore relay encode headroom second
   - the normalized relay path is now the right architectural direction, but the latest logs show periods where FFmpeg drops below real-time speed
   - reduce encoder cost before tightening cadence rules further
   - the current next correction is to run the normalized relay path at `MEDIA_RELAY_OUTPUT_PRESET=ultrafast`
3. make the normalized output cadence stricter only after headroom is healthier
   - if packet loss remains lower but cadence still pauses/jumps, make the public output explicitly `CFR`
   - if needed after that, shorten the public GOP from `2s` to `1s`
4. keep browser recovery as the final containment layer, not the first fix
   - browser auto-restart and playlist retry are still useful
   - they should catch brief relay outages, but they should not be asked to mask persistent source corruption
5. reassess transport choice only after the above
   - if the source is cleaner and the relay is keeping pace but PTZ visual delay is still unacceptable, that is the right time to reassess HLS versus WebRTC for the hero

Task dependency summary:

1. source delivery stability -> relay timestamp stability
2. relay headroom -> public cadence stability
3. cadence stability -> fewer browser `404` / `NS_BINDING_ABORTED` failures
4. only after those improve can frontend watchdog behavior and eventual transport choice be evaluated fairly

Current relay headroom milestone:

1. the default normalized relay preset has been lowered from `veryfast` to `ultrafast` so Railway deploys pick up the cheaper encode path even without a manual env override
2. this change is meant to buy more real-time headroom before adding stricter cadence rules like explicit `CFR`

Current relay topology correction:

1. the app-facing relay path still uses direct camera normalization through FFmpeg
2. the short-lived internal `*-publish` split experiment has been removed again
3. Railway logs showed the public path repeatedly failing with:
   - `no stream is available on path '<path>-publish'`
   - `bad status code: 404 (Not Found)`
4. that means the split topology created a new steady-state failure mode that was worse than the collision it was meant to avoid
5. the relay now publishes normalized output directly back into the app-facing HLS path again

Current recommended order for the remaining cadence issue:

1. keep the normalized video-only relay path in place because it appears to be the right public-path contract
2. keep direct publishing into the app-facing path until a more reliable relay-internal decoupling pattern is proven
3. continue source-side tuning first while upstream decode and RTP-loss warnings remain visible
4. if cadence jitter remains after source tuning and the direct-ingest relay path is stable, make the normalized output explicitly `CFR`
5. if the relay still runs too close to real time, reduce encoder cost with `MEDIA_RELAY_OUTPUT_PRESET=ultrafast`
6. if visual drift still remains even with healthier cadence, shorten the public GOP to `1s`

Rationale:

1. the current normalized relay path appears to be solving continuity better than the earlier copy-based path
2. the remaining issue is now finer-grained pacing, not wholesale stream disappearance
3. that means the next useful adjustments are output-cadence and encode-headroom adjustments rather than more auth or playlist-retry work

## Current HLS Decision Gate

The bounded HLS-only evaluation is now closed for Sprint 8 planning purposes.

Assessment:

1. the branch is reverting to HLS as the active runtime contract so the team can carry a minimum viable expected behavior path forward without waiting on TURN infrastructure approval
2. the remaining HLS-only follow-up ideas, such as explicit `CFR`, remain optional tuning work rather than current transport-migration work
3. WebRTC is now documented as deferred follow-up rather than active implementation scope

## Merge And Branch Recommendation

Current branch posture:

1. keep Sprint 8 and Sprint 9 live-stream hardening on a fresh branch from updated `e2i-dev`
2. treat `e2i-dev@6d6f6c8` as the new baseline for follow-up relay and camera-stabilization work
3. keep the stale local `JT-SWPPP-sprint5-ui` worktree out of the promotion path until it is refreshed or retired
4. use the rollback tag `e2i-dev-pre-stream-reconcile-2026-04-20` if the shared branch ever needs to be rewound to the pre-merge state

Recommended next branch strategy:

1. refresh any local `e2i-dev` worktree to `origin/e2i-dev`
2. cut the next streaming hardening branch from updated `e2i-dev`
3. keep deferred WebRTC or deeper relay experiments isolated on new feature branches rather than continuing from stale pre-merge worktrees
4. use the reconciliation tag `reconcile-e2i-dev-current-working-2026-04-20` as the clean signpost for future compare work

## Current HLS Outcome

Observed outcome after the bounded HLS-only hardening round:

1. auth/session handling is no longer the primary failure point
2. relay normalization improved some failure modes and removed earlier avoidable churn
3. the normalized relay path now often runs at or slightly above real time for sustained stretches
4. however, the hero still black-screens, freezes, and cycles through playlist recovery when the live path disappears
5. the remaining failures now look like a combination of:
   - unstable upstream camera delivery
   - HLS playlist/segment sensitivity under that instability
   - the inherent mismatch between HLS and an interactive PTZ-centric hero

Assessment:

1. one additional HLS-only step still exists with limited value: explicit `CFR`
2. that step is more likely to improve pacing than to eliminate the collapse/recovery pattern
3. given the current stakeholder constraints, HLS-only work is the active hero strategy for now, while WebRTC is deferred

## Latest MVEB Relay Correction

The latest deployed failure pattern changed the immediate priority again.

Observed failure:

1. the browser was repeatedly requesting `index.m3u8` and receiving `404`
2. MediaMTX logs showed the HLS muxer for `helios-reolink-live` being created and immediately destroyed with `no stream is available on path`
3. relay logs also showed the FFmpeg publisher session being torn down with `not in use` or breaking after upstream corruption slowed the path enough to trip a `Broken pipe`

Current corrective posture:

1. keep HLS as the active runtime transport
2. stop treating cadence normalization as the first priority
3. restore a continuity-first relay path so the hero can reach minimum viable expected behavior

Current active relay tradeoff:

1. the relay now keeps `hlsAlwaysRemux` enabled again for the single public path
2. the relay now republishes video-only output with `-c:v copy` instead of a light H.264 normalization encode
3. the local publish leg remains RTSP/TCP
4. relay read/write timeouts are widened so brief source stalls are less likely to collapse the app-facing path immediately

Why this is the right tradeoff for MVEB:

1. the browser cannot recover from `404` playlists if the relay path is not present at all
2. the current decode/encode normalization leg is proving more fragile than helpful on the present source quality
3. a slightly rougher but continuously present HLS path is more valuable for Sprint 8 than a cleaner cadence path that keeps disappearing entirely

## Current MVEB Continuity Additions

The latest relay hardening pass adds two low-risk MediaMTX features to help separate path-availability failures from source-quality failures.

What changed:

1. the public path now sets `alwaysAvailable: true` with an offline `H264` track so MediaMTX can continue serving a playlist even while the RTSP source is reconnecting
2. the relay now enables MediaMTX metrics by default on `:9998`

Why these changes matter:

1. recent browser failures were dominated by repeated `index.m3u8` `404`, which means the hero was losing the path entirely before the player could even attempt recovery
2. `alwaysAvailable` is meant to reduce that failure mode by keeping the path present
3. metrics give the team a way to inspect session churn, packet counts, and path availability from inside Railway without changing the browser contract

Current interpretation:

1. `127.0.0.1:8554` remains the correct local publish target because FFmpeg is publishing back into the MediaMTX listener inside the same relay container
2. the more suspicious ports in the recent logs are upstream camera-side failures such as `Connection refused` on the Reolink RTSP port `554`
3. if `alwaysAvailable` reduces browser `404` while metrics still show upstream churn, that is strong evidence the remaining issue is source-side rather than app-route or Railway-port misconfiguration

## Current HLS Retention Posture

One additional low-risk mitigation is now in place: a wider HLS retention window.

What changed:

1. the relay now exposes env-driven `hlsSegmentCount` and `hlsSegmentDuration`
2. the default segment count is increased from `3` to `6`
3. the default minimum segment duration remains `2s`

Why this helps:

1. it does not repair missing or corrupt upstream frames
2. it does reduce the chance that a browser retry lands on a playlist whose older segment references have already rotated away
3. it gives the hero a larger valid history window while still keeping the path relatively close to live

Tradeoff:

1. this is a retention and recovery improvement, not a source repair
2. if the relay has no valid upstream timestamps to work with, HLS can still fail to build clean segments
3. if the camera keeps refusing RTSP connections or emitting broken DTS, the remaining fix still has to happen upstream

## Deferred WebRTC Pathway

WebRTC remains the most plausible future transport upgrade for the hero, but it is now explicitly deferred from the active Sprint 8 runtime scope.

Why it remains attractive:

1. the bounded HLS round produced useful relay/auth infrastructure, but HLS still showed playlist churn, black-screen recovery loops, and PTZ-visible delay
2. those remaining user-facing issues are exactly the class of problems where `WebRTC` is usually a better fit:
   - lower latency
   - tighter PTZ feedback loop
   - less dependence on playlist and segment recovery
3. the existing Sprint 8 architecture already separates:
   - camera control and snapshots
   - relay transport
   - app auth and hero rendering
   so the transport can change later without rewriting the whole feature

What was learned from the WebRTC slice:

1. same-origin WHEP proxying from the app to the relay is feasible
2. browser signaling reached the relay, but the browser then failed with `ICE failed, add a STUN server`
3. that means signaling was not the blocker; peer connectivity was
4. MediaMTX guidance indicates the next required levers are:
   - `webrtcAdditionalHosts`
   - reachable UDP or TCP WebRTC listeners
   - STUN or TURN through `webrtcICEServers2`
5. the current hosted environment makes direct ICE less reliable because the app can be publicly reached over normal HTTPS while the media relay still needs publicly reachable ICE candidates for the browser to connect media

TURN assessment collected during this spike:

1. a TURN service is the most likely requirement for reliable WebRTC in this deployment shape
2. Reolink camera credentials are unrelated to TURN and should never be reused for ICE configuration
3. the main app URL is also not the TURN host
4. the more dependable architecture is:
   - keep `media-relay` on Railway
   - run TURN as a separate authenticated service
   - point MediaMTX at that TURN service

Why TURN is better outside Railway:

1. Railway public networking is centered on HTTP/HTTPS, while non-HTTP exposure relies on TCP proxying
2. TURN is operationally cleaner when it has its own stable public host and known port behavior
3. keeping TURN separate avoids overloading the app or relay services with yet another transport concern
4. a stakeholder-controlled VM or managed TURN offering can still be secured properly:
   - dedicated host
   - authenticated TURN only
   - limited firewall surface
   - no camera credentials exposed

Why WebRTC is deferred for now instead of continued immediately:

1. stakeholder approval is not in place to stand up non-Railway infrastructure on their behalf
2. continuing the WebRTC slice without TURN would likely consume more time without changing the current failure mode
3. the sprint still needs a minimum viable expected behavior path that can be carried forward now
4. therefore the branch is reverting to HLS as the active transport while preserving this WebRTC/TURN analysis as the next-step design path if stakeholder approval is granted later

## Edge Ingest Candidate

An edge device near the camera remains the strongest architecture option for reducing first-mile RTSP instability without changing the app-facing browser contract.

Recommended edge pattern:

1. place a small always-on device on the same LAN as the camera or NVR
2. have that device pull `rtsp://.../Preview_01_sub` locally instead of asking Railway to pull RTSP across the public internet
3. republish a stabilized upstream feed from that edge device to the cloud relay
4. keep the browser pointed at the same authenticated app proxy routes

What can count as an edge device:

1. a small mini-PC or Raspberry Pi class device
2. a router or gateway device, if it can:
   - stay on the same local network as the camera
   - maintain a reliable tunnel or VPN back to the cloud side
   - run a lightweight relay or watchdog itself, or host one on an attached local device

Why this is likely to help:

1. the current weakest link is the long public RTSP pull from Railway to the camera
2. logs continue to show source-side timing irregularity, RTSP refusal, DTS discontinuity, and long HLS segment drift
3. moving ingest closer to the camera removes the most fragile part of the path and should reduce the number of full session collapses seen by the cloud relay

Current assessment:

1. this is an explicit next-architecture candidate, not an active Sprint 8 dependency
2. if stakeholder approval exists for on-site networking equipment, edge ingest should be treated as the highest-value infrastructure upgrade before more transport churn
3. if no such device is available yet, the current branch should keep improving relay-side restart behavior and frontend recovery while documenting the edge option clearly

## Session Restart Control Assessment

Current state:

1. there is now a real relay-side liveliness check through MediaMTX metrics
2. the app exposes `/api/cameras/<id>/live/status`, which reports whether the relay path is ready and whether a publisher session is currently active
3. the browser polls that endpoint and uses it as an advisory signal for fallback decisions
4. the relay now supervises FFmpeg directly and can kill/restart the publisher process when the MediaMTX publisher session disappears while FFmpeg is still alive

What is not currently present:

1. there is no app API that directly creates a new RTSP session on demand
2. there is no app API that directly restarts the `media-relay` Railway service
3. the existing `/live/session` route only creates the live-stream auth cookie; it does not control MediaMTX or FFmpeg

Why a direct `create new RTSP session` API is not the first recommendation:

1. the RTSP session is currently owned by the FFmpeg publisher process inside `media-relay`
2. the browser should not be the component that decides when to restart a backend publisher
3. multiple viewers could create restart storms if session control is pushed too far toward the app edge

Possibility of restarting the whole Railway service:

1. Railway does support service restart or redeploy operations through:
   - Railway CLI `restart`
   - Railway CLI `redeploy`
   - deployment actions
   - the Railway Public API for deployment management
2. that means a coarse-grained service restart path is feasible if needed
3. however, restarting the whole service is heavier than restarting only the publisher process:
   - all relay readers are disrupted
   - HLS muxers are torn down and rebuilt
   - service restart latency is higher than a local FFmpeg supervisor recycle
4. therefore, service restart should be treated as a fallback operations lever, not as the normal session-recovery mechanism
5. Railway restart policy by itself is also not sufficient for the current failure class, because the service often remains alive while only the internal publisher session has died

Recommended restart-control order:

1. first choice: local publisher supervision inside `media-relay`
2. second choice: an internal authenticated restart action that tells the relay supervisor to recycle FFmpeg immediately
3. last choice: Railway service restart or redeploy, either manually or through an internal operator-only tool

Guardrails if a restart action is ever added:

1. keep it server-only and operator-authenticated
2. rate-limit it to prevent restart storms
3. never expose raw Railway tokens or camera credentials to the browser
4. treat whole-service restart as an emergency recovery action, not normal session management

Reference material:

1. MediaMTX hooks: https://mediamtx.org/docs/usage/hooks
2. MediaMTX metrics: https://mediamtx.org/docs/usage/metrics
3. MediaMTX always-available streams: https://mediamtx.org/docs/usage/always-available
4. Railway restart CLI: https://docs.railway.com/cli/restart
5. Railway redeploy CLI: https://docs.railway.com/cli/redeploy
6. Railway deployment actions: https://docs.railway.com/deployments/deployment-actions
7. Railway deployment management via Public API: https://docs.railway.com/guides/manage-deployments

## End-Of-Day Sprint 8 Backend State

Current milestones completed on `e2i-dev`:

1. app-controlled authenticated HLS proxy route for the hero
2. relay-side HLS path with MediaMTX
3. `alwaysAvailable` offline segment behavior to reduce hard playlist disappearance
4. wider HLS segment retention window for short recovery attempts
5. relay metrics enabled and consumed by the app
6. browser-visible live-session health route
7. fail-open probe behavior so missing metrics no longer black-screen the hero by themselves
8. relay-side FFmpeg publisher supervision that detects dead publisher sessions and restarts FFmpeg without waiting only on passive hook restarts

Current backend gaps:

1. the camera source still shows timing irregularity and intermittent RTSP instability
2. no direct internal control endpoint exists yet to request a fast publisher recycle from the app layer
3. no edge ingest device is in place yet
4. no coarse-grained Railway restart action is wired into an internal operator-only workflow

Current backend issues still unresolved:

1. HLS segment duration still drifts far beyond the configured `2s` target when source timing degrades
2. the local RTSP publisher session can still time out when the camera stalls long enough
3. the hero can still fall into black/offline periods before the relay fully re-establishes a publisher session
4. source-side refusal or timing discontinuity continues to dominate the failure chain more than app-route or auth issues

## Next Backend Priority List

Recommended order for the next code session:

1. verify the new relay-side FFmpeg supervisor in deployed Railway logs
   - confirm whether dead publisher sessions are now recycled faster than before
   - confirm whether the black-screen window after session termination is materially shorter
2. add a relay-control fallback path only if supervision is still not enough
   - prefer an internal publisher-recycle action before a full-service restart
   - only consider Railway service restart after that
3. improve frontend/live UX around reconnect windows
   - keep the hero in a reconnecting state longer before declaring offline
   - auto-resume when a new publisher session appears
4. decide whether an edge device or gateway can be deployed near the camera
   - if yes, treat edge ingest as the highest-value infrastructure follow-up
5. continue gathering source-quality evidence
   - no concurrent Reolink UI viewing during tests
   - VLC soak against the exact RTSP URL
   - compare source behavior against relay session churn

Stop conditions for the next session:

1. if relay supervision materially reduces dead-air time, keep iterating in the current cloud-pull architecture
2. if session churn remains dominated by source instability, stop spending large effort on browser-side work and move the decision to edge ingest or infrastructure change
