# Sprint 5 Backend Delivery Status

Last updated: March 23, 2026
Branch: `e2i-dev`
Scope: backend and workflow support added for Sprint 5 frontend completion, current service gaps, and next TODOs

## Purpose

This document records the backend and workflow changes that now support the Sprint 5 UI, plus the remaining operational gaps that still need backend work before the MVP is fully complete.

## Workflow Planning Pointer

For the current workflow, schema, RBAC, and next-sprint strategy handoff, also use:

1. `docs/front_end/sprints/sprint_5/frontend-primary-workflows-and-strategy.md`
2. `docs/back_end/sprints/sprint_5/backend-workflow-data-rbac-strategy.md`
3. `docs/role-based-operational-model.md`
4. `docs/role-based-user-story-test-schema.md`

## Backend Behaviors Successfully Implemented

### 1. Pending Jobsite Finalization And Activation

Implemented:

1. `POST /api/sites/[id]/approve` now supports full activation payloads instead of only a status flip
2. Activation validates minimum readiness:
   - name
   - location
   - primary contact coverage
   - assigned users
   - at least one camera
3. Pending approval can now:
   - update site metadata
   - assign manageable users
   - attach or reassign cameras
   - clear review flags
   - transition lifecycle from `pending` to `active`
4. Activation updates site status away from `pending` so active jobsites no longer remain in a misleading pending status
5. Approval logic runs transactionally

### 2. Camera Assignment Synchronization

Implemented:

1. Added `lib/site-camera-sync.ts` as a shared helper
2. Camera create, update, reassignment, and delete routes now keep `sites.camera_uuids` synchronized with the canonical `cameras` table
3. Camera route mutations run inside DB transactions so site-camera state stays consistent

### 3. Jobsite Lifecycle Management Support

Implemented:

1. `PUT /api/sites/[id]` now allows manager lifecycle updates for `active` and `archived`
2. This enabled archive and reactivate controls from the Management UI
3. Contractor edits still remain blocked for archived jobsites

### 4. Password Change Support Used By Sprint 5 UI

Implemented:

1. Self-service password change support already existed in `PUT /api/users/[id]`
2. The route requires `current_password` proof for self-service password rotation
3. Password changes revoke active sessions transactionally
4. This backend behavior now directly supports the Sprint 5 Settings security flow

### 5. Report Creation Support For Sprint 5 Workspaces

Implemented:

1. Draft report creation is supported through `POST /api/reports`
2. Individual jobsite and management flows now use this backend route to create draft weekly reports
3. Existing report review/finalize/publish routes remain available for downstream inspection workflows

### 6. Signup And Auth Session Bootstrap Hardening

Implemented:

1. Added a shared public-signup client helper so contractor signup now bootstraps the same client session handoff path used by standard login
2. Fixed the client auth flow so an explicit login clears any recent logout marker before re-reading `/api/auth/me`
3. Added regression coverage for signup session bootstrap and login-after-logout-marker behavior

### 7. Pending Workflow Date And Camera Handoff Support

Implemented:

1. Pending workspace date values are now normalized so saved project dates render correctly in date inputs during approval
2. Pending queue cards now expose saved project start and estimated completion dates for approval review
3. Added a direct handoff from the pending activation workspace into `Management > Cameras` with the target jobsite preselected for camera creation

## Backend Work Delivered For Specific Sprint 5 Tasks

### Final Login Page

Delivered backend support:

1. Existing login route and session flow remain in place
2. Existing password-update API now powers the Security tab workflow

Remaining backend gap:

1. No email-token password reset service yet

### Final Jobsites Home Page

Delivered backend support:

1. Existing sites APIs already expose lifecycle and compliance data
2. Lifecycle filtering in the frontend is backed by persisted `lifecycle_status`

Remaining backend gap:

1. No dedicated hourly snapshot generation pipeline

### Final System Management Page

Delivered backend support:

1. user create and update routes
2. user assignment updates through `sites_assigned`
3. camera create, update, and delete routes
4. jobsite lifecycle update route
5. pending approval route used by management shortcuts

Remaining backend gaps:

1. no true invite-email service
2. no audit history for assignments
3. no camera fixed-IP fields in the current API/schema

### Final Individual Jobsites Page

Delivered backend support:

1. site detail route
2. camera listing by site
3. assigned-user listing by site
4. report creation and public report routes

Remaining backend gaps:

1. no persistent PDF upload endpoint
2. no QR image generation endpoint
3. no live PTZ camera control service

### Create New Projects Form

Delivered backend support:

1. contractor-created jobsites default to `pending`
2. contractor creator is auto-assigned to the created jobsite
3. jobsite metadata intake is persisted

Remaining backend gap:

1. uploaded documents are not yet stored in durable report or document storage

### Create Pending Jobsites Page

Delivered backend support:

1. activation validation and metadata update
2. user assignment update during approval
3. camera attachment and reassignment during approval
4. lifecycle transition and review clearing in one route

Remaining backend gap:

1. no durable document-attachment pipeline for pending-jobsite finalization

## Current Backend Gaps

The main backend gaps still open are:

1. true file upload and storage for PDFs and supporting documents
2. QR asset generation for public report links
3. full password reset email-token workflow
4. canonical assignment tables with audit metadata instead of relying only on `Users.sites_assigned`
5. camera infrastructure fields such as fixed IP if product requires them
6. PTZ control integration with the chosen camera provider

## Latest Session Progress

This session added the following backend- and workflow-relevant progress:

1. Fixed the contractor signup flow so account creation can immediately establish a usable authenticated client session
2. Fixed the auth flow edge case where an immediate post-logout login could fail with `Login succeeded but session is unavailable`
3. Added regression tests around the signup/session bootstrap path and the logout-marker auth guard behavior
4. Confirmed project start and estimated completion dates already persist through site creation and approval payloads
5. Closed the pending-workflow date rendering gap by normalizing inbound date values at the workflow boundary
6. Added a cleaner workflow bridge from pending approval into camera creation for activation readiness

## Backend TODOs

Priority backend follow-up work:

1. Add persistent document upload/storage and expose stored file URLs back to the UI
2. Add QR generation support for public report endpoints
3. Add password reset request and token redemption endpoints
4. Introduce assignment audit metadata and, if approved, migrate toward canonical assignment tables
5. Extend camera schema and routes for fixed-IP and other provisioning metadata
6. Add provider-specific PTZ control routes once camera infrastructure is finalized

## Next Session TODOs

Recommended backend and workflow follow-up work:

1. Verify the current public contractor signup flow against the deployed environment, including new company creation and first-session establishment
2. Add automated coverage for the admin-path activation flow and not only the super-admin happy path
3. Add automated coverage for the report initiation -> review -> finalization workflow after a site becomes active
4. Decide whether to add a dedicated super-admin company-creation UI on top of the existing `POST /api/companies` route
5. Confirm with stakeholders whether the single-company admin scope remains the intended RBAC model
6. Continue planning the next larger backend gaps:
   - persistent PDF storage
   - QR asset generation
   - tokenized password reset
   - fixed-IP camera metadata

## Upcoming Sprint Architecture Concern

Open backend design decision to confirm with stakeholders before more role-scope work lands:

1. The current schema models user-to-company membership with a single `Users.company_id` value.
2. The current route model therefore supports a super admin assigning an admin to one company, not to multiple companies.
3. Recent hardening work assumes the current single-company model is authoritative and scopes admin jobsite creation and admin user-management operations to that company.
4. This assumption should be confirmed with stakeholders before more multi-role workflow work is built on top of it.
5. If multi-company admins are required later, backend changes will need to include:
   - a user-to-company join model instead of a single `company_id`
   - route-level authorization updates across sites, users, approvals, reports, cameras, alerts, and compliance endpoints
   - updated actor-scope helpers so admin access is no longer derived from a single company id
6. Until that decision is made, backend work should continue to treat:
   - `super_admin` as the only global company-spanning role
   - `admin` as a company-scoped role tied to exactly one company id

## Verification

Backend validation completed during this sprint slice:

1. `pnpm test -- tests/workflow/site-detail-route.test.ts tests/workflow/site-approval-route.test.ts tests/workflow/camera-route-reassignment.test.ts`
2. `pnpm lint`
3. `pnpm exec vitest run --maxWorkers=1 --no-file-parallelism`
4. `pnpm run build`

## Session Closeout

Closeout status at end of session:

1. latest validated commit: `c307540`
2. `e2i-dev` now contains the latest signup/session bootstrap fix and pending camera-workflow handoff work
3. local validation passed for:
   - `pnpm exec vitest run tests/auth/public-signup.test.ts tests/auth/signup-route.test.ts tests/auth/logout-signal.test.ts tests/auth/client-session-refresh.test.ts`
   - `pnpm exec playwright test tests/e2e/specs/role-navigation.spec.ts`
   - `pnpm lint`
   - `pnpm run build`
4. remaining auth recovery gap is unchanged: no tokenized forgot-password email or admin request queue exists yet
