# Frontend Super Admin + Assignment RBAC Progress

Last updated: February 22, 2026
Branch: `feat/superadmin-assignments-role-gating`
Scope: Frontend only (no backend/db changes)

## Phase Status

1. Phase 1 (contracts + permissions + session groundwork): Complete
2. Phase 2 (UI + route/page/sidebar gating + assignment/admin workspaces): Complete
3. Portal admin-route integration addendum: Complete (frontend slice)

## What Is Implemented

## 1) Role and permission model updates

1. Added `super_admin` role to frontend types and session defaults.
2. Added super-admin-only permissions:
   - `manage_admin_users`
   - `create_admin_users`
   - `deactivate_admin_users`
   - `assign_admin_permissions`
3. Preserved existing admin/inspector/gc permissions and updated permission matrix for role-aware gating.

Primary files:
1. `types/index.ts`
2. `lib/auth/permissions.ts`
3. `lib/auth/session.ts`

## 2) Access helper layer for consistent gating

Added centralized helper functions for:
1. Site access checks (`canAccessSite`)
2. Assignment-based filtering (`filterSitesForUser`, `filterCamerasForUser`, `filterReportsForUser`)
3. Management scope logic (`getAssignableUserRoles`, `canManageTargetRole`)
4. Route permission checks (`canAccessDashboardPath`)

Primary file:
1. `lib/auth/access.ts`

## 3) Mock data + API seam updates for backend-ready integration

1. Added super admin demo account:
   - `superadmin@jtswppp.com / Password123!`
2. Added canonical user-job-site assignment contract/dataset:
   - `UserJobSiteAssignment`
   - `mockUserJobSiteAssignments`
3. Added API client modules for:
   - users (`apiClient.users`)
   - assignments (`apiClient.assignments`)
   - all reports (`apiClient.reports.getAll`)
4. Kept page code consuming `apiClient` to reduce future backend swap risk.

Primary files:
1. `lib/mock-data.ts`
2. `lib/api/client.ts`
3. `components/auth/login-form.tsx`
4. `components/auth/auth-provider.tsx`

## 4) Route and navigation gating enforcement

1. Added layout-level route guard in `DashboardShell`:
   - redirects unauthenticated users to `/login`
   - redirects unauthorized routes to role default route
2. Sidebar now renders links based on permission checks.

Primary files:
1. `components/dashboard/dashboard-shell.tsx`
2. `components/dashboard/sidebar.tsx`

## 5) Page-level scoped data behavior

Updated dashboard pages to fetch from API seam and filter by assignments/role:
1. `app/dashboard/page.tsx`
2. `app/dashboard/sites/page.tsx`
3. `app/dashboard/reports/page.tsx`
4. `app/dashboard/cameras/page.tsx`
5. `app/dashboard/sites/[id]/page.tsx`

Role behavior now enforced in UI:
1. Super Admin: full site visibility
2. Admin: assigned sites only (frontend scope aligned in Section 9)
3. Inspector: assigned sites, cameras, reports, report-create action
4. General Contractor: assigned sites, reports/download, camera viewing allowed, no camera management

## 6) New management UIs

1. Assignment workspace:
   - user-to-site assignment UI
   - camera-to-site assignment UI
2. Super admin workspace:
   - create admin account (frontend local mode)
   - activate/deactivate admin account (frontend local mode)

Primary files:
1. `app/dashboard/assignments/page.tsx`
2. `app/dashboard/super-admin/admin-users/page.tsx`

## 7) Portal admin-route integration addendum (this session)

1. Added portal pages:
   - `app/dashboard/manage-team/page.tsx`
   - `app/dashboard/security-logs/page.tsx`
2. Added sidebar items for both routes.
3. Enforced RBAC visibility and route access for both pages (later refined in Section 9):
   - `Manage Team` now uses `manage_job_site_team`
   - `Security Logs` now uses `view_security_logs`
4. Restored marketing navbar `Client Login` CTA (desktop + mobile action areas).

Related files:
1. `components/dashboard/sidebar.tsx`
2. `lib/auth/access.ts`
3. `components/marketing/navbar.tsx`

