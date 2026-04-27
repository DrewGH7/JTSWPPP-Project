# Sprint 9 Frontend e2i-dev Railway Staging Runbook

## Objective

Record the Railway staging procedure that was used to validate the reconciled `e2i-dev` baseline without disrupting the earlier production proof run on `feature/sprint-8-jobsite-streaming`.

## Outcome

Current status:

1. `e2i-dev` was validated on Railway after the reconciliation merge
2. the deployment showed no apparent issues during the smoke pass
3. this runbook remains useful as the baseline procedure for future `e2i-dev` staging checks

## Historical Deployment Split

As of the first staging pass:

1. production web deploy branch remained `feature/sprint-8-jobsite-streaming`
2. the staging validation branch was `staging/e2i-dev-railway-smoke`
3. repo-root `railway.toml` controlled the web service pre-deploy migration behavior
4. `camera-worker/railway.toml` controlled the camera worker service
5. `media-relay/railway.toml` remained a separate live-relay service concern

## Railway Environment Strategy

Use a duplicated Railway environment instead of re-pointing the current production environment.

Recommended setup:

1. duplicate the current production Railway environment
2. keep the production environment unchanged on its current branch
3. in the duplicated environment, change the `web` service trigger branch to the staging candidate branch
4. if PTZ or snapshot verification is part of the test, also change the `camera-worker` service trigger branch to that same staging candidate branch
5. leave `media-relay` unchanged unless live-stream validation is explicitly in scope for the staging pass

## Why Relay Was Out Of Scope For The First Staging Pass

The first Railway pass for reconciled `e2i-dev` was meant to confirm the stabilized baseline:

1. auth and dashboard surfaces
2. report artifact generation and delivery
3. snapshot-backed camera surfaces
4. PTZ worker handoff

It did not need to expand scope into the live-relay proof path for the baseline confirmation to be valuable.

## Service Settings To Review

### Web service

1. GitHub trigger branch should match the staging candidate branch
2. config source stays repo-root `railway.toml`
3. `preDeployCommand` should remain `pnpm run db:migrate`
4. no Playwright or browser-install steps should be introduced

### Camera worker service

1. GitHub trigger branch should match the staging candidate branch when snapshot/PTZ validation is in scope
2. config source stays `camera-worker/railway.toml`
3. internal URL contract should remain `http://camera-worker.railway.internal:8080`

### Media relay service

1. leave the service branch unchanged for baseline smoke passes unless live-stream validation is explicitly part of the test
2. only retarget it when the team wants a dedicated relay-specific staging exercise

## Required Variables To Recheck In The Duplicated Environment

Before deploying staging, confirm the duplicated environment still carries the expected values for:

1. `DATABASE_URL`
2. `JWT_SECRET`
3. `NEXT_PUBLIC_APP_URL` or `APP_URL`
4. `RAILWAY_PUBLIC_DOMAIN`
5. `AI_WORKER_URL`
6. `CAMERA_WORKER_URL`
7. `CAMERA_WORKER_TOKEN`
8. report artifact storage variables
9. any camera-worker bucket and credential variables

## Smoke Test Checklist

After the staging environment deploys:

1. log in and confirm the dashboard loads
2. open management and jobsites pages
3. verify at least one saved snapshot renders on the jobsite page
4. verify PTZ controls send successfully through the app path
5. create or open an inspection report
6. run AI analysis if the staging environment has the worker configured
7. generate a report artifact and verify the authenticated report content route
8. verify finalized/public report surfaces still behave correctly
9. check Railway deploy logs for migration, startup, and worker connectivity failures

## Rollback

If a future staging test fails:

1. leave production untouched
2. switch the duplicated environment service branch back to its previous value, or delete the duplicated environment entirely
3. record the failing service, branch SHA, and log signature before making another staging attempt

## Exit Criteria

This staging procedure is complete when:

1. the duplicated Railway environment deploys successfully
2. the web app smoke checklist passes
3. snapshot and PTZ paths are confirmed if they were included in scope
4. docs are updated to reflect the result of the Railway validation
