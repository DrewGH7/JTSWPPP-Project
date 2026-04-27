# E2E Test Scaffold

This folder is reserved for browser-level Playwright tests.

Current status:

1. Playwright is installed as a dev dependency only.
2. Browser binaries are not installed automatically.
3. The E2E runner now starts the local Next.js app automatically for browser tests without changing `pnpm test`, `pnpm run build`, or Railway deployment behavior.
4. Current implemented browser coverage includes:
   - role-based navigation and route gating
   - session persistence after reload on a protected route
   - contractor -> super admin activation -> inspector visibility happy path

Local setup:

1. install the Playwright browser with `pnpm run test:e2e:install`
2. optionally copy `.env.e2e.example` to `.env.e2e.local` and set local-only credential overrides there
3. optionally start the app yourself with `pnpm dev`, or let Playwright start it automatically
4. optionally set `PLAYWRIGHT_BASE_URL` if the app is not running at `http://127.0.0.1:3000`
5. shell env vars such as `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `INSPECTOR_EMAIL`, `INSPECTOR_PASSWORD`, `GENERAL_CONTRACTOR_EMAIL`, or `GENERAL_CONTRACTOR_PASSWORD` still override file values if you need a one-off run
6. run `pnpm run test:e2e`

Conventions:

1. keep browser-driven tests in `tests/e2e/specs`
2. keep helpers and fixtures under `tests/e2e`
3. do not store auth state, traces, videos, or HTML reports in git-tracked paths
4. cross-role workflow tests should use unique site names so repeated runs do not collide with earlier created records
5. current happy-path E2E creates real test jobsites and does not auto-delete them yet
6. current cross-role happy-path coverage uses minimal authenticated API setup for brittle prerequisites such as company alignment, inspector assignment, and camera attachment, while the visible user-story actions still run through the browser
