# Role-Based User Story Test Schema

Last updated: March 23, 2026
Status: working QA and stakeholder-review test schema
Scope: role-based workflow testing using user stories, expected results, and current automation coverage

## Purpose

This document defines how JT-SWPPP role workflows should be tested using user stories rather than isolated route checks alone.

Use it for:

1. manual QA walkthroughs
2. sprint demo validation
3. stakeholder review of expected role behavior
4. deciding which scenarios should become automated integration or end-to-end tests next

Companion references:

1. `docs/testing/stakeholder-demo-user-story-script.md`
2. `docs/testing/e2e-automation-strategy.md`

## How To Use This Schema

For each scenario:

1. prepare the role-specific test account and data preconditions
2. execute the story in the UI
3. confirm both positive behavior and negative access boundaries
4. record whether the scenario is:
   - passed manually
   - covered by automated tests
   - partially covered
   - blocked by a known product gap

## Shared Test Data Setup

Minimum test dataset:

1. one `super_admin` account
2. one `admin` account assigned to company A
3. one `inspector` account assigned to company A
4. one `general_contractor` account assigned to company A
5. one second company B with at least one non-admin user to validate cross-company restrictions
6. one pending jobsite in company A
7. one active jobsite in company A with at least one camera
8. one archived jobsite in company A
9. one pending-review report assigned to the inspector in company A
10. one published report for public portal verification

## Acceptance Principles

Every role story should validate four things:

1. route visibility
2. available actions
3. forbidden actions
4. resulting state changes in the UI and backend

## Role Story Matrix

### Super Admin

#### SA-01: Create and configure company-scoped users

User story:

1. As a super admin, I can create admin, inspector, and contractor accounts and assign them to a company.

Preconditions:

1. at least one company exists

Steps:

1. open `Management > Users`
2. create an admin account
3. create an inspector account
4. create a contractor account
5. assign or reassign one of those users to a different company

Expected results:

1. account creation succeeds
2. company assignment is saved
3. reassignment clears stale jobsite assignments when company scope changes
4. success feedback appears near the affected user row or create-account section

Current automation:

1. partial
2. user authorization and company-assignment route behavior are covered in auth route tests
3. full UI walkthrough is not yet automated

#### SA-02: Approve and activate a pending jobsite

User story:

1. As a super admin, I can finalize a pending jobsite and activate it once readiness requirements are satisfied.

Preconditions:

1. pending site exists
2. at least one assignable user exists in the same company
3. at least one camera exists or can be attached

Steps:

1. open `Pending`
2. select the pending jobsite
3. complete missing metadata
4. assign users
5. attach at least one camera
6. activate the site

Expected results:

1. incomplete readiness blocks activation with a clear message
2. once complete, lifecycle changes from `pending` to `active`
3. site leaves the pending queue and appears in active jobsite workflows

Current automation:

1. partial
2. route-level approval and readiness logic are automated
3. browser automation now covers the equivalent cross-role happy path through contractor creation, super-admin activation, and inspector visibility
4. explicit admin-path browser coverage is still pending
5. the current browser path uses limited authenticated setup for seed-data prerequisites before the visible user steps run in the UI

#### SA-03: Manage company-wide workflows

User story:

1. As a super admin, I can access users, cameras, pending jobsites, reports, and public report publication controls across the platform.

Expected results:

1. all management and pending routes are accessible
2. cross-company operations are allowed where intended
3. report publication succeeds for finalized reports

Current automation:

1. partial

### Admin

#### AD-01: Operate within one company

User story:

1. As an admin, I can manage users, jobsites, cameras, and reports for my assigned company only.

Preconditions:

1. admin is assigned to company A
2. company A and company B both contain data

Steps:

1. sign in as admin
2. open `Management > Users`, `Pending`, `Jobsites`, and `Inspect`
3. verify company A users and jobsites are visible
4. attempt to manage users or sites from company B

Expected results:

1. admin can manage company A users and sites
2. admin cannot create admin users
3. admin cannot operate on company B data

Current automation:

1. partial
2. route authorization and company hardening exist
3. cross-company UI regression still needs explicit scenario coverage

#### AD-02: Approve contractor-created site and assign inspector

User story:

1. As an admin, I can activate a pending site and assign the appropriate inspector before inspection work begins.

Steps:

1. open `Pending`
2. complete the activation workspace
3. assign inspector and any additional required personnel
4. activate the site

Expected results:

1. site becomes active
2. inspector can see the site in inspection workflows
3. assigned users remain company-valid

Current automation:

1. partial
2. route-level approval coverage exists

#### AD-03: Initiate report workflow and publish finalized output

User story:

1. As an admin, I can initiate a report workflow for an active site and publish a finalized report when the inspection lifecycle is complete.

