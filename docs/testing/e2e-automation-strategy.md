# E2E Automation Strategy

Last updated: March 23, 2026
Purpose: define the recommended browser-level automation approach for role-based workflow testing

## Current Test Tooling

The current repo already has:

1. `Vitest` for auth, route, helper, and workflow logic tests
2. good route-level and permission-level coverage in `tests/auth` and `tests/workflow`
3. `Playwright` with initial browser-level role workflow coverage
4. a verified browser baseline covering `tests/e2e/specs/role-navigation.spec.ts` and `tests/e2e/specs/contractor-activation-inspector.spec.ts`
5. focused signup/session bootstrap coverage in `tests/auth/public-signup.test.ts`

The current repo does not yet have:

1. complete browser coverage for all role stories
2. automated browser coverage for report review/finalization/publication
3. automated browser coverage for cross-company admin boundary scenarios

## Recommended Approach

Recommended browser automation tool:

1. `Playwright`

Reason:

1. it fits a Next.js app well
2. it is strong for multi-role browser workflows
3. it can validate route gating, page visibility, and end-to-end state changes
4. it complements the current Vitest suite instead of replacing it

Recommended split:

1. keep `Vitest` for route, auth, and workflow logic
2. add `Playwright` for browser-level role stories

## What E2E Should Cover First

Priority order:

1. admin-specific activation and assignment workflow
2. report review and publication happy path
3. cross-company admin UI boundary checks
4. public report access happy path

## First Wave Of Automated E2E Stories

### E2E-01: Contractor Intake

Story:

1. sign in as contractor
2. create a new jobsite
3. verify redirect and pending lifecycle state
4. verify `Pending` is not accessible

Status:

1. implemented
2. covered in browser automation through the contractor intake happy path
3. sign-in/session regression coverage now also verifies that a recent logout marker does not block a fresh explicit login

### E2E-02: Admin Activation

Story:

1. sign in as admin
2. open pending queue
3. assign users and camera
4. activate the jobsite
5. verify the site appears as active

Status:

1. partially implemented in browser automation via the equivalent super-admin path
2. dedicated admin-path browser coverage still depends on stable shared admin credentials or explicit local overrides

### E2E-03: Inspector Visibility

Story:

1. sign in as inspector
2. open dashboard and inspect workspace
3. verify assigned active jobsite appears
4. verify pending approval workspace is not accessible

Status:

1. implemented for basic route visibility
2. implemented for the contractor -> super admin activation -> inspector visibility happy path

### E2E-04: Company Scope Enforcement

Story:

1. sign in as admin for company A
2. attempt to operate on company B user or jobsite data
3. verify UI and API boundaries hold

## Suggested Rollout Plan

### Phase 1: Manual Execution First

Goal:

1. use the user-story schema and stakeholder demo script to stabilize the happy path

Output:

1. repeatable manual QA runbook

### Phase 2: Add Playwright Foundation

Goal:

1. add E2E test runner, config, and environment bootstrapping

Output:

1. role-based login helpers
2. automatic local app bootstrapping
3. seeded test account strategy
4. first role-navigation browser suite

### Phase 3: Automate Highest-Value Role Stories

Goal:

1. automate the four highest-value cross-role workflows

Output:

1. stable regression suite for key stakeholder-visible flows

Current status:

1. underway
2. contractor -> super admin activation -> inspector visibility is now automated
3. the current happy-path browser test uses limited authenticated API setup for seed-data prerequisites while keeping the visible role workflow browser-driven
4. role-navigation coverage now includes successful login when a recent logout marker exists in local storage

## Latest Session Progress

This session added or validated the following testing progress:

1. unit coverage for the public-signup client helper and authenticated session bootstrap path
2. browser coverage for successful sign-in even when a recent logout marker is present
3. continued passing validation on:
   - `tests/e2e/specs/role-navigation.spec.ts`
   - signup/session-related Vitest coverage
   - `pnpm lint`
   - `pnpm run build`

## Next Session TODOs

Highest-value next-session automation work:

1. add dedicated admin activation coverage rather than relying on the super-admin equivalent path
2. add report initiation, review, and finalization browser coverage
3. add a browser story for public contractor signup if the test-data strategy is acceptable for repeated runs
4. add cross-company admin boundary coverage in the UI
5. decide whether Playwright should gain optional teardown cleanup for temporary E2E-created jobsites and cameras

## Practical Constraints

Before automation lands, these items should be decided:

1. which environment E2E should run against
2. how test users and test companies are seeded
3. whether E2E should run against a local database, Railway preview, or another staging target
4. whether report and camera workflows need test doubles or deterministic fixtures

## Recommended Immediate Next Step

For tomorrow's stakeholder meeting:

1. use `docs/testing/stakeholder-demo-user-story-script.md`

Immediately after:

1. extend the current happy path from super-admin activation to explicit admin activation coverage
2. automate report initiation, review, and finalization

## Related Documents

1. `docs/role-based-user-story-test-schema.md`
2. `docs/testing/stakeholder-demo-user-story-script.md`
3. `docs/role-based-operational-model.md`
4. `docs/testing/playwright-safe-integration-pattern.md`
