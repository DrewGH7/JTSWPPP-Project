# Sprint 9 Frontend Reolink FLV Evaluation Plan

## Goal

Record how the frontend should treat a backend FLV-ingest experiment without destabilizing the current hero playback contract.

## Frontend Constraint

The frontend should not switch to FLV playback directly for this experiment.

The browser contract should remain:

1. app-controlled HLS manifest
2. existing `VideoPlayer` behavior
3. existing snapshot fallback behavior

This means the FLV experiment is a backend ingest change, not a frontend transport rewrite.

## Why This Matters

If the frontend also changes transport at the same time, the test becomes ambiguous.

For the first FLV experiment:

1. preserve HLS playback in the hero
2. preserve existing app routes
3. preserve current fallback behavior
4. compare only the upstream ingest source

## What The Frontend Should Measure

For the FLV-versus-RTSP comparison, the frontend should track:

1. time to first playable frame
2. visible hero lag relative to live time
3. session duration before failure
4. whether fallback activates
5. whether playback failures are less frequent or less severe than the RTSP baseline

## Current Frontend Recommendation

Do not refactor the player for the first FLV test.

The only acceptable frontend change for the first experiment would be minor labeling or observability if needed. The transport contract itself should remain HLS so the test isolates backend ingest behavior.
