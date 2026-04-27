# Sprint 7 Frontend Camera And AI Workflow Strategy

Last updated: April 4, 2026
Branch context: Sprint 7 camera/media baseline merged into `e2i-dev@e5ff2dd`
Status: strategy baseline for Sprint 7 camera-to-AI frontend planning
Scope: dashboard routing, snapshot selection UX, report handoff, and camera-driven audit workflow

## Purpose

This document defines the recommended frontend workflow for moving from the current manual-upload AI audit prototype to a camera-aware inspection workflow that uses stored site snapshots.

Companion references:

1. `docs/front_end/sprints/sprint_6/frontend-ai-integration-gaps.md`
2. `docs/front_end/sprints/sprint_6/frontend-db-api-wiring-gaps.md`
3. `docs/back_end/sprints/sprint_7/backend-camera-data-lifecycle-strategy.md`
4. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`

## Current Frontend Baseline

The current deployed frontend has:

1. a jobsite camera display on `Dashboard > Jobsites > [site]`
2. a multi-camera layout and focus model
3. a report initiation flow on `Dashboard > Inspect`
4. a standalone `/audit` page that accepts manual uploads only
5. a generic auto-generated inspection report name on `Inspect` that remains editable and can be confirmed or reset back to the generated default
6. no visible inspector dropdown on `Inspect`; manager initiation now depends on the active inspector already assigned to the jobsite
7. expanded project metadata fields in the pending activation workspace for owner, contractor, permit, title, and jurisdiction data
8. a pending-form text hierarchy where labels, placeholders, and populated values are visually distinct

The current flow is not yet camera-aware.

Important product distinction:

1. live video is only required on the individual jobsite page hero portal
2. AI inspection still needs still-image inputs
3. the frontend therefore needs two related but different experiences:
   - live observation on the jobsite page
   - snapshot selection for report analysis

## Current UX Gap

The current UI gap is simple:

1. the app can show a camera feed or thumbnail
2. the app can run AI on uploaded images
3. the app cannot select a camera, request a snapshot, and pass that snapshot into the AI workflow

That missing bridge is the main Sprint 7 UI problem.

Current implementation progress:

1. the backend snapshot request path is now live for the first tested Reolink camera
2. `POST /api/cameras/[id]/snapshot` returns a persisted snapshot record
3. the app now has a local hero-portal slice that uses the latest stored snapshot when no live stream is available
4. the hero portal and camera preview cards now fall back to the latest stored snapshot when a configured live stream fails to become playable in-browser
5. that saved-snapshot fallback behavior is now verified both locally and on Railway
6. the management camera workflow now exposes the core snapshot-routing fields needed for the current MVP camera onboarding path
7. the management camera workflow now also accepts admin-entered camera credentials while keeping raw secrets out of the normal camera record
8. successful camera creation now triggers a best-effort bootstrap snapshot so newly onboarded cameras can populate the jobsite gallery without a separate manual capture step
9. create and edit camera routes now reject malformed `Stream URL` values such as bare `host:port` inputs so legacy display-only links stop masking the snapshot-first experience
10. the jobsites gallery page now uses the latest stored snapshot for a site when no explicit site thumbnail exists
11. management and jobsite views now expose conservative readiness badges such as `Snapshot verified`, `Ready for first capture`, `Stream needs cleanup`, and `Snapshot-first` so the UI no longer equates a generic `online` status with proven live or capture behavior
12. the first PTZ transport slice is now landed locally through the jobsite player, app route, and worker endpoint
13. the next frontend gap is no longer PTZ scaffolding; it is PTZ verification, preset management, and later report-side snapshot selection

## Recommended Frontend Principle

Treat the AI audit as a report workspace that consumes image assets already known to the system.

The browser should support three image-source modes:

1. `Capture from assigned camera`
2. `Choose existing site snapshots`
3. `Upload fallback images manually`

The first two should become the default product workflow. Manual upload should remain as a fallback, not the primary path.

Live video on the jobsite page should remain a separate viewing surface, not the canonical AI input surface.

## Summary Rationale

The frontend rollout should prefer stored snapshots before live stream features because that matches both the current UI and the current security constraints.

Why this is the best current route:

1. the jobsite page already has a visual camera portal that can adopt latest stored snapshots quickly
2. the report workflow already has a clear place to bind a report-aware audit route
3. the browser can stay inside normal app auth and RBAC instead of becoming a device-control surface
4. saved snapshots are easier to explain, review, and attach to reports than transient live frames
5. live view can still be added later for the hero portal without redefining the AI evidence path
6. the UI should reject malformed stream placeholders early because a truthy string is not the same thing as a usable live view
7. readiness language should stay conservative and derived from real evidence, not from optimistic inventory labels alone

## Historical Sprint 7 Integration Decisions

The older Sprint 7 snapshot-to-AI proposal has now been folded into this frontend strategy.

The design decisions that still matter on the frontend are:

1. Sprint 7 is `snapshot-first`, not `streaming-first`, for AI evidence
2. the browser should never talk directly to a camera device
3. the web app remains the authenticated control plane for snapshot selection and report ownership
4. live viewing and AI evidence selection are related, but they are not the same workflow
5. stored snapshots are easier to explain, review, and bind to reports than transient live frames
6. report context should exist before evidence selection becomes meaningful

That is why the frontend now prefers this staged workflow:

1. capture or reuse a stored snapshot
2. review it in the jobsite media workspace or Audit
3. select it into report evidence
4. analyze that selected set in Audit

## Operational Readiness Labels

The current readiness badges are intended to describe what the system can actually verify today, not what a user hopes the camera can do eventually.

### Snapshot pipeline labels

1. `Snapshot verified`
   - meaning: the camera has already produced at least one successful stored snapshot
   - operator interpretation: this camera is proven working for the current snapshot MVP path
   - how to improve or maintain: no immediate fix is needed; continue normal use or extend into live view/PTZ later
2. `Ready for first capture`
   - meaning: the camera appears configured for snapshot capture, but the system has not yet seen a successful snapshot
   - operator interpretation: the camera is configured but not yet proven
   - how to fix: trigger a snapshot; success should move the camera to `Snapshot verified`, while failure should expose a troubleshooting path
3. `Capture failed`
   - meaning: the last known snapshot attempt failed
   - operator interpretation: the camera is not currently proven operational for the snapshot workflow
   - how to fix: review credentials, host, port, channel, provider, and worker connectivity, then retry capture
4. `Display only`
   - meaning: snapshot capability is disabled for this camera
   - operator interpretation: this camera is not expected to feed the snapshot pipeline
   - how to fix: enable snapshot capability and complete routing configuration only if the camera should participate in the evidence workflow

### Live-view labels

1. `Live view configured`
   - meaning: a full absolute stream URL is stored for the camera
   - operator interpretation: a live-view endpoint is configured, but this alone does not prove browser playback
   - how to fix or improve: verify that the endpoint is truly browser-playable; replace it if it is not
2. `Stream needs cleanup`
   - meaning: a stream value exists, but it is malformed for a real media endpoint, such as a bare `host:port`
   - operator interpretation: the saved stream value should not be trusted for live playback
   - how to fix: clear the field or replace it with a full URL such as `https://camera.example/live.m3u8` or `rtsp://camera.example/stream`
