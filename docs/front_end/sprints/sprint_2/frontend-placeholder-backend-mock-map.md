# Frontend Placeholder and Backend Mock Map

Last updated: February 25, 2026
Scope: Dashboard, auth/session, and project-creation demo flows

This file is the canonical reference for temporary frontend-only behavior.

## Label Definitions

- `BACKEND-MOCK`: Simulated backend data/API behavior used in frontend mode.
- `FRONTEND-PLACEHOLDER`: UI behavior or static content that is not persisted or fully wired to backend endpoints.

## Core Backend Mock Seams

1. `lib/mock-data.ts`
   - `BACKEND-MOCK`: in-memory datasets for users, sites, cameras, alerts, reports, photos, metrics.
   - `BACKEND-MOCK`: mutable `mockApi.createSite(...)` pushes into `mockSites` for demo-only persistence.
2. `lib/api/client.ts`
   - `BACKEND-MOCK`: `NEXT_PUBLIC_USE_MOCK_DATA !== "false"` routes API calls to `mockApi`.
   - Real endpoint wiring exists but requires backend availability.
3. `components/auth/auth-provider.tsx`
   - `BACKEND-WIRE`: login/logout/session-hydration now use `/api/auth/login`, `/api/auth/logout`, and `/api/auth/me`.
   - `FRONTEND-PLACEHOLDER`: localStorage session remains a client mirror for UI gating + temporary site propagation (`grantSiteAccess(...)`), not the source of truth for authentication.
4. `middleware.ts`
   - `BACKEND-MOCK` (temporary integration split): middleware currently runs on `/api/*` only.
   - `FRONTEND-PLACEHOLDER`: dashboard page gating is still client-side (`AuthProvider` + `DashboardShell`) while full server-side page-route enforcement is staged.
   - Rationale: avoids redirecting static assets/login-page resources and prevents frontend mock-auth redirect loops during demo mode.

## Project Creation Demo Propagation (Temporary)

1. `app/dashboard/new-project/page.tsx`
   - Calls `apiClient.sites.create(...)` and redirects to `/dashboard/sites/<id>`.
2. `lib/mock-data.ts`
   - New sites are created in-memory through `mockApi.createSite(...)`.
   - New sites receive a default thumbnail (`DEFAULT_NEW_SITE_THUMBNAIL`) so cards render an image.
3. `app/dashboard/page.tsx`
   - Live Sites cards use a safe thumbnail fallback (`getLiveSiteThumbnail(...)`).
4. `app/dashboard/sites/[id]/page.tsx`
   - Site detail reads are route-driven via `apiClient` (site, compliance, reports, photos).
5. `app/dashboard/sites/page.tsx`
   - `Add New Site` navigates to `/dashboard/new-project`.

## Persistence Semantics in Frontend Mode

1. `mockSites` mutation is in-memory browser state, so created sites are temporary.
2. On a hard refresh, created sites are expected to reset to baseline mock data.
3. Session assignment IDs in `localStorage` may still contain created site IDs after refresh, but those IDs have no matching site rows once mock data resets.
4. This is expected for demo mode and should be replaced by backend persistence + assignment writes.

## Dashboard Pages with Placeholder Behavior

1. `app/dashboard/new-project/page.tsx`
   - `BACKEND-MOCK`: create submits through `apiClient.sites.create(...)` and resolves to mock create in mock mode.
   - `FRONTEND-PLACEHOLDER`: local session site-access propagation (`grantSiteAccess`) until assignment mutation endpoints exist.
2. `app/dashboard/assignments/page.tsx`
   - `FRONTEND-PLACEHOLDER`: assign/unassign user and camera actions are optimistic local UI state only.
3. `app/dashboard/super-admin/admin-users/page.tsx`
   - `FRONTEND-PLACEHOLDER`: create/deactivate admin actions update local component state only.
4. `app/dashboard/manage-team/page.tsx`
   - `FRONTEND-PLACEHOLDER`: team roster/filter/actions use static data.
5. `app/dashboard/alerts/page.tsx`
   - `FRONTEND-PLACEHOLDER`: alert feed and action buttons are static/local.
6. `app/dashboard/compliance/page.tsx`
   - `FRONTEND-PLACEHOLDER`: compliance document/report bundles are static.
7. `app/dashboard/security-logs/page.tsx`
   - `BACKEND-MOCK`: synthetic footage logs generated from mock site/camera data.
   - `FRONTEND-PLACEHOLDER`: randomized clip metadata for demo realism.
8. `app/dashboard/settings/page.tsx`
   - `FRONTEND-PLACEHOLDER`: profile/security/billing values and actions are static.

## Additional Placeholder Components

1. `components/auth/signup-form.tsx`
   - `FRONTEND-PLACEHOLDER`: signup submit is simulated with timeout.
2. `components/dashboard/sites-list.tsx`
   - `FRONTEND-PLACEHOLDER`: legacy static site list card.
3. `components/dashboard/recent-alerts.tsx`
   - `FRONTEND-PLACEHOLDER`: legacy static alert list card.

## Pages Already Using API Seam (Preferred Pattern)

1. `app/dashboard/page.tsx`
2. `app/dashboard/sites/page.tsx`
3. `app/dashboard/sites/[id]/page.tsx`
4. `app/dashboard/cameras/page.tsx`
5. `app/dashboard/reports/page.tsx`

These pages should continue using `apiClient` so backend cutover remains low-risk.
