# Sprint 5 Frontend Delivery Status

Last updated: March 23, 2026
Branch: `e2i-dev`
Scope: delivered Sprint 5 frontend behaviors, current MVP-alignment gaps, and follow-up TODOs

## Purpose

This document records what Sprint 5 frontend work is now implemented in the UI branch, what is still incomplete against the MVP specification, and what follow-up work is required to reach expected operability.

## Workflow Planning Pointer

For the current workflow-focused handoff that ties the implemented UI to project creation, approval, inspection, cameras, RBAC, and next-sprint execution order, also use:

1. `docs/front_end/sprints/sprint_5/frontend-primary-workflows-and-strategy.md`
2. `docs/back_end/sprints/sprint_5/backend-workflow-data-rbac-strategy.md`
3. `docs/role-based-operational-model.md`
4. `docs/role-based-user-story-test-schema.md`

## Sprint 5 Task Status

### 1. Final Login Page

Status: Implemented with one remaining recovery gap

Implemented:

1. Final login layout and branded page structure
2. Working backend-auth login flow with error messaging
3. Role-aware redirect after successful sign-in
4. Login page password-help link
5. `Forgot password` helper page that explains the current recovery workflow
6. In-app password change workflow from `Dashboard > Settings > Security`

Current gap:

1. Full email token reset flow is not implemented yet

### 2. Final Jobsites Home Page

Status: Implemented for Sprint 5 MVP navigation and lifecycle behavior

Implemented:

1. Jobsites route and sidebar navigation
2. Search by name or location
3. Active and archived lifecycle filtering
4. Gallery and directory view toggle
5. Pending jobsites removed from the main Jobsites view
6. Jobsite cards and list rows now surface lifecycle, compliance, and inspection-related indicators
7. Direct navigation into the individual jobsite workspace

Current gaps:

1. Snapshot data still depends on available thumbnail data and does not yet guarantee real hourly image freshness
2. Final visual polish may still be needed if product review wants a stricter match to the MVP mock layout

### 3. Final System Management Page

Status: Implemented with a few admin-operability carryovers

Implemented:

1. Management route and sidebar navigation
2. User account creation
3. User-to-jobsite assignment and unassignment
4. User account status management
5. Invite-email helper after account creation
6. Camera creation
7. Camera edit, reassign, and delete controls
8. Camera metadata editing for name, location, stream URL placeholder, and status
9. Jobsite oversight with direct open-jobsite links
10. Deep link from Management into the Pending workspace
11. Jobsite archive and reactivate controls
12. Draft report creation from the jobsite oversight section

Current gaps:

1. The page still uses card/list management sections rather than denser table-style admin grids
2. Invite delivery is still a helper workflow, not a true mail service integration
3. Camera fixed-IP fields are not represented yet because the current schema does not expose them

### 4. Final Individual Jobsites Page

Status: Implemented with remaining media/report integration gaps

Implemented:

1. Expanded metadata header with collapse and expand behavior
2. Lifecycle, compliance, team, and camera coverage summary cards
3. Pending-state banner and active no-camera state
4. Multi-camera support with focus view and grid view
5. Camera selection in focus mode
6. Report workspace actions for:
   - Create Report
   - Upload PDF staging
   - Generate QR Code panel
7. Public portal shortcut from the report workspace
8. Assigned users tab
9. Recent photos tab

Current gaps:

1. PTZ controls are still placeholder-only
2. PDF upload is staged in the UI only and is not persisted to storage
3. QR generation is represented as a workflow panel, not a generated QR asset

### 5. Create New Projects Form

Status: Implemented for contractor intake into the pending lifecycle

Implemented:

1. New Project route and sidebar navigation
2. Contractor intake form for creating a jobsite
3. Submission into the `pending` lifecycle
4. Optional contact information fields
5. Optional staged PDF naming support in the UI
6. Redirect into the created jobsite flow

Current gaps:

1. PDF upload is not stored in persistent backend storage yet
2. Final field requirements may still need adjustment if MVP-required metadata expands

### 6. Create Pending Jobsites Page

Status: Implemented as a real admin finalization workspace

Implemented:

1. Pending queue route and sidebar navigation
2. Queue metrics for pending and review-needed jobsites
3. Selectable queue list
4. Admin workspace for:
   - editing metadata
   - assigning users
   - attaching cameras
   - saving draft details
   - approving and activating pending jobsites
   - approving contractor-requested updates
5. Readiness checks surfaced in the UI before activation
6. Deep linking into a specific queued jobsite from Management

Current gaps:

1. Document upload remains staged rather than stored
2. Additional activation wizard polish may still be needed if PM wants a stricter step-by-step flow