3. `Snapshot-first`
   - meaning: no valid live-view endpoint is configured, so saved snapshots remain the primary viewing path
   - operator interpretation: this is normal for the current MVP and is not itself an error state
   - how to change it: add a valid live-view endpoint only if a real browser-safe or supported stream path exists

### Control labels

1. `PTZ enabled`
   - meaning: the camera record is marked as PTZ-capable
   - operator interpretation: the product should treat PTZ as expected for this device, but the flag alone is not proof that PTZ transport is already verified
   - how to fix or validate: confirm the device actually supports PTZ and complete PTZ verification in the next rollout slice
2. `PTZ disabled`
   - meaning: the camera is not expected to expose PTZ controls
   - operator interpretation: this is normal for fixed-position devices
   - how to change it: enable only when the physical device and the product workflow both support PTZ

## Recommended Route Strategy

The current standalone `/audit` route is too detached.

Recommended target:

1. move the canonical audit workspace under the dashboard shell
2. bind it to a report and site explicitly

Preferred route options:

1. `dashboard/inspect/[reportId]`
2. `dashboard/jobsites/[siteId]/reports/[reportId]/audit`

Either is acceptable, but the route must carry:

1. `report_id`
2. `site_id`
3. the current user context through the normal dashboard auth shell

## Recommended User Workflow

### 1. Inspector or manager starts a report

From `Inspect` or the individual jobsite page:

1. create or open a report
2. route the user into the audit workspace with `report_id` and `site_id`
3. default the report name from jobsite context, but keep the field editable and reversible

Important UX note:

1. the generated report name should stay generic rather than hardcoding a cadence label such as `weekly`
2. current local behavior follows that rule by using an `Inspection Report` label plus date and short site token
3. if the user customizes the generated name, a compact confirm/cancel pattern should appear rather than a large reset button
4. if the user clears the field and leaves it empty, the generated default should repopulate

### 2. Audit workspace loads context

The page should load:

1. report metadata
2. site metadata
3. assigned cameras for the site
4. recent snapshots for those cameras
5. any saved draft selections or AI findings

### 3. User chooses image sources

The UI should offer:

1. `Capture new snapshot`
2. `Select recent snapshots`
3. `Upload local files`

