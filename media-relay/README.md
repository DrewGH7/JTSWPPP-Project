# Media Relay

Dedicated live-stream relay service for Sprint 8.

## Purpose

This service is the hot media path for browser live view.

It is intentionally separate from `camera-worker`, which remains responsible for:

1. snapshot capture
2. PTZ and preset commands
3. provider-specific short-lived camera control

## Current Sprint 8 Scope

Current proof path:

1. ingest one Reolink RTSP stream
2. expose one HLS path through MediaMTX
3. keep browser access behind authenticated app routes
4. leave snapshot evidence capture on the existing `camera-worker`

Current alternate-ingest experiment:

1. preserve the RTSP-to-HLS path as the default baseline
2. allow a Reolink FLV source path as an opt-in alternate ingest mode
3. keep the app-facing browser contract on HLS in either case

## Railway Service Setup

Use a separate Railway service with:

1. root directory: `media-relay`
2. Dockerfile builder from `media-relay/Dockerfile`
3. `media-relay/railway.toml` as the service-level Railway config

The Dockerfile intentionally uses `bluenviron/mediamtx:1-ffmpeg` instead of `latest`.
The plain `latest` image is intentionally minimal and does not include a shell, while this
service needs a small shell entrypoint to compose the one-camera proof config at startup.

## Required Environment

For the web app:

1. `MEDIA_RELAY_URL`
   - internal relay origin, for example `http://media-relay.railway.internal:8888`
2. `MEDIA_RELAY_CAMERA_ID`
   - the one camera id enabled for the first Sprint 8 proof path
3. `MEDIA_RELAY_PATH`
   - the relay path name exposed by MediaMTX, for example `reolink-test`

For the relay service:

Preferred:

1. `MEDIA_RELAY_SOURCE_URL`
   - full source URL for the first camera
2. `MEDIA_RELAY_SOURCE_MODE`
   - `rtsp` or `reolink_flv`
   - default is `rtsp`

Fallback constructor inputs when `MEDIA_RELAY_SOURCE_URL` is not set:

Shared:

1. `MEDIA_RELAY_REOLINK_HOST`
2. `MEDIA_RELAY_REOLINK_USERNAME`
3. `MEDIA_RELAY_REOLINK_PASSWORD`
4. `MEDIA_RELAY_PATH`

RTSP mode constructor inputs:

1. `MEDIA_RELAY_REOLINK_RTSP_PORT`
2. `MEDIA_RELAY_REOLINK_STREAM_ID`
3. `MEDIA_RELAY_REOLINK_PROFILE`

Reolink FLV mode constructor inputs:

1. `MEDIA_RELAY_REOLINK_WEB_SCHEME`
2. `MEDIA_RELAY_REOLINK_WEB_PORT`
3. `MEDIA_RELAY_REOLINK_FLV_PORT`
4. `MEDIA_RELAY_REOLINK_CHANNEL_ID`
5. `MEDIA_RELAY_REOLINK_FLV_STREAM_MODE`
6. `MEDIA_RELAY_FLV_OUTPUT_FPS`
7. `MEDIA_RELAY_FLV_OUTPUT_GOP`

Recommended defaults for the first Reolink proof:

RTSP baseline:

1. `MEDIA_RELAY_SOURCE_MODE=rtsp`
2. `MEDIA_RELAY_REOLINK_RTSP_PORT=554`
3. `MEDIA_RELAY_REOLINK_STREAM_ID=01`
4. `MEDIA_RELAY_REOLINK_PROFILE=sub`

FLV experiment:

1. `MEDIA_RELAY_SOURCE_MODE=reolink_flv`
2. `MEDIA_RELAY_REOLINK_WEB_SCHEME=http`
3. `MEDIA_RELAY_REOLINK_WEB_PORT=8080`
4. `MEDIA_RELAY_REOLINK_FLV_PORT=1935`
5. `MEDIA_RELAY_REOLINK_CHANNEL_ID=0`
6. `MEDIA_RELAY_REOLINK_FLV_STREAM_MODE=sub`
7. `MEDIA_RELAY_FLV_OUTPUT_FPS=10`
8. `MEDIA_RELAY_FLV_OUTPUT_GOP=20`

In both modes:

1. the app-facing relay path is intentionally video-only for the Sprint 8 hero

## Notes

