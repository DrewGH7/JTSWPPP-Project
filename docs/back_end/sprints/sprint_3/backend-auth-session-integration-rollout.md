# Backend Auth Session Integration Rollout

Last updated: February 25, 2026
Branch: `integration/database-crud-jwt-fix`
Scope: current session lifecycle, creation/tracking points, and remaining database integration work

## Current State Summary

1. Authentication authority is now backend-first for sign-in, sign-out, and session reads.
2. Session state is hybrid during transition:
   - backend JWT cookies are the canonical auth source.
   - frontend localStorage session is a UI mirror for route gating and demo propagation behavior.
3. Middleware currently protects API routes only (`/api/:path*`) to avoid dashboard/page redirect loops during staged migration.

## Session QA Update (February 25, 2026)

Completed in local integration testing (`integration/database-crud-jwt-fix`) against `MockData`:

1. `DATABASE_URL` connectivity was validated end-to-end from the app environment.
2. Auth seed logins now succeed for:
   - `superadmin@jtswppp.com / Password123!`
   - `admin@jtswppp.com / Password123!`
   - `inspector@jtswppp.com / Password123!`
   - `gc@jtswppp.com / Password123!`
3. Legacy schema typo was corrected in DB:
   - `sites_assinged` -> `sites_assigned`
4. `/api/auth/login` and `/api/auth/me` were verified with status `200` for valid credentials.
5. `POST /api/auth/login` correctly returns `401` for invalid credentials.

## Session Creation: Where and How

1. Login submit starts in `components/auth/login-form.tsx` via `useAuth().login(...)`.
2. `components/auth/auth-provider.tsx` calls `POST /api/auth/login`.
3. `app/api/auth/login/route.ts`:
   - validates input.
   - queries `Users` by email.
   - compares password with `bcryptjs`.
   - creates access + refresh JWTs via `lib/auth.ts`.
   - sets httpOnly cookies:
     - `auth_token` (access token, short TTL)
     - `refresh_token` (refresh token, longer TTL)
4. After login, `AuthProvider` calls `GET /api/auth/me` and maps backend user payload to frontend session user via `lib/auth/backend-session.ts`.

## Session Tracking: Where and How

1. Canonical tracking is stateless JWT cookies (server-managed):
   - no dedicated session table currently.
2. `middleware.ts` (API-only scope):
   - validates access token from `auth_token`.
   - if access token is missing/expired, attempts refresh using `refresh_token`.
   - issues a new access cookie when refresh is valid.
3. `app/api/auth/me/route.ts`:
   - reads access token with `getSession()`.
   - fetches current user from DB for authoritative identity.
4. `components/auth/auth-provider.tsx` mirrors session to `localStorage` key `jt-swppp.client-session.v1` for UI route guards and role-scoped UX.
5. Logout flow:
   - `POST /api/auth/logout` clears auth cookies.
   - `AuthProvider.logout()` clears local mirror.

## Current Gaps (Intentional During Transition)

1. Dashboard page-route enforcement remains frontend-side (`AuthProvider` + `DashboardShell`) and is not yet server/middleware-enforced.
2. `grantSiteAccess(...)` still mutates local assigned-site IDs for demo project-creation propagation.
3. `companyId` in backend->frontend mapping is temporarily hardcoded until backend returns canonical company scope.
4. Token revocation/rotation persistence is not implemented (no DB-backed revocation store).

## Database Integration Requirements to Complete

## 1) Environment and runtime

1. `.env.local` must define:
   - `DATABASE_URL`
   - `JWT_SECRET`
2. If `DATABASE_URL` is missing, backend auth routes fail by design with explicit setup error.

## 2) Required auth data model support

1. `Users` table must include fields used by auth routes:
   - `uuid`
   - `email`
   - `pass` (bcrypt hash)
   - `privilege`
   - `first_name`
   - `last_name`
   - `sites_assigned` (current transitional source)
2. Seed at least one user per role for QA login coverage.

### Schema follow-up: `sites_assigned` spelling alignment

1. Application code has been standardized on `sites_assigned`.
2. If any environment still uses legacy `sites_assinged`, add a migration to rename it:

```sql
ALTER TABLE "Users" RENAME COLUMN sites_assinged TO sites_assigned;
```

3. Verify all SQL queries, ORM mappings, and seed scripts reference `sites_assigned` only.
4. If a temporary dual-column state exists, backfill data and remove the legacy column before production cutover.

### Open schema blocker for signup/create-user inserts

1. Current DB schema has `uuid` as `NOT NULL` primary key without a default.
2. Auth/user creation routes insert without passing `uuid`, expecting DB-generated values.
3. This causes insert failures such as:
   - `null value in column "uuid" of relation "Users" violates not-null constraint`
