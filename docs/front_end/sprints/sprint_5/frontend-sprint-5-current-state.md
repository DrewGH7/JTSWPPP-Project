# Sprint 5 Current State

Last updated: March 19, 2026
Branch: `feature/sprint-5-ui-refactor-clean`
Worktree: `JT-SWPPP-sprint5-ui`
Scope: current implementation state, changes landed in this session, verified behavior, and remaining product or design gaps

## Purpose

This document is the fastest current-state handoff for future AI agents and contributors working on Sprint 5.

## March 22 Update Pointer

For the latest implementation-status readout created during the MVP gap-closure pass, use:

1. `docs/front_end/sprints/sprint_5/frontend-sprint-5-delivery-status.md`
2. `docs/back_end/sprints/sprint_5/backend-sprint-5-delivery-status.md`

Use this alongside:

1. `README.md`
2. `BACKEND_INTEGRATION.md`
3. `frontend-sprint-5-ui-restructure-plan.md`

## Current Implemented State

### Navigation and Route Structure

The authenticated app is now aligned to the Sprint 5 navigation model:

1. `Dashboard`
2. `Jobsites`
3. `Management`
4. `Pending`
5. `Inspect`
6. `New Project`

### Roles

Canonical roles in use:

1. `super_admin`
2. `admin`
3. `inspector`
4. `general_contractor`

### Auth and Session

Implemented:

1. Backend-first auth using cookie-based access and refresh tokens
2. Dashboard and API route protection in `proxy.ts`
3. Client refresh retry and stale-session teardown on refresh failure
4. Public signup constrained to `general_contractor`
5. Account lifecycle state for users: `pending | active | disabled`

### Company and User Onboarding

Implemented:

1. Public contractor signup creates:
   - a `general_contractor` user
   - a pending company record
2. Account and company details now hydrate into Settings
3. Admin and super admin can manage user account status from Management

Current policy:

1. `pending` users remain usable in the MVP branch
2. `disabled` users are blocked from login

### Jobsites

Implemented:

1. Contractors, admins, and super admins can create jobsites
2. Contractor-created jobsites:
   - are auto-assigned to the creating contractor
   - default to `pending`
   - default to `compliance_score = 0`
   - display `Compliance Pending`
3. Admin and super admin can approve pending jobsites into `active`
4. Jobsites page is now a filterable list view instead of card tiles
5. Jobsite detail shows assigned users and role badges

### Inspection and Reports

Implemented:

1. Active assigned jobsites can appear in the Inspect workflow
2. Admin and super admin can initiate reports
3. Inspectors can review assigned reports
4. One inspector review locks the report against double review
5. Finalized reports can be published to the public portal
6. Inspect KPIs track:
   - assigned active jobsites
   - jobsites needing review
   - reviewed reports awaiting finalization
   - finalized reports

Current provisional rule:

1. A newly active assigned jobsite with no initiated report is treated as needing inspection

### Public Portal

Implemented:

1. Public report routes are unauthenticated
2. Public jobsite pages list finalized reports only
3. Public report detail routes expose finalized report information

Not fully finished:

1. QR image generation on demand
2. Final AI/PDF storage handoff

## Changes Landed During This Session

High-signal changes completed in this session:

1. Sprint 5 navigation and route refactor
2. RBAC hardening and auth/session stabilization
3. Jobsite lifecycle, approval, and pending-state support
4. Inspection review/finalization/publication workflow
5. Company onboarding and contractor signup wiring
6. Dashboard and Inspect KPI alignment for pending inspections
7. Management-page account-status controls
8. Jobsites list-view conversion and CTA polish
9. Root doc cleanup and current-state handoff docs

## Verified Behavior During This Session

Verified manually in local workflow testing:

1. Contractor signup succeeds and profile data hydrates into Settings
2. Contractor-created jobsite persists and appears as `pending`
3. Dashboard shows pending jobsites correctly for the contractor
4. Admin sees the pending jobsite in Dashboard, Pending, and Management
5. Admin approval moves the jobsite from `pending` to `active`
6. Contractor sees the jobsite transition from pending to active after approval
7. Approved jobsite now participates in Inspect-page KPI logic
8. Dashboard pending-inspection logic was aligned with Inspect-page logic

Local QA account used during this session:

1. Role: `general_contractor`
2. Email: `test@testCompany.com`
3. Password is intentionally not stored in versioned docs. Treat credentials as local-only test data and rotate or recreate as needed.

Operational follow-up note:

1. Reset the admin seed account password back to the default seed value `Password123!` before the next round of QA if it was changed during testing.

Last local automated verification in this session:

1. `pnpm test` passed with 20 files / 58 tests
2. `pnpm run lint` passed

## Remaining Gaps

The main open items are now clearly documented:

1. assignment source of truth is still `Users.sites_assigned`, not a canonical assignment table
2. no assignment audit metadata yet (`assigned_at`, `assigned_by`, history)
3. AI-to-PDF storage handoff is still incomplete
4. QR routing exists, but QR asset generation is still pending
5. inspection-due logic is still provisional until PM confirms exact cadence or rules
6. required jobsite metadata fields still need Sprint Review clarification
7. open Sprint Review question remains whether SWPPP or NOI documents should ever be public

## Future Goals

Likely next implementation priorities:

1. Replace `sites_assigned` with canonical assignment tables
2. Add explicit inspector assignment history and admin auditability
3. Finish AI-to-PDF generation and storage integration
4. Add on-demand QR generation for public jobsite report URLs
5. Expand the jobsite metadata model once required fields are confirmed
6. Refine the inspect workflow after cadence and due-date rules are finalized

## Sprint Review Questions

These should stay visible until answered:

1. Which jobsite metadata fields are required versus optional at each lifecycle stage?
2. What exact rules determine when a jobsite is due for inspection?
3. Should SWPPP/NOI documents ever appear on the public portal, or should it remain finalized inspection PDFs only?
4. Should `pending` user accounts eventually be blocked from login, or remain usable until manually disabled?
