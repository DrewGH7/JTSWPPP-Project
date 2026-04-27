# JT SWPPP

JT SWPPP is a Next.js 16 + React 19 + TypeScript application for SWPPP jobsite management, inspection workflow, AI-assisted report generation, camera operations, and controlled public access to finalized reports.

## Branch Context

This workspace copy currently tracks `e2i-dev`.

`e2i-dev` absorbed the reconciled Sprint 8 working branch on `2026-04-20` at merge commit `6d6f6c8`, so the current baseline now includes the live-stream proof path along with the report-artifact, snapshot, and PTZ work.

Railway validation note:

1. `e2i-dev` has now been smoke-tested on Railway with no apparent issues after the reconciliation merge and doc refresh.

Current implemented surfaces in this branch:

1. DB-backed auth with access and refresh cookies plus RBAC for `super_admin`, `admin`, `inspector`, and `general_contractor`
2. Jobsite lifecycle, management, pending, inspect, and jobsites dashboard routes
3. Audit workspace AI analysis through the Python `AI-Integration` worker
4. Durable report artifact storage through app-owned authenticated and public content routes
5. Camera snapshot and PTZ flows through `camera-worker`
6. An env-gated one-camera HLS live-view proof path through `media-relay`, with saved-snapshot fallback on the jobsite hero

Still in progress or intentionally deferred:

1. structured persistence of finalized inspection answers for KPI and compliance derivation
2. multi-camera live-relay mapping and broader camera verification workflows
3. separation of camera creation success from camera verification and bootstrap success
4. fully stable live-stream operation across the current Reolink, router, and cellular first-mile path

## Read This First

These files are the highest-signal starting points for the current branch:

1. [README.md](./README.md)
2. [AI_SETUP.md](./AI_SETUP.md)
3. [camera-worker/README.md](./camera-worker/README.md)
4. [media-relay/README.md](./media-relay/README.md)
5. [Controlled Convergence Rollout Archive](./docs/front_end/sprints/sprint_9/controlled-convergence-e2i-dev-rollout.md)
6. [Sprint 8 Backend Status Checkpoint](./docs/back_end/sprints/sprint_8/backend-sprint-8-status-checkpoint.md)
7. [Sprint 9 Backend Live Stream Current State And Handoff](./docs/back_end/sprints/sprint_9/backend-live-stream-current-state-and-handoff.md)
8. [Sprint 8 Frontend Status Checkpoint](./docs/front_end/sprints/sprint_8/frontend-sprint-8-status-checkpoint.md)
9. [Sprint 9 Frontend Camera Creation Stabilization Plan](./docs/front_end/sprints/sprint_9/frontend-camera-creation-stabilization-plan.md)
10. [Sprint 9 Frontend e2i-dev Railway Staging Runbook](./docs/front_end/sprints/sprint_9/frontend-e2i-dev-railway-staging-runbook.md)

Historical note:

- [CLEANUP_SUMMARY.md](./CLEANUP_SUMMARY.md) is archival and should not be treated as the current source of truth.

## Current Operations

The repo is split into distinct runtime responsibilities:

1. the web app owns auth, RBAC, jobsite and report APIs, and all browser-facing routes
2. `AI-Integration` owns image analysis and PDF generation; browsers never call it directly
3. `camera-worker` owns backend-only snapshot and PTZ access
4. `media-relay` owns the current one-camera live-stream proof path and is always accessed through app proxy routes
5. saved snapshots remain the default evidence and fallback path when live playback is unavailable

## Local Development

### Core app

1. Copy `.env.example` to `.env.local`.
2. Set at minimum:
   - `DATABASE_URL`
   - `JWT_SECRET`
   - `NEXT_PUBLIC_APP_URL`
3. For backend-integrated testing, set:
   - `NEXT_PUBLIC_USE_MOCK_DATA="false"`
4. Install dependencies:

```bash
pnpm install
```

5. Apply local migrations:

```bash
pnpm run db:migrate:local
pnpm run db:migrate:status:local
```

6. Start the app:

```bash
pnpm run dev
```

### Optional sidecars

1. Follow [AI_SETUP.md](./AI_SETUP.md) to run the AI worker.
2. Follow [camera-worker/README.md](./camera-worker/README.md) when testing snapshot or PTZ flows.
3. Follow [media-relay/README.md](./media-relay/README.md) when testing the live-view proof path.

### Useful Commands

```bash
pnpm run dev
pnpm run lint
pnpm test
pnpm run db:migrate:local
pnpm run db:migrate:status:local
```

## Known Gaps

1. `Users.sites_assigned` is still the transitional assignment source of truth.
2. The system does not yet store `assigned_at`, `assigned_by`, or assignment history.
3. Inspection due logic is intentionally provisional until PM confirms cadence rules.
4. Public QR behavior is represented by stable public report routes, but QR asset generation is not finalized.
5. Finalized report publication still depends on a valid report file path; the AI storage pipeline is not complete.
6. Some downstream pages assume richer location/jobsite metadata than the contractor new-project form currently captures.
7. The camera streams comming across the internet may not be encrypted. 


## Future Feature Ideas

1. Construction Site Swppp Sign Generation with autofilled info
2. Web link to indiviual Cameras and routers for configuration, only availbe to admins, and still require login for both camera and router   
3. VPN between camera and cloud services
4. Multiple Cameras on the same router.
5. Sort Dynamic Camera Adding to config files    
6. Access through the website to Footage stored locally to the camera's SD Card. 
7. CRUD presets positions for cameras via ReoLinkApi and connect to Website
8. Although Power over Ethernet(PoE) is not availble on the IR302 Router. The cameras do support it and you could use a PoE Injector to power the cameras.  

1. Finalized `inspection_report` answers are not yet durably stored in a structured analytics-friendly form.
2. `sites.compliance_score` is still not derived from finalized inspection answers.
3. The live relay remains an env-mapped one-camera proof path, not a generalized multi-camera rollout.
4. Camera creation still couples create success and verification too tightly in the management workflow.
5. The current Reolink live path is still sensitive to upstream router, cellular, and source instability.
