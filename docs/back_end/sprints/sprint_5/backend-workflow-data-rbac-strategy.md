# Sprint 5 Backend Workflow, Data Model, and RBAC Strategy

Last updated: March 23, 2026
Branch context: `feature/sprint-5-mvp-gap-closure`
Scope: current schema support for the primary Sprint 5 workflows, direct MVP alignment, structural gaps, and recommended backend priorities

## Purpose

This document answers one backend question directly:

1. is the database and route model already good enough to support the core Sprint 5 workflows without creating hidden workflow debt

Short answer:

1. it is good enough for the current MVP branch to operate the main workflows
2. it is not yet structurally complete for long-term auditability, richer inspection data capture, or fully normalized assignment behavior

Cross-cutting reference set:

1. `docs/role-based-operational-model.md`
2. `docs/role-based-user-story-test-schema.md`

## Direct MVP Findings

The attached MVP specification now confirms these backend-relevant points:

1. the product lifecycle is explicitly `Pending`, `Active`, and `Archived`
2. `New Project Form` is contractor-only
3. manager-created pending or active jobsites belong under `Management > Jobsites`
4. `Management > Users` is described as:
   - searchable user data
   - deactivate/reactivate
   - assign/unassign to jobsite
   - trigger to email a new user the link to the new user form
5. `Management > Cameras` expects fields including `Fixed IP`
6. the individual jobsite page requires richer persisted metadata than the current explicit schema provides
7. the MVP separates:
   - `Inspector Portal` in nav for initiating weekly inspections
   - `Individual jobsite inspection Portal` for AI verification and finalization
8. public portal access is specifically a chronological list of finalized PDF reports for one jobsite

## Accepted Temporary MVP Deviations

The following differences remain in the current branch by explicit choice and should stay documented as open product gaps:

1. `POST /api/sites` still supports manager-created jobsites, even though the MVP positions contractor intake under `New Project` and manager-created jobsites under `Management > Jobsites`
2. user onboarding is still implemented as direct account creation with temporary-password handling rather than an invite-to-new-user-form lifecycle
3. these behaviors are temporary implementation choices, not proof that the MVP wording changed
4. any long-term decision to keep them should be treated as a stakeholder-approved product change

## Current Core Entities Supporting Sprint 5

## Current Role and Tenancy Model

The current backend is enforcing this operating model:

1. `super_admin` is platform-wide.
2. `admin` is single-company scoped.
3. `inspector` is single-company scoped and jobsite-assigned.
4. `general_contractor` is single-company scoped and jobsite-assigned.

Current relationship paradigm:

1. `companies -> users` is one-to-many.
2. `users -> companies` is many-to-one from the database perspective, but effectively one user to zero-or-one company.
3. `companies -> sites` is one-to-many.
4. `sites -> companies` is many-to-one.
5. `users <-> sites` is many-to-many in behavior, currently represented through `Users.sites_assigned`.

Important architectural constraint:

1. there is no many-to-many `user_companies` model
2. the backend therefore supports single-company admins, not multi-company admins
3. any future change to multi-company user membership requires schema, auth, and management-UI redesign

### 1. Companies

Current model:

1. `companies` is the canonical company table
2. it supports:
   - `review_status`
   - contact fields
   - metadata
3. each user currently links to at most one company through `Users.company_id`

Current implication:

1. company scope is a real part of route authorization now
2. the current model supports single-company admins, not multi-company admins
3. the super-admin company-creation entry point already exists at `POST /api/companies`
4. there is not yet a dedicated Management UI for creating companies, even though the route is live

### 2. Users

Current model:

1. `Users` stores role, email, password hash, `company_id`, and `account_status`
2. the current assignment source of truth is still `Users.sites_assigned`
3. account lifecycle is now explicit:
   - `pending`
   - `active`
   - `disabled`

Strengths:

1. enough to support user creation, status changes, login gating, and jobsite assignment today

Structural weakness:

1. `sites_assigned` is still a transitional array field rather than a canonical assignment table

### 3. Sites

Current model:

1. `sites` now supports:
   - `lifecycle_status`
   - `approved_at`
   - `approved_by_user_id`
   - `created_by_user_id`
   - `needs_review`
   - `review_requested_at`
   - public slug
   - site contact fields
   - `metadata`
2. pending, active, and archived states are represented directly

Strengths:

1. enough to support:
   - contractor intake
   - manager-created active sites
   - pending activation
   - review-needed edits

Structural weakness:

1. richer project metadata is still split between dedicated columns and generic `metadata`
2. the current backend does not yet model all jobsite fields the MVP names explicitly

### 4. Cameras

Current model:

1. `cameras.site_id` is the canonical camera-to-jobsite relationship
2. `sites.camera_uuids` is a synchronized denormalized cache used by list/detail views

Strengths:

1. good enough for current one-camera-to-one-site assignment behavior
2. camera create, move, and delete can keep jobsite summaries in sync

Structural weakness:

1. there is no historical camera assignment tracking
2. fixed-IP and provisioning fields are not modeled yet

### 5. Reports

Current model:

1. `reports` currently carries the inspection workflow
2. it supports:
   - `workflow_status`
   - `initiated_by_user_id`
   - `assigned_inspector_user_id`
   - `reviewed_by_user_id`
   - submitted/reviewed/finalized/published timestamps
   - `metadata`

Strengths:

1. enough to support:
   - report initiation
   - inspector assignment
   - single-reviewer review
   - finalization
   - public publication

Structural weakness:

1. there is still no dedicated structured inspection-content model for:
   - findings
   - corrective actions
   - certifications
   - uploaded photos
   - AI-generated field content

### 6. Auth Sessions

Current model:

1. `auth_sessions` supports rotating refresh tokens, revocation, and password-change invalidation

Strength:

1. backend-first auth and RBAC enforcement are materially in place already

## Backend Readiness for Primary Workflows

## Workflow 1: New Jobsite Project Creation

Current support:

1. permitted roles can create jobsites through `POST /api/sites`
2. contractor-created jobsites become `pending`
3. manager-created jobsites default to `active`
4. contractor creators are auto-assigned to the new jobsite
5. jobsite creation records `created_by_user_id`

Assessment:

1. the route and schema support the basic workflow
2. the route currently allows manager creation through `POST /api/sites`, but tight MVP alignment would move manager-created pending or active jobsites behind Management-driven flows
3. the open issue is not creation itself, but the incomplete definition of what data is required at intake versus at activation
4. the current broader access is being carried intentionally as a documented deviation rather than being changed immediately

## Workflow 2: Pending Approval and Activation

Current support:

1. `POST /api/sites/[id]/approve` can:
   - edit core metadata
   - assign users
   - attach or move cameras
   - clear review flags
   - move a site from `pending` to `active`
2. readiness validation requires:
   - name
   - location
   - project manager or site contact
   - at least one assigned user
   - at least one camera

Assessment:

1. the backend now supports a real activation workflow
2. the missing piece is a canonical requirements document, not a missing route
3. the current readiness checks are directionally correct for the MVP, but the spec’s richer metadata list is not yet fully represented

## Workflow 3: Inspector Assignment and Inspection Request Handling

Current support:

1. managers can initiate reports through `POST /api/reports`
2. a manager-initiated `pending_review` report must specify `assigned_inspector_user_id`
3. the assigned inspector must already be assigned to the jobsite
4. inspectors can review only their assigned reports
5. finalized reports can be published publicly later

Assessment:

1. the basic routing and authorization logic are present
2. the backend still treats inspection work as report workflow plus metadata, not as a fuller inspection domain model
3. the current `Inspect` route can act as the MVP `Inspector Portal`, but the jobsite-specific AI verification workspace still needs fuller persisted inspection content

## Workflow 4: Camera Allocation to Jobsites

Current support:

1. managers can create cameras
2. pending activation can attach or reassign cameras
3. camera reassignment updates the denormalized `sites.camera_uuids` snapshot

Assessment:

1. enough for MVP camera coverage rules
2. not enough yet for audit history or provider-specific operational controls

## Workflow 5: User Management and RBAC

Current support:

1. manager-only user list and create routes exist
2. user detail update and delete routes exist
3. session revocation occurs for sensitive account changes
4. recent hardening enforces company-aware admin scope on key user and site routes

Current regression:

1. the backend now expects `company_id` for company-bound user creation
2. the Management UI does not yet supply that value for super-admin account creation
3. deletion works at the API level, but there is no frontend delete action in the users tab
4. the current direct-create account flow also diverges from the MVP’s invite-to-new-user-form wording

Assessment:

1. this is an end-to-end contract mismatch, not a schema problem
2. it should be fixed before more user-management features are added
3. until a stakeholder decision is made, the backend should treat direct-create onboarding as a temporary deviation from the MVP invite-driven wording

## Current Structural Gaps That Matter

The biggest backend design gaps are:

1. `Users.sites_assigned` is still the live assignment source of truth
2. there is no canonical assignment table with:
   - `assigned_at`
   - `assigned_by`
   - `removed_at`
   - assignment history
3. jobsite metadata requirements are not normalized and still rely partly on `metadata`
4. inspection content is not modeled separately from report workflow state
5. file upload and durable document storage are still missing
6. QR asset generation is still missing
7. admin scope is hardened route by route, but some shared helpers still assume broader admin site access than the newer company-scoped rules imply

