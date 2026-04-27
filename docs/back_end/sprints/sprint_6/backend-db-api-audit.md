# Sprint 6 Backend DB And API Audit

Last updated: March 27, 2026
Branch context: `e2i-dev`
Status: backend audit baseline for next-session hardening work
Scope: hosted Postgres schema state, backend route adherence to live DB interfaces, and unwired or weakly protected backend surfaces

## Purpose

This document records the current database and backend API state as observed from the hosted Postgres database configured in `.env.local` and the currently synced `e2i-dev` branch.

Use this document to answer these questions:

1. Does the live hosted database match the tracked repo migrations?
2. Which backend routes align well with the live DB contract?
3. Which backend routes are weakly protected, partially wired, or mismatched with the live schema?
4. What should be fixed first next session?

Companion documents:

1. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`
2. `docs/back_end/sprints/sprint_6/backend-ai-integration-gaps.md`
3. `docs/front_end/sprints/sprint_6/frontend-db-api-wiring-gaps.md`

## Audit Method

This audit used:

1. tracked SQL migrations in `db/migrations`
2. backend route handlers under `app/api`
3. frontend API adapter contracts in `lib/api/client.ts`
4. direct live schema inspection against the hosted Postgres database referenced by `.env.local`
5. live migration status verification through `pnpm run db:migrate:status:local`

## Live Hosted Database Snapshot

Observed on March 27, 2026:

1. `Users`: 22 rows
2. `companies`: 11 rows
3. `sites`: 16 rows
4. `cameras`: 9 rows
5. `reports`: 14 rows
6. `alerts`: 4 rows
7. `compliance_events`: 5 rows
8. `photos`: 4 rows
9. `auth_sessions`: 246 rows

Tracked migration status:

1. all tracked repo migrations are applied
2. there is no checksum drift in the tracked migration set

## Core Positive Findings

The main Sprint 5 workflow tables and fields that the app currently depends on are present in the live DB and align reasonably well with the active backend routes.

This is true for:

1. `sites` lifecycle fields and review fields
2. `reports` workflow and assignment fields
3. `companies`
4. `Users.company_id`
5. `Users.account_status`
6. `auth_sessions`
7. `cameras."CameraLink"`

The strongest route-to-schema alignment is in:

1. `app/api/sites/route.ts`
2. `app/api/sites/[id]/route.ts`
3. `app/api/sites/[id]/approve/route.ts`
4. `app/api/users/route.ts`
5. `app/api/users/[id]/route.ts`
6. `app/api/cameras/route.ts`
7. `app/api/cameras/[id]/route.ts`
8. `app/api/reports/route.ts`
9. `app/api/reports/[id]/route.ts`
10. `app/api/reports/[id]/review/route.ts`
11. `app/api/reports/[id]/publish/route.ts`

## Technical Gaps

### 1. The hosted DB still contains legacy base-schema elements not represented by tracked migrations

The live DB contains older schema elements that are not created by the tracked migration set, including:

1. legacy enum types for alerts, reports, compliance events, and sites
2. older base columns such as:
   - `sites.owner`
   - `sites.site_files_url`
   - `reports.creator`
   - `Users.phone`

Current data check:

1. those legacy columns currently have zero non-null usage
2. they look like carryover schema from an earlier database baseline rather than active product dependencies

Impact:

1. the repo migration folder is not yet a full recreate-from-scratch definition of the hosted database
2. the hosted DB remains the effective source of truth for base schema shape

### 2. Backend types do not fully match the real DB enum interfaces

The live DB enum sets do not fully match `lib/types.ts`.

Examples:

1. live `alert_status` includes `acknowledged`, while `lib/types.ts` still models `dismissed`
2. live `compliance_event_type` includes `alert` and `manual`, while `lib/types.ts` still models `violation`, `correction`, and `audit`
3. live `compliance_event_status` includes `compliant` and `non-compliant`, while `lib/types.ts` still models `critical`
4. live `report_type` includes `annual` and `custom`, while backend and frontend type layers do not agree on the full allowed set
5. live `report_format` includes `docx`, while app types currently do not

Impact:

1. request payloads can be type-safe in app code but still invalid at the database level
2. route handlers that pass user input straight into enum-backed columns can fail at runtime if the unions drift further

### 3. Company detail routes are under-protected

`app/api/companies/[id]/route.ts` currently allows:

1. any authenticated user to `GET` any company by id
2. any authenticated user to `PUT` any company by id

The file does not currently enforce:

1. manager-only access on `GET`
2. super-admin-only or scoped-admin access on `PUT`
3. company-scope checks for admins

Impact:

1. this is the highest-risk backend authorization gap found in today’s audit
2. the route does not currently follow the RBAC model used elsewhere in the codebase

### 4. Some backend endpoints exist but are not wired into real frontend workflows

These route families exist at the API layer but do not appear to have meaningful active dashboard wiring:

1. `app/api/alerts/[id]/route.ts`
2. `app/api/compliance-events/[id]/route.ts`
3. `app/api/photos/[id]/route.ts`
4. `app/api/auth/logout-all/route.ts`

Impact:

1. they may be useful and valid, but they are currently API-only surfaces
2. unless they are covered by tests or future plans, they increase maintenance surface without visible product use

### 5. Some backend-facing client interfaces still point to nonexistent route families

`lib/api/client.ts` still defines mock-first consumers for:

1. `/assignments/user-job-sites`
2. `/assignments/camera-job-sites`
3. `/assignments/site-public-links`
4. `/dashboard/metrics`

There are no matching `app/api` route handlers for those surfaces.

Impact:

1. the repo still contains placeholder contracts that look backend-backed but are not
2. these should either be implemented or explicitly retired

### 6. The audit route sits outside the normal backend-protected app contract

The AI assessment confirmed that:

1. `/audit` is not a standard `app/api` route flow
2. the Python sidecar does not currently inherit JT-SWPPP auth and scope checks
3. the browser calls the sidecar directly rather than going through an app-controlled backend boundary

Impact:

1. this remains a Sprint 6 backend integration concern, not just a frontend issue
2. the current AI path is inconsistent with the rest of the authenticated backend

## Live Enum Snapshot Relevant To Backend Hardening

Live enum values observed in the hosted DB:

1. `alert_status`: `active`, `acknowledged`, `resolved`
2. `alert_type`: `sediment`, `debris`, `erosion`, `flooding`, `other`
3. `compliance_event_type`: `inspection`, `alert`, `report`, `manual`
4. `compliance_event_status`: `compliant`, `non-compliant`, `resolved`, `warning`, `info`
5. `report_type`: `weekly`, `monthly`, `incident`, `annual`, `custom`
6. `report_format`: `pdf`, `csv`, `xlsx`, `docx`
7. `site_status`: `compliant`, `non-compliant`, `warning`, `pending`

Current live data usage is narrower than the enum universe, but the app layer should still model the actual DB contract instead of the current data sample only.

## Current Legacy Column Usage Snapshot

Observed current usage:

1. `sites.owner`: 0 rows populated
2. `sites.site_files_url`: 0 rows populated
3. `reports.creator`: 0 rows populated
4. `Users.phone`: 0 rows populated

Interpretation:

1. these columns are currently legacy drift, not active workflow dependencies
2. they do not need immediate product wiring, but they do need a decision:
   - preserve and document
   - migrate and remove
   - or backfill into typed interfaces if they become active later

## Recommended Backend Next Steps

### Must address first

1. Lock down `app/api/companies/[id]/route.ts` to the same RBAC model used elsewhere.
2. Reconcile `lib/types.ts` with the live DB enums so route payloads and row typing match reality.
3. Decide whether to create a true baseline schema migration or explicitly document the hosted DB as the authoritative legacy base.

### Should address next

1. Review unused API-only detail routes and decide which should gain UI coverage versus remain backend-only.
2. Review mock-only client contracts and either implement or remove:
   - assignment endpoints
   - dashboard metrics endpoint
3. Fold the AI sidecar behind an app-controlled backend boundary before deeper Sprint 6 work proceeds.

## Next Session Checklist

1. Patch `app/api/companies/[id]/route.ts`.
2. Produce a typed enum reconciliation plan for:
   - alerts
   - compliance events
   - reports
3. Decide whether the schema baseline problem should be solved by:
   - new bootstrap SQL
   - a documented legacy baseline
   - or a mixed migration/bootstrap approach
4. Decide whether to implement `/api/dashboard/metrics` and `/api/assignments/*` or remove those client contracts.

## Summary

The hosted Postgres database and the main Sprint 5 workflow routes are broadly aligned, but there are still meaningful backend gaps:

1. one clear authorization weakness in the company detail route
2. type drift against the real enum contract
3. mock-only client contracts without route implementations
4. a baseline-schema gap between tracked migrations and the real hosted database

These are the most important backend preparation items before the next Sprint 6 implementation session.