## Frontend Behaviors Successfully Landed In This Sprint Slice

High-signal frontend work delivered in this branch:

1. Jobsites page lifecycle filtering and view-mode improvements
2. Pending page conversion from queue-only view into activation workspace
3. Individual jobsite page conversion into a fuller command-center view
4. Management workspace expansion for users, cameras, and lifecycle actions
5. Login-to-password-help flow cleanup
6. Settings-based password update UX
7. Signup session bootstrap now follows the same authenticated client-session handoff as normal login
8. Login immediately after logout no longer fails because of a stale client logout marker
9. Pending queue cards and selected pending workspace now display start date and estimated completion
10. Pending workflow now deep-links directly into `Management > Cameras` with the selected jobsite preloaded into the create-camera form

## Latest Session Progress

This session added the following frontend-facing improvements on top of the existing Sprint 5 delivery:

1. Fixed public signup redirect/session behavior so a newly created contractor account no longer bounces back to `Login`
2. Fixed explicit login after logout so the client-side logout suppression marker does not block the next sign-in attempt
3. Added targeted frontend regression coverage for the signup session bootstrap flow
4. Added a browser regression for successful login when a recent logout marker exists
5. Normalized pending-workspace date input handling so saved project dates display correctly for super-admin and admin activation review
6. Added visible project start and estimated completion summaries to the pending approval queue cards
7. Added a direct `Create Camera` path from the pending activation workspace into `Management > Cameras`
8. Preselected the target jobsite when entering the camera-create workflow from the pending page

## Remaining Frontend Gaps

The main frontend gaps still open are:

1. true QR asset rendering and download
2. persistent PDF upload UI tied to backend storage
3. full PTZ behavior once the camera platform is integrated
4. denser admin table presentation if required by product review
5. optional final visual polish after MVP signoff review

## Frontend TODOs

Priority frontend follow-up work:

1. Replace staged PDF upload interactions with real upload success states and persisted file references
2. Add final QR rendering once the backend public-report asset flow is defined
3. Replace PTZ placeholders with live camera control wiring when stream provider details are available
4. Convert remaining admin cards into compact table layouts if that becomes a review requirement
5. Re-run manual UX review against the MVP spec after backend storage and QR work land

## Next Session TODOs

Recommended next-session frontend follow-up work:

1. Run a manual happy-path pass for public contractor signup, pending activation, camera creation, and inspector visibility on the deployed environment
2. Add browser coverage for the admin-path activation workflow, not only the super-admin activation path
3. Add browser coverage for report initiation, review, and finalization after activation
4. Decide whether `Management > Users` should stay direct-create or move toward the MVP invite-to-signup pattern
5. Review whether a dedicated `Create Company` UI should be exposed in Management for super admins
6. Continue tightening user feedback placement and success/error visibility in any remaining management flows that still rely on top-level status text

## Upcoming Sprint Architecture Concern

Open product and architecture decision to confirm before further role-scope work:

1. The current platform model supports only one company assignment per user through a single `company_id` field.
2. Super admins can create admin accounts, but the current data model supports assigning that admin to only one company at a time.
3. Because of that single-company model, recent hardening work now treats admin jobsite creation and admin user-management actions as company-scoped.
4. Stakeholder confirmation is still needed on whether that is the intended business rule.
5. If stakeholders want multi-company admins, the change is larger than a UI toggle and will require:
   - a new user-to-company relationship model
   - management UI support for assigning multiple companies
   - auth and route-scope refactoring across jobsites, users, reports, cameras, and pending workflows
6. Until that decision is made, frontend work should assume:
   - `super_admin` is the platform-wide role
   - `admin` is a single-company role
   - company selection for new-project creation is required only for super admins without an inherited company scope

## Verification

Frontend validation completed during this sprint slice:

1. `pnpm lint`
2. manual UI review against the Sprint 5 task list and MVP specification
3. `pnpm exec vitest run --maxWorkers=1 --no-file-parallelism`
4. `pnpm run build`

## Session Closeout

Closeout status at end of session:

1. latest validated commit: `c307540`
2. working branch is now `e2i-dev`, which is also the Railway deploy branch
3. local validation passed for:
   - `pnpm exec playwright test tests/e2e/specs/role-navigation.spec.ts`
   - `pnpm exec vitest run tests/auth/public-signup.test.ts tests/auth/signup-route.test.ts tests/auth/logout-signal.test.ts tests/auth/client-session-refresh.test.ts`
   - `pnpm lint`
   - `pnpm run build`
4. current password recovery remains admin-assisted and informational only; no reset email workflow exists yet