## RBAC and Data-Model Concerns To Keep Visible

### 1. Single-Company Admin Model

The current backend model supports:

1. one `company_id` per user
2. one company scope for an `admin`
3. company-scoped admin actions on jobsites and users

What it does not support:

1. one admin belonging to multiple companies

Implication:

1. if stakeholders want multi-company admins later, this requires schema and auth redesign, not a small permission tweak

### 2. Inspector Pending Work Surface

The current backend model supports inspector pending work through:

1. site assignment
2. report assignment
3. report workflow status

It does not support:

1. a separate persisted `inspection queue` entity

Implication:

1. the current queue is derived, not stored

### 3. Company Scope Versus Jobsite Assignment

The current backend model uses company scope and jobsite assignment differently:

1. `company_id` defines company tenancy and company-scoped manager actions
2. `sites_assigned` defines which non-manager users can access specific jobsites
3. admins currently still need `company_id` even if they are assigned to jobsites

Implication:

1. assigning an admin to a jobsite does not fix a missing `company_id`
2. the admin warning about being linked to a company is expected under the current backend rules
3. if stakeholders want jobsite-assigned admins without company scope, that is a different authorization model than the current one

### 4. Company ID Creation Points

The current code creates or sources `company_id` in two main ways:

1. public contractor signup creates a new company row first, then stores that returned company id on the newly created contractor user
2. super admins can create a company directly through `POST /api/companies`, after which company-bound users or jobsites can reference that id

Important clarification:

1. project creation does not create a company
2. project creation always references an existing `company_id`
3. a missing-company admin warning usually means the admin user record was created without company scope or predates the newer company-scoping rules

### 4a. Company Assignment Data Source

The Management company-selection workflow is backed by the real `companies` table:

1. `GET /api/companies` returns all companies for `super_admin`
2. `GET /api/companies` returns only the actor's own company for `admin`
3. if a super-admin dropdown shows only a couple of company options, that reflects the current `companies` rows in the database rather than a frontend seed list

### 5. AI Inspection Workflow Storage

The current backend model is enough to say:

1. a report was created
2. who it was assigned to
3. what lifecycle stage it is in
4. where the final PDF lives

It is not enough yet to robustly store:

1. structured AI observations
2. repeatable corrective-action rows
3. field certifications
4. review commentary history
5. rich photo-to-finding relationships

## Recommended Backend Strategy

1. Fix the Management users end-to-end regression first.
2. Decide whether direct manager-created accounts remain approved, or whether the platform should pivot closer to the MVP invite-to-signup wording.
3. Add a super-admin company assignment and reassignment flow for admin accounts, because company scope is the current prerequisite for admin jobsite access.
4. Publish a canonical field contract for:
   - intake-time jobsite creation
   - activation-time jobsite finalization
   - inspection/report initiation
5. Add a canonical `jobsite_user_assignments` model with audit metadata and migrate away from `Users.sites_assigned`.
6. Decide whether inspection content should remain in `reports.metadata` temporarily or move to a dedicated inspection submission model before the AI workflow grows further.
7. Centralize company-aware admin scope in shared auth/resource helpers so route-level hardening is no longer uneven.
8. Add durable document storage and file references before expanding PDF-heavy workflows further.

## Invite-To-Signup Decision Note

If stakeholders choose an invite-to-signup model instead of the current direct-create flow, the backend changes are larger than a UI toggle.

Pros:

1. closer alignment with the MVP wording
2. less admin-side password handling
3. cleaner separation between invitation, account activation, and jobsite assignment

Cons:

1. requires invite persistence and token lifecycle handling
2. usually implies email delivery support
3. adds more onboarding states to RBAC and account-status handling

Likely backend changes:

1. invitation storage with token, company, role, and optional jobsite preassignment
2. invite acceptance route or signup-token redemption flow
3. expiration, resend, revoke, and audit handling for invites
4. clearer rules for whether invited users can change company or role defaults during signup

## Immediate Next Sprint Backend TODOs

1. Fix super-admin user creation by aligning the frontend Management form with the backend `company_id` requirement.
2. Decide whether user creation remains direct-create or moves toward invite-to-signup.
3. Add super-admin company reassignment support for admin accounts and decide how cross-company jobsite assignments should be handled when company scope changes.
4. Add frontend support for user deletion only if product still wants true deletion instead of status disablement.
5. Define the required jobsite fields for:
   - contractor intake
   - manager activation
   - public reporting
6. Decide whether to implement a canonical assignment table in the next sprint or defer one more cycle.
7. Decide whether AI inspection data should live in normalized tables or temporary structured JSON before more report-generation work lands.
