# Sprint 8 Frontend Live Stream Hero Strategy

## Scope

Sprint 8 live stream work is an operational viewing feature for the individual jobsite hero portal.

It is not:

1. an AI evidence feature
2. an inspection report generation feature
3. a replacement for the saved-snapshot workflow

The current snapshot-first evidence path remains the source of truth for report-safe imagery.

## Current Frontend Baseline

The current branch already has the correct starting point for a Sprint 8 live-view milestone:

1. the jobsite hero already renders through `VideoPlayer`
2. the hero already accepts `streamUrl`
3. the hero already falls back to the latest saved snapshot if live playback is unavailable
4. the camera cards already expose readiness labels that distinguish live-view state from snapshot state
5. the jobsite page already treats live monitoring and report-safe saved snapshots as separate concepts

This means Sprint 8 does not need a frontend re-architecture. It needs a stronger live-view transport contract.

Recent carryover cleanup completed before Sprint 8 kickoff:

1. QR codes now resolve to the deployed public jobsite portal instead of localhost-only origins
2. the public portal already serves an anonymous empty-state when a jobsite has no finalized published reports yet
3. the jobsite `Downloadable Reports` tab now excludes draft and unfinished report shells
4. the jobsite-page report handoff now uses the audit workspace query parameters that the current audit route actually expects

## Recommended Frontend Delivery Contract

The browser should consume a browser-safe HLS stream for the hero portal.

Recommended frontend behavior:

1. the app requests a live-view URL for the selected camera from app-controlled routes
2. the browser plays HLS through `hls.js` when native support is missing
3. Safari can use native HLS playback when available
4. if the live stream does not become playable, the hero falls back to the latest saved snapshot
5. the UI continues to label the fallback state clearly as `Saved Snapshot`

Recommended `streamUrl` contract for Sprint 8:

1. the frontend should no longer assume `streamUrl` is a raw camera URL
2. the preferred contract is an app-controlled HLS manifest URL for a specific camera
3. the browser should only ever receive:
   - an authenticated JT-SWPPP manifest route
   - or a tightly-scoped app-issued relay URL
4. raw RTSP camera URLs should remain backend-only

## Recommended Technology Choice

### Primary choice

1. `hls.js` in the frontend player
2. HLS manifest and segment delivery from an app-controlled backend contract

Why this is the preferred frontend choice:

1. it fits the current `VideoPlayer` contract with the least UI churn
2. it works with the current snapshot fallback model
3. it avoids pushing raw RTSP or camera credentials into the browser
4. it keeps the player architecture understandable for admins and inspectors

### What the frontend should not do

1. do not talk directly to RTSP camera endpoints
2. do not treat live frames as report evidence
3. do not require WebRTC in the first Sprint 8 milestone
4. do not block the hero on streaming success; always preserve the saved-snapshot fallback

## Single Camera Using Both Live View And Snapshots

Yes. A single created camera should support both behaviors.

That is the correct product model for Sprint 8:

1. the same camera can provide operational live viewing in the hero
2. the same camera can continue to provide saved snapshots for report-safe evidence
3. these are separate user experiences and must stay separate in both UI and backend routing

Frontend delineation in the current `jobsite[id]` page should remain:

1. the hero player is the live-view surface
2. the `LIVE` badge means the browser is actively rendering the stream
3. the `SAVED SNAPSHOT` badge means live playback failed or is unavailable and the hero is using the last captured still
4. the snapshot gallery and report-evidence selection area remain the place where saved stills are reviewed and attached to draft reports

The important UX rule is:

1. live view is for monitoring
2. saved snapshots are for evidence

Sprint 8 should not blur those labels.

Recommended UI interpretation for one dual-mode camera:

1. hero video region: operational live stream
2. player controls: PTZ and manual `Capture Snapshot`
3. readiness badges: keep `snapshot`, `liveView`, and `control` as separate states

This means one camera can support both behaviors without confusing the user, because the UI already has separate surfaces for:

1. playback
2. evidence curation

## Why HLS-First Is More Viable Than Alternatives

### HLS-first versus direct RTSP

HLS-first is better because:

1. browsers do not cleanly support RTSP
2. HLS fits the app's existing browser and proxy patterns
3. HLS keeps the browser on a web-native transport

### HLS-first versus direct camera HLS URLs

App-controlled HLS is better because:

1. the browser should not need vendor-specific camera endpoints
2. the app should own auth and access decisions
3. the team can replace the relay layer later without rewriting the hero UI

### HLS-first versus WebRTC-first

HLS-first is better for Sprint 8 because:

1. the product need is operational viewing, not ultra-low-latency interaction
2. WebRTC adds signaling, NAT traversal, and TURN complexity too early
3. HLS is enough to validate real customer value on the hero portal

### HLS-first versus MJPEG

HLS-first is better because:

1. MJPEG is bandwidth-heavy
2. MJPEG is less scalable for multiple concurrent viewers
3. HLS is a better long-term browser delivery contract

## Frontend Implementation Stages

### Stage 0: scope lock

1. support only the jobsite `focus` hero in the first milestone
2. keep grid cards on the current conservative preview behavior
3. do not change inspection, audit, or report-evidence workflows as part of the first streaming slice

### Stage 1: player upgrade

1. extend `VideoPlayer` to detect HLS URLs
2. use `hls.js` when the browser cannot natively play HLS
3. preserve the current saved-snapshot fallback behavior
4. treat the stream as playable only after the video element actually begins playback

### Stage 1 exit criteria

1. the player can consume a known-good HLS manifest
2. fallback still works when the manifest is unreachable or playback errors
3. the player still supports the existing no-stream and saved-snapshot states

### Stage 2: hero live-view state treatment

1. show `Live` only after the stream becomes playable
2. keep `Saved Snapshot` labeling when fallback is active
3. expose a concise stream failure message only when useful
4. do not present live-stream failure as a report or evidence failure

### Stage 2 exit criteria

1. admins can tell whether they are seeing live video or a saved still
2. snapshot capture controls remain available even when live playback fails
3. the hero does not collapse into an ambiguous blank state

### Stage 3: jobsite page integration

1. keep live view limited to the focus hero first
2. leave grid cards on the current conservative behavior unless performance proves acceptable
3. do not couple snapshot selection or AI workflows to live-view state
4. keep report-safe snapshot review in the existing media workspace instead of adding redundant status chrome beneath the hero

### Stage 3 exit criteria

1. the hero remains the only first-class live-view surface
2. the snapshot evidence workflow remains visually separate below the hero
3. no report page or public portal behavior changes are introduced by streaming work

### Stage 4: readiness and observability

1. refine readiness labels so operators can distinguish:
   - stream configured
   - relay reachable
   - browser playback verified
2. keep the current snapshot readiness independent from live readiness

### Stage 4 exit criteria

1. a camera can be understood as:
   - stream configured but not yet verified
   - relay healthy but browser playback unverified
   - fully verified for live view
2. a camera can still be snapshot-ready even if live view is not healthy

## Concrete Frontend Rollout

1. keep the current `jobsite[id]` hero and snapshot sections unchanged in layout for the first slice
2. introduce `hls.js` and update `VideoPlayer` to support HLS manifests
3. point the selected camera's `streamUrl` at an app-controlled HLS route, not a raw RTSP URL
4. verify the hero can play one known Reolink-backed stream
5. confirm that live failure still falls back to the latest saved snapshot
6. confirm that `Capture Snapshot` still uses the existing snapshot path and not the live stream
7. refine readiness labels only after end-to-end playback is working
8. only then evaluate whether grid-card live playback is worth the extra load

## Sprint 8 Frontend Acceptance Criteria

1. one tested camera can play in the jobsite hero through a browser-safe stream contract
2. the hero falls back to the latest saved snapshot when playback fails
3. no browser-visible camera credentials are introduced
4. no AI or report workflows depend on live stream success
5. current saved-snapshot and snapshot-selection behavior remains unchanged

## Next Session Pickup Point

Start Sprint 8 by answering these concrete frontend questions:

1. should the first milestone support only the hero `focus` view, or both hero and grid cards
2. should live-view delivery be proxied fully through Next routes, or should Next issue a short-lived app-controlled HLS URL
3. what exact stream type does the first real test camera provide today
4. what `VideoPlayer` changes are required to add `hls.js` without regressing the current snapshot fallback

Immediate next frontend task order:

1. inspect one real camera's current stream source and browser compatibility
2. define the app-controlled HLS `streamUrl` contract the hero should consume in Sprint 8
3. wire `hls.js` into `VideoPlayer`
4. verify fallback and readiness states on the jobsite hero before expanding any scope
5. preserve the current evidence surfaces exactly as they are unless a streaming-specific UX problem is proven