### 4. User submits selected assets to AI

The page should show exactly:

1. which cameras contributed
2. which snapshots were selected
3. capture timestamps
4. whether any images were uploaded manually instead of captured from site cameras

### 5. User reviews AI output

The current editable checklist pattern remains useful, but it should be backed by persisted draft state.

The same report-review surface should eventually capture report sign-off details such as:

1. `Inspected By`
2. final inspector title if not already known from the user profile
3. sign-off timestamp

Those values should not remain part of the pending jobsite setup workflow.

### 6. User saves, finalizes, or returns

After generation:

1. the workflow should return the user to the report lifecycle
2. the app should clearly show that the report now owns the generated artifact

## Current Implemented Snapshot Lifecycle

The current frontend workflow is now a real snapshot-to-audit flow rather than a detached upload-only prototype.

### 1. Snapshot acquisition

Snapshots currently enter the UI through these paths:

1. camera creation can trigger a best-effort bootstrap capture
2. the jobsite hero portal exposes manual `Capture Snapshot`
3. PTZ verification is intentionally paired with a follow-up manual capture
4. the browser does not talk directly to the camera; it calls `POST /api/cameras/[id]/snapshot`

### 2. Transfer into the app display layer

Once capture is requested:

1. the web app calls the internal camera worker
2. the worker captures the JPEG and writes it to bucket storage
3. the web app persists the `camera_snapshots` row
4. the jobsites gallery hydrates from `GET /api/sites/snapshot-previews`
5. the individual jobsite page hydrates from `GET /api/sites/[id]/snapshots/summary`
6. both surfaces then render saved snapshots without needing direct browser access to the device

### 3. Display behavior

The UI now treats saved stills as the canonical evidence/display fallback:

1. the primary jobsites page shows the latest saved site snapshot when no explicit site thumbnail exists
2. the individual jobsite hero uses the latest saved snapshot when no valid live stream is available
3. saved snapshots are also available in `Site Media`
4. live streaming remains a later operational-viewing concern, not the current evidence path

### 4. Review and curation

The media workspace now separates operational intake from kept evidence:

1. newly captured snapshots begin as `transient`
2. transient captures appear in `Review queue`
3. promoted captures appear in `Saved snapshots`
4. `Delete capture` exists only in `Review queue`
5. deletion is gated to `admin` / `super_admin`
6. `Saved snapshots` is intentionally non-destructive and stays focused on curation
7. snapshots attached to editable draft reports now show a distinct `Attached to draft` state and can be released back into the normal saved/review lifecycle
8. snapshots already used by finalized or published reports now move into a separate archived evidence surface instead of staying mixed into the active saved gallery

### 5. Report selection

Report evidence selection is now available before AI generation:

1. `Inspect -> Start report` creates a draft report shell and routes directly into `/audit`
2. Audit loads the site's saved snapshots for that draft report
3. the user can mark snapshots as `Use for report` or `Remove from report`
4. those selections persist through `POST /api/reports/[id]/snapshots/select`
5. the jobsite `Saved snapshots` view still exposes report-selection controls as a secondary surface, but Audit is now the primary workflow
6. releasing a snapshot from editable draft reports now restores it to the saved gallery so it can later be moved back into `Review queue` or deleted after demotion

### 6. Audit evidence use

The current audit workflow now treats selected camera snapshots as the primary evidence source:

1. Audit loads the current report-selected snapshot set
2. the page shows selected camera evidence separately from manual-upload fallback files
3. `Analyze selected snapshots` runs the AI flow from the selected snapshot set
4. manual upload remains available as fallback only
5. current limitation: the browser still relays selected snapshot bytes before posting them to the AI endpoint

## Recommended UI Components

### 0. Jobsite hero live camera portal

This is the one place where live viewing is explicitly required.

Recommended behavior:

1. show the current selected camera feed or browser-playable live view
2. keep PTZ controls attached here, not on the AI page
3. allow the user to save named presets from this surface later
4. optionally provide `Capture Snapshot` from this surface once backend capture exists
5. fall back to the latest saved snapshot if the configured live stream URL is present but does not actually render in the browser

The live portal should be treated as an operational viewing tool, while the audit workspace remains the report tool.

Current implementation note:

1. the fallback now exists in the hero player and jobsite camera previews
2. the jobsite hero now exposes a manual `Capture Snapshot` action so PTZ movement can be verified without relying on a browser-playable live stream
3. the former `Recent Photos` tab is now a site media workspace with separate `Camera Snapshots` and `Inspection Photos` sections
4. the camera snapshot section intentionally shows only the latest 12 stills in the UI; this display cap is separate from backend retention and cleanup policy

## Snapshot Hydration Optimization Path

