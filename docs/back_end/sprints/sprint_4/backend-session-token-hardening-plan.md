# Backend Session and Token Hardening Plan

Last updated: March 17, 2026
Recommended branch: `feature/session-token-hardening`
Target merge branch: `e2i-dev` via PR
Scope: database-backed session control, refresh-token rotation, revocation, rollout sequencing, and verification strategy

## Status Update: Implemented Slice

The following sprint slices are now implemented on `feature/session-token-hardening` and verified in local development against the Railway-backed database or local test harness:

1. `auth_sessions` migration created and applied successfully.
2. Login now creates a DB-backed session row and stores only a hashed refresh token.
3. Signup now creates a DB-backed session row and stores only a hashed refresh token.
4. Refresh now validates against the session table and rotates the refresh token.
5. Logout now revokes the current session row, not just cookies.
6. Logout-all now revokes all active sessions for the current user.
7. `/api/auth/me` now rejects revoked sessions immediately through active-session enforcement.
8. `requireAuth()` now rejects revoked or missing DB sessions for protected API routes.
9. Middleware delegates refresh to `/api/auth/refresh` so DB-backed rotation remains centralized in a Node runtime path.
10. Sensitive user updates now revoke active sessions when password, privilege, or disabled status changes.
11. `PUT /api/users/[id]` now separates self-service account edits from admin-managed user edits.
12. Disabled accounts are blocked from establishing new sessions through `/api/auth/login`.
13. Refresh-token reuse now revokes the affected token family and forces re-authentication.
14. Frontend login now sends `remember`, and refresh-session lifetime now follows that intent end-to-end.
15. A repeatable cleanup script now removes revoked or expired `auth_sessions` rows after the retention window.
16. Migration discipline is now tracked through a lightweight runner, a `schema_migrations` history table, and checksum protection for applied SQL files.
17. The auth/session Vitest harness now covers login, refresh replay handling, logout, logout-all, lifecycle-driven revocation, cleanup-runner behavior, session issuance, and protected-route enforcement.
18. `GET /api/users` is now restricted to admin-capable roles instead of all authenticated users.
19. `POST /api/users` now validates canonical role assignment and rejects creations outside the actor's management scope.
20. Self-service password changes now require `current_password` proof before rotating the password and revoking active sessions.

## High-Level Summary

The backend session hardening work now consists of six cooperating parts:

1. Access and refresh JWT cookies
   Access tokens stay short-lived, while refresh tokens drive longer-lived session continuity.
2. `auth_sessions` as the server-side source of truth
   Every login now creates a persistent session row that can be rotated, revoked, audited, and cleaned up.
3. Lifecycle-driven revocation
   Logout, logout-all, password changes, privilege changes, account disablement, and refresh-token replay now invalidate sessions intentionally instead of waiting for token expiry.
4. Remember-aware session duration
   Default login uses the shorter refresh lifetime, while `remember` extends the refresh-backed session window to 30 days.
5. Operational support
   Retention cleanup and tracked migrations now protect the session system across environments and over time.
6. Regression protection
   A focused auth/session test harness now covers the highest-risk runtime behaviors without requiring manual browser testing for every change.

## Verified QA Results

Verified manually on March 10-12, 2026:

1. Migration applied successfully against Railway Postgres and `auth_sessions` was created.
2. Super admin login succeeded after migration and created a live session row with:
   - `revoked_at = null`
   - populated `created_at`
   - populated `expires_at`
3. Refresh returned `200` and updated `last_used_at` on the same active session row.
4. Logout returned `200`, `/api/auth/me` returned `401`, and the session row recorded:
   - `revoked_at`
   - `revoked_reason = 'user initiated logout'`
5. Logout-all returned `200`, revoked all active sessions for the user, and a second browser context failed refresh with `401`.
6. After active-session enforcement was added, a second browser context also failed `/api/auth/me` immediately with `401` after logout-all, without waiting for access-token expiry.
7. The `disabled_at` migration was applied successfully against Railway Postgres and verified on `"Users"`.
8. Session isolation was verified with separate client cookie jars and with a normal-window/private-window browser test:
   - one account's normal logout does not revoke another account's DB session
   - separate storage contexts retain their own tokens and account identity correctly
9. An API rehydration bug was fixed in middleware by forwarding refreshed cookies into the in-flight request headers so `/api/auth/me` does not 401 on the same request after a successful refresh.
10. The retention cleanup script ran successfully in dry-run mode against the configured database and reported `0` rows eligible for deletion at the default 90-day window.
11. The migration runner reported both existing SQL files as `pending` before bootstrap, then applied them cleanly and recorded them in `schema_migrations`.
12. A second migration status check confirmed both files now show as `applied` with recorded timestamps.
13. The initial auth/session test harness can now run locally through `pnpm run test:auth`.
14. A default login produced a refresh cookie with `Max-Age=604800`, and the latest `auth_sessions` row recorded `remember_session = false`.
15. A remembered login produced a refresh cookie with `Max-Age=2592000`, and the latest `auth_sessions` row recorded `remember_session = true`.
16. Refresh-token replay was verified end to end:
   - the first refresh succeeded with `200`
   - replaying the old rotated refresh token returned `401`
   - `/api/auth/me` immediately returned `401` for the previously active session
   - the latest `auth_sessions` row recorded `revoked_reason = 'refresh token replay detected'`
