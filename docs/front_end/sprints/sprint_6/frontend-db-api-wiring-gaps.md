# Sprint 6 Frontend DB And API Wiring Gaps

Last updated: March 27, 2026
Branch context: `e2i-dev`
Status: frontend wiring audit baseline for next-session planning
Scope: frontend adherence to backend route contracts, mock-backed surfaces, and UI areas that still look wired but are not fully backed by live API implementations

## Purpose

This document records the current frontend-to-backend wiring state after reviewing:

1. dashboard pages under `app/dashboard`
2. the shared frontend API adapter in `lib/api/client.ts`
3. the currently available `app/api` routes
4. the hosted Postgres schema used by the current branch

Companion documents:

1. `docs/back_end/sprints/sprint_6/backend-db-api-audit.md`
2. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`
3. `docs/front_end/sprints/sprint_6/frontend-ai-integration-gaps.md`

## Current Positive Findings

Most of the active Sprint 5 dashboard flows are using real API routes rather than mock data.

This is true for:

1. sites
2. reports
3. users
4. companies
5. cameras
6. compliance events
7. photos
8. public reports
9. pending approval workflows
10. management CRUD workflows

The main active adapter is `lib/api/client.ts`, and its core site/user/report/camera methods now map real snake_case backend rows into the frontend type system.

## Frontend Wiring Gaps

### 1. Assignment APIs are still mock-only

`lib/api/client.ts` still contains mock-first assignment methods for:

1. `getUserJobSiteAssignments`
2. `getCameraJobSiteAssignments`
3. `getSitePublicLinks`

These methods return mock data because:

1. `USE_MOCK_ASSIGNMENTS = true`
2. there are no matching `app/api/assignments/*` routes

Impact:

1. these contracts look real from the frontend API surface, but they are not live
2. any UI relying on them is not yet DB-backed

### 2. Dashboard metrics are still mock-only

`lib/api/client.ts` still contains:

1. `USE_MOCK_DASHBOARD_METRICS = true`
2. `dashboard.getMetrics()`

There is no matching `app/api/dashboard/metrics` route.

Impact:

1. the frontend still carries a dashboard metrics contract that is not wired to backend data
2. this should either be implemented or removed as an active abstraction

### 3. Some detail CRUD APIs are backend-only and not clearly surfaced in the UI

The following route families exist but are not clearly used by dashboard pages:

1. `alerts/[id]`
2. `compliance-events/[id]`
3. `photos/[id]`
4. `auth/logout-all`

Impact:

1. there is no obvious frontend workflow exercising those detail routes
2. this makes it harder to tell whether they are product features, admin tools, or backend-only utilities

### 4. Frontend type unions do not fully match the real DB enum contract

The frontend type layer in `types/index.ts` and the backend type layer in `lib/types.ts` still simplify or reshape some DB values.

Examples:

1. frontend `Alert.status` uses `acknowledged`, while backend `lib/types.ts` still models `dismissed`
2. frontend `ComplianceEvent.type` uses `alert` and `maintenance`, while the live DB currently includes `alert`, `inspection`, `report`, and `manual`
3. frontend `Report.type` uses `daily`, `weekly`, `monthly`, and `custom`, while the live DB currently allows `weekly`, `monthly`, `incident`, `annual`, and `custom`
4. frontend `Report.format` uses `excel`, while the DB uses `xlsx`

Current adapter behavior often normalizes these differences in `lib/api/client.ts`, but the mismatch is still structural.

Impact:

1. the UI can display the current data successfully while still hiding real contract drift
2. future feature work may accidentally rely on the simplified unions instead of the DB truth

### 5. The jobsites and dashboard pages still mix real API scope with extra frontend filtering

Pages such as:

1. `app/dashboard/page.tsx`
2. `app/dashboard/sites/page.tsx`
3. `app/dashboard/inspect/page.tsx`

all fetch real backend data but then apply additional client-side scoping through:

1. `filterSitesForUser`
2. `filterReportsForUser`

Impact:

1. this is not necessarily wrong, but it means the frontend still duplicates some visibility logic already enforced by the backend
2. it increases the chance of scope drift over time

### 6. The AI `/audit` flow is still outside the standard frontend API adapter model

The main dashboard pages use same-origin API calls through the client adapter or `fetchClientApi`, but `/audit` still does direct browser calls to a sidecar using `NEXT_PUBLIC_API_URL`.

Impact:

1. the AI page does not follow the same frontend-to-backend contract as the rest of the app
2. it remains a visible outlier in both architecture and user flow

## Current Frontend Adherence Summary

### Well-adhered, real API-backed areas

1. site list and site detail reads
2. jobsite approval and activation
3. user creation and management
4. camera CRUD and reassignment
5. report initiation, review, and publication
6. public report reads
7. auth session flows

### Partially adhered or abstracted areas

1. dashboard role filtering layered on top of backend filtering
2. enum normalization in the API adapter
3. AI audit routing and service calls

### Not yet truly wired

1. assignment route families
2. dashboard metrics route
3. any UI that would depend on those route families being real

## Recommended Frontend Next Steps

### Must address first

1. Decide whether assignment APIs are still planned or should be retired from `lib/api/client.ts`.
2. Decide whether dashboard metrics should become a real backend endpoint or remain purely client-derived.
3. Align frontend type unions with the actual DB contract instead of relying on silent normalization alone.

### Should address next

1. Review whether client-side access filtering can be reduced now that backend scoping is stronger.
2. Decide whether backend-only detail routes need frontend surfaces.
3. Bring the AI `/audit` path closer to the standard API adapter model.

## Next Session Checklist

1. Review `lib/api/client.ts` mock-only assignment and metrics sections.
2. Decide whether to:
   - implement `/api/assignments/*`
   - implement `/api/dashboard/metrics`
   - or remove those client contracts
3. Review frontend enum unions against:
   - live DB enums
   - backend route payload expectations
4. Decide whether frontend site/report filtering should remain duplicated or be simplified.

## Summary

The frontend is in much better shape than it was during early Sprint 5 work. Most active workflows now use real API routes and real DB-backed data.

The remaining frontend wiring issues are concentrated in:

1. mock-only assignment and metrics contracts
2. type normalization drift against live DB enums
3. a few backend-only route families without clear UI ownership
4. the AI audit flow sitting outside the normal app API pattern

These should be the main frontend preparation items for the next session.