The next optimization work should improve snapshot delivery without prematurely coupling the UI to the later live-stream architecture.

### Phase A: centralize site snapshot state

1. move jobsite snapshot fetch, derivation, and refresh behavior into one shared client hook or store
2. derive `latest-by-camera`, gallery slices, and preview URL helpers from that single source
3. optimistically insert a newly captured snapshot into local state before background refresh completes

Why first:

1. it immediately improves PTZ-to-snapshot feedback on the jobsite page
2. it gives the upcoming report-selection slice one canonical snapshot source instead of multiple ad hoc derivations
3. it improves maintainability without forcing a backend contract change first

Current status:

1. the first implementation step is now in place through a shared `useSiteSnapshots(siteId)` hook
2. manual `Capture Snapshot` now updates the local jobsite snapshot state before the background refresh resolves

### Phase B: move snapshot view shaping to the backend

1. add a site snapshot summary contract that returns:
   - latest snapshot per camera
   - recent gallery snapshots
   - later, report-selection state
2. stop having the page derive multiple snapshot views from one raw list

Why next:

1. it reduces repeated client-side shaping work
2. it gives report selection and future live-view fallback one canonical server-owned snapshot view model
3. it becomes the right seam for later audit/report hydration

Current status:

1. `GET /api/sites/[id]/snapshots/summary` now returns:
   - latest snapshot per camera
   - recent gallery snapshots
   - captured snapshot counts
2. the shared site snapshot hook now hydrates the jobsite page from that summary contract instead of a raw `camera_snapshots` list
3. the summary contract now supports curated-only versus all-captures gallery hydration so the hero can stay current while the gallery remains intentionally curated

### Phase C: remove N+1 snapshot preview loading on the jobsites gallery

1. replace per-site `GET /api/sites/[id]/snapshots?limit=1` calls with one aggregate preview source
2. return one latest snapshot preview record per visible site

Why next:

1. the current jobsites gallery will not scale well if every site performs its own snapshot lookup
2. this is the highest-value cross-page performance improvement after the jobsite hook exists

Current status:

1. the jobsites gallery now uses one aggregate `GET /api/sites/snapshot-previews` route
2. the old per-site `GET /api/sites/[id]/snapshots?limit=1` loading pattern has been removed
3. the primary jobsites page now preloads snapshot preview image URLs before the gallery cards render so the page avoids the visible placeholder-to-image pop-in when navigating into `/dashboard/sites`
4. the audit workspace now primes the first batch of saved snapshot previews before rendering the evidence grid, and the snapshot-content route now uses stronger private browser caching for immutable snapshot IDs

### Phase C.1: add snapshot curation state

1. add a durable `visibility_state` to `camera_snapshots`
2. default new operational captures to `transient`
3. keep `latest_by_camera` hydration independent from gallery curation so camera verification remains fast
4. show curated snapshots only by default in `Site Media`
5. expose a manager-only review queue for transient operational stills so they can be reviewed and promoted without polluting the saved gallery

Why before report selection:

1. it prevents the gallery from becoming an indiscriminate dump of every PTZ verification still
2. it preserves the fast operational capture loop without forcing a user decision before the hero can refresh
3. it creates a cleaner evidence surface for the later `Use for report` action

### Phase D: add review-queue deletion

1. expose `Delete capture` only in `Review queue`
2. gate the action to `admin` and `super_admin`
3. keep `Saved snapshots` non-destructive and limited to curation actions
4. remove deleted snapshots from both the review queue and future hydration payloads

Why next:

1. the curation UI now distinguishes saved evidence from transient captures, so deletion belongs naturally at the transient review stage
2. it prevents users from treating `Saved snapshots` as a destructive surface
3. it sets up a cleaner evidence handoff for the later report-selection slice

Current status:

1. `Delete capture` is now implemented only for transient review-queue cards
2. the jobsite media workspace removes deleted captures locally and then refreshes hydrated snapshot state
3. deleted snapshots no longer reappear in jobsite or jobsites hydration because the read routes now exclude tombstoned rows
4. admin-visible cleanup messaging now distinguishes between fully removed objects and `pending_cleanup` worker fallbacks

### Phase E: add report-selection state to snapshot hydration

1. include `selected_for_report` or equivalent selection metadata in snapshot summary payloads
2. let `Site Media -> Camera Snapshots` reflect draft-report ownership directly

Why after Phase B:

1. report selection should layer onto a stable snapshot view model
2. gallery hygiene and delete rules depend on knowing which snapshots are report-bound

Current status:

1. the jobsite media workspace now exposes a draft-report selector plus state-driven report actions on saved snapshots:
   - unbound saved snapshots show `Use for report`
   - snapshots attached to the active draft show `Remove from report`
   - snapshots attached to some other editable draft show `Remove from draft` or `Remove from drafts`
   - the older standalone `Release draft bindings` button has been folded into those removal actions so each card only shows one report-state action at a time