17. The expanded auth/session suite now passes locally through `pnpm run test:auth` with 8 passing files and 17 passing tests.
18. `pnpm run build` succeeds after the lifecycle test expansion and cleanup-runner refactor.
19. The expanded admin-surface hardening suite now passes locally through `pnpm run test:auth` with 9 passing files and 23 passing tests.
20. `pnpm run build` succeeds after tightening `GET /api/users`, tightening `POST /api/users`, and adding current-password proof for self-service password changes.

## Current Behavior Summary

Current auth/session behavior is now:

1. Access and refresh tokens remain JWTs in `HttpOnly` cookies.
2. Access tokens carry `sid` so protected routes can map the token back to the server-side session row.
3. Refresh tokens are stored in the browser only; the database stores a keyed hash of the refresh token.
4. Refresh rotation updates the current session row in place rather than creating a new row on every refresh.
5. Protected routes using `requireAuth()` now require:
   - a valid access JWT
   - a valid `sid`
   - an active DB session row
6. Revoked sessions fail immediately on `/api/auth/me` and on protected API routes using `requireAuth()`.
7. Middleware remains limited to API routes and delegates refresh to `/api/auth/refresh`.
8. Password changes revoke all active sessions for the affected user.
9. Privilege changes revoke all active sessions for the affected user.
10. Disabling a user account sets `disabled_at`, revokes all active sessions for that user, and blocks future login attempts.
11. Parallel account testing should use separate browser profiles or a private window to ensure isolated cookie storage during QA.
12. Reused rotated refresh tokens now revoke the affected token family and return a forced re-login response.
13. `Remember me` now extends refresh-token and DB session lifetime to 30 days; default login remains on the shorter refresh lifetime.
14. Session retention cleanup is handled out of band through a repeatable script so auth request latency stays unaffected.
15. SQL migrations are now expected to run through a tracked runner instead of one-off manual execution whenever possible.
16. Auth/session regressions can now be checked without manual browser-only QA by running the focused test suite.
17. The user directory endpoint is restricted to admin-capable roles.
18. Account creation now enforces canonical role validation and actor-to-target role constraints.
19. Self-service password changes require current-password proof before the new password is accepted.

## Purpose

This sprint document defines the first backend-led hardening pass for authentication session control in JT-SWPPP.

The goal is to improve security and operational control without forcing a frontend dashboard rewrite. The current frontend auth contract should remain stable while session authority moves from stateless refresh cookies to database-backed session records.

## Repository Standards to Follow

This implementation must follow the current repository guidance in `CONTRIBUTING.md` and `README.md`.

## Git workflow requirements

1. Do not push directly to `main` or `e2i-dev`.
2. Implement this work on a short-lived feature branch and merge through a PR into `e2i-dev`.
3. Keep commits scoped and reviewable by phase.

## Code requirements

1. Use TypeScript strict typing and avoid `any`.
2. Preserve clear naming for functions, types, and auth/session helpers.
3. Add descriptive, industry-standard comments to security-critical code paths:
   - token issuance
   - refresh validation
   - session rotation
   - revocation logic
   - replay-detection branches
4. Keep comments explanatory, not redundant. Comments should clarify intent, security assumptions, and failure behavior.
5. Preserve explicit error handling and predictable JSON error responses.

## Pre-Implementation Baseline

Current auth/session behavior is implemented in:

1. `lib/auth.ts`
2. `lib/auth/session.ts`
3. `lib/auth/backend-session.ts`
4. `components/auth/auth-provider.tsx`
5. `app/api/auth/login/route.ts`
6. `app/api/auth/signup/route.ts`
7. `app/api/auth/logout/route.ts`
8. `app/api/auth/me/route.ts`
9. `app/api/auth/refresh/route.ts`
10. `middleware.ts`
11. `lib/require-auth.ts`

Previous behavior summary:

1. Access and refresh tokens are both JWTs stored in `HttpOnly` cookies.
2. Access token TTL is short-lived (`15m`).
3. Refresh token TTL is longer-lived (`7d`).
4. Refresh is currently stateless. A valid refresh token can mint a new access token without any session-table lookup.
5. Logout clears cookies but does not revoke a server-side session record.
6. The frontend mirrors session metadata in localStorage for UI hydration and route behavior, but the actual auth tokens remain in cookies.

## Why This Sprint Is Needed

The current design works functionally, but it has four material security and control gaps:

1. No server-side session inventory exists.
2. No refresh-token rotation or replay detection exists.
3. No immediate revocation mechanism exists for logout, password changes, account disablement, or privilege changes.
4. No per-device or per-session control exists for support, audit, or incident response.