4. Required DB fix (recommended):

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
ALTER TABLE "Users" ALTER COLUMN uuid SET DEFAULT gen_random_uuid();
ALTER TABLE "Users" ALTER COLUMN created_at SET DEFAULT now();
```

5. After this migration, re-test:
   - `POST /api/auth/signup`
   - `POST /api/users`

## 3) Privilege contract alignment

1. Backend should converge on canonical role values:
   - `super_admin`
   - `admin`
   - `inspector`
   - `general_contractor`
2. Current mapper keeps temporary compatibility for legacy values (`manager`, `viewer`).

## 4) Assignment source of truth

1. Replace `sites_assigned`-based scoping with canonical assignment/junction table reads.
2. Remove local `grantSiteAccess(...)` propagation once backend assignment writes are in place.

## 5) Session-hardening work

1. Add refresh-token rotation and revocation strategy (DB/session store or equivalent).
2. Add server-side auditability for auth events (login, refresh, logout, invalid token attempts).

## 6) Page-route enforcement completion

1. Expand middleware/page protection to dashboard routes once backend session authority fully replaces frontend-only gating.
2. Keep static assets and public marketing/auth routes excluded from protected matcher scope.

## Completion Checklist

- [ ] Valid `DATABASE_URL` and `JWT_SECRET` configured for each active dev environment.
- [x] DB has seeded users with bcrypt-hashed passwords and canonical privileges (local `MockData` verified on February 25, 2026).
- [ ] `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, and refresh path verified end-to-end.
- [ ] Assignment scoping moved to backend persistence/read model.
- [ ] Dashboard route protection moved from client-only gating to server-enforced checks.
- [ ] Local session mirror reduced to UX concerns only (not authorization authority).
- [ ] DB defaults aligned for inserts (`uuid` and `created_at`) so signup/create-user routes are unblocked.

## Notes for Sprint 3

1. Source-map warnings in Next.js dev logs are non-blocking for auth behavior.
2. `installHook.js.map` 404 is usually extension/devtools noise.
3. The primary auth blocker remains DB connectivity/configuration and seed readiness, not JWT signing logic.

## Active Auth DB Blockers (Updated February 25, 2026)

1. Connectivity/auth mismatch is resolved for local integration testing.
2. Current remaining blocker is insert-default schema drift:
   - `uuid` lacks a DB default and breaks signup/create-user inserts.
   - `created_at` should also have a DB default (`now()`) for consistency.
3. Apply the SQL migration in this doc, then re-run auth/signup smoke tests.

## Next Steps (Full Backend Integration)

1. Lock DB schema with migrations: set `uuid` and `created_at` defaults, keep `sites_assigned` naming consistent, and add a unique email constraint (case-insensitive).
2. Make seeding reproducible: add repeatable seed scripts for role-based QA users and baseline relational data.
3. Complete auth/session hardening: add refresh-token rotation/revocation persistence and auth-event audit logging.
4. Move route protection to server authority: expand middleware/page checks beyond API-only coverage once integration is stable.
5. Replace mock reads with real API endpoints: wire Sites, Cameras, Alerts, Reports, and Assignments to backend persistence.
6. Complete assignment source-of-truth migration: move off frontend-only propagation (`grantSiteAccess`) to backend assignment writes/reads.
7. Add integration tests for critical auth + RBAC flows: login/me/refresh/logout and role-scoped access checks.
8. Finalize Railway deployment readiness: run migrations in deploy flow, set required env vars, and validate domain/TLS + health checks.

## Next Sprint TODO: Backend RBAC Enforcement (Staged)

- [ ] Stage 1 - Authorization foundation
  - [ ] Define canonical backend permission keys and role-to-permission matrix.
  - [ ] Add shared backend policy helpers (`requirePermission`, scope builders).
  - [ ] Keep frontend permission map as UX-only mirror until backend cutover is complete.

- [ ] Stage 2 - Endpoint-level protection hardening
  - [ ] Apply explicit permission checks to all protected API endpoints (read and write).
  - [ ] Lock sensitive reads (for example, `GET /api/users`) to authorized roles only.
  - [ ] Keep default-deny behavior for unrecognized roles or missing policy entries.

- [ ] Stage 3 - Resource and row-level data scoping
  - [ ] Enforce assignment/company scoping in SQL for reads (`sites`, `alerts`, `reports`, `cameras`).
  - [ ] Enforce scope validation for writes (create/update/delete) before query execution.
  - [ ] Stop trusting request query params alone for access scope.

- [ ] Stage 4 - Assignment source-of-truth migration
  - [ ] Replace transitional `sites_assigned` reads with canonical assignment/junction tables.
  - [ ] Backfill and validate assignment data integrity.
  - [ ] Remove frontend-only assignment propagation (`grantSiteAccess`) from authorization behavior.

- [ ] Stage 5 - Verification and rollout safety
  - [ ] Add integration tests for role matrix + negative authorization cases.
  - [ ] Add row-level leakage tests for each role.
  - [ ] Add audit logging for allow/deny authorization decisions and rollout with feature flags.
