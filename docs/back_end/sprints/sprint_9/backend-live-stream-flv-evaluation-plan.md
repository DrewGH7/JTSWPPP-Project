# Sprint 9 Backend Reolink FLV Evaluation Plan

## Goal

Evaluate whether ingesting the Reolink camera through its documented FLV browser pathway is more stable than the current RTSP pull, while preserving the existing HLS delivery contract to the web app.

This is a controlled alternative-ingest test, not a replacement of the current relay design.

## Why FLV Is Worth Testing

The current evidence shows an asymmetry:

1. direct Reolink browser viewing appears more durable
2. the Railway RTSP pull path still experiences:
   - `CSeq ... expected, 0 received`
   - H.264 corruption
   - intermittent session teardown

Reolink officially documents a browser FLV pathway for H.264-capable streams and separately documents RTSP for third-party players.

Relevant official references:

1. FLV stream format:
   - https://support.reolink.com/hc/en-us/articles/28256840140441-Introduction-to-FLV-Stream/
2. remote browser access and WAN live-view expectations:
   - https://support.reolink.com/hc/en-us/articles/360003913793-How-to-Access-Reolink-Product-via-Web-Browsers/
   - https://support.reolink.com/hc/en-us/articles/360012162814-No-Video-on-Live-View-Page-via-the-Web-Browser/
3. RTSP and RTMP references:
   - https://support.reolink.com/hc/en-us/articles/360007010473-How-to-Live-View-Reolink-Cameras-via-VLC-Media-Player/
   - https://support.reolink.com/hc/en-us/articles/360038791973-How-to-Stream-Reolink-Cameras-on-YouTube-Live/

## Core Design Constraint

The current HLS output contract should remain intact.

What must stay unchanged for the first FLV experiment:

1. browser playback remains HLS through the existing app and MediaMTX path
2. `VideoPlayer` and frontend routing remain unchanged
3. the existing RTSP ingest path remains the default and known-good baseline
4. FLV should be introduced only as an alternative source mode behind configuration

This keeps the good working code in place and prevents the FLV experiment from polluting the current baseline.

## Proposed Minimal Refactor

Refactor only the media-relay source-selection layer in [entrypoint.sh](../../../../media-relay/entrypoint.sh).

Recommended new contract:

1. add `MEDIA_RELAY_SOURCE_MODE=rtsp|reolink_flv`
2. keep `rtsp` as the default mode
3. when `reolink_flv` is selected, build the camera source URL from Reolink's documented FLV format
4. continue outputting to local MediaMTX over the same internal path

Expected code touch surface:

1. `media-relay/entrypoint.sh`
2. `media-relay/README.md`
3. possibly one or two strategy docs under `docs/`

Expected refactor size:

1. low
2. source-URL construction and FFmpeg input flags only
3. no required frontend refactor
4. no required app-route refactor

## Reolink FLV URL Shape

Per Reolink documentation, the FLV URL is of the form:

1. `https://<ip>/flv?port=1935&app=bcs&stream=channel0_main.bcs&user=<user>&password=<password>`
2. `https://<ip>/flv?port=1935&app=bcs&stream=channel0_sub.bcs&user=<user>&password=<password>`

For this project, the likely first test target is the substream equivalent.

Important note:

1. the FLV browser path is documented for `H.264`
2. this aligns with the current Reolink substream test already in use
3. if the camera is exposing H.265 on a tested path, FLV may not work for that stream

## External Resource And Environment Requirements

No new cloud service is required for the first FLV experiment.

What will likely be required externally:

1. a reachable camera web endpoint:
   - `80` or `443`
2. Reolink's documented RTMP/FLV support port:
   - `1935`
3. camera credentials already used for RTSP testing

This is the key tradeoff:

1. the current RTSP test can be narrowed toward a single public port
2. an FLV ingest test will likely require reopening:
   - camera web access port
   - `1935`

That means the FLV experiment may reintroduce some exposure and should be treated as a separate controlled test window, not a permanent router state.

## Testable Implementation Steps

### Step 1: preserve baseline

1. keep the current RTSP-to-HLS path untouched as the default mode
2. do not remove any current HLS output logic
3. document the current RTSP baseline metrics before changing source mode

### Step 2: add alternative source mode

1. add `MEDIA_RELAY_SOURCE_MODE`
2. add Reolink FLV URL assembly using dedicated env vars
3. keep local publish to MediaMTX unchanged

### Step 3: adjust FFmpeg input handling

1. use HTTP or HTTPS FLV input instead of RTSP input when FLV mode is selected
2. keep output-side `libx264` normalization and local publish behavior unchanged at first
3. if HTTPS is used and the camera presents a self-signed certificate, expect to test whether FFmpeg needs relaxed TLS verification

### Step 4: controlled router test window

1. open only the minimum ports required for the FLV experiment
2. record that router state separately from the RTSP-minimized test state
3. treat the FLV test as an A/B comparison, not as permanent deployment posture

### Step 5: compare against RTSP baseline

Compare:

1. session duration before timeout
2. FFmpeg `speed`
3. duplicate frame growth
4. RTSP-specific errors disappearing or not
5. visible hero lag
6. whether the final publisher timeout still happens

## What FLV Might Improve

The FLV experiment could improve:

1. dependence on the camera's RTSP control path
2. `CSeq`-class RTSP failures
3. ingest stability if Reolink's browser-oriented stream path is more robust on this network

## What FLV Will Not Automatically Fix

FLV will not automatically fix:

1. weak or noisy cellular radio conditions
2. physical Ethernet instability on the router LAN side
3. camera-side codec corruption if the source itself is breaking before the protocol layer

So FLV is a valid next experiment, but it is not a substitute for first-mile cleanup.

## Recommended Priority Order

1. preserve and document the current improved RTSP baseline
2. implement FLV as an optional ingest mode only
3. run a clean A/B test:
   - RTSP baseline
   - FLV ingest candidate
4. compare durability, corruption, and lag
5. only then decide whether FLV is a better primary ingest path for this deployment

## Current Recommendation

Proceed with an FLV pathway experiment only under these constraints:

1. keep HLS output unchanged
2. keep the current RTSP path as default
3. keep the code change small and reversible
4. document any router exposure reintroduced for the FLV test
