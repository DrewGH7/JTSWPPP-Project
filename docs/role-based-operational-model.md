# Role-Based Operational Model

Last updated: March 23, 2026
Status: proposed working baseline pending stakeholder approval
Scope: current JT-SWPPP role model, tenancy assumptions, workflow ownership, and open decisions that still need stakeholder confirmation

## Purpose

This document exists because the project does not currently have one short, authoritative role-operations document that can be handed to a stakeholder and used as the basis for workflow validation.

This is the current working baseline derived from:

1. the MVP specification
2. the current frontend and backend RBAC helpers
3. the implemented Sprint 5 workflows
4. the existing sprint workflow and delivery docs

It should be treated as:

1. the working interpretation of how the product operates today
2. the role model used for workflow testing
3. the list of product and architecture assumptions that still need explicit stakeholder signoff

## Authority Stack

When role expectations conflict, use this order:

1. stakeholder-approved MVP wording
2. explicit backend enforcement and route authorization
3. explicit frontend permission matrix and route gating
4. sprint planning and workflow strategy docs

## Current Core Model

The current branch operates under a company-centered RBAC and workflow model:

1. `super_admin` is the only platform-wide role.
2. `admin` is intended to be single-company scoped.
3. `inspector` is company-scoped and jobsite-assigned.
4. `general_contractor` is company-scoped and jobsite-assigned.

Current relationship paradigm:

1. `company -> users` is one-to-many.
2. `user -> company` is zero-or-one to one.
3. `company -> jobsites` is one-to-many.
4. `jobsite -> company` is many-to-one.
5. `users <-> jobsites` behaves like many-to-many, currently represented through `Users.sites_assigned`.

Important constraint:

1. the current schema does not support multi-company users
2. a user can only belong to one company at a time
3. multi-company admins would require schema, auth, and UI redesign

## Role Summaries

### Super Admin

Scope:

1. platform-wide
2. can operate across companies

Current responsibilities:

1. create and manage admin, inspector, and contractor accounts
2. assign or reassign users to companies
3. assign users to jobsites
4. manage cameras and jobsites
5. approve pending jobsites
6. assign inspectors
7. initiate inspection report workflows
8. publish public reports

Current limits:

1. not modeled as the assigned inspector reviewer role
2. should not be treated as a substitute for the inspector's review action when the workflow expects an assigned inspector

### Admin

Scope:

1. intended to be one-company scoped
2. operationally manages users, jobsites, cameras, and reports for that company

Current responsibilities:

1. manage inspectors and general contractors in the same company
2. assign and unassign users to jobsites
3. approve pending jobsites into active state
4. attach cameras to jobsites
5. initiate inspection report workflows
6. publish public reports

Current limits:

1. cannot create admin users
2. cannot manage super admins
3. should not be allowed to operate across companies under the intended model

Important implementation note:

1. the backend hardening work now treats admin actions as company-scoped
2. some shared UI helpers still model admins as unrestricted site viewers
3. that inconsistency should be treated as a known architecture concern and explicitly tested

### Inspector

Scope:

1. company-scoped
2. jobsite-assigned

Current responsibilities:

1. access assigned active jobsites
2. use the current `Inspect` flow as the MVP `Inspector Portal`
3. initiate weekly inspection work on assigned jobsites
4. review only reports assigned to that inspector
5. use the AI-assisted inspection/report workflow where enabled

Current limits:

1. cannot access pending-jobsite approval workflows
2. cannot manage users, cameras, or jobsites
3. cannot publish public reports
4. cannot review reports assigned to another inspector

### General Contractor

Scope:

1. company-scoped
2. jobsite-assigned

Current responsibilities:

1. sign up and create the company context during public onboarding
2. create new jobsites through the current `New Project` intake flow
3. view assigned jobsites
4. view cameras and reports for assigned jobsites
5. manage their own account

Current limits:

1. cannot approve pending jobsites
2. cannot access management workflows
3. cannot assign inspectors
4. cannot review or publish reports

## Workflow Ownership

### Company Creation

Current ownership:

1. public contractor signup creates a new company automatically
2. super admin can create a company through backend routes
3. there is not yet a dedicated Management UI for company creation

### User Creation And Company Assignment

Current ownership:

1. super admin creates admin, inspector, and contractor accounts
2. super admin assigns users to a company
3. admin manages non-admin users inside the admin's company

### New Jobsite Creation

Current ownership:

1. general contractor creates a pending jobsite through `New Project`
2. current code still allows broader access than the MVP wording
3. MVP wording positions `New Project` as contractor-only

### Pending Approval And Activation

Current ownership:

1. admin and super admin use `Pending` to finalize and activate jobsites
2. activation currently expects minimum readiness:
   - name
   - location
   - contact coverage
   - assigned users
   - at least one camera

### Inspection Initiation And Review

Current ownership:

1. inspector uses the current `Inspect` workspace as the operative inspection portal
2. admin or super admin can initiate report workflow in the current branch
3. assigned inspector performs the review step
4. admin or super admin can finalize and publish as allowed by the current workflow

## Open Stakeholder Decisions

These items are not fully settled and should be presented explicitly:

1. Should `admin` remain a single-company role, or should admins be allowed across multiple companies?
2. Should `New Project` remain broadly accessible, or should it be restricted to contractors only as the MVP says?
3. Should user onboarding stay as direct account creation plus temporary password, or move to an invite-to-signup flow?
4. Should report initiation belong strictly to inspectors, or can admins continue to initiate reports and assign inspectors?
5. Does the stakeholder want a dedicated company-management UI in `Management`?

## Recommended Stakeholder Approval Statement

Use this as the decision prompt:

1. Confirm whether the intended operating model is:
   - `super_admin` as the only global platform role
   - `admin` as a single-company operator
   - `inspector` and `general_contractor` as company-bound, jobsite-assigned roles
2. Confirm whether contractor-created jobsites must always begin in `pending`.
3. Confirm whether inspection initiation belongs to inspectors only, or whether managers may continue to initiate reports for assigned inspectors.
4. Confirm whether future onboarding should remain direct account creation or move to an invite-to-signup lifecycle.

## Related Documents

1. `docs/role-based-user-story-test-schema.md`
2. `docs/front_end/sprints/sprint_5/frontend-primary-workflows-and-strategy.md`
3. `docs/back_end/sprints/sprint_5/backend-workflow-data-rbac-strategy.md`