2. `Inspect -> Start report` now creates a draft shell and routes directly into the audit workspace
3. the audit workspace now loads the site's saved snapshots, lets the user select or deselect report evidence in place, and then offers `Analyze selected snapshots` as the primary AI evidence path
4. manual photo upload remains available as fallback
5. current audit analysis still relays selected snapshot bytes through the browser before posting them to the AI endpoint
6. the jobsite `Saved snapshots` report-selection controls still exist, but report evidence can now be managed entirely inside Audit without forcing a page bounce

### Phase F: refine transport and caching

1. strengthen immutable caching for `/api/snapshots/[id]/content`
2. consider direct or signed preview URLs later if the worker/proxy boundary remains a bottleneck
3. optionally add auto-capture-after-PTZ only after the report-owned snapshot flow is stable

Why last:

1. these are real optimizations, but they are less important than first cleaning up the state and query model
2. live stream remains a later operational-viewing phase and should not distort the snapshot-first evidence pipeline

## Current Rendering Optimization Gaps

Snapshot rendering is now good enough for the current workflow, but a few bottlenecks still remain across the main UI surfaces.

### Jobsites gallery

1. the aggregate preview route removed the old N+1 lookup problem
2. preview priming now avoids the obvious placeholder-to-image pop-in
3. remaining gap: cold preview reads still depend on the current snapshot-content proxy path

### Individual jobsite page

1. the shared site snapshot hook improved local snapshot hydration and PTZ-to-still feedback
2. latest-by-camera and gallery data now come from one summary contract
3. remaining gap: multi-camera pages still depend on repeated proxied preview reads for actual image bytes

### Audit workspace

1. Audit now primes the first batch of saved snapshot previews before rendering
2. selected report evidence renders through the same snapshot-content route
3. remaining gaps:
   - the page can still fetch the same snapshot more than once across saved and selected sections
   - cold loads still pay per-image proxy cost
   - report-selection state is still not attached to the main snapshot hydration payload

## Recommended Rendering Optimization Order

### Stage 1: finish backend-owned AI evidence consumption

1. remove the current browser relay for report-selected snapshot bytes during AI analysis
2. keep manual upload as fallback only
3. treat this as the highest-value optimization because it removes the heaviest artifact relay from the browser

### Stage 2: unify snapshot hydration with report-selection state

1. attach report-selection metadata to hydrated snapshot summary payloads
2. reduce separate selection-state fetches on Audit
3. keep shared snapshot hydration seams as the canonical client data source

### Stage 3: reduce duplicate preview reads on Audit

1. reuse already-hydrated preview state across saved and selected evidence sections where possible
2. keep first-visible cards eager and high-priority while deeper grids remain lazy
3. avoid fetching identical preview content twice just because the same snapshot appears in two evidence surfaces

### Stage 4: evaluate faster preview delivery

1. if the proxy path remains the dominant bottleneck, evaluate a dedicated preview-delivery contract
2. candidates can include signed preview URLs or a backend-generated preview surface
3. do not bypass auth or make snapshot artifacts public just to gain speed

## Snapshot Deletion Guardrail

Snapshot deletion should remain a governed cleanup operation, not a casual gallery action.

Recommended policy:

1. expose delete only to `admin` and `super_admin`
2. block deletion for any snapshot currently bound through `report_snapshot_selections`
3. prefer soft-delete bookkeeping first, then object removal
4. keep ordinary cleanup mostly automated through retention policy rather than relying on users to manually prune galleries

Rationale:

1. camera snapshots are on the path to becoming report evidence
2. deleting a report-bound still from a gallery is the wrong default behavior
3. selection/pinning must exist before gallery deletion is made prominent in the UI

## Next Proposed Frontend Slice

The next frontend slice should move from curation into report evidence selection:

1. remove the current browser relay so the AI workflow can consume report-selected snapshots from backend storage directly
2. optionally attach report-selection metadata to the hydrated snapshot summary payloads so selection state no longer needs a separate fetch
3. keep destructive actions out of `Saved snapshots`
4. revisit retention-job automation and cleanup reconciliation UX only after the report-selected snapshot path is fully backend-owned

Why this is next:

1. the jobsite page is now both the camera-operations surface and the first practical media review surface
2. the user-facing report-selection flow now exists, but the audit page still rebuilds multipart uploads in the browser
3. the next high-value improvement is to let the backend AI flow consume the selected stored snapshots directly
4. a draft report shell now gives the product the durable owner needed for that backend-owned evidence flow

What should still wait:

1. full live-stream architecture work
2. blending camera snapshots and inspection photos into one undifferentiated grid
3. gallery deletion for snapshots that may later become report-bound evidence

