# Sprint 9 Frontend Live Stream Instability Evidence

## Scope

This document records the frontend-visible symptoms of the current live-stream instability and links them to the upstream evidence captured in the router syslog and Railway relay logs.

Related backend carryover:

1. [backend-live-stream-instability-evidence.md](../../../back_end/sprints/sprint_9/backend-live-stream-instability-evidence.md)

## Current Frontend Reading

The jobsite hero now behaves differently than it did before the relay changes:

1. the stream persists longer than it did under the original copy-based relay path
2. the hero can remain near-live while relay speed is around `1.0x`
3. visible timestamp lag appears when the relay falls below real time
4. the hero eventually times out only after the relay accumulates delay and the publisher session collapses

This is an improvement over the earlier failure mode, where the stream broke much earlier from timestamp corruption.

## Observed Hero Symptom Pattern

Observed during live testing:

1. hero playback begins and can run normally for a meaningful period
2. delay becomes visible when relay log speed drops below `1.0x`
3. the delay grows during RTSP and H.264 corruption windows
4. after enough lag accumulates, the local publisher session is torn down and the hero loses live playback

Representative relay-side symptoms observed during the same tests:

1. `CSeq ... expected, 0 received`
2. `corrupt decoded frame`
3. H.264 decode and concealment errors
4. rising `dup=` counts while `speed` drops below real time
5. eventual RTSP publisher timeout and FFmpeg restart

## Why The Frontend Delay Is Evidence Of Upstream Instability

The visible delay is not just a generic player issue.

Why the symptom is meaningful:

1. the hero uses HLS playback, so it already carries some normal latency
2. the problematic behavior is not normal baseline HLS latency; it is accumulating lag
3. accumulating lag lines up with FFmpeg speed falling below `1.0x`
4. when ingest corruption starts, FFmpeg duplicates frames to maintain output cadence, which increases delay seen by the user
5. once the relay is too far behind or the source becomes too unstable, MediaMTX times out the local publisher session

In other words:

1. the hero is not independently inventing delay
2. the hero is faithfully exposing the relay falling behind live time
3. the relay is falling behind because the upstream stream is arriving corrupted, jittery, or interrupted

## Current Frontend Conclusion

The current frontend evidence supports this interpretation:

1. the relay-side hardening improved stability enough to make the upstream problem easier to see
2. the remaining visible hero lag correlates with source degradation, not only player behavior
3. the hero should continue to be treated as a symptom surface, not the primary root-cause layer

## Sprint 9 Frontend Implications

The frontend should not take the blame for the remaining stream breakdowns, but it should make the current state easier to understand.

Recommended Sprint 9 frontend priorities:

1. keep the hero fallback path intact so the page does not collapse into an ambiguous blank state
2. keep the `LIVE` versus fallback state explicit
3. consider adding a lightweight operator-facing live health hint once the backend investigation stabilizes
4. avoid further player redesign until the first-mile source path is cleaner

## Sprint 9 Frontend Data To Capture During Next Test

During the next controlled stream test, capture:

1. the hero timestamp lag visible on screen
2. the matching relay log window
3. whether the lag begins immediately after:
   - `CSeq` errors
   - H.264 corruption
   - frame duplication growth
4. whether router `Port1` flaps or weak cellular metrics occur in the same time window

The goal is to keep correlating the frontend symptom with upstream events rather than guessing at player-only causes.
