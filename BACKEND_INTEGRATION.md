# Backend Integration and Workflow Notes

Last updated: March 19, 2026
Applies to: `JT-SWPPP-sprint5-ui` on `feature/sprint-5-ui-refactor-clean`

This document is the current backend-facing summary of what is already implemented, what remains transitional, and what still needs product clarification.

Historical note:

1. this document reflects the Sprint 5 backend checkpoint
2. later Sprint 8 AI report-artifact work added durable PDF storage and app-owned report content routes
3. for the current AI/report lifecycle status, prefer the Sprint 8 checkpoint docs under `docs/back_end/sprints/sprint_8/`

## Current Backend State

The app is already using backend routes and Postgres for core workflow areas.

Implemented:

1. Auth login, logout, session read, and refresh
2. User create/update/delete with RBAC checks
3. Company onboarding during contractor signup
4. Jobsite create/read/update and approval flow
5. Report create/review/finalize/publish flow
6. Public jobsite-report and public-report routes
7. Camera assignment and reassignment routes

The codebase should not be treated as a blank backend-integration shell anymore.

## Current Role Model

Canonical roles in active use:

1. `super_admin`
2. `admin`
3. `inspector`
4. `general_contractor`

Important current behavior:

1. Public signup always creates `general_contractor`.
2. `admin` and `super_admin` can create contractor and inspector accounts.
3. Only `super_admin` can create or elevate admin accounts.
4. `admin` and `super_admin` can approve pending jobsites.
5. `inspector` reviews assigned inspection reports.
6. `admin` and `super_admin` publish finalized reports to the public portal.

## Session and Auth Model

Current auth authority is backend-first.

1. Access and refresh tokens are stored as httpOnly cookies.
2. `proxy.ts` protects API and dashboard routes and handles refresh attempts.
3. The client keeps a mirrored UI session, but refresh failure now clears stale local auth state.
4. Refresh-token cookie handling was patched to preserve rotated cookies correctly during middleware refresh.

Current limitation:

- A local mirrored session still exists for UI state propagation. It is no longer the authority, but it is not fully removed yet.

## Jobsite Workflow Model

Current jobsite behavior:

1. `general_contractor`, `admin`, and `super_admin` can create jobsites.
2. Contractor-created jobsites default to:
   - `lifecycle_status = pending`
   - `status = pending`
   - `compliance_score = 0`
3. Contractor-created jobsites auto-assign the creating contractor.
4. `admin` and `super_admin` can approve jobsites into `active`.
5. Active-jobsite edits are currently flagged for review instead of forcing an immediate lifecycle rollback.

Important implementation detail:

- UI language is `Jobsites`, but many backend entities still use `sites`.

## Inspection and Report Workflow Model

Current report flow:

1. `admin` and `super_admin` can initiate reports and assign an inspector.
2. Inspectors can review only reports assigned to them.
3. One report can be reviewed by only one inspector.
4. Finalized reports are immutable for public access purposes.
5. Public routes expose only finalized reports.

Current Inspect-page KPI logic is provisional:

1. Newly active assigned jobsites with no initiated report are treated as needing review.
2. Pending-review reports also count in the queue.
3. Weekly or cadence-based reopening rules are not finalized yet.

## Public Portal Model

Current public-report behavior:

1. Public routes are unauthenticated.
2. A public jobsite page lists finalized reports in chronological order.
3. Direct public report routes expose finalized report details only.
4. The intended QR flow is to resolve to the public jobsite report page.

Still incomplete:

1. QR image generation on demand
2. Final AI/PDF storage handoff
3. Clarification on whether SWPPP/NOI documents should ever be exposed publicly

## Current Database and Migration State

Recent core migrations:

1. `2026-03-09-001-auth-sessions.sql`
2. `2026-03-10-002-user-account-disablement.sql`
3. `2026-03-19-003-jobsite-lifecycle-and-public-reports.sql`
4. `2026-03-19-004-report-assignment-workflow.sql`
5. `2026-03-19-005-company-onboarding.sql`
6. `2026-03-19-006-user-defaults.sql`
7. `2026-03-19-007-site-status-pending-enum.sql`
8. `2026-03-19-008-pending-site-defaults.sql`
9. `2026-03-19-009-user-account-status.sql`

Current schema assumptions now supported by migrations:

1. Users have explicit account lifecycle state: `pending | active | disabled`
2. Users have DB defaults for `uuid` and `created_at`
3. Sites support pending lifecycle and default compliance backfill behavior
4. Reports support assignment, review, and publication fields
5. Companies support pending onboarding review state

## Transitional or Known-Weak Areas

These are the main backend design gaps still open:

1. `Users.sites_assigned` is still the effective assignment source of truth.
2. There is no canonical `jobsite_user_assignments` table yet.
3. The system does not persist assignment metadata such as:
   - `assigned_at`
   - `assigned_by`
   - `unassigned_at`
4. Inspection cadence is not modeled yet beyond provisional queue logic.
5. Some jobsite metadata expected by downstream pages is still not captured by the minimal contractor new-project form.
6. Some server needs to dynamically add and remove cameras from the Media Server configuration files at the time the camera is added or removed from the database.
7. Database CRUD operations need to be updated for the companies and sites table after database column update. 

## Recommended Next Backend Priorities

1. Replace `Users.sites_assigned` with canonical assignment tables.
2. Add assignment audit fields and explicit inspector/jobsite relationships.
3. Complete AI report file generation and storage handoff so finalized reports can be published without manual file-path management.
4. Define inspection due-date logic in a backend-computed form instead of UI-only heuristics.
5. Expand the jobsite metadata model once PM confirms required fields at each lifecycle stage.

## Sprint Review Questions Still Open

1. Which jobsite metadata fields are required at contractor submission time versus admin finalization time?
2. What exact parameters determine when a jobsite is due for inspection?
3. Should SWPPP/NOI documents ever be visible on the public portal, or should it remain finalized inspection PDFs only?