### 1. Camera source picker

This should display assigned site cameras and basic state:

1. camera name
2. camera status
3. last snapshot timestamp
4. last snapshot preview
5. `Capture Snapshot` action
6. optional `Use AI Default Preset` indicator

### 2. Snapshot gallery

This should display:

1. recent snapshots grouped by camera
2. captured time
3. selection state
4. thumbnail preview

Current implementation note:

1. the jobsite media workspace now separates `Saved snapshots` from a manager-only `Review queue`
2. newly captured stills still update the hero and latest-by-camera state immediately, but they start as `transient` until a camera manager saves them into the gallery
3. the review queue holds recent operational captures awaiting curation, while the saved gallery remains the cleaner evidence-facing surface
4. the gallery is intentionally lightweight and snapshot-first; it is meant to act as an inspection/report candidate repository, not as the full retention boundary
5. the next step after transient deletion is to add report-bound selection state and a `Use for report` action
6. the intended UX should allow multiple selected stills across one or more cameras

Curation-state interpretation:

1. `transient`
   - retained operationally
   - hidden from the default curated gallery
   - visible inside the manager review queue
2. `gallery`
   - visible in the saved gallery
   - removable back into the review queue without being deleted
3. `report_selected`
   - protected evidence state
   - should remain visible and should not be demoted or deleted casually

Important UX distinction:

1. `Move to review queue` is not deletion
2. it changes curation visibility only
3. actual deletion and retention expiry remain separate backend-governed operations

### 2A. Report-bound selection flow

Recommended interaction:

1. user starts a draft report from `Inspect`
2. user lands on the jobsite page or report-aware audit workspace with `report_id` and `site_id`
3. user reviews `Camera Snapshots` in `Site Media`
4. user marks one or more stills as `Use for report`
5. the app persists those snapshot ids against the report
6. the audit workspace loads that selected set as the primary AI evidence collection

Why the draft report should exist first:

1. the selected snapshots need a durable owner
2. the product must distinguish temporary gallery stills from report evidence
3. AI generation should be tied to a real report lifecycle, not a transient gallery state

### 3. AI run panel

This should display:

1. selected snapshot count
2. selected camera count
3. current run status
4. progress and failure states

### 4. Inspection editor

This can evolve from the current `/audit` checklist editor, but it should:

1. use app styling instead of inline-only styling
2. save draft state
3. preserve provenance for the selected snapshot set

### 5. Preset manager

Once PTZ-backed presets are implemented, the jobsite page should allow:

1. save current PTZ state as preset
2. name preset
3. mark preset as `AI default`
4. choose preset for report capture

## Recommended Frontend Feedback Model

The user needs clear feedback at each step:

1. snapshot request queued
2. snapshot capture succeeded or failed
3. selected snapshot set saved
4. AI run started
5. AI run completed
6. PDF generated and attached to report

Each of those messages should appear close to the relevant component, not at a generic page top.

## Recommended UI Relationship To Camera Control

Do not couple PTZ to the first snapshot MVP too tightly.

First UI milestone:

1. choose a camera
2. request a still capture
3. review stored snapshot
4. send snapshot to AI

Later UI milestone:

1. add PTZ or preset controls
2. add `Capture current view` from a PTZ-adjusted camera state

This keeps the first usable workflow simple.

However, PTZ presets can become the bridge between live view and AI later:

1. the user frames the important site view on the jobsite page
2. saves that view as a preset
3. marks it as an AI snapshot preset
4. later report captures can use that preset automatically

## Critical Frontend Constraints

The frontend strategy depends on several non-negotiable constraints:

1. the browser must not talk directly to Reolink cameras
2. the browser must not own camera credentials
3. the AI workspace must be bound to `report_id` and `site_id`
4. manual upload should remain fallback behavior, not the primary long-term source
5. PTZ should not be part of the first snapshot MVP

If those constraints are ignored, the frontend will drift back into a detached prototype instead of a report-owned inspection workflow.

## Failure Modes And Frontend Workarounds

### 1. Direct browser-to-camera communication

Problem:

1. weakens security and tenancy boundaries
2. makes permissions difficult to enforce

Frontend handling:

1. camera actions should always target app APIs
2. the UI should request a snapshot, not a raw camera URL

### 2. Detached AI route without report context

Problem:

1. users lose track of what inspection they are working on
2. generated output may not belong to a real report

Frontend handling:

1. route into a report-aware audit page
2. always show report and site context in the page header

### 3. Snapshot-only artifacts not durably owned by the app

Problem:

1. users cannot trust that the report owns the generated evidence
2. refresh or navigation may create ambiguity

Frontend handling:

1. display selected snapshots as report-owned assets
2. show explicit save and attachment state in the workflow