1. if camera credentials contain URL-sensitive characters, prefer setting `MEDIA_RELAY_SOURCE_URL` directly with properly encoded credentials
2. the relay path should remain private to internal networking; browsers should hit the app proxy route, not the relay directly
3. this initial service is intentionally one-camera and env-driven so the team can prove the end-to-end contract before adding multi-camera provisioning
4. the RTSP fallback constructor targets `rtsp://<user>:<pass>@<host>:554/Preview_01_sub` and pulls over TCP by default for the first proof path
5. the FLV fallback constructor targets Reolink's documented browser-oriented FLV format:
   - `http(s)://<host>:<web-port>/flv?port=1935&app=bcs&stream=channel0_sub.bcs&user=<user>&password=<pass>`
6. the relay always republishes a video-only version of the source into the public Sprint 8 path so the app contract stays simple and the browser never sees a second audio playlist
7. the republish step applies FFmpeg timestamp-hardening flags plus a low-cost H.264 normalization encode to reduce DTS churn and stabilize HLS cadence under an unstable upstream source
8. the FLV path now explicitly re-times the output back to the expected substream cadence so FFmpeg does not expand a `10 fps` source into a synthetic `25 fps` stream with thousands of duplicated frames
9. `hlsAlwaysRemux` is intentionally enabled again for the single public path so MediaMTX keeps the HLS muxer warm instead of letting the app-facing stream drop into `not in use` before the browser requests it
10. the local FFmpeg -> MediaMTX republish leg is forced over RTSP/TCP so publisher session failures surface cleanly
11. optional relay timeout envs for the continuity-first path are:
   - `MEDIA_RELAY_READ_TIMEOUT`
   - `MEDIA_RELAY_WRITE_TIMEOUT`
12. optional relay observability envs are:
   - `MEDIA_RELAY_METRICS`
   - `MEDIA_RELAY_METRICS_ADDRESS`
13. the current relay topology publishes FFmpeg output directly into the app-facing path
14. the brief internal `*-publish` split was removed after Railway logs showed the public path repeatedly polling an empty internal publisher path and collapsing into `404` / `no stream is available on path` loops
15. `alwaysAvailable` is enabled for the single public path so MediaMTX can keep serving an offline H.264 segment instead of dropping the HLS playlist into repeated `404` while the camera source is reconnecting
16. the metrics listener is enabled by default on `:9998` so Railway shell or another internal service can inspect MediaMTX counters without exposing them through the public app domain
17. optional HLS retention envs are:
   - `MEDIA_RELAY_HLS_SEGMENT_COUNT`
   - `MEDIA_RELAY_HLS_SEGMENT_DURATION`
18. the default HLS window is now `6` segments at `2s` minimum duration so the browser has a wider recovery window than the original `3`-segment proof path
19. the relay now supervises FFmpeg directly instead of waiting only for MediaMTX hook restarts
20. if MediaMTX metrics show the publisher session has disappeared while FFmpeg is still running, the entrypoint kills and restarts FFmpeg immediately
21. optional publisher supervision envs are:
   - `MEDIA_RELAY_LOCAL_RTSP_PORT`
   - `MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS`
   - `MEDIA_RELAY_PUBLISH_HEALTHCHECK_INTERVAL_SECONDS`
   - `MEDIA_RELAY_PUBLISH_HEALTHCHECK_GRACE_SECONDS`
   - `MEDIA_RELAY_PUBLISH_HEALTHCHECK_MISS_THRESHOLD`

## Port Instructions For Controlled Testing

For the current RTSP baseline test on the IR302 router:

1. keep only public `554/TCP` forwarded to the Reolink camera if Railway is pulling RTSP from the camera through the router
2. remove or disable `8080`, `8081`, `8554`, `1935`, and `8889` unless they are needed for a separate test

For the FLV experiment on the IR302 router:

1. open the Reolink web access port on the router:
   - `8080 -> 192.168.2.66:80` for `http`
   - or `8081 -> 192.168.2.66:443` for `https`
2. open the Reolink FLV/RTMP support port on the router:
   - `1935 -> 192.168.2.66:1935`
3. keep `554/TCP` only if you want the RTSP baseline available at the same time
4. do not open extra ports such as `8554` or `8889` unless a specific test requires them

Router location for these changes:

1. IR302 admin UI
2. `Network` or `Firewall`
3. `Port Mapping`

This should be treated as a controlled A/B test window. After FLV testing, the router should be narrowed back down to the minimum required exposure.