This sprint addresses those gaps without requiring a UI architecture reset.

## Sprint Goal

Introduce a database-backed refresh-session model while preserving the current frontend auth contract:

1. `POST /api/auth/login` still signs the user in and sets cookies.
2. `GET /api/auth/me` remains the canonical session-read endpoint.
3. `POST /api/auth/logout` still signs the user out.
4. `AuthProvider` remains the frontend entry point for auth state.

## Non-Goals for This Sprint

1. Full backend RBAC enforcement for every protected endpoint
2. A complete active-devices UI
3. Replacing access JWTs with server sessions for every request
4. Reworking dashboard UI flows or dashboard information architecture

## Proposed Architecture

### Session model

1. Keep short-lived access JWTs for frequent request authentication.
2. Replace stateless refresh behavior with DB-backed refresh sessions.
3. Each login creates a session record.
4. Each refresh validates the presented refresh token against the stored session record.
5. Each refresh rotates the refresh token.
6. Logout revokes the current session.
7. Logout-all revokes all active sessions for the user.

### Why this is the right intermediate step

1. It improves security without breaking the current frontend contract.
2. It supports future backend-driven RBAC and server-side authorization.
3. It enables auditability and incident response.
4. It reduces the damage window for stolen or replayed tokens.

## Proposed Schema

Create a new table: `auth_sessions`

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES "Users"(uuid) ON DELETE CASCADE,

  refresh_token_hash text NOT NULL UNIQUE,
  token_family_id uuid NOT NULL,
  replaced_by_session_id uuid REFERENCES auth_sessions(id),

  user_agent text,
  ip_address inet,
  remember_session boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason text
);

CREATE INDEX idx_auth_sessions_user_id
  ON auth_sessions(user_id);

CREATE INDEX idx_auth_sessions_token_family_id
  ON auth_sessions(token_family_id);

CREATE INDEX idx_auth_sessions_active
  ON auth_sessions(user_id, revoked_at, expires_at);