### 4. PTZ mixed into the first milestone

Problem:

1. clutters the first usable workflow
2. increases UI complexity before the core path is stable

Frontend handling:

1. launch with `Capture Snapshot` and `Choose Snapshot`
2. reserve PTZ and presets for a later enhancement pass

### 5. Live video mistaken for AI evidence

Problem:

1. users may assume the visible stream frame is the same thing as the saved report artifact
2. this creates confusion about what evidence was actually analyzed

Frontend handling:

1. visually distinguish `Live View` from `Saved Snapshot`
2. show selected snapshots as explicit report artifacts
3. if preset-based capture is used, show which preset was used to generate the saved snapshot

## Recommended Frontend Resolution Order

### Phase 1: report-aware routing

1. replace the plain `/audit` handoff with a report-aware dashboard route
2. pass `site_id` and `report_id`

### Phase 2: snapshot source selection

1. add assigned camera list
2. add recent snapshot gallery
3. keep manual upload as fallback

Immediate front-end extension after the current backend milestone:

1. show the latest stored snapshot in the jobsite hero portal
2. label it clearly as `Saved Snapshot`
3. show the capture timestamp
4. preserve room for later live-view enhancement without conflating the saved image with a live feed

### Phase 3: draft persistence

1. preserve selected snapshots
2. preserve AI output and edits
3. allow resume after refresh or navigation

### Phase 4: report return path

1. show generated artifact state
2. return the user into the report workflow with confidence

### Phase 5: live-view and PTZ enhancements

1. optional `Capture from live view`
2. optional preset-aware or PTZ-aware capture

## Immediate Sprint 7 TODOs

1. surface the latest stored snapshot on the jobsite page
2. add a timestamped saved-snapshot treatment in the hero camera portal
3. design the first `Select snapshots for analysis` card
4. rebuild the current audit page into dashboard-consistent components
5. keep manual file upload available until the camera-backed path is stable
6. move from single-snapshot verification to a real snapshot selection workflow

## Summary

The frontend should evolve from:

1. standalone upload-based AI page

to:

1. report-aware dashboard workspace
2. camera-backed snapshot selection flow
3. persisted AI editing experience
4. clear return path into report review and publication

That is the most direct path from the current Sprint 5.5 prototype to a production-ready camera-assisted inspection workflow.

## Current Sprint 7 Workflow Carryovers

The following frontend carryovers are already reflected in the current local Sprint 7 working state:

1. the `Inspect` page no longer exposes the inspector assignment dropdown
2. the report name is generated automatically but remains user-editable
3. custom report-name edits now use compact check and X controls for keep/reset behavior
4. the two legacy `Inspect` queue sections for review/finalization have been removed from the page body
5. the pending workspace now captures more site metadata, while `Inspected By` is intentionally deferred to report sign-off
6. the pending workspace now uses a clearer text hierarchy so labels, placeholders, and populated values are easier to distinguish

## Current Sprint 7 Camera Milestone

The first backend-backed camera milestone is now complete:

1. the app can request a real Reolink snapshot through the internal worker
2. the worker stores the snapshot in bucket storage
3. the app persists the snapshot row and metadata
4. the jobsite hero portal is now wired locally to render the latest stored snapshot
5. the next frontend phase is to carry those stored snapshots into report selection and AI review flows

## Current Camera Onboarding Milestone

The management workflow has now moved beyond display-only camera creation:

1. admins can persist provider, host, port, channel, snapshot method, and snapshot/PTZ capability flags
2. this makes the camera record itself a more accurate source of truth for snapshot routing
3. the first one-step admin credential flow is now part of camera onboarding, but explicit credential rotation and removal UX are still follow-up work

## Current Frontend Pickup Point

The frontend no longer needs a separate Sprint 7 handoff file.

Current working baseline:

1. `Inspect -> Start report` routes directly into Audit with a real draft report context
2. Audit now loads saved site snapshots and the current report-selected set before AI generation
3. saved snapshots are the primary report evidence path
4. manual upload remains fallback only
5. the jobsites page, individual jobsite page, and Audit now all use snapshot-first rendering behavior with targeted preload/eager treatment for first-visible cards

Immediate frontend task order:

1. remove the browser relay so AI analysis consumes report-selected snapshots through a backend-owned path
2. attach report-selection state to hydrated snapshot payloads so Audit does not need separate selection-state fetches
3. reduce duplicate preview reads across saved and selected evidence sections on Audit
4. keep destructive actions isolated to `Review queue` and leave `Saved snapshots` non-destructive

Still deferred by design:

1. full live-stream architecture
2. multi-camera live-stream handling
3. preset-driven capture UX
4. retention-job management UI before the backend cleanup path is stable

## Next Session Pickup Point

The current merged Sprint 7 frontend baseline is now:

1. jobsites, jobsite, and Audit all render snapshot-backed imagery
2. Audit is the primary snapshot-selection surface for report evidence
3. the jobsite `Saved snapshots` gallery still exposes secondary report actions with clearer state-driven labels
4. review-queue deletion and archived-evidence handling are now in place

The next frontend task order should be:

1. remove duplicate snapshot preview reads across Audit saved/selected sections by reusing one hydrated client state
2. tighten preview loading so saved snapshots on Audit and jobsites render faster on first load
3. attach report-selection state directly to hydrated snapshot payloads so the UI stops making separate selection-state fetches
4. add a clearer archived-evidence and draft-binding summary treatment where needed, but keep archived evidence out of the active saved/review queues
5. defer any further live-stream UX until the backend-owned AI evidence path is complete

## Post Sprint 7 Meeting Notes

assign team: roles and users allocated to list in pending activation workspace.

1. who should populate the assign team element list prior to jobsite approval
2. clean current data entries in db, update.(optional)
3. super admin jobsite creation , should have to still go through pending jobsite approval; should be moved to approval queue.
4. change admin account password back to seed password.
5. public facing reports page: how to access? QR code construction site public view, reports for that site should be viewable, qr code creation at jobsite activation. create a downloadable qr code png? jpeg? for physical posting. house the qr code with report archive or downloadable reports tab .

## Post Sprint 7 Meeting Resolution Status

As of April 6, 2026, the current frontend branch baseline now reflects the following implemented outcomes from those meeting notes:

### 1. Assign Team now mirrors explicit backend assignment state

1. `Pending -> Assign Team` is now a read-only reflection of the current backend jobsite assignments rather than a second assignment editor.
2. `Management -> Users -> Assign User to Jobsite` remains the explicit mutation surface.
3. when a manager assigns or unassigns a user there, the pending workspace now rehydrates and updates the checked state for the selected jobsite without requiring a full manual page refresh
4. explicit assignments now remain visible in the pending workspace even if the assigned user falls outside the default company or role-scoped candidate list, so the UI does not hide a real backend association
5. checked boxes in `Assign Team` should now be interpreted as `this user is already attached to the jobsite in backend state`

### 2. Manager-created jobsites now follow the pending-approval workflow

1. jobsites created by `admin` or `super_admin` now enter the pending approval queue instead of going active immediately
2. this keeps manager-created jobsites aligned with the same pending-workspace completion and activation review flow used for contractor-created jobsites
3. because the main Jobsites page still intentionally excludes `pending` lifecycle rows, newly created pending jobsites are expected to appear in `Pending`, not in the normal Jobsites inventory, until activation is complete

### 3. Public portal QR delivery is now active in the jobsite reports workspace

1. the old placeholder `Generate QR Code` action has been replaced by a real QR flow in the jobsite reports tab
2. activated jobsites now expose a `Show QR Code` toggle that expands an in-app QR preview
3. that same expanded section now includes `Download QR Code Image` for physical site posting
4. the QR image is generated on demand from the jobsite's existing public portal URL rather than being stored as a separate permanent asset
5. pending jobsites do not expose the QR preview or download until activation is complete
6. this keeps the public portal and the posted QR code aligned to the same stable jobsite share URL

### 4. Important operator note on site visibility

1. `admin` views remain company-scoped
2. `super_admin` can see cross-company jobsites and pending queues
3. if a jobsite appears missing after switching accounts, first verify whether the current session is `admin` or `super_admin`
4. this visibility behavior is expected RBAC behavior and is not itself evidence that a jobsite row was deleted

### 5. Current frontend branch baseline after the latest merge sync

1. the current Sprint 7 working branch has been merged forward with the latest `e2i-dev` state
2. the frontend QR, pending-assignment, and manager-created-pending behaviors described above are part of that merged baseline
3. verification for this branch baseline included targeted workflow tests, lint, and production build validation before the merge-prep push

### 6. QR portal targeting and report-artifact display were tightened after runtime verification

1. QR generation now resolves against a canonical public app origin instead of blindly encoding the current request host
2. the QR route now prefers Railway's public domain or an explicit app URL override before falling back to forwarded or request origins
3. this fixes the earlier localhost QR problem where scanning from a phone pointed to an unreachable local address instead of the deployed public portal
4. runtime verification confirmed that the public portal for a live slug such as `helios-5600658b` is reachable without authentication and now serves the expected empty-state when no finalized published reports exist
5. the jobsite `Downloadable Reports` tab now shows only finalized reports that already have a PDF path
6. draft reports and abandoned audit shells no longer render there as fake downloadable artifacts with `Pending File`
7. the jobsite-page `Create Report` handoff now uses the same `site_id` and `report_id` query parameters that the audit workspace already expects
