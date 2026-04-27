# Sprint 9 Frontend Camera Creation Stabilization Plan

## Goal

Align the management UI with a multi-camera onboarding workflow where camera creation, camera verification, snapshot testing, and live-view testing are separate steps.

This plan is the frontend companion to:

1. [backend-camera-creation-stabilization-plan.md](../../../back_end/sprints/sprint_9/backend-camera-creation-stabilization-plan.md)

## Why The Current UI Is Too Narrow

The current form behavior still reflects a single-camera bootstrap assumption:

1. save the camera
2. immediately attempt a snapshot
3. report the snapshot result as part of create feedback

That is no longer the right operator contract for multiple Reolink cameras across different routers, ports, and model variants.

Current risk:

1. operators cannot easily tell whether the row failed to save or the camera failed to verify
2. new-model compatibility issues surface as confusing create-time errors
3. the form does not guide the user through the actual configuration steps needed for multi-camera onboarding

## Target Frontend Workflow

The management UI should become:

1. `Save camera`
2. `Verify snapshot connection`
3. `Capture test snapshot`
4. `Test live view`

Interpretation:

1. `Save camera` persists inventory and credentials
2. `Verify snapshot connection` checks host, port, scheme, credentials, and snapshot compatibility
3. `Capture test snapshot` is an operator-visible proof artifact after verification succeeds
4. `Test live view` remains separate because live relay is a different backend path

## Required UI State Changes

The camera UI should expose explicit status surfaces for:

1. `created`
2. `verification_pending`
3. `verification_passed`
4. `verification_failed`
5. `live_view_not_tested`
6. `live_view_available`

The page should stop treating verification failure as a camera-creation failure.

## Required Form Inputs

The frontend should support the backend move toward a per-camera connection profile.

Add or formalize inputs for:

1. provider type
2. connection scheme: `http` or `https`
3. web host
4. web port
5. RTSP port
6. logical channel
7. snapshot method
8. device mode where needed:
   `standalone_camera`
   `nvr_channel`
   `home_hub_channel`

Why:

1. this makes the setup reflect what field operators actually need to know
2. it avoids hidden worker-global assumptions
3. it prepares the UI for newer Reolink model differences without forcing model-specific code into the form itself

## Frontend Priority Order

### P1. Separate create feedback from verification feedback

Tasks:

1. update the create form success path so a saved camera is always shown as created when persistence succeeds
2. move snapshot verification into a separate action or follow-on step
3. retain the camera card open state and present the next recommended action

Why first:

1. it removes the most misleading operator behavior immediately

### P2. Surface the connection profile clearly

Tasks:

1. show scheme, host, port, channel, and snapshot method as first-class camera settings
2. stop relying on implicit defaults that are not visible to the operator
3. make it easy to edit and retry verification without recreating the camera

Why second:

1. operators need a visible way to distinguish one site and camera from another

### P3. Add a verification panel

Tasks:

1. add a `Verify camera` action on the management card
2. display structured results returned by the backend
3. show targeted guidance for `connect_refused`, `timeout`, `scheme_mismatch`, and `bad_credentials`

Why third:

1. it turns field debugging into a repeatable workflow instead of trial and error

### P4. Keep live view separate

Tasks:

1. do not tie live-view success to camera creation success
2. show live-view readiness as a distinct test result
3. keep the Sprint 9 live-view work focused on the current HLS contract

Why:

1. snapshot verification and live relay use different backend paths and should not be conflated

## Implementation Pickup Point

When frontend implementation resumes, begin here:

1. update the create flow in `app/dashboard/management/page.tsx`
2. split the current post-create snapshot bootstrap into a separate verify action
3. add explicit create and verification feedback state
4. add form support for per-camera `connection_scheme`
5. add a visible `Verify camera` and `Retry verification` control on each camera card

First acceptance checkpoint:

1. the UI clearly says the camera was created even if verification fails
2. the operator can edit connection details and retry without deleting the camera
3. the UI can show at least one structured verification failure reason from the backend

## Rationale

This is the right frontend course because:

1. the architecture already separates snapshot capture from live relay
2. the data model already supports multiple cameras across multiple sites
3. the current problem is mostly workflow clarity and compatibility handling, not a missing ability to store more camera rows
4. separating create, verify, snapshot, and live test reduces ambiguity for both operators and engineers

## Relationship To Streaming

The frontend should broaden live-stream behavior later, not during the first camera-create stabilization pass.

That means:

1. keep the browser contract on HLS
2. keep live-view testing separate from create and snapshot verification
3. return to multi-camera relay mapping only after the onboarding flow is stable

## Resume Note

When returning to this work later:

1. start from backend P1 and frontend P1 together
2. do not begin with `media-relay`
3. treat the first milestone as complete only when the UI no longer conflates create success with verification success
