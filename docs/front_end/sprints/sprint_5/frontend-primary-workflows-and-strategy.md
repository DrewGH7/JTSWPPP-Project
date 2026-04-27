# Sprint 5 Frontend Primary Workflows and Strategy

Last updated: March 23, 2026
Branch context: `feature/sprint-5-mvp-gap-closure`
Scope: current workflow ownership in the UI, direct MVP alignment, and the recommended execution order for the next sprint slice

## Purpose

This document is the frontend workflow handoff for Sprint 5. It combines:

1. the current Sprint 5 status docs
2. the Sprint 5 UI restructure plan
3. the current implementation in `New Project`, `Pending`, `Jobsites`, `Inspect`, and `Management`
4. the directly extracted MVP specification text

Use this document when deciding what the UI should do next for project creation, approval, inspection initiation, account management, and role-specific task visibility.

Cross-cutting reference set:

1. `docs/role-based-operational-model.md`
2. `docs/role-based-user-story-test-schema.md`

## Direct MVP Findings

The attached MVP specification directly confirms these points:

1. `New Project Form` is explicitly `Contractors Only`.
2. Manager-created pending or active jobsites belong under `Management > Jobsites`, not the contractor intake form.
3. There are two inspection surfaces in the MVP:
   - `Inspector Portal` in the nav bar for selecting an assigned jobsite and initiating a weekly inspection
   - `Individual jobsite inspection Portal` as the AI verification workspace reached after report creation
4. `Management > Users` is described as a searchable user table with:
   - deactivate/reactivate
   - assign/unassign to jobsite
   - trigger to email a new user the link to the new user form
5. The MVP also expects:
   - a new user form accessible from the login page
   - a change-password form accessible from the login page
6. The individual jobsite page requires more metadata than the current branch stores explicitly, including:
   - owner
   - contractor
   - other site contact
   - UPDES permit number
   - UPDES permit expiration date
   - local jurisdiction
7. `Management > Cameras` expects `Fixed IP` as part of the camera registry.
8. The camera experience is PTZ-oriented for all authorized users on a jobsite.

## Working Product Assumptions

These assumptions reflect the current branch plus the direct MVP text:

1. `super_admin` is the only platform-wide role.
2. `admin` is currently treated as a single-company role.
3. `general_contractor` initiates jobsites from `New Project`.
4. Contractor-created jobsites enter the `pending` lifecycle.
5. Manager-created jobsites should be handled from `Management > Jobsites`.
6. `Pending` is the admin approval and activation workspace.
7. `Inspect` should be treated as the current implementation of the MVP `Inspector Portal`.
8. The individual jobsite page is the project command center and the launch point into the jobsite-specific AI verification workflow.

## Current Operational Model

The current branch operates under this role and tenancy model:

1. `super_admin` is platform-wide.
2. `admin` is company-scoped and is intended to manage one company, not the full platform.
3. `inspector` is company-bound and jobsite-assigned.
4. `general_contractor` is company-bound and jobsite-assigned, and can also create new contractor-intake jobsites.

Current relationship paradigm:

1. `company -> users` is one-to-many.
2. `user -> company` is zero-or-one to one.
3. `company -> jobsites` is one-to-many.
4. `jobsite -> company` is many-to-one.
5. `users <-> jobsites` is effectively many-to-many in behavior, currently implemented through `Users.sites_assigned`.

Important limitation:

1. the current model does not support one user belonging to multiple companies
2. if stakeholders want multi-company admins later, that requires schema and UI redesign rather than a small permission change

## Company Creation Entry Point

Current company creation exists in backend routes, but not as a dedicated Management UI flow:

1. `POST /api/companies` is the super-admin company-creation route
2. public contractor signup also creates a company automatically as part of onboarding
3. `Management > Users` can assign an existing company to a user, but it does not currently include a `Create Company` action

Frontend implication:

1. a super admin can assign users to existing companies from the current UI
2. a super admin cannot create a new company from the current Management screen without adding a UI flow for the existing backend route

## Accepted Temporary MVP Deviations

The following differences are intentional for the current branch and should stay visible in sprint planning notes:

1. `New Project` remains accessible more broadly in code for now, even though the direct MVP wording says `Contractors Only`.
2. `Management > Users` currently behaves as direct account creation with a temporary password and invite helper text, even though the MVP describes a user-management table plus a trigger to email the new-user-form link.
3. These are temporary workflow deviations, not a statement that the MVP wording changed.
4. Future sprint planning should treat both items as product decisions still requiring stakeholder confirmation.

## Role and Page Ownership Snapshot

Current route ownership in the branch:

1. `Dashboard`
   - all authenticated users
   - summary cards and workflow visibility
2. `Jobsites`
   - all authenticated users
   - assigned jobsite browsing and entry into individual jobsite workspaces
3. `Management`
   - `admin`, `super_admin`
   - users, cameras, and jobsite oversight
4. `Pending`
   - `admin`, `super_admin`
   - pending jobsite finalization and contractor-change review
5. `Inspect`
   - `inspector`, `admin`, `super_admin`
   - inspection queue, report initiation, review, finalization, and publication