## 8) Staged site-create + role-label normalization (frontend-only)

1. Added canonical create-site payload contract:
   - `CreateSiteInput`
2. Added site creation API seam for frontend/mock mode:
   - `apiClient.sites.create(...)`
3. Added mutable mock site creation for local testing:
   - `mockApi.createSite(...)`
4. Added backend handoff comments where persistence should replace local mutation.
5. Wired `New Project` submit to create site through `apiClient.sites.create(...)` and redirect to dynamic site detail route.
6. Added temporary local assignment propagation helper in auth session (`grantSiteAccess`) so creator sees new site immediately in scoped pages.
7. Added default thumbnail behavior for newly created mock sites and live-site card fallback so new cards always render an image.
8. Normalized `Manage Team` role data to canonical RBAC roles:
   - `manager` normalized to `admin` (displayed as `Admin`)
   - `viewer` normalized to `general_contractor` (displayed as `General Contractor`)

Related files:
1. `types/index.ts`
2. `lib/api/client.ts`
3. `lib/mock-data.ts`
4. `app/dashboard/new-project/page.tsx`
5. `components/auth/auth-provider.tsx`
6. `app/dashboard/page.tsx`
7. `app/dashboard/sites/page.tsx`
8. `app/dashboard/sites/[id]/page.tsx`
9. `app/dashboard/manage-team/page.tsx`

## 9) Spec-alignment RBAC hardening pass (frontend-only)

1. Tightened assignment scope:
   - only `super_admin` has unrestricted all-site access
   - `admin` now uses assigned-site scoping in frontend session and data filters
2. Added role permissions for clearer route separation:
   - `manage_job_site_team`
   - `view_security_logs`
   - `manage_own_account`
3. Updated route gating map:
   - `manage-team` now uses `manage_job_site_team`
   - `security-logs` now uses `view_security_logs`
   - explicit `settings` route rule added
   - `alerts` and `compliance` route requirements updated for broader role visibility
4. Updated sidebar/header permission checks to match new permission keys.
5. Scoped `Assignments` page data (sites/cameras/assignment rows) by accessible site IDs to prevent cross-site assignment visibility for non-super-admin roles.
6. Scoped `Alerts` and `Compliance` pages by assigned sites to reduce cross-site data exposure in frontend mode.
7. Added baseline admin site assignments in mock data so admin role remains testable under assignment scoping.

Related files:
1. `lib/auth/permissions.ts`
2. `lib/auth/access.ts`
3. `components/auth/auth-provider.tsx`
4. `components/dashboard/sidebar.tsx`
5. `components/dashboard/header.tsx`
6. `app/dashboard/assignments/page.tsx`
7. `app/dashboard/alerts/page.tsx`
8. `app/dashboard/compliance/page.tsx`
9. `lib/mock-data.ts`

## Client Clarifications Needed (Next Sprint Review)

1. `Manage Team` row action menu behavior
Current state: row action button (`MoreHorizontal`) is present but does not have finalized behavior.
Clarification needed: which actions should be available (for example `Edit member`, `Change role`, `Assign/Unassign sites`, `Deactivate/Delete`, `Resend invite`) and which actor roles can execute each action.
Why this blocks further work: action wiring, confirmation flows, and permission gating depend on this decision.

2. Team creation and team model in `Manage Team`
Current state: no explicit team creation workflow has been implemented yet.
Clarification needed: should organizations support multiple teams, what naming convention is expected (for example region/state/office/team number), and whether users can belong to one team or many teams.
Why this blocks further work: data contracts, filters, table columns, and assignment UX all depend on the chosen team model.

3. `Assignments` page scope and control parity
Current state: page copy references mapping users and cameras to job sites, while observed usage may present only user-to-job-site assignment controls.
Clarification needed: should camera-to-job-site assignment remain in `Assignments`, move to a dedicated camera management flow, or be role-limited by design.
Why this blocks further work: final IA, control visibility rules, and user guidance text depend on this decision.

