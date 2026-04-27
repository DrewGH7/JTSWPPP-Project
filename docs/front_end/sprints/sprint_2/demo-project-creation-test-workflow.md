# Demo Test Workflow: Project Creation Propagation

Last updated: February 22, 2026
Purpose: Validate that project creation propagates across dashboard sibling pages in frontend demo mode.

## Preconditions

1. `.env.local` has `NEXT_PUBLIC_USE_MOCK_DATA="true"`.
2. App is running with `pnpm run dev`.
3. Start from a clean session (`localStorage.removeItem("jt-swppp.client-session.v1")`).

## Test Accounts

1. Super Admin: `superadmin@jtswppp.com / Password123!`
2. Admin: `admin@jtswppp.com / Password123!`

## Workflow

1. Login as `admin@jtswppp.com`.
2. Open `My Sites` (`/dashboard/sites`) and click `Add New Site`.
3. Submit `Create New Project` with unique site name, valid address, and contact values.
4. Confirm redirect lands on `/dashboard/sites/<newSiteId>`.
5. On the site-details page, confirm:
   - Site name/location match submitted data.
   - Compliance score and camera count render without errors.
   - Placeholder empty states appear for reports/photos/timeline for new site.
6. Go back to `My Sites` and confirm the new site card is visible.
7. Open `Live Sites` (`/dashboard`) and confirm the new site card is visible.
8. Hard refresh the browser and confirm the new site is no longer visible (expected in-memory mock reset behavior).

## Expected Result

Project creation should create a new site record through the API seam and propagate to:

1. `My Sites` list
2. `Live Sites` list
3. Dynamic site-details page (`/dashboard/sites/[id]`)

## Negative Check

1. Login as `inspector@jtswppp.com`.
2. Confirm route guard redirects away from `/dashboard/new-project`.
3. Confirm no unauthorized access to site creation flow.

## Notes

1. In demo mode, create and assignment propagation are frontend/mock only.
2. Created sites are not durable and are expected to disappear on hard refresh/restart.
3. Local session may still contain assigned site IDs for the created site after refresh, but site rows reset with mock data.