## Sprint 8 Starting Assumptions

1. QR/public-portal routing is no longer part of the Sprint 8 streaming scope
2. downloadable report surfaces are expected to show only completed PDF artifacts
3. live-stream work should begin from the current hero-player and snapshot-fallback baseline, not from earlier report-workspace gaps that have now been resolved
4. one camera may support both live-view monitoring and saved-snapshot evidence, but the UI must continue to label those as separate behaviors

## Implemented Sprint 8 Proof Path

The current Sprint 8 branch now includes a working first-pass live-stream proof for the Helios Reolink camera.

Implemented frontend behavior:

1. the `jobsite[id]` focus hero now requests an app-controlled HLS manifest for the configured proof camera instead of trying to play raw RTSP directly
2. `VideoPlayer` now uses `hls.js` for HLS playback when native browser HLS support is not available
3. the focus hero still falls back to the latest saved snapshot when live playback fails
4. the saved-snapshot evidence surfaces below the hero remain unchanged
5. transient relay playlist `404` events are now treated as recoverable HLS network faults before the hero falls back to the saved snapshot

## Current Runtime Observation

The current Helios proof path is functional, but the Reolink source still shows intermittent upstream instability:

1. RTSP connection refusals during relay startup
2. periodic RTP packet loss
3. muxer teardown and recreation when the relay loses the source briefly

When that happens, the browser can temporarily receive `404` responses for sub-playlists like `main_stream.m3u8` while the relay recreates the HLS muxer.

The frontend should treat that as a short-lived live-stream recovery event, not as immediate proof that live view is permanently unavailable.

## Latest Frontend Recovery Adjustment

The latest live-player hardening does two things:

1. `hls.js` network recovery attempts are reset after successful manifest, level, and fragment loads
2. the raw `<video>` element no longer forces an immediate snapshot fallback during HLS playback; `hls.js` owns recovery for temporary manifest and segment failures
3. the player now biases itself closer to the live edge with tighter live-sync and buffer settings so the hero does not silently drift further behind real time during long viewing sessions

Rationale:

1. temporary relay `404` responses can happen while the HLS muxer is being recreated
2. clicking `View Live Feed` already proved that a player re-entry path could reacquire the stream
3. the player should therefore tolerate a short relay interruption before declaring live playback failed
4. the player should also avoid accumulating unnecessary buffer when the product goal is operational monitoring rather than smooth time-shifted playback

This keeps snapshot fallback as the safety net, but avoids switching too aggressively when the relay is already recovering on its own.
5. grid-card camera previews remain on the conservative non-relay path for this first milestone
6. the focus hero now supports an explicit operator-controlled toggle between `View Live Feed` and `View Snapshot`
7. selecting `View snapshot` from the snapshot gallery now actually replaces the live feed in the hero with the chosen still image
8. PTZ commands now switch the hero back to live view automatically so operators can watch camera movement in the live stream
9. returning to `View Live Feed` now intentionally reinitializes the player so the hero can recover from stale HLS subplaylist state after mode switches or PTZ-driven repositioning

Implemented routing and session behavior:

1. the hero now initializes a dedicated live-stream session before HLS playback begins
2. the browser receives a camera-scoped live-stream cookie for the live route instead of depending only on the short-lived app access cookie
3. authenticated HLS subrequests now include credentials consistently
4. the live route now accepts either a normal authenticated app session or the scoped live-stream session cookie

Why this frontend approach was chosen:

1. it preserves the existing hero and fallback UX instead of forcing a new streaming-only screen
2. it keeps saved snapshots visibly separate from live monitoring
3. it avoids exposing raw camera or relay details directly to the UI
4. it fixes the observed one-minute auth expiry problem without coupling long-running playback to standard dashboard fetch behavior

## Issues Encountered And Resolutions

### 1. Live playback initially never appeared on the deployed hero

Cause:

1. the Railway web app service was still deploying `e2i-dev`, which did not yet contain the Sprint 8 live-view code at that point in time

Resolution:

1. point the web app Railway service to `feature/sprint-8-jobsite-streaming` for the Sprint 8 proof run
2. after the April 20, 2026 reconciliation merge, treat updated `e2i-dev` as the baseline branch for Railway smoke testing and follow-up hardening