4. `Reports` vs `Compliance` page boundaries
Current state: potential overlap exists between report-oriented workflows and compliance monitoring workflows.
Clarification needed: define the authoritative distinction (for example, `Compliance` for live status/events/remediation and `Reports` for generated/exportable documents/history) and decide whether any modules should merge or cross-link.
Why this blocks further work: navigation clarity, page ownership, and duplicate UI reduction depend on this product decision.

## Backend Handoff Points

Backend logic should replace frontend local/mock behavior at these seams:

## 1) Auth/session authority

Frontend currently:
1. Uses mock login/session path in `AuthProvider`
2. Stores client session in localStorage for UX

Backend should provide:
1. Authenticated session/token endpoint
2. Canonical assigned site IDs in session payload
3. Server-side role authorization for protected actions

## 2) Assignment persistence

Frontend currently:
1. Performs local optimistic updates in assignment UI only
2. Does not persist assignment mutations across refresh

Backend should provide:
1. `User_JobSite` junction CRUD
2. camera-job-site assignment CRUD
3. actor metadata and audit details (`assignedBy`, timestamps)

## 3) Admin user management persistence

Frontend currently:
1. Creates/toggles admin users in local UI state only

Backend should provide:
1. admin create/update/deactivate endpoints
2. server-side enforcement for super-admin-only actions

## 4) Reports and site-scoped reads

Frontend currently:
1. Filters data client-side based on session role + assignment IDs

Backend should provide:
1. role and assignment-filtered data responses by default
2. authorization checks for every site/report/camera read

## 5) Site create propagation and thumbnails

Frontend currently:
1. Creates sites through `apiClient.sites.create(...)` in frontend mode.
2. Persists created sites only in mutable in-memory mock state (`mockSites.push(...)`).
3. Adds created site ID to local client session assignments using `grantSiteAccess(...)`.
4. Uses temporary default thumbnail values for newly created sites and live-card fallback.

Backend should provide:
1. Durable `POST /api/sites` persistence and canonical site response payload.
2. Server-side assignment creation policy for creator visibility (if required by product rules).
3. Canonical thumbnail/media fields in site payload (or explicit null + fallback strategy).
4. Refresh-safe propagation without client-side assignment patching.

## Suggested Endpoint Surface (Reference)

1. `GET /api/admin/users`
2. `POST /api/admin/users`
3. `PATCH /api/admin/users/:id`
4. `GET /api/assignments/user-job-sites`
5. `POST /api/assignments/user-job-sites`
6. `DELETE /api/assignments/user-job-sites/:assignmentId`
7. `GET /api/assignments/camera-job-sites`
8. `POST /api/assignments/camera-job-sites`
9. `DELETE /api/assignments/camera-job-sites/:assignmentId`

## Manual Browser Test Flow

1. Start app:
```bash
pnpm run dev
```

2. Login tests:
1. Super Admin: `superadmin@jtswppp.com / Password123!`
2. Admin: `admin@jtswppp.com / Password123!`
3. Inspector: `inspector@jtswppp.com / Password123!`
4. General Contractor: `gc@jtswppp.com / Password123!`

3. Verify role-aware nav:
1. Super Admin sees `Assignments` and `Admin Users`.
2. Admin sees `Assignments` but not `Admin Users`.
3. Inspector does not see assignment/admin links.
4. GC does not see assignment/admin links.

3.1 Verify portal admin-route nav:
1. Super Admin sees `Manage Team` and `Security Logs`.
2. Admin sees `Manage Team` and `Security Logs`.
3. Inspector does not see `Manage Team` or `Security Logs`.
4. General Contractor sees `Manage Team` and does not see `Security Logs`.

4. Verify route gating by direct URL:
1. Try `/dashboard/super-admin/admin-users` as non-super-admin -> redirected.
2. Try `/dashboard/assignments` as inspector/gc -> redirected.
3. Try `/dashboard/manage-team` as inspector -> redirected.
4. Try `/dashboard/security-logs` as inspector/gc -> redirected.

5. Verify assignment-scoped data:
1. Inspector/GC should only see assigned job sites.
2. Site details URL (`/dashboard/sites/:id`) should show restricted state for unassigned sites.

