# Frontend Dashboard Information Architecture Phase 1: Behavior Map and RBAC Matrix

Last updated: March 5, 2026  
Branch baseline: `test/dashboard-ia-phase1`  
Scope: Frontend IA consolidation and frontend-enforced RBAC

## 1) IA Summary (Canonical Hubs)

The dashboard now uses four primary hubs:

1. `Jobsites` -> `/dashboard/jobsites`
2. `Cameras` -> `/dashboard/cameras`
3. `Reports` -> `/dashboard/reports`
4. `Team` -> `/dashboard/team`

`/dashboard` now redirects to `/dashboard/jobsites`.

## 2) Page and Behavior Mapping

### A) Jobsites Hub

Route: `/dashboard/jobsites`

Behaviors:

1. `Jobsite Grid` tab:
   - Lists assigned jobsites (all sites for super admin).
   - Shows per-site cards and route to `/dashboard/jobsites/[id]`.
   - `Add New Site` button is shown only with `manage_job_sites`.
2. `Alert Feed` tab:
   - Shows assigned-site alerts only.
   - Shows active/acknowledged/resolved summary counts.
   - Links each alert to its site details page.

Related route:

1. `/dashboard/jobsites/[id]` for site details.

### B) Cameras Hub

Route: `/dashboard/cameras`

Behaviors:

1. Page-level access requires `manage_cameras`.
2. `Inventory` tab:
   - Create camera (frontend-local mutation for mock mode).
   - Search/filter by site.
   - Toggle online/offline and remove camera.
3. `Site Assignments` tab:
   - Assign camera to jobsite and remove assignments (frontend-local mutation for mock mode).
4. `Security Logs` tab:
   - Site-scoped log list and filter.

### C) Reports Hub

Route: `/dashboard/reports`

Behaviors:

1. Route-level access requires `view_reports`.
2. `Report Library` tab:
   - List/filter reports for assigned sites.
   - Upload and delete are gated by `manage_reports`.
   - Download is gated by `download_reports`.
3. `Compliance by Site` tab:
   - Site-level report coverage and latest report metadata.
   - `Generate Weekly` is gated by `create_weekly_inspection_report`.
   - `Download Latest` is gated by `download_reports`.

### D) Team Hub

Route: `/dashboard/team`

Behaviors:

1. Page-level access requires `manage_users`.
2. `Members` tab:
   - Member directory, search/filter, active/inactive UI state.
3. `Site Access` tab:
   - Assign user to jobsite and remove assignment (frontend-local mutation for mock mode).
4. `Admin Accounts` tab:
   - Visible only with `manage_admin_users`.
   - Local create/deactivate/reactivate admin account behavior in frontend mode.

## 3) Legacy Route Consolidation Map

Legacy routes now redirect into canonical hub destinations:

1. `/dashboard/alerts` -> `/dashboard/jobsites?tab=alerts`
2. `/dashboard/assignments` -> `/dashboard/team?tab=site-access`
3. `/dashboard/manage-team` -> `/dashboard/team`
4. `/dashboard/super-admin/admin-users` -> `/dashboard/team?tab=admins`
5. `/dashboard/security-logs` -> `/dashboard/cameras?tab=security-logs`
6. `/dashboard/compliance` -> `/dashboard/reports?tab=compliance-docs`

`Recent Alerts` card links were also updated to `/dashboard/jobsites?tab=alerts`.

## 4) Navigation and Header Behavior

### Sidebar (left navigation)

Permission-based visibility:

1. `Jobsites` -> `view_assigned_job_sites`
2. `Cameras` -> `manage_cameras`
3. `Reports` -> `view_reports`
4. `Team` -> `manage_users`

### Header profile dropdown

`Manage Team` item now follows `manage_users` and routes to `/dashboard/team`.  
This prevents General Contractor from seeing a team-management link under current IA rules.

## 5) Route Guard Enforcement

Dashboard layout uses centralized route guard logic:

1. Unauthenticated users are redirected to `/login`.
2. Unauthorized dashboard routes are redirected to role default route.
3. Route permission checks are evaluated via `canAccessDashboardPath(...)` mapping.

## 6) Current Frontend Permission Matrix (Enforced)

This section reflects the current `ROLE_PERMISSIONS` values and active route/nav checks.

### Super Admin

1. Visible hubs: Jobsites, Cameras, Reports, Team
2. Jobsites:
   - Can add site (`manage_job_sites`)
   - Can view alerts tab
3. Cameras:
   - Full camera hub access (`manage_cameras`)
4. Reports:
   - View/download/manage/upload/delete/generate weekly
5. Team:
   - Members + Site Access + Admin Accounts tabs
6. Legacy routes:
   - Can access all mapped legacy routes and land in canonical hubs

### Admin

1. Visible hubs: Jobsites, Cameras, Reports, Team
2. Jobsites:
   - Can add site (`manage_job_sites`)
   - Can view alerts tab
3. Cameras:
   - Full camera hub access (`manage_cameras`)
4. Reports:
   - View/download/manage/upload/delete/generate weekly
5. Team:
   - Members + Site Access
   - No Admin Accounts tab (`manage_admin_users` false)
6. Legacy routes:
   - `super-admin` route is denied by route guard

### Inspector

1. Visible hubs: Jobsites, Reports
2. Jobsites:
   - Can view jobsite grid and alerts tab
   - Cannot add site (`manage_job_sites` false)
3. Cameras:
   - No access (`manage_cameras` false)
4. Reports:
   - View/download/manage/upload/delete/generate weekly (per current matrix)
5. Team:
   - No access (`manage_users` false)
6. Legacy routes:
   - Alerts route allowed (redirects into Jobsites alerts tab)
   - Team/camera legacy routes denied by route guard

### General Contractor

1. Visible hubs: Jobsites, Reports
2. Jobsites:
   - Can view jobsite grid and alerts tab
   - Cannot add site (`manage_job_sites` false)
3. Cameras:
   - No access (`manage_cameras` false)
4. Reports:
   - View/download/manage/upload/delete
   - Cannot generate weekly (`create_weekly_inspection_report` false)
5. Team:
   - No access (`manage_users` false)
6. Legacy routes:
   - Alerts route allowed (redirects into Jobsites alerts tab)
   - Team/camera legacy routes denied by route guard

## 7) Notes and Follow-Ups

1. Current RBAC is frontend-enforced; backend endpoint-level authorization remains a future integration item.
2. `manage_job_site_team` still exists in the permission matrix but is not used as a route gate for the Team hub under this IA.
3. If PM requirements change, reevaluate whether `manage_reports` should remain enabled for inspector/general contractor.
