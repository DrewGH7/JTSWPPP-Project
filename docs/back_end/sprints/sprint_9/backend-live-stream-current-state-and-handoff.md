# Sprint 9 Backend Live Stream Current State And Handoff

## Scope

This document records the current relay baseline, the service configuration used in the latest FLV tests, the gaps that remain in both code and operations, and the recommended pickup points for the next session.

Date of this checkpoint:

1. `2026-04-14`

Current repo note:

1. this checkpoint was captured on the old Sprint 8 feature branch before reconciliation
2. the current shared baseline is now `e2i-dev@6d6f6c8`
3. treat the branch-specific details below as historical test context, not as proof that streaming remains feature-branch-only

## Current Code Baseline

Current branch state:

1. current baseline branch: `e2i-dev`
2. current baseline head: `6d6f6c8`
3. historical FLV checkpoint branch/head: `feature/sprint-8-jobsite-streaming@6982463`

Protected rollback point:

1. tag: `media-relay-flv-baseline-2026-04-14`
2. tagged commit: `152183b`
3. tagged commit message: `Normalize FLV ingest output cadence`

Why this matters:

1. the temporary FLV input hardening experiment in `35d0eac` introduced regressions:
   - `Connection refused`
   - invalid FLV header parsing
   - `Invalid data found when processing input`
2. that experiment has been reverted cleanly
3. the current relay files now match the tagged baseline exactly:
   - `media-relay/entrypoint.sh`
   - `media-relay/README.md`

## Current Relay Behavior In Code

Current relay source behavior:

1. the relay supports `MEDIA_RELAY_SOURCE_MODE=rtsp|reolink_flv`
2. the active FLV baseline keeps the output cadence normalized to:
   - `MEDIA_RELAY_FLV_OUTPUT_FPS=10`
   - `MEDIA_RELAY_FLV_OUTPUT_GOP=20`
3. the relay republishes to local MediaMTX over RTSP/TCP
4. MediaMTX keeps the HLS muxer warm with `hlsAlwaysRemux: yes`
5. the relay supervises the local publisher session and restarts FFmpeg if the publish session disappears

Current relevant file references:

1. [entrypoint.sh](../../../../media-relay/entrypoint.sh)
2. [README.md](../../../../media-relay/README.md)

## Current Tested Service Configuration

The active FLV test window has used this relay-side configuration:

1. `MEDIA_RELAY_SOURCE_MODE=reolink_flv`
2. `MEDIA_RELAY_REOLINK_HOST=92.112.51.158`
3. `MEDIA_RELAY_REOLINK_WEB_SCHEME=http`
4. `MEDIA_RELAY_REOLINK_WEB_PORT=8080`
5. `MEDIA_RELAY_REOLINK_FLV_PORT=1935`
6. `MEDIA_RELAY_REOLINK_CHANNEL_ID=0`
7. `MEDIA_RELAY_REOLINK_FLV_STREAM_MODE=sub`
8. `MEDIA_RELAY_PATH=helios-reolink-live`
9. `MEDIA_RELAY_FLV_OUTPUT_FPS=10`
10. `MEDIA_RELAY_FLV_OUTPUT_GOP=20`
11. `MEDIA_RELAY_READ_TIMEOUT=45s`
12. `MEDIA_RELAY_WRITE_TIMEOUT=45s`

Current default relay settings still in effect unless explicitly overridden:

1. `MEDIA_RELAY_HLS_SEGMENT_COUNT=6`
2. `MEDIA_RELAY_HLS_SEGMENT_DURATION=2s`
3. `MEDIA_RELAY_LOCAL_RTSP_PORT=8554`
4. `MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS=2`
5. `MEDIA_RELAY_PUBLISH_HEALTHCHECK_INTERVAL_SECONDS=5`
6. `MEDIA_RELAY_PUBLISH_HEALTHCHECK_GRACE_SECONDS=15`
7. `MEDIA_RELAY_PUBLISH_HEALTHCHECK_MISS_THRESHOLD=2`

Credential note:

1. the deployed service obviously includes valid camera credentials
2. those are intentionally not duplicated in this document

## Current Reading From Recent Tests

What improved:

1. the FLV ingest path remains more promising than the earlier RTSP ingest path
2. the cadence normalization removed the runaway duplicated-frame problem
3. several FLV runs held near `1.0x` longer than the earlier RTSP runs
4. the relay restart loop works and can recover a dropped publish session

What still fails:

1. some runs still decay below real time and eventually time out the local RTSP publish session
2. MediaMTX still reports HLS segment-duration explosions during bad windows, for example `2s` to `22s` and later `47s`
3. the publish leg still ends with:
   - `read tcp 127.0.0.1:8554 ... i/o timeout`
   - `Broken pipe`
4. the upstream FLV endpoint itself has also intermittently refused connections:
   - `Connection to tcp://92.112.51.158:8080 failed: Connection refused`

Current interpretation:

1. the relay is no longer the only obvious failure point
2. the FLV source endpoint and the public network path still show intermittent instability
3. the remaining issue is not explained by browser foreground or background state
4. the weakest confirmed live path is still the end-to-end chain:
   - public Reolink FLV endpoint
   - FFmpeg ingest
   - local RTSP republish into MediaMTX
   - HLS remux

## Current Gaps In The Codebase

Known backend code gaps:

1. the relay does not have a dedicated source-side availability probe before starting FFmpeg
2. the supervisor only knows whether the downstream publish session exists; it does not classify why the upstream source failed
3. restart logic is fixed-delay only and does not use exponential backoff or jitter
4. the local publish handoff is still RTSP/TCP only, which remains a failure point during prolonged ingest slowdown
5. the repo does not contain an environment snapshot artifact for the exact Railway values used in each live test window
6. the repo does not yet include an automated long-run soak-test procedure or a standard evidence capture template for relay failures

Known documentation gaps:

1. the evidence is spread across multiple chat logs, Railway logs, router state, and Sprint 9 notes
2. there is not yet a single standardized runbook for:
   - deploy
   - soak test
   - collect failure block
   - classify failure type

## Current Gaps In Service Configuration And Operations

Known service or environment gaps:

1. the latest tested relay still depends on the public Reolink web endpoint at `92.112.51.158:8080`
2. the stability of that endpoint over time has not yet been independently measured outside the relay logs
3. the current FLV test posture requires camera web exposure and FLV support exposure during the test window
4. the exact overnight viewer posture still needs a clean A/B comparison:
   - no viewer open
   - one foreground viewer
   - one background viewer
5. the `45s` read and write timeout override is deployed, but it has not yet been fully isolated in a long soak after the code rollback

Known router and source-side gaps:

1. we still need a clean answer on whether the camera or router intermittently refuses the FLV HTTP connection under load
2. we still need a clean answer on whether the IR302 public `8080` exposure remains stable over long duration
3. we still need a fresh long-run observation window after the latest rollback without introducing any new relay-side code changes

## Overnight Test Recommendation

For the overnight run:

1. keep the current deployed code at `6982463`
2. do not introduce any new code or env changes during the test window
3. leave the current timeout override in place for this run:
   - `MEDIA_RELAY_READ_TIMEOUT=45s`
   - `MEDIA_RELAY_WRITE_TIMEOUT=45s`
4. record the approximate start time of the test
5. if the feed fails, preserve the log block from:
   - roughly one minute before the failure
   - through the timeout or refusal
   - through any restart
6. note whether a browser viewer was:
   - closed
   - foregrounded
   - backgrounded

What to watch for:

1. `Connection refused`
2. `read tcp 127.0.0.1:8554 ... i/o timeout`
3. `Broken pipe`
4. `segment duration changed from 2s to ...`
5. long periods where FFmpeg `speed` stays below `0.95x`

## Pickup Points For Next Session

Recommended starting order for the next session:

1. review the overnight Railway logs and classify the first failure signature
2. determine whether the failure started as:
   - upstream endpoint refusal
   - relay drift below real time
   - local RTSP publish timeout
3. decide whether the `45s` read and write timeout override helped, harmed, or made no meaningful difference
4. if the source endpoint still shows refusal, treat source availability as the next primary investigation target
5. if the source remains reachable but the local publish leg still times out, evaluate the next minimal relay-side change

Most likely next candidate changes, in order:

1. add a safer restart-backoff policy without reintroducing the reverted FLV parse regression
2. reduce relay encode cost further, likely by lowering output resolution rather than adding more aggressive input flags
3. consider replacing the local RTSP republish leg only after the source-availability question is settled

What should not be repeated first:

1. do not reintroduce the exact FLV input-flag bundle from `35d0eac`
2. do not broaden the rollback past `152183b` unless the overnight evidence points directly at the timeout override itself

## Session Resume Summary

If the next session starts cold, the shortest accurate resume is:

1. current safe relay head is `6982463`
2. known rollback baseline tag is `media-relay-flv-baseline-2026-04-14`
3. the last experimental FLV hardening patch was reverted because it caused FLV parse failures
4. the open question is whether the next failure comes first from source refusal or from local republish starvation
