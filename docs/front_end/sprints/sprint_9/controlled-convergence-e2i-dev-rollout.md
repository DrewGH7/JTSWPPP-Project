# Controlled Convergence Rollout Archive

## Objective

This document preserves the original staged-convergence plan that was drafted before `e2i-dev` absorbed the Sprint 8 working branch.

## Outcome As Of 2026-04-20

The staged convergence plan is no longer active.

Completed outcome:

1. `origin/e2i-dev` advanced from `c1a9b3f90352e83c42d79353919c7a924b0d1f6c` to `6d6f6c8b9abdc22474ac52ab4fbd2f2a102166c4`
2. the reconciled merge commit on `e2i-dev` is `6d6f6c8` with message `Merge current Sprint 8 working branch into e2i-dev reconciliation`
3. rollback and signpost tags were created:
   - `e2i-dev-pre-stream-reconcile-2026-04-20`
   - `reconcile-e2i-dev-current-working-2026-04-20`
4. `e2i-dev` now contains the current live-stream proof path, report-artifact flow, snapshot and PTZ work, and Sprint 9 stabilization docs
5. remaining drift against the older `feature/sprint-8-jobsite-streaming` ref is now mostly stale branch history rather than missing feature landing on `e2i-dev`
6. a Railway smoke pass on `e2i-dev` was later confirmed with no apparent issues

Reference:

1. `docs/front_end/sprints/sprint_9/frontend-e2i-dev-railway-staging-runbook.md`
   - records the staging procedure that was used before Railway confirmation

Historical rollout shape:

1. land low-risk report and workflow improvements first
2. land camera and PTZ hardening second
3. port UI and hero/PTZ polish as a curated integration patch
4. keep relay foundation and transport experiments behind explicit approval gates

## Historical Snapshot As Of 2026-04-20

Local worktree anchors:

1. local `feature/sprint-8-jobsite-streaming` worktree:
   - repo folder: `JT-SWPPP-e2i-dev-local`
   - `HEAD`: `7b86cad44a0b573050d9ae137102b3c546944aa6`
   - status: `5` commits behind `upstream/feature/sprint-8-jobsite-streaming`
2. local `e2i-dev` worktree:
   - repo folder: `JT-SWPPP-sprint5-ui`
   - `HEAD`: `46e792e7142c9173ef400962b4615d8043497087`
   - status: `32` commits behind `upstream/e2i-dev`

Remote-tracking anchors currently available locally:

1. `upstream/e2i-dev` -> `c1a9b3f90352e83c42d79353919c7a924b0d1f6c`
2. `upstream/feature/sprint-8-jobsite-streaming` -> `c580d30af109a163f343792672b3c2ac2c0a406d`

Current divergence:

1. `upstream/feature/sprint-8-jobsite-streaming` is `82` commits ahead of `upstream/e2i-dev`
2. `upstream/feature/sprint-8-jobsite-streaming` is `1` commit behind `upstream/e2i-dev`

Local dirty-worktree snapshots created alongside this plan:

1. `sprints/controlled-convergence/2026-04-20/feature-local/`
2. `sprints/controlled-convergence/2026-04-20/e2i-dev-local/`

Those folders contain:

1. `status.txt`
2. `tracked-worktree.patch`
3. `untracked.txt`
4. copied current untracked files

## Convergence Principles

1. Never merge from stale local worktree heads into `e2i-dev`.
2. Start each integration phase from refreshed `upstream/e2i-dev`.
3. Use an integration branch for every convergence wave.
4. Tag every starting point and every accepted phase checkpoint.
5. Do not continue to the next phase if lint, unit tests, or stakeholder acceptance fail.
6. Merge updated `e2i-dev` back into `feature/sprint-8-jobsite-streaming` after each accepted phase so the branches shrink toward each other.

## Branch And Tag Strategy

Initial local signposts:

1. `convergence-e2i-dev-local-2026-04-20` -> `46e792e7142c9173ef400962b4615d8043497087`
2. `convergence-feature-local-2026-04-20` -> `7b86cad44a0b573050d9ae137102b3c546944aa6`
3. `convergence-upstream-e2i-dev-2026-04-20` -> `c1a9b3f90352e83c42d79353919c7a924b0d1f6c`
4. `convergence-upstream-feature-sprint8-2026-04-20` -> `c580d30af109a163f343792672b3c2ac2c0a406d`
5. `integration/e2i-dev-controlled-convergence` -> `c1a9b3f90352e83c42d79353919c7a924b0d1f6c`
6. preserve the dirty worktree state outside git refs using the local snapshot folders above

Recommended integration branch name:

1. `integration/e2i-dev-controlled-convergence`

Recommended phase checkpoint tags after each accepted wave:

1. `convergence-phase1-report-artifacts`
2. `convergence-phase2-dashboard-polish`
3. `convergence-phase3-camera-ptz-hardening`
4. `convergence-phase4-hero-ptz-ui`
5. `convergence-phase5-relay-foundation`

Recommended rollback shortcut:

1. recreate the active integration branch from `convergence-upstream-e2i-dev-2026-04-20` or the latest accepted `convergence-phase*` tag instead of hand-editing a broken phase

## Merge Buckets

### Phase 1: Safe

Goal:

Move durable AI report artifact and report-workflow improvements into `e2i-dev`.

Representative commits:

1. `8842c86` Persist AI report PDFs for Railway testing
2. `5d2ac1a` Support dedicated report artifact storage vars
3. `efa4544` Improve AI worker connection errors
4. `db89937` Finalize reports after audit PDF generation
5. `c0778eb` Guide inspectors into audit review after analysis
6. `d82608a` Show in-progress inspection reports on inspect page
7. `ca34f28` Fix API volume paths
8. `eb37369` Attached correct report name to pdfs being saved in the volume
9. `5cd8dac` Stabilize AI report artifact lifecycle and document Sprint 8 milestone
10. `8ee603e` Fail closed when AI analysis returns no payload
11. `fcc720c` Fall back to Gemini when GPT analysis returns empty
12. `d4fa293` Prefer Gemini for AI analysis by default

Why first:

1. these changes improve the core inspection workflow
2. they do not require `media-relay`
3. they already validate well in the feature worktree

### Phase 2: Medium

Goal:

Move non-relay dashboard and report-surface polish into `e2i-dev`.

Representative commits:

1. `0a79f14` Polish dashboard and admin workflow surfaces
2. `8f8b135` Unify report deletion flows and trim jobsite media MVP

Why second:

1. they improve operator-facing workflow surfaces
2. they carry normal UI risk, but not relay-service risk

### Phase 3: Medium

Goal:

Move camera and PTZ backend hardening into `e2i-dev`.

Representative commits:

1. `80f15c2` Harden Sprint 8 relay and PTZ controls

Why third:

1. it improves real camera behavior
2. it changes worker runtime and device interaction, so it should land after the report workflow is stable

### Phase 4: Medium-High

Goal:

Port the final hero and PTZ UI improvements as one curated patch instead of replaying every overlapping commit.

Representative source commits:

1. `1f43532` Add hero live and snapshot view switching
2. `366d770` Refresh hero live playback after mode changes
3. `b95d4f6` Tighten hero mode UI and remove snapshot card
4. `4e228cb` Sync hero controls with snapshot fallback
5. `e9c0b17` Refine jobsite media workspace and PTZ control UX
6. `a88aeea` Refine jobsite hero PTZ control layout

Why curated:

1. these commits overlap heavily in:
   - `app/dashboard/sites/[id]/page.tsx`
   - `components/dashboard/video-player.tsx`
2. raw cherry-picks are likely to create conflict noise and partial-state regressions
3. the safer approach is to manually port the intended final file state

### Phase 5: Dangerous

Goal:

Bring the live-relay foundation into `e2i-dev` only if the team explicitly accepts the proof-path scope.

Representative commits:

1. `fa830bf` Add Sprint 8 live relay proof path
2. `b481fe3` Stabilize live stream auth session handling
3. `86dfa82` Add relay availability and metrics
4. `456750d` Monitor relay live session health
5. `dc50ce1` Supervise relay publisher session restarts

Why gated:

1. this adds:
   - `media-relay`
   - app live proxy routes
   - live session cookies
   - relay metrics and health assumptions
2. the feature remains an env-gated one-camera proof path, not a generalized rollout

### Phase 6: Keep Isolated

Goal:

Leave transport experiments and narrow relay tuning work on `feature/sprint-8-jobsite-streaming` unless explicitly promoted later.

Representative commits:

1. `7141067` Add WebRTC hero path with HLS fallback
2. `ca5c4e3` Configure relay WebRTC ICE settings
3. `8a0ccaa` Add Reolink FLV as alternate relay ingest mode
4. `152183b` Normalize FLV ingest output cadence
5. `35d0eac` Harden FLV ingest against real-time drift
6. `6982463` Revert "Harden FLV ingest against real-time drift"

Why isolated:

1. these are experiment-heavy and operationally sensitive
2. they are not good default baseline material for `e2i-dev`

## Execution Procedure

### Phase 0: Baseline Preparation

1. `git fetch upstream --prune` in both worktrees before any convergence wave.
2. Re-check divergence counts before starting work.
3. Create or refresh local anchor tags.
4. Start the integration branch from `upstream/e2i-dev`, not from a dirty local worktree.

### For Each Convergence Phase

1. Create or reset `integration/e2i-dev-controlled-convergence` from updated `upstream/e2i-dev`.
2. Bring over only the files or commits assigned to that phase.
3. Run:
   - `pnpm test`
   - `pnpm lint`
4. Update docs if the delivered behavior changed.
5. Tag the accepted integration checkpoint.
6. Merge that phase into `e2i-dev` only after tests, lint, and stakeholder review pass.
7. Merge updated `e2i-dev` back into `feature/sprint-8-jobsite-streaming`.
8. Re-measure branch divergence before starting the next phase.

## Rollback Rules

1. If a phase fails, return to the last accepted phase tag instead of hand-editing the branch back into shape.
2. If only the active integration branch is affected, delete and recreate it from the last clean anchor.
3. Never stack a new phase on top of a red or disputed integration phase.
4. If hero/PTZ UI changes regress jobsite media behavior, stop before Phase 5 and keep relay work isolated.
5. If relay runtime behavior remains unstable, do not promote Phase 5 into `e2i-dev`.

## Acceptance Gates

Every accepted phase should satisfy all of the following:

1. branch compiles and lints cleanly
2. unit tests pass
3. docs describe the delivered behavior accurately
4. runtime scope is still clear to the next team
5. rollback tag exists

## Recommended Immediate Next Steps

1. tag the current local worktree anchors
2. tag the current local upstream ref anchors
3. create `integration/e2i-dev-controlled-convergence` from `upstream/e2i-dev`
4. execute Phase 1 first
5. do not begin relay-foundation promotion until after Phases 1 through 4 are either accepted or explicitly deferred