6. `New Project`
   - currently exposed more broadly in code, but should be treated as contractor intake for MVP alignment

Important current distinction:

1. Inspectors do not use the `Pending` page.
2. Inspectors currently see pending inspection work through `Dashboard` and `Inspect`.
3. This matches the MVP separation between `Pending Jobsites` for admins and `Inspector Portal` for non-contractors.

## Primary Workflow 1: New Jobsite Project Creation

Goal:

1. let contractors initialize a new jobsite
2. collect only the baseline fields needed to create a pending project

Current frontend flow:

1. the route is `/dashboard/new-project`
2. the current form captures:
   - project name
   - optional site contact name
   - optional site contact phone
   - optional site contact email
   - optional staged PDF names
3. successful creation redirects to the new individual jobsite page

Current implementation note:

1. this page remains more broadly accessible in the current branch by explicit decision, even though the MVP text says `Contractors Only`
2. the difference is being carried as a documented gap rather than being forced closed immediately

Current frontend strengths:

1. the page works as a lightweight contractor intake form
2. the form already communicates that uploads are staged, not durably stored

Current frontend gaps:

1. the route is still broader than the direct MVP wording, which says `Contractors Only`
2. the intake form still captures a minimal subset of the metadata implied by downstream screens
3. required field rules for project creation versus admin finalization are still not clearly documented in one place

Frontend recommendation:

1. preserve `New Project` as the contractor intake-only page
2. keep richer completion fields in `Pending`
3. move manager-created pending or active jobsite creation toward `Management > Jobsites`
4. document the minimum required intake schema and the activation-required schema separately

## Primary Workflow 2: Pending Approval and Jobsite Activation

Goal:

1. let admins review a newly created jobsite
2. complete missing setup
3. attach people and cameras
4. activate the site into normal monitoring and inspection flow

Current frontend flow:

1. `Pending` lists jobsites in `pending` or `needsReview`
2. selecting a queued jobsite opens the activation workspace
3. admins can:
   - edit metadata
   - review staged PDF names
   - assign users
   - attach same-company cameras
   - save draft details
   - approve and activate
4. readiness cards enforce:
   - location
   - project manager or site contact
   - at least one assigned user
   - at least one attached camera

Current frontend strengths:

1. the page behaves like a real finalization workspace rather than a queue only
2. activation requirements are visible before submission
3. the page supports both initial activation and review of contractor-requested updates

Current frontend gaps:

1. staged document names are visible, but there is still no durable document workflow
2. the activation checklist is useful but still not a canonical product requirements list
3. there is no explicit checklist item for inspection assignment readiness versus just generic user assignment
4. the current branch does not yet expose the Management-triggered create-pending-jobsite flow the MVP calls out

Frontend recommendation:

1. treat `Pending` as the primary activation workspace
2. add the Management-triggered create-pending-jobsite flow the MVP describes, but avoid duplicating full activation UI there
3. make inspector assignment readiness explicit if the product expects activation to guarantee inspection ownership

## Primary Workflow 3: Inspector Assignment and Inspection Report Initiation

Goal:

1. ensure inspectors can see the jobsites and report requests they need to act on
2. ensure admins can initiate and route reports to assigned inspectors

Current frontend flow:

1. users see active jobsites through `Jobsites`
2. inspectors, admins, and super admins see the `Inspect` page
3. `Inspect` currently surfaces:
   - active assigned jobsites
   - jobsites with no initiated report yet
   - pending-review reports
   - reviewed reports awaiting finalization
   - finalized reports
4. admins can initiate a report and choose an already assigned inspector
5. inspectors can only review reports assigned to them
6. finalized reports can be published to the public portal by managers

Current frontend strengths:

1. report initiation, review, and finalization are visible in one place
2. the page reflects the single-reviewer rule
3. managers are prompted to assign an inspector before starting a review workflow

Current frontend gaps:

1. there is still no separate structured AI inspection form persisted in the backend
2. the report workflow still depends on a manual PDF path placeholder when storage is not ready
3. pending inspection logic is provisional and based on missing initiated reports rather than a canonical due-date model
4. the current branch still needs a clearer handoff from the individual jobsite `Create Report` action into the jobsite-specific AI verification workspace described by the MVP

Frontend recommendation:

1. treat `Inspect` as the current implementation of the MVP `Inspector Portal`
2. keep the jobsite page as the `Create Report` launch point and treat it as the handoff into the jobsite-specific AI verification workspace
3. do not finalize the AI report form UX until the backend data model for inspection findings is decided

## Primary Workflow 4: Camera Allocation to Jobsites

Goal:

1. ensure active jobsites have the camera coverage needed for monitoring and inspection support

Current frontend flow:

1. cameras can be created and edited in `Management > Cameras`
2. pending activation can attach same-company cameras to a jobsite
3. individual jobsite pages can display multi-camera focus and grid views after assignment

Current frontend strengths:

1. camera inventory, reassignment, and delete controls exist
2. the pending workspace folds camera attachment into activation

Current frontend gaps:

1. PTZ is still placeholder-only
2. fixed-IP and provisioning metadata are not exposed in the current UI even though the MVP calls out `Fixed IP`
3. camera assignment still depends on the current company-scoping assumptions