6. Verify super admin admin-user UI:
1. Create admin user in form.
2. Toggle active/inactive status.
3. Confirm behavior is local UI state only (frontend mode).

7. Verify logout/session:
1. Dashboard profile menu -> `Log Out`
2. Confirm redirect to `/login`
3. Confirm `localStorage["jt-swppp.client-session.v1"]` is removed

## Role QA Matrix (Browser Checklist)

1. Super Admin (`superadmin@jtswppp.com`)
Expected:
`Live Sites`, `My Sites`, `Cameras`, `Reports`, `Alerts`, `Compliance`, `Manage Team`, `Security Logs`, `New Project`, `Assignments`, `Admin Users` are visible.
`/dashboard/super-admin/admin-users` is accessible.
`Assignments` allows user and camera assignment.
`Alerts` shows `Assign to Team` action.

2. Admin (`admin@jtswppp.com`)
Expected:
`Live Sites`, `My Sites`, `Cameras`, `Reports`, `Alerts`, `Compliance`, `Manage Team`, `Security Logs`, `New Project`, `Assignments` are visible.
`Admin Users` is not visible.
Direct URL `/dashboard/super-admin/admin-users` redirects.
`Alerts` shows `Assign to Team` action.

3. Inspector (`inspector@jtswppp.com`)
Expected:
`My Sites`, `Cameras`, `Reports`, `Alerts`, `Compliance` are visible.
`Manage Team`, `Security Logs`, `Assignments`, `New Project`, `Admin Users` are not visible.
Direct URL to restricted pages redirects.
`Alerts` does not show `Assign to Team` action.

4. General Contractor (`gc@jtswppp.com`)
Expected:
`My Sites`, `Cameras`, `Reports`, `Alerts`, `Compliance`, `Manage Team` are visible.
`Security Logs`, `Assignments`, `New Project`, `Admin Users` are not visible.
Direct URL to restricted pages redirects.
`Alerts` shows `Assign to Team` action.

## Sprint Review Checklist (Copy/Paste)

- [ ] Super Admin login succeeds (`superadmin@jtswppp.com / Password123!`).
- [ ] Super Admin can access `/dashboard/super-admin/admin-users`.
- [ ] Super Admin sees `Manage Team`, `Security Logs`, `Assignments`, and `New Project`.
- [ ] Super Admin can assign both users and cameras on `/dashboard/assignments`.
- [ ] Super Admin sees `Assign to Team` on active alerts.
- [ ] Admin login succeeds (`admin@jtswppp.com / Password123!`).
- [ ] Admin is redirected away from `/dashboard/super-admin/admin-users`.
- [ ] Admin sees `Manage Team`, `Security Logs`, `Assignments`, and `New Project`.
- [ ] Admin sees only assigned sites data (not all sites).
- [ ] Admin sees `Assign to Team` on active alerts.
- [ ] Inspector login succeeds (`inspector@jtswppp.com / Password123!`).
- [ ] Inspector is redirected from `/dashboard/assignments`, `/dashboard/manage-team`, `/dashboard/security-logs`, and `/dashboard/new-project`.
- [ ] Inspector can view assigned-site `Cameras`, `Reports`, `Alerts`, and `Compliance`.
- [ ] Inspector does not see `Assign to Team` on active alerts.
- [ ] General Contractor login succeeds (`gc@jtswppp.com / Password123!`).
- [ ] General Contractor is redirected from `/dashboard/assignments`, `/dashboard/security-logs`, `/dashboard/new-project`, and `/dashboard/super-admin/admin-users`.
- [ ] General Contractor can view assigned-site `Cameras`, `Reports`, `Alerts`, and `Compliance`.
- [ ] General Contractor sees `Manage Team`.
- [ ] General Contractor sees `Assign to Team` on active alerts.
- [ ] Logout clears `localStorage["jt-swppp.client-session.v1"]` and returns user to `/login`.

## Known Limitations (Expected in Frontend-Only Slice)

1. Assignment/admin mutations are not persisted to backend yet.
2. Authorization is still UX-side only; backend enforcement is pending.
3. Some non-phase pages still carry pre-existing lint warnings unrelated to this feature.
