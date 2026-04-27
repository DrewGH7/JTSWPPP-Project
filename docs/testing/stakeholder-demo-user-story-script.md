# Stakeholder Demo User Story Script

Last updated: March 23, 2026
Purpose: provide a clean, repeatable stakeholder demo script for the most important Sprint 5 role-based workflow

## Recommended Demo Story

Primary story:

1. A general contractor creates a new jobsite.
2. An admin reviews and activates that jobsite.
3. The admin assigns an inspector.
4. The inspector sees the site and report work in the inspection workflow.

This is the best demo story because it proves:

1. contractor intake works
2. pending approval and activation work
3. role-based access boundaries work
4. inspection workflow handoff works across roles

## Demo Preconditions

Before the demo, confirm:

1. there is one `general_contractor` account for company A
2. there is one `admin` account for company A
3. there is one `inspector` account for company A
4. the admin can access `Pending`
5. the inspector is active and available for assignment
6. at least one camera is available for assignment to the pending jobsite

## Demo Story

### Step 1: General Contractor Creates A Pending Jobsite

Role:

1. `general_contractor`

Steps:

1. sign in as the contractor
2. open `Dashboard > New Project`
3. create a new jobsite using the minimum intake fields
4. submit the form

Expected outcome:

1. jobsite is created successfully
2. jobsite enters the `pending` lifecycle
3. contractor can view the created site, but cannot activate it
4. contractor cannot access the admin `Pending` workspace

Suggested narration:

1. "The contractor can initiate a new project, but the site is intentionally held in pending status until an administrator completes final setup."

### Step 2: Admin Finalizes And Activates The Jobsite

Role:

1. `admin`

Steps:

1. sign out and sign in as the admin
2. open `Dashboard > Pending`
3. open the newly created jobsite
4. complete missing metadata
5. assign required users
6. attach at least one camera
7. activate the site

Expected outcome:

1. readiness requirements are enforced before activation
2. activation succeeds once requirements are met
3. lifecycle moves from `pending` to `active`
4. the site leaves the pending queue

Suggested narration:

1. "The admin acts as the operational checkpoint. A contractor can submit the site, but activation only happens once the site has the metadata, team, and camera coverage needed for operations."

### Step 3: Admin Assigns Inspector And Initiates Inspection Work

Role:

1. `admin`

Steps:

1. confirm the inspector is assigned to the site
2. if needed, open the site or management workflow and assign the inspector
3. initiate the inspection report workflow if using the current branch behavior

Expected outcome:

1. inspector assignment succeeds
2. report initiation requires the correct role and assignment
3. the workflow is now ready for the inspector

Suggested narration:

1. "The site is now active and routed to the assigned inspector for the inspection portion of the lifecycle."

### Step 4: Inspector Sees And Reviews Assigned Work

Role:

1. `inspector`

Steps:

1. sign out and sign in as the inspector
2. open `Dashboard`, `Jobsites`, and `Inspect`
3. confirm the active site appears
4. confirm the assigned inspection work appears

Expected outcome:

1. inspector sees assigned active work
2. inspector does not see admin-only pending approval workflows
3. inspector can proceed with the assigned inspection workflow

Suggested narration:

1. "The inspector only sees the work assigned to them and is routed into the inspection workspace rather than the admin approval workflow."

## Access Control Callouts To Mention

These are good stakeholder-facing checkpoints during the demo:

1. contractor can create, but not approve
2. admin can approve, but only within the intended company scope
3. inspector can inspect, but not access admin approval workflows
4. the workflow changes state as it passes between roles

## Backup Demo Story

If the full three-role story is too long, use this shorter backup:

1. super admin creates or updates a user and company assignment
2. admin activates a pending site
3. inspector verifies assigned work visibility

## Demo Risks To Avoid

Before the meeting, avoid these preventable failures:

1. using a pending site with no camera available to attach
2. using an inspector account in the wrong company
3. using a disabled user account
4. relying on a report or camera record that has stale test data

## Related Documents

1. `docs/role-based-operational-model.md`
2. `docs/role-based-user-story-test-schema.md`
3. `docs/testing/e2e-automation-strategy.md`
