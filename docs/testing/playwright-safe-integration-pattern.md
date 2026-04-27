# Playwright Safe Integration Pattern

Last updated: March 23, 2026
Purpose: define the safest way to introduce Playwright E2E coverage into this repo without affecting normal development, GitHub CI, or Railway deployment

## Why This Document Exists

This repo already has:

1. `Vitest` for route, auth, and workflow logic
2. GitHub CI that runs `pnpm install`, `pnpm run lint`, `pnpm test`, and `pnpm run build`
3. Railway deployment that uses `pnpm run db:migrate` before deploy and does not currently run browser tests

Because of that, Playwright must be added in a way that:

1. does not change app runtime behavior
2. does not alter the production build path
3. does not create large test artifacts in the repo
4. does not accidentally make Railway or the main CI pipeline run browser automation

## Safe Integration Rules

### Rule 1: Keep Playwright Dev-Only

Playwright must remain a `devDependency`.

Do not:

1. move it into `dependencies`
2. reference it from runtime code
3. wire it into `build`, `start`, or app boot paths

### Rule 2: Keep E2E Scripts Separate From Existing Test Scripts

Do not replace or overload the current scripts:

1. `test`
2. `build`
3. `start`

Instead, add dedicated scripts later such as:

1. `test:e2e`
2. `test:e2e:headed`
3. `test:e2e:ui`
4. `test:e2e:install`

Reason:

1. this keeps `pnpm test` aligned with the current Vitest suite
2. GitHub CI and Railway remain unaffected until we deliberately opt in

### Rule 3: Never Tie Playwright To Railway Deploy

Railway currently uses:

1. `preDeployCommand = "pnpm run db:migrate"`

Do not:

1. add Playwright to `preDeployCommand`
2. add browser install steps to Railway build commands
3. add any E2E requirement to app startup

Railway should continue to treat the app as:

1. install dependencies
2. build Next.js
3. run migrations
4. start app

Playwright should stay outside that path.

### Rule 4: Keep Browser Downloads Out Of Shared Build Paths

Browser binaries are the biggest accidental source of CI and deployment pain.

Safe pattern:

1. install the Playwright package first
2. install browsers only in a dedicated local QA or dedicated E2E CI step
3. do not rely on the main install step to fetch browsers for every workflow

If needed, use environment controls so shared CI or deployment environments skip browser download by default.

### Rule 5: Keep Artifacts Out Of Source Control

These paths should stay ignored:

1. `playwright-report/`
2. `test-results/`
3. `blob-report/`
4. `tests/e2e/.auth/`

Reason:

1. screenshots, traces, videos, and saved auth states can be large or sensitive
2. they should not pollute commits or PRs

## Recommended Repo Layout

When Playwright is added, use this structure:

1. `playwright.config.ts`
2. `tests/e2e/`
3. `tests/e2e/specs/`
4. `tests/e2e/fixtures/`
5. `tests/e2e/helpers/`

Recommended separation:

1. keep current `tests/auth` and `tests/workflow` for Vitest
2. keep browser-driven tests under `tests/e2e`

## Safe Rollout Plan

### Phase 0: Pre-Install Guardrails

Do this first:

1. document the integration pattern
2. ignore Playwright artifact folders
3. keep the current `test` script unchanged

### Phase 1: Install Playwright Without Enabling It Everywhere

Do this next:

1. add Playwright as a dev dependency
2. add dedicated E2E scripts
3. add `playwright.config.ts`
4. do not modify Railway config
5. do not modify the main GitHub CI job yet

### Phase 2: Local Smoke Test Only

First automated story:

1. one local smoke test for the contractor -> admin -> inspector happy path or a narrower login/navigation smoke path

Goal:

1. prove the toolchain works without affecting deployment

### Phase 3: Dedicated E2E CI Job

After local stability:

1. add a separate GitHub Actions workflow or a separate job for E2E
2. do not merge E2E into the current build-lint-test job immediately
3. make E2E opt-in first:
   - `workflow_dispatch`
   - PR label
   - protected branch nightly

Reason:

1. this avoids slowing all pushes while the suite is still stabilizing

### Phase 4: Merge To `e2i-dev`

Before merging Playwright work into `e2i-dev`, confirm:

1. `pnpm test` still runs only Vitest
2. `pnpm run build` is unchanged
3. Railway config is unchanged
4. Playwright artifacts are gitignored
5. E2E commands are separate and opt-in
6. any browser install step is isolated to local QA or dedicated E2E CI

## Merge Gate Checklist For `e2i-dev`

Use this checklist before merge:

1. Playwright is in `devDependencies` only
2. no runtime imports reference Playwright
3. no `postinstall` script was added for browser setup
4. `build`, `start`, and Railway deploy steps are unchanged
5. `.gitignore` contains Playwright artifact paths
6. E2E test files are isolated under `tests/e2e`
7. one or more E2E stories run successfully locally
8. the existing `lint`, `test`, and `build` commands still pass

## Recommended Branch Strategy

Use a dedicated feature branch for the Playwright introduction itself.

Suggested sequence:

1. current branch or a new branch documents the pattern and prepares ignore rules
2. create a dedicated branch such as `feature/playwright-e2e-foundation`
3. install Playwright there
4. add one smoke test
5. validate no impact on current CI and Railway
6. merge that branch into `e2i-dev` only after the merge-gate checklist passes

## Repo-Specific Notes

Important repo details observed today:

1. the main CI workflow currently installs all dependencies and runs `lint`, `test`, and `build`
2. the repo currently has no browser E2E framework installed
3. Railway uses `railway.toml` with `preDeployCommand = "pnpm run db:migrate"`
4. this means Playwright can be introduced safely as long as it remains outside those existing commands

## Recommendation

The safest path for this repo is:

1. keep today’s test stack as-is
2. introduce Playwright incrementally in a dedicated branch
3. keep E2E execution separate from normal build and deployment
4. merge to `e2i-dev` only after we verify no CI or Railway behavior changed

## Related Documents

1. `docs/testing/e2e-automation-strategy.md`
2. `docs/testing/stakeholder-demo-user-story-script.md`
3. `docs/role-based-user-story-test-schema.md`