Frontend recommendation:

1. keep camera inventory in `Management`
2. keep activation-time camera attachment in `Pending`
3. defer deeper camera controls until the provider contract is stable

## Primary Workflow 5: User Lifecycle and RBAC Management

Goal:

1. let managers create or onboard the users they are allowed to manage
2. assign those users to jobsites
3. maintain account status and access correctly

Current frontend strengths:

1. the Management page already supports:
   - direct user creation
   - user-to-jobsite assignment
   - user unassignment
   - account-status updates

Current implementation note:

1. `Management > Users` is intentionally still operating as direct account creation with temporary-password onboarding in this branch
2. that behavior is useful for internal testing, but it is a known gap against the MVP invite-to-new-user-form wording
2. role-based creation options are constrained in the UI

Current regression and gaps:

1. super-admin user creation is currently broken in the Management UI because the form does not collect `company_id`, while the backend now requires company scope for company-bound users
2. user deletion exists at the API layer but is not exposed in the Management users tab UI
3. the current branch supports only one `company_id` per user, so there is no multi-company admin workflow
4. the current direct-create flow diverges from the MVP, which expects an emailed link to the new user form from Management
5. the page still needs a clear company-selection experience for super-admin user creation if single-company admins remain the product model
6. assigning an admin to a jobsite is not enough to remove the current admin warning, because the current backend still requires `company_id` for admin jobsite list access

Company assignment data source note:

1. the company dropdown in `Management > Users` is populated from `GET /api/companies`
2. for `super_admin`, that route returns all rows from the real `companies` table ordered by name
3. if the dropdown shows only a small set of companies, that reflects the current contents of the database rather than a frontend-only hardcoded list

Frontend recommendation:

1. fix the Management users tab before extending more admin workflows
2. decide whether to keep direct user creation or move closer to the MVP invite-to-signup model
3. if direct creation remains, add explicit company selection for super-admin account creation
4. add explicit company reassignment controls for super admins when managing admin accounts
5. keep jobsite assignment as a separate operational control layered on top of company assignment
6. add a guarded delete action with confirmation only if account deletion is truly part of the intended Management workflow

## Current Frontend-to-MVP Risk Areas

The biggest frontend risks for the next sprint are:

1. required jobsite metadata is still not fully defined by lifecycle stage
2. inspection workflow ownership is split across `Jobsites`, individual jobsite, and `Inspect`, but the exact product contract still needs one canonical description
3. the user-management UI and the newer backend company-scope rules are currently out of sync
4. the current branch still diverges from the MVP on login-adjacent account creation and password-change entry points
5. admin and super-admin project creation needs to be routed through the correct surface if we want tight MVP alignment

## Invite-To-Signup Decision Note

If stakeholders want to follow the MVP wording more literally for user onboarding, the main frontend options are:

1. Keep the current direct-create flow.
2. Shift Management toward an invite-to-signup workflow.

Pros of keeping direct-create:

1. fastest internal admin workflow
2. fewer screens and fewer moving parts
3. easier to support temporary-password onboarding today

Cons of keeping direct-create:

1. diverges from the MVP wording
2. keeps user creation logic heavier inside Management
3. requires super-admin company selection and password handling directly in the admin UI

Pros of invite-to-signup:

1. aligns more closely with the MVP description
2. reduces password handling inside Management
3. creates a clearer separation between invitation and account completion

Cons of invite-to-signup:

1. requires a new invite lifecycle and likely email delivery support
2. adds more state transitions to onboarding
3. needs clearer rules for company, role, and jobsite preassignment before the user completes signup

Frontend changes needed if invite-to-signup is chosen:

1. a dedicated invite state in the Management users workflow
2. signup form support for invite token or prefilled role/company context
3. UI for resend invite, revoke invite, and pending invite status
4. a clear rule for whether jobsite assignments happen before or after invite completion

## Recommended Execution Order

1. Fix the Management users tab so super admins can create and delete the accounts they are meant to manage.
2. Decide whether direct user creation remains a product-approved behavior or whether Management should pivot toward invite-to-signup.
3. Move manager-created project creation toward `Management > Jobsites` if we want direct MVP alignment.
4. Lock the required field set for:
   - contractor intake
   - admin activation
   - inspection/report creation
5. Keep the `Pending` page focused on activation and contractor-change review only.
6. After the workflow contract is locked, refine the individual jobsite `Create Report` launch and the AI report UX.
7. Finish persistent PDF and QR behaviors after the backend storage/publication contract is defined.

## Immediate Next Sprint TODOs

1. Add super-admin company selection to the Management user-create flow.
2. Decide whether Management user creation should remain direct-create or become invite-based.
3. Add super-admin company reassignment controls for admin accounts in the Management users tab.
4. Add Management user delete UI if deletion is an intended admin action.
5. Publish a canonical required-fields checklist for:
   - intake
   - activation
   - inspection creation
6. Reconcile manager-created project creation with the MVP’s `Management > Jobsites` requirement.
7. Re-run the UI review against the MVP after the user-management regression is fixed.
