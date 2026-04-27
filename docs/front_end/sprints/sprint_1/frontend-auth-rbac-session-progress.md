# Frontend Auth + RBAC Session Progress

Last updated: February 17, 2026
Branch: `feat/auth-login-rbac`
Scope: Frontend only (no backend/db changes)

## Goal Implemented in This Slice

Implemented the first vertical slice for authentication/session foundations:

1. Role model update for `admin`, `inspector`, and `general_contractor`
2. Client-side session management with `localStorage`
3. Login flow wired to mock auth data with role-based redirect
4. Shared React context (`AuthProvider` + `useAuth`) for session access

## Files Added

1. `components/auth/auth-provider.tsx`
2. `lib/auth/session.ts`
3. `lib/auth/permissions.ts`
4. `docs/front_end/sprints/sprint_1/frontend-auth-rbac-session-progress.md`

## Files Updated

1. `app/layout.tsx`
2. `components/auth/login-form.tsx`
3. `lib/mock-data.ts`
4. `types/index.ts`

## What Changed

## 1) Types and role model

Updated role type and added session/assignment structures:

1. `UserRole` changed from `admin | manager | viewer` to:
   - `admin`
   - `inspector`
   - `general_contractor`
2. Added:
   - `UserSiteAssignment`
   - `CameraSiteAssignment`
   - `SitePublicLink`
   - `SessionUser`
   - `ClientSession`

## 2) Mock auth and assignment data

Added mock datasets and auth helpers:

1. Demo users:
   - `admin@jtswppp.com / Password123!`
   - `inspector@jtswppp.com / Password123!`
   - `gc@jtswppp.com / Password123!`
2. Mock user-to-site assignments for inspector and general contractor
3. Mock camera-to-site assignments and site public-link metadata
4. `mockAuthApi.login()` and `mockAuthApi.getAssignedSiteIds()`

## 3) Client session utilities

Added session helpers in `lib/auth/session.ts`:

1. Build session payload with expiry
2. Persist/load/clear session in `localStorage`
3. Session expiry handling
4. Default role routes:
   - admin -> `/dashboard`
   - inspector -> `/dashboard/sites`
   - general contractor -> `/dashboard/reports`

## 4) Auth context

Added `AuthProvider` and `useAuth`:

1. One-time hydration from `localStorage`
2. `login()` for frontend-only auth
3. `logout()` to clear session
4. Shared access to `session`, `user`, `isAuthenticated`, and `isHydrated`

## 5) Login form wiring

Updated `components/auth/login-form.tsx`:

1. Replaced simulated login with `useAuth().login()`
2. Added inline invalid-credentials error UI
3. Added deterministic role redirect after login
4. Added auto-redirect if user is already authenticated
5. Added visible demo credentials block
6. Trim email/password in submit path to avoid whitespace login failures

## 6) Root layout integration

Updated `app/layout.tsx` to wrap app content with `AuthProvider`.

## Permission map baseline

Added `lib/auth/permissions.ts`:

1. Central `PermissionKey` list
2. Role-to-permission matrix (`ROLE_PERMISSIONS`)
3. `hasPermission(role, permission)` helper

This is now the baseline for upcoming route and UI gating work.

## Manual Test Flow (Current Slice)

1. Run app:

```bash
pnpm run dev
```

2. Open login page:
   - `http://localhost:3000/login`

3. Validate failed login:
   - enter invalid credentials
   - expect inline error: `Invalid email or password.`

4. Validate role redirects:
   - Admin -> `/dashboard`
   - Inspector -> `/dashboard/sites`
   - General Contractor -> `/dashboard/reports`

5. Validate session persistence:
   - refresh after login
   - expect session remains active

6. Validate login page redirect while authenticated:
   - navigate to `/login`
   - expect automatic redirect to role default route

7. Clear session between tests:

```js
localStorage.removeItem("jt-swppp.client-session.v1")
```

## Known Limitations in This Slice

1. Route-level protection is not yet implemented (`middleware`/guards pending)
2. Sidebar/menu/page-level role gating is not yet implemented
3. Data filtering by assigned site IDs is not yet wired into dashboard pages
4. Backend auth/security enforcement is not implemented (frontend-only session)

## Next Implementation Steps

1. Add route guards for unauthenticated + unauthorized access
2. Make sidebar/header role-aware
3. Apply assignment filtering for sites/cameras/reports pages
4. Add inspector weekly report creation + AI-generate UI flow
5. Add general contractor public-link management UI
6. Add admin assignment management screens