```

## Schema rationale

1. `id`
   This is the canonical session identifier and should be embedded in token claims as `sid`.
2. `refresh_token_hash`
   Only the hash of the refresh token is stored. A database leak must not expose reusable refresh tokens.
3. `token_family_id`
   This groups a chain of rotated refresh tokens created from the same login lineage.
4. `replaced_by_session_id`
   This allows the system to detect rotated-token reuse and link successor sessions.
5. `user_agent` and `ip_address`
   These support auditability, support workflows, and future active-device UX.
6. `remember_session`
   This keeps backend persistence aligned with the login intent.
7. `revoked_at` and `revoked_reason`
   These support immediate invalidation and forensic clarity.

## Token Design

### Access token

1. Type: JWT
2. TTL: 10 to 15 minutes
3. Cookie: `HttpOnly`, `Secure` in production, `SameSite=Lax`
4. Claims:
   - `userId`
   - `email`
   - `privilege`
   - `sid`
   - `tokenType=access`

### Refresh token

Phase 1 recommendation:

1. Keep refresh as JWT to reduce migration churn.
2. Add `sid` and `tokenType=refresh`.
3. Rotate refresh token on every successful refresh.
4. Store only `hash(refresh_token)` in the database.

Phase 2 option:

1. Move refresh token from JWT to opaque random token if tighter long-term control is desired.

## Endpoint Change Plan

### `POST /api/auth/login`

Current file: `app/api/auth/login/route.ts`

Required changes:

1. Keep existing credential validation and dummy-hash timing behavior.
2. Create a session row after credentials are validated.
3. Generate refresh token for the new session.
4. Hash the refresh token before storing it.
5. Generate access token with `sid`.
6. Set both cookies.
7. Preserve current response shape so the frontend does not need a contract change.

Implementation notes:

1. Use a transaction if session creation and token persistence are split across multiple DB writes.
2. Keep response timing consistent for invalid credentials.

### `POST /api/auth/signup`

Current file: `app/api/auth/signup/route.ts`

Required changes:

1. After creating the user, create a session row using the same helper path as login.
2. Issue access and refresh tokens with `sid`.
3. Store hashed refresh token in the DB.
4. Preserve the existing success response shape.

### `POST /api/auth/refresh`

Current file: `app/api/auth/refresh/route.ts`

Required changes:

1. Read the refresh token cookie.
2. Verify token signature and structure.
3. Extract `sid`.
4. Load the session row.
5. Reject if:
   - session does not exist
   - session is revoked
   - session is expired
   - stored hash does not match the presented refresh token
6. Rotate:
   - generate new refresh token
   - hash and store the new token
   - update `last_used_at`
   - optionally create a successor row and link `replaced_by_session_id`
7. Issue a fresh access token with `sid`.
8. Set both cookies in the response.

Security note:

1. Refresh must become the primary revocation enforcement point.
2. Rotation must be transactional to avoid race-condition bugs.

### `POST /api/auth/logout`

Current file: `app/api/auth/logout/route.ts`

Required changes:

1. Read the current session identifier from the access or refresh token.
2. Revoke that session row.
3. Clear access and refresh cookies.
4. Preserve the current response shape.

### `POST /api/auth/logout-all`

New route recommended:

1. Revoke all active sessions for the authenticated user.
2. Clear local cookies for the current browser.
3. Return a simple success payload.

### `GET /api/auth/me`

Current file: `app/api/auth/me/route.ts`

Required changes:

1. Continue using the access token as the primary identity assertion.
2. Optionally add a session-active check by `sid`.
3. Keep the current response payload unchanged.

Recommended approach:

1. Add session-active checks in Phase 3 after the session table and refresh flow are stable.
2. Do not expand this check prematurely if it risks breaking current page hydration.

## Helper and Infrastructure Changes

### `lib/auth.ts`

Required changes:

1. Add `sid` to session payload typing and token signing helpers.
2. Add helper utilities for refresh-token hashing and secure comparisons.
3. Keep cookie names stable during the first rollout.

### New helper modules recommended

Recommended files:

1. `lib/auth/session-store.ts`
   - create session
   - find active session
   - rotate session
   - revoke session
   - revoke all sessions for user
2. `lib/auth/token-hashing.ts`
   - hash refresh token
   - compare presented token against stored hash
3. `lib/auth/session-types.ts`
   - DB session row types
   - shared auth-session DTOs if needed

### `middleware.ts`

Required changes:

1. Replace stateless refresh behavior with DB-backed refresh validation.
2. Keep current matcher scope stable in Phase 1 unless there is a separate route-protection change approved for the same sprint.

### `lib/require-auth.ts`

Recommended phased change:

1. Phase 1: keep access-token validation behavior stable.
2. Phase 2 or 3: optionally add `sid` session-active enforcement for sensitive routes.

## Rollout Order

### Phase 1: foundation

1. Add DB migration for `auth_sessions`.
2. Add typed session-store helper layer.
3. Add token-hashing helper layer.
4. Add `sid` claim support to access and refresh token helpers.

### Phase 2: issuance and refresh hardening

1. Update login to create DB-backed sessions.
2. Update signup to create DB-backed sessions.
3. Update refresh to validate and rotate DB-backed refresh sessions.
4. Update logout to revoke the current session.
5. Add logout-all endpoint.

### Phase 3: enforcement hardening

1. Add session-active validation to `/api/auth/me`.
2. Update middleware to use DB-backed refresh only.
3. Add targeted `sid` checks for high-risk routes if needed.

### Phase 4: lifecycle policies

1. Revoke all active sessions on password reset or password change.
2. Revoke or constrain sessions on privilege downgrade.
3. Add cleanup for expired or stale sessions.

### Phase 5: observability and UX

1. Add session audit logging.
2. Add active-session API endpoints.
3. Add device/session-management UI only after the backend path is stable.

## Regression Risks

### 1. Login succeeds but refresh fails

Cause:
Session row creation, token issuance, and cookie persistence drift out of sync.

Mitigation:

1. Use shared issuance helpers for login and signup.
2. Add integration tests that confirm both cookies and DB session rows are created.

### 2. Concurrent refresh race conditions

Cause:
Two refresh calls arrive before the first rotation completes.

Mitigation:

1. Use transactional rotation.
2. Lock the session row during refresh.
3. Define a deterministic replay policy.

### 3. Legacy refresh cookies stop working after rollout

Cause:
Old deployments may have refresh JWTs without a valid `sid` or matching DB record.

Mitigation:

1. Decide explicitly whether to support temporary fallback or require re-login.
2. Prefer forced re-login if backward compatibility adds risk.

### 4. Logout appears to work but session remains valid

Cause:
Cookies are cleared but the DB session is not revoked.

Mitigation:

1. Treat revocation as the primary logout action.
2. Add tests that prove revoked sessions cannot refresh.

### 5. Remember-me duration drifts from backend policy

Cause:
Frontend local mirror and backend session expiry are not aligned.

Mitigation:

1. Make backend `expires_at` authoritative.
2. Treat localStorage expiry as a UX hint only.

### 6. Privilege changes do not take effect fast enough

Cause:
Existing access tokens remain valid until expiration.

Mitigation:

1. Keep access tokens short-lived.
2. Revoke sessions when privilege downgrade or account disablement occurs.

## Test Plan

### Unit tests

1. Refresh-token hash generation is deterministic for comparison and never stores raw tokens.
2. Access and refresh signing include the expected claims.
3. Session-store helpers reject revoked and expired rows correctly.
4. Rotation helper links token families correctly.

### Integration tests

#### Login and signup

1. Valid login creates:
   - access cookie
   - refresh cookie
   - session row
2. Invalid login creates no session row.
3. Signup creates user plus session row.

#### Refresh

1. Valid refresh returns a new access token.
2. Valid refresh rotates the refresh token.
3. A reused rotated refresh token is rejected.
4. An expired refresh session is rejected.
5. A revoked refresh session is rejected.

#### Logout and revocation

1. Logout revokes the current session and clears cookies.
2. Logout-all revokes every active session for the user.
3. Revoked sessions cannot refresh.
4. Revoked sessions fail `/api/auth/me` once session-active checks are enabled.

#### Concurrency

1. Two refresh calls in quick succession do not produce inconsistent session state.
2. Replay of an old token after rotation follows the defined compromise policy.

#### Lifecycle policy tests

1. Password change revokes all active sessions.
2. Privilege downgrade revokes or constrains existing sessions as designed.
3. Disabled or deleted users cannot refresh or continue a session.

#### Client-facing smoke tests

1. Valid login still hydrates `AuthProvider` through `/api/auth/me`.
2. Page reload with valid cookies keeps the user signed in.
3. Expired or revoked sessions clear the UI session cleanly.
4. Logout clears the UI immediately even if the network call fails after the request is sent.

## Acceptance Criteria

This sprint is complete when all of the following are true:

- [x] `auth_sessions` schema exists and is migrated in the active environment.
- [x] Login creates a DB-backed session record and sets access and refresh cookies.
- [x] Signup creates a DB-backed session record and sets access and refresh cookies.
- [x] Refresh validates against the session table and rotates the refresh token.
- [x] Logout revokes the current session, not just cookies.
- [x] Logout-all endpoint exists and revokes all active user sessions.
- [x] No raw refresh tokens are stored in the database.
- [x] Existing frontend login, logout, and `/api/auth/me` flows continue to work without dashboard rewrites.
- [x] Regression tests cover login, refresh, logout, revocation, and replay scenarios.

## Recommended Per-File Change List

Expected implementation touch points:

1. `lib/auth.ts`
2. `lib/require-auth.ts`
3. `middleware.ts`
4. `app/api/auth/login/route.ts`
5. `app/api/auth/signup/route.ts`
6. `app/api/auth/refresh/route.ts`
7. `app/api/auth/logout/route.ts`
8. `app/api/auth/me/route.ts`
9. `app/api/auth/logout-all/route.ts`
10. `lib/auth/session-store.ts`
11. `lib/auth/token-hashing.ts`
12. migration file for `auth_sessions`
13. migration file for user disablement state
14. `app/api/users/[id]/route.ts`

## Implementation Notes for Future PRs

1. Keep comments strongest around security-critical branches.
2. Keep route response shapes stable unless a coordinated frontend change is approved.
3. Preserve cookie names unless a migration plan is documented.
4. Prefer small PRs aligned to rollout phases instead of one large auth rewrite.
5. Document each merged phase in the sprint file after verification.

## Next Session Priorities

Recommended next coding/session tasks:

1. Operationalize the cleanup job, migration runner, and `pnpm run test:auth` in the normal deploy or CI workflow.
2. Add password-reset driven session revocation and verify the reset flow end to end.
3. Evaluate whether refresh should remain JWT-based long term or move to opaque random refresh tokens.

## Next Session TODO Checklist

Use this checklist as the starting point for the next coding session:

1. Decide where `auth:sessions:cleanup` should run on a schedule and document the chosen environment.
2. Decide where `db:migrate` should run during deploy so Railway and future production environments do not drift.
3. Decide where `pnpm run test:auth` should run before merge or deploy.
4. Design the password-reset flow so it revokes active sessions consistently with the existing password-change model.
5. Determine whether password reset needs a dedicated endpoint, token model, and audit trail.
6. Revisit the long-term refresh-token strategy and decide whether JWT refresh should remain the steady-state design.
7. Revisit retention strategy and decide whether archived session history is needed beyond delete-only cleanup.

Recommended order:

1. Operationalize cleanup, migrations, and auth tests.
2. Implement password-reset driven revocation.
3. Resolve the long-term refresh-token and retention decisions.

## Current Sanity Check

At this point, the sprint has completed the core runtime hardening work:

1. DB-backed session issuance, refresh rotation, and session-family replay response are implemented.
2. Logout, logout-all, password change, privilege change, and disablement all revoke sessions intentionally.
3. `remember` is wired end to end and affects both cookie lifetime and DB session expiry.
4. `GET /api/users` and `POST /api/users` now follow the intended admin and super-admin management surface.
5. Self-service password changes now require current-password proof.
6. Auth/session coverage now includes the main revocation and cleanup paths.
7. The dashboard Team page now reads and mutates real backend user state for account disable/reactivate, admin creation, and `sites_assigned` updates.
8. The dashboard API client now unwraps backend `{ data }` responses, normalizes snake_case rows into the existing frontend dashboard types, and uses same-origin cookie-backed fetches for supported modules.
9. Site-scoped backend routes now enforce assigned-site visibility and role-based mutation permissions for sites, cameras, reports, alerts, photos, and compliance events.
10. `pnpm run lint`, `pnpm run test:auth`, and `pnpm run build` all pass after the client-adapter and route-scoping changes.

The remaining work is no longer core session design. It is deployment discipline, password-reset lifecycle handling, and longer-term token strategy decisions.

Baseline operationalization status:

1. Auth/session tests are now covered in CI because the repository-level `test` script exists and GitHub Actions runs `pnpm test`.
2. Build validation is already covered in CI through `pnpm build`.
3. Remaining operationalization work is deployment-side:
   - where `db:migrate` runs during deploy
   - where `auth:sessions:cleanup` runs on a schedule
   - how those steps are documented and owned

Remaining frontend mock-backed areas still staged for later integration:

1. `lib/api/client.ts` now defaults supported read modules to the real backend, but assignments and dashboard metrics remain explicitly mock-backed until those endpoints exist.
2. `app/dashboard/jobsites` and `app/dashboard/sites/[id]` can now use the real backend read path through the client adapter, but `app/dashboard/new-project/page.tsx` still depends on an unfinished backend create-site and assignment flow.
3. `app/dashboard/cameras/page.tsx` still includes frontend-local camera creation, status toggles, delete behavior, and camera-to-site assignment workflow.
4. `app/dashboard/reports/page.tsx` still includes frontend-local report upload/delete behavior even though report reads can now come from the backend.
5. `components/auth/auth-provider.tsx` still contains `grantSiteAccess(...)`, which is only needed until site creation and assignment persistence are fully backend-owned.

## Recommended Next Phase Strategy

The next strengthening phase should focus on operationalization and remaining account-lifecycle edge cases rather than changing the core token model again.

### Phase 1: Lifecycle Test Coverage

Goal:
Turn the remaining manual session lifecycle checks into repeatable automated coverage.

Implementation tasks:

1. Add `POST /api/auth/logout` tests for current-session revocation and cookie clearing.
2. Add `POST /api/auth/logout-all` tests for all-session revocation by user.
3. Add `PUT /api/users/[id]` tests for password-change revocation.
4. Add `PUT /api/users/[id]` tests for privilege-change revocation.
5. Add `PUT /api/users/[id]` tests for disablement revocation and blocked future login.
6. Add cleanup-runner tests for dry-run selection and real deletion selection logic.

Exit criteria:

1. `pnpm run test:auth` covers the primary session lifecycle events that should revoke or preserve sessions.
2. Manual browser QA is no longer required to validate every revocation branch before merge.

Status:

1. Complete on `feature/session-token-hardening`.

### Phase 2: Remaining Admin Surface Hardening

Goal:
Close the user-management endpoints that still lag behind the current backend session and authorization model.

Implementation tasks:

1. Tighten `GET /api/users` so it is no longer broadly available to any authenticated user.
2. Tighten `POST /api/users` so account creation and role assignment follow the intended admin and super-admin workflow.
3. Confirm role-assignment constraints match the privilege matrix already enforced in the dashboard.

Exit criteria:

1. User-management endpoints match the intended admin and super-admin control model.
2. Session revocation hooks continue to fire correctly on sensitive account changes.

Status:

1. Complete on `feature/session-token-hardening`.

### Phase 3: Self-Service Password Policy

Goal:
Resolve the remaining policy gap around user-initiated password changes.

Implementation tasks:

1. Decide whether self-service password changes must require current-password proof.
2. If required, add current-password verification before allowing self-service password updates.
3. Preserve the existing admin-driven reset path so administrators can still reset passwords without the current password.

Exit criteria:

1. The password-change policy is documented and enforced consistently.
2. Session revocation behavior remains correct for both self-service changes and admin-driven resets.

Status:

1. Current-password proof is now required for self-service password changes.
2. Admin-driven password updates remain allowed without the current password.

### Phase 4: Operationalization

Goal:
Make the hardened session model routine to maintain and deploy.

Implementation tasks:

1. Schedule the `auth_sessions` cleanup job in the target deployment environment.
2. Run tracked migrations through the new runner as part of deployment or release procedure.
3. Run `pnpm run test:auth` as part of the pre-merge or CI validation path.

Exit criteria:

1. Session cleanup, migrations, and auth tests are part of the normal delivery workflow instead of ad hoc manual steps.
2. The hardened session behavior stays consistent across local, Railway, and future production environments.

Status:

1. Next active phase.

### Phase 4 Rollout Plan

Goal:
Turn the session-hardening tooling into a repeatable Railway deployment workflow without expanding scope into signup or broader account onboarding.

What is now codified in the repository:

1. [`railway.toml`](e:\MCS College Course Notes and Content\e2i\JT SWPPP project\jt_swppp_code_repo\JT-SWPPP\railway.toml) now sets `preDeployCommand = "pnpm run db:migrate"` so branch deployments can apply tracked schema changes before the web service starts.
2. The same config sets `healthcheckPath = "/"` so Railway can validate the public app surface after deploy.
3. `startCommand` is intentionally omitted from shared config so a future cleanup worker can use a different service-level command than the web app.

What still must be configured in Railway:

1. Keep the web service pointed at the `e2i-dev` branch until the feature branch is merged.
2. Confirm the web service has the expected runtime variables, especially `DATABASE_URL`, before relying on the pre-deploy migration step.
3. Create a separate Railway cron or worker service from the same repo for session cleanup.
4. Set that cleanup service start command to `pnpm run auth:sessions:cleanup`.
5. Choose an off-hours UTC cron schedule for the cleanup service and document the chosen ownership and log review path.

Recommended rollout sequence:

1. Commit and merge `feature/session-token-hardening` into `e2i-dev`.
2. Let Railway redeploy the web service and confirm the pre-deploy migration step succeeds in the deploy logs.
3. Run a smoke pass against the deployed app:
   - login
   - refresh
   - logout
   - logout-all
   - password-change or admin-reset revocation
   - disabled-user login rejection
4. After the web deploy is confirmed healthy, create the cleanup cron service and run one dry-run/manual execution before scheduling it.
5. Record the final cleanup schedule and failure owner in project operations notes once Railway-side configuration is complete.

Phase 4 is only complete after both the repository config and the Railway service configuration are in place.

### Phase 5: Remaining Account Lifecycle and Architecture Decisions

Goal:
Close the remaining account lifecycle edge cases and document the long-term token direction.

Implementation tasks:

1. Add password-reset driven session revocation and verify the reset flow end to end.
2. Decide whether refresh should remain JWT-based long term or move to opaque random refresh tokens.
3. Decide whether retention requirements justify an archive table instead of delete-only cleanup.

Exit criteria:

1. Password-reset behavior matches the rest of the session revocation model.
2. The long-term refresh-token direction is documented so future auth work does not fork.
3. Retention and audit strategy are explicit instead of implied.

## Follow-On Items

These remain important, but are secondary to the phase plan above:

1. Add password-reset driven session revocation and verify the reset flow end-to-end.
2. Evaluate whether refresh should remain JWT-based long term or move to opaque random refresh tokens.
3. Add an archive strategy if retention or compliance requirements outgrow simple session-row deletion.

## Session Retention Recommendation

To control long-term table growth without losing short-term audit value:

1. Keep `auth_sessions` rows for 90 days after expiry or revocation.
2. Run a scheduled cleanup job to delete or archive older rows.
3. Continue rotating refresh tokens in place so refresh activity does not create unbounded row growth.
4. Consider an archive table later if compliance or support requires longer retention.

## Retention Job Implementation

The cleanup job is now implemented as a standalone Node script:

1. `pnpm run auth:sessions:cleanup:dry-run`
   Reports how many rows are eligible for deletion without removing them.
2. `pnpm run auth:sessions:cleanup`
   Deletes rows older than the configured retention window.

Configuration:

1. `DATABASE_URL`
   Required. Points the job at the active Postgres database.
2. `AUTH_SESSION_RETENTION_DAYS`
   Optional. Defaults to `90`.
3. `AUTH_SESSION_CLEANUP_DRY_RUN=true`
   Optional alternative to the CLI `--dry-run` flag.

Deletion policy:

1. Revoked sessions are deleted when `revoked_at` is older than the retention window.
2. Unrevoked sessions are deleted when `expires_at` is older than the retention window.
3. Active sessions are never touched by the cleanup job.

## Migration Discipline Implementation

Tracked migrations are now run through a lightweight Node runner:

1. `pnpm run db:migrate:status`
   Shows whether each SQL file in `db/migrations` is `pending`, `applied`, or in `checksum_mismatch`.
2. `pnpm run db:migrate`
   Applies only pending migrations and records them in `schema_migrations`.
3. `pnpm run db:migrate:status:local`
   Local convenience wrapper that loads `.env.local` before checking status.
4. `pnpm run db:migrate:local`
   Local convenience wrapper that loads `.env.local` before applying pending migrations.

Behavior:

1. Migration order is derived from the timestamp-prefixed SQL file names.
2. The runner creates `schema_migrations` on first apply so environments can answer what has already run.
3. Applied migration checksums are stored and compared on later runs.
4. Editing an already-applied SQL file is treated as an error; a new migration file must be created instead.
5. `--status` is read-only and does not create `schema_migrations`.

## Auth/Session Test Harness

The initial automated harness now uses Vitest in Node mode:

1. `pnpm run test`
   Runs the full test suite.
2. `pnpm run test:auth`
   Runs only the auth/session tests under `tests/auth`.

Current coverage focus:

1. `requireAuth()` rejects missing sessions, legacy tokens without `sid`, and privilege mismatches.
2. `POST /api/auth/login` blocks disabled users and forwards `remember` into session issuance.
3. `POST /api/auth/refresh` returns a distinct forced re-login response for replay detection and preserves `rememberSession` on success.
4. `POST /api/auth/logout` revokes only the current session and clears cookies.
5. `POST /api/auth/logout-all` revokes all active sessions for the current user.
6. `PUT /api/users/[id]` revokes active sessions on password change, privilege change, and disablement.
7. Self-service password changes require current-password proof before the password hash is updated.
8. `GET /api/users` now rejects non-manager roles.
9. `POST /api/users` now enforces canonical role validation and actor-to-target role constraints.
10. The cleanup runner covers dry-run selection and real deletion selection logic.
11. `refreshAuthSession()` revokes the token family on rotated-token reuse.
12. `issueAuthSession()` preserves `rememberSession` when minting a new DB-backed session.

## Open Decisions

These remain open after the current hardening slice:

1. Should refresh remain JWT-based long term, or move to opaque random tokens in a future phase?
2. Does password-reset need its own dedicated endpoint and audit trail, or should it remain part of the broader user-management workflow?
3. Should expired and revoked sessions eventually be archived instead of deleted once retention requirements become stricter?

## Post-Hardening Integration Strategy

The next delivery risk is no longer the core session model. It is branch integration order.

Current reality:

1. `feature/ai-integration-drew` diverged before the session-hardening, data-client, and backend-scope work landed on `e2i-dev`.
2. The AI branch overlaps heavily with the same dashboard pages, auth files, API routes, and shared client/type modules that were just stabilized.
3. Sprint 5 UI work will also touch many of those same dashboard surfaces.

Because of that overlap, the safest rollout order is:

1. Freeze and land the current backend/data-layer checkpoint first.
2. Reconcile the AI integration on top of fresh `e2i-dev` second.
3. Start Sprint 5 UI refactor only after the AI integration is stable on the new data contract.

Why this order is preferred:

1. It keeps the current backend-ownership changes reviewable and mergeable as a coherent slice.
2. It reduces the chance that Sprint 5 UI work gets partially overwritten by stale AI-branch page logic.
3. It avoids redesigning screens around placeholder or pre-hardening contracts.
4. It lets the eventual UI work target the combined backend plus AI behavior instead of two moving targets.

### Recommended Rollout Stages

#### Stage 1: Backend/Data-Layer Checkpoint

Goal:

1. Land the supported backend-read adapter and server-side scoping work without expanding further into unfinished mutation flows.

In-scope files:

1. `lib/api/client.ts`
2. `lib/auth/resource-access.ts`
3. site-scoped API routes:
   - `app/api/sites/**`
   - `app/api/cameras/**`
   - `app/api/reports/**`
   - `app/api/alerts/**`
   - `app/api/photos/**`
   - `app/api/compliance-events/**`
4. current Team-page backend-wiring work already in progress
5. this sprint handoff document

Out of scope for this checkpoint:

1. full site-create backend ownership
2. camera assignment model
3. report file upload/download model
4. dashboard metrics backend endpoint
5. Sprint 5 visual refactor

Exit criteria:

1. lint passes
2. auth tests pass
3. build passes
4. supported dashboard read surfaces can rely on the real backend contract

#### Stage 2: AI Reconciliation on Fresh `e2i-dev`

Goal:

1. Integrate AI-assisted report generation and camera-analysis work onto the current hardened/authenticated backend and stabilized dashboard data layer.

Recommended branch strategy:

1. Create a new branch from latest `e2i-dev`, for example `feature/ai-reconcile`.
2. Do not merge `feature/ai-integration-drew` blindly.
3. Port AI-specific work selectively from `feature/ai-integration-drew` into the fresh reconciliation branch.

Recommended port order:

1. AI engine and support assets under `AI-Integration/`
2. AI-specific documentation and setup notes
3. AI-specific backend entrypoints or server integration files
4. minimal dashboard wiring needed to invoke the AI flow
5. only then any page-level refinements

Why selective porting is safer:

1. the AI branch predates the session-hardening branch
2. it overlaps with auth/session/data-client files
3. it overlaps with dashboard pages already being stabilized for real backend reads
4. a direct merge will create avoidable conflicts and increase regression risk

Exit criteria:

1. AI workflow works on top of current auth/session behavior
2. AI pages do not reintroduce mock-first assumptions into the stabilized dashboard client
3. lint, auth tests, and build all pass again

#### Stage 3: Sprint 5 UI Implementation

Goal:

1. Apply the new UI direction after the backend/data and AI behaviors are stable enough to design against the real system.

Why UI comes last:

1. it should reflect actual backend ownership and AI workflow behavior
2. it should not be built on stale or mock-only assumptions
3. it should not increase merge conflict surface before the AI branch is reconciled

Recommended UI starting point:

1. redesign pages that now read from the real backend first:
   - jobsites
   - jobsite detail
   - team
   - reports read surfaces
2. handle remaining mutation workflows after the AI reconciliation clarifies final interaction needs

### Immediate Next Move

The immediate next move after this document update is:

1. commit the current backend/data-layer checkpoint
2. merge or PR it into `e2i-dev`
3. branch fresh from updated `e2i-dev` for AI reconciliation
4. defer Sprint 5 UI work until the AI reconciliation branch is stable

## Recommended Starting Scope

The safest first implementation slice is:

1. Add `auth_sessions` migration.
2. Add session-store and token-hashing helpers.
3. Update login.
4. Update refresh.
5. Update logout.
6. Leave frontend UI contracts unchanged.

This creates the largest security improvement with the smallest frontend disruption.