Expected results:

1. admin can initiate a report with an assigned inspector
2. admin cannot bypass inspector assignment for pending-review workflow
3. finalized reports can be published to the public portal

Current automation:

1. partial
2. initiation and review assignment constraints are route-tested
3. end-to-end publish workflow still needs fuller scenario coverage

### Inspector

#### IN-01: See assigned inspection work

User story:

1. As an inspector, I can see assigned active jobsites and pending inspection work in my dashboard and inspect workflows.

Preconditions:

1. inspector is assigned to at least one active site

Steps:

1. sign in as inspector
2. open `Dashboard`, `Jobsites`, and `Inspect`
3. verify assigned active sites are present

Expected results:

1. inspector sees assigned active jobsites only
2. pending-jobsite admin workspace is not accessible

Current automation:

1. partial
2. route/path gating and inspection helper coverage exist
3. browser automation now verifies that an activated assigned jobsite appears in `Inspect`

#### IN-02: Review only assigned reports

User story:

1. As an inspector, I can review reports assigned to me and I cannot review another inspector's work item.

Steps:

1. open an assigned pending-review report
2. review it
3. attempt to review a report assigned to another inspector

Expected results:

1. assigned report review succeeds
2. cross-inspector review is rejected

Current automation:

1. yes, route-level coverage exists

#### IN-03: Initiate weekly inspection from inspect workflow

User story:

1. As an inspector, I can initiate and work through the current inspection workflow on an active assigned site.

Expected results:

1. assigned site is available in the inspect workflow
2. report naming and inspection selection behavior are stable
3. AI-assisted workflow is available where intended

Current automation:

1. partial
2. helper coverage exists
3. visibility into the inspect workflow is browser-covered, but full UI report initiation is still manual

### General Contractor

#### GC-01: Sign up and create company context

User story:

1. As a general contractor, I can create an account through public signup and establish a company context.

Expected results:

1. signup creates a company row
2. contractor user is linked to that company

Current automation:

1. partial
2. signup and backend-session coverage exist

#### GC-02: Create a new pending jobsite

User story:

1. As a general contractor, I can submit a new jobsite for review through `New Project`.

Steps:

1. sign in as contractor
2. open `New Project`
3. submit the intake form

Expected results:

1. jobsite is created in `pending`
2. contractor creator is auto-assigned
3. contractor cannot activate the site directly

Current automation:

1. yes, route-level creation logic is covered
2. browser automation now covers the UI contractor intake form as part of the cross-role happy path

#### GC-03: Stay out of admin-only workflows

User story:

1. As a general contractor, I can see my jobsites but I cannot access admin approval or management routes.

Expected results:

1. `New Project` is accessible under the current branch behavior
2. `Pending` is not accessible
3. management workflows are not available

Current automation:

1. yes for route/path gating
2. browser automation covers the contractor redirect away from `Pending`

### Public Viewer

#### PB-01: Access published reports only

User story:

1. As a public viewer, I can access only published public report content, not internal draft or review states.

Expected results:

1. published reports resolve
2. non-published internal reports do not resolve publicly

Current automation:

1. partial

## Current Automated Coverage Snapshot

Existing test files already cover important parts of this schema:

1. `tests/auth/dashboard-access.test.ts`
2. `tests/workflow/sites-route.test.ts`
3. `tests/workflow/site-approval-route.test.ts`
4. `tests/workflow/inspection-workflow.test.ts`
5. `tests/workflow/report-review-route.test.ts`
6. additional auth and user route tests for company scope, session handling, and user management
7. `tests/e2e/specs/role-navigation.spec.ts`
8. `tests/e2e/specs/contractor-activation-inspector.spec.ts`

## Current Gaps In Coverage

The biggest remaining gaps are:

1. explicit admin-path browser activation coverage
2. explicit cross-company admin UI regression tests
3. browser coverage for report initiation, review, and finalization actions
4. public report publication and access workflow coverage end to end
5. stakeholder-approved confirmation that the tested role model is the intended one

## Recommended Next Testing Work

Priority next steps:

1. turn `SA-02`, `AD-02`, `IN-01`, and `GC-02` into repeatable manual test scripts
2. add browser-level role walkthroughs for:
   - contractor creates pending site
   - admin activates and assigns inspector
   - inspector reviews assigned report
   - admin publishes report
3. keep this schema aligned with stakeholder decisions as role expectations are clarified

## Related Documents

1. `docs/role-based-operational-model.md`
2. `docs/front_end/sprints/sprint_5/frontend-primary-workflows-and-strategy.md`
3. `docs/back_end/sprints/sprint_5/backend-workflow-data-rbac-strategy.md`