### 2. HLS subrequests began returning `401 Unauthenticated` after roughly one minute

Cause:

1. the dashboard access cookie is intentionally short-lived
2. normal browser fetches can refresh and retry through the shared client helper
3. HLS manifest and segment requests do not automatically participate in that retry model

Resolution:

1. add a dedicated camera-scoped live-stream session route
2. mint a dedicated live-stream cookie before HLS playback begins
3. make the live proxy route honor that scoped stream cookie

Why this was the right fix:

1. it preserves the existing auth model for the rest of the dashboard
2. it keeps long-lived playback from dying at normal access-token rotation boundaries
3. it avoids weakening the route into a public stream

### 3. Live playback was working but was too brittle

Cause:

1. the first relay/player pass used low-latency HLS behavior
2. the live route needed stronger credential handling on subrequests

Resolution:

1. disable low-latency playback mode in `hls.js`
2. explicitly include credentials on HLS fetch/xhr requests
3. keep the saved-snapshot fallback when playback becomes non-viable

Why this was the right tradeoff:

1. Sprint 8 is proving operational viewing, not ultra-low-latency media transport
2. a slightly slower but steadier stream is more useful than a fragile low-latency path

## Current Frontend Status

The Sprint 8 hero proof is now functional, but there are still clear optimization targets and known gaps.

### Frontend Optimization Targets

1. keep the hero on the Reolink substream / Fluent stream for operational monitoring
2. keep the current HLS recovery path, but continue to prefer stability over aggressive low-latency settings
3. reduce stale-player behavior by forcing a clean live-player re-entry after PTZ and mode switches
4. avoid extra UI chrome that duplicates snapshot status already visible in the gallery workflow
5. preserve the explicit `View Live Feed` and `View Snapshot` split so operators can intentionally choose the hero mode

### Remaining Frontend Gaps

1. the live stream can still show visible delay between a PTZ click and the repositioned scene appearing in the hero
2. brief relay outages can still result in a fallback to the saved snapshot if the relay does not recover within the player retry window
3. the hero can only be called "operationally live" rather than "interactive real time" under the current HLS transport
4. iOS and Safari-class clients may still be more sensitive to segment-duration drift than Chromium-based browsers when the upstream source is unstable

## PTZ Feedback Latency: What The Frontend Can And Cannot Fix

The current UI can improve re-entry and recovery behavior, but it cannot remove the main latency source by itself.

Why the delay happens:

1. PTZ commands are sent immediately, but the hero is watching an HLS stream rather than a true low-latency transport
2. the relay logs already show segment-duration drift and brief RTSP interruptions, which means the browser is sometimes watching buffered media that is older than the camera's current physical position
3. the current player can refresh and reacquire, but it cannot make the upstream HLS stream behave like WebRTC

What the frontend can realistically do:

1. switch the hero back to live mode automatically after PTZ
2. reinitialize the live player after PTZ and mode switches
3. tolerate short-lived playlist `404` events during relay recovery
4. keep snapshot fallback available if the stream becomes non-viable

What the frontend cannot realistically do alone:

1. remove a 20-30 second visual lag if the source stream is producing long keyframe intervals or unstable HLS segment formation
2. make PTZ feel near-real-time while the hero is still using HLS as the transport

## Frontend Implication For Next Optimization Pass

If the product goal is:

1. stable operational viewing, the current HLS-first architecture is still sound and should be tuned at the camera and relay layers first
2. interactive PTZ with near-real-time visual feedback, Sprint 8 should eventually evaluate a lower-latency transport such as WebRTC for the hero only

Until then, the current frontend position should remain:

1. HLS for operational monitoring
2. snapshots for evidence
3. clear UI separation between those two behaviors

## Why WebRTC Would Be Better For PTZ Visual Feedback

WebRTC would be better than HLS for PTZ visual feedback because the operator is trying to watch camera movement almost immediately after sending a command.

Why HLS struggles here:

1. HLS depends on playlist refreshes and media segments rather than near-immediate frame delivery
2. visible movement can be delayed by source keyframe cadence, relay remux timing, and browser buffering
3. when the stream drifts behind live edge, the operator can be watching buffered footage that no longer matches the camera's current physical position

Why WebRTC is better for this specific use case:

1. it is designed for low-latency interactive viewing
2. the browser stays much closer to current camera time rather than several segments behind
3. PTZ commands and visual feedback feel more coupled because the viewer is closer to the live edge
4. stream recovery after transient source issues can feel faster because the player is not waiting on the same HLS playlist/segment model

Why WebRTC is not the first Sprint 8 transport:

1. it adds signaling and ICE/TURN complexity
2. it raises infrastructure and operational cost
3. the current product goal for Sprint 8 is still operational monitoring proof, not final low-latency interactive control

The current recommendation remains:

1. keep HLS as the Sprint 8 proof transport
2. tune source and relay behavior first
3. only move the hero to WebRTC if HLS tuning still leaves PTZ feedback too far behind for acceptable operator use

## Current Latency-Reduction Suggestions

Immediate mitigations that fit the current architecture:

1. keep the app-side playlist retry that now catches transient relay `404/502/503/504` responses
2. keep the player biased closer to live edge with smaller buffers and tighter live-sync settings
3. add a live-edge watchdog next if drift still accumulates during long sessions
4. treat `View Live Feed` as the manual hard reset path when operators need to force immediate resync

Recommended next frontend pickup points:

1. add a live-edge watchdog that reloads or seeks forward when latency exceeds a threshold
2. expose a subtle `resyncing live view` status instead of falling silently back to snapshot where possible
3. keep measuring whether the remaining PTZ visual lag is acceptable under HLS after source tuning
4. do not change more player logic until the Reolink substream has been retuned and soak-tested against the current branch

Current observed state on the Sprint 8 branch:

1. the Helios hero can render live video through the app-controlled HLS path
2. the previous one-minute auth dropout has been explicitly addressed in code
3. saved-snapshot fallback still works when live playback fails
4. the hero now supports explicit manual switching between live feed and snapshot view
5. the redundant saved-snapshot status card below the hero has been removed in favor of the control message and media workspace
6. longer soak testing is still required to distinguish auth stability from upstream camera/network instability
7. the focused frontend live-stream test slice now passes on the current auth/session contract
8. the normalized relay output appears to have reduced the earlier browser `404` / binding-error failure pattern
9. the remaining visible issue is cadence jitter in the rendered camera clock, not immediate playlist disappearance
10. the player now includes an automatic full live-player restart path when HLS freezes on a stale frame or exhausts the current retry loop, which mirrors the previously manual `View Live Feed` reset behavior

## Current Frontend Milestone Completion

Completed on the current Sprint 8 branch:

1. HLS hero playback contract
2. authenticated live-stream session bootstrap
3. explicit live-versus-snapshot hero mode switching
4. manual live re-entry after snapshot inspection
5. automatic live re-entry after PTZ
6. transient playlist `404` recovery handling
7. tighter live-edge bias to reduce long-session drift
8. automatic full player re-entry after repeated HLS failures or frozen-frame detection

Still intentionally incomplete:

1. automatic live-edge watchdog / forced resync when drift exceeds a threshold
2. final decision on whether HLS is sufficient for PTZ operator usability
3. source-level stream tuning validation across a longer soak period
4. post-tuning reassessment of whether relay timestamp hardening is still needed
5. post-tuning reassessment of whether normalized relay output needs stricter CFR and lower-cost encode settings
6. validation that automatic full player re-entry materially reduces frozen-last-frame failures on the deployed hero

Current remaining frontend risk:

1. if playback still drops after the stream-session fix, the next likely problem is upstream source instability rather than hero auth handling
2. browser `404` playlist misses and `NS_BINDING_ABORTED` segment aborts should now be treated primarily as downstream symptoms of relay/source timeline instability, not as the first problem in the chain

## Frontend Interpretation Of Current Failure Chain

From the hero's point of view, the current failure sequence is:

1. the camera/relay timeline becomes unstable upstream
2. the public HLS manifest or segment contract becomes temporarily inconsistent
3. the browser receives playlist `404` responses or aborts in-flight segment requests
4. the hero freezes on the last rendered frame, restarts, or eventually falls back

Frontend implication:

1. browser recovery logic is still valuable, but it is now acting as containment for backend/source instability rather than fixing the root cause itself
2. that means the next highest-value frontend work remains the live-edge watchdog and subtle resync feedback, not another large auth or route change

## Current Frontend Decision Gate

Recommendation:

1. close the active WebRTC experiment for Sprint 8 and restore the hero to the HLS-only runtime path
2. treat the current HLS branch as the minimum viable expected behavior path for the sprint
3. preserve the saved-snapshot fallback and existing live-player recovery logic
4. defer further transport changes until stakeholder approval exists for TURN-backed infrastructure

Why this is the right gate:

1. the current failure mode is no longer primarily auth or missing browser recovery
2. the remaining instability is increasingly a mismatch between HLS segment behavior and the level of interactivity expected from the hero/PTZ workflow
3. continuing the WebRTC slice without approved TURN infrastructure is unlikely to produce proportional value right now

## Current Frontend Outcome

Outcome of the bounded HLS hero round:

1. the hero now has a workable authenticated live contract
2. the player can recover from some transient failures and re-enter live mode automatically
3. explicit live-versus-snapshot hero switching works
4. but the operator experience is still not dependable enough:
   - black-screen collapse still occurs
   - stale-frame freezing still occurs
   - long-latency drift is still perceptible
   - PTZ visual feedback is still weaker than the workflow needs

Frontend recommendation now:

1. keep the current HLS player as the active hero transport
2. stop expanding the WebRTC runtime slice in the Sprint 8 branch
3. keep the existing HLS recovery and snapshot fallback behavior as the carried-forward baseline

## Deferred WebRTC Direction

WebRTC remains the most plausible future upgrade for the hero, but it is now documented as deferred rather than active runtime scope.

What was learned from the frontend slice:

1. same-origin proxying is the correct browser contract direction for future low-latency work
2. the browser did reach the relay's WebRTC signaling path
3. the browser then failed at ICE negotiation rather than at session bootstrap
4. that means the next meaningful WebRTC step is infrastructure approval for TURN, not more hero-player code

Why WebRTC is deferred:

1. TURN-backed connectivity is likely required
2. stakeholder approval is not in place to stand up that infrastructure on their behalf yet
3. Sprint 8 still needs a stable enough HLS-backed hero baseline so other priorities can continue

Current frontend carrying posture:

1. HLS remains the active live-view transport
2. snapshots remain the report-safe fallback and evidence path
3. the deferred WebRTC/TURN plan is documented for a later approved phase rather than left half-enabled in runtime code

## End-Of-Day Sprint 8 Frontend State

Current milestones completed on `e2i-dev`:

1. authenticated app-controlled HLS hero route
2. explicit hero `live` versus `snapshot` display-mode controls
3. automatic snapshot fallback when the live path becomes non-viable
4. hero control-state sync so the snapshot button reflects automatic fallback
5. automatic live-player restart attempts after repeated HLS failures or frozen-frame detection
6. live-session advisory polling through `/api/cameras/<id>/live/status`
7. fail-open health-probe handling so missing relay metrics no longer force the hero into an immediate offline state by themselves

Current frontend gaps:

1. the hero still becomes visibly black or offline during longer relay-side reconnect windows
2. when the relay later re-establishes a new publisher session, the hero does not yet persist in a dedicated reconnecting state long enough to auto-resume consistently
3. there is still no subtle operator-facing `reconnecting live view` badge or countdown state
4. the current HLS transport still exposes PTZ-visible lag and stale-frame behavior under source instability

Current user-facing issues still unresolved:

1. a terminated RTSP publisher session can still leave the hero black before the replacement session comes back
2. the player can still give up and show offline or snapshot too early relative to actual relay recovery time
3. the browser contract is now healthier than before, but the hero experience is still not dependable enough to call fully stable

## Next Frontend Priority List

Recommended order for the next frontend code session:

1. extend the reconnect window before declaring the hero offline
   - prefer a visible `reconnecting` state over immediate black/offline or snapshot transition
2. auto-resume the hero when `/live/status` reports a fresh active publisher session again
3. keep the snapshot fallback as the final containment layer rather than the first recovery action
4. add subtle operator feedback:
   - `Live reconnecting`
   - `Live restored`
   - `Showing saved snapshot while live reconnects`
5. only after those UX improvements, reassess whether more HLS player tuning is worth the complexity

Frontend stop condition for the next session:

1. if the relay supervisor materially shortens dead-air windows, prioritize reconnect UX over more transport experimentation
2. if long reconnect windows still dominate, keep frontend work minimal and push the architectural decision toward edge ingest or another upstream infrastructure change
