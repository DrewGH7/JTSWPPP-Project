# Sprint 6 AI Integration State

Last updated: March 27, 2026
Branch context: `e2i-dev`
Status: assessment baseline for Sprint 6 planning
Scope: current deployed AI sidecar state, congruence with the existing JT-SWPPP workflows, and the recommended path for report and camera integration

## Purpose

This document records the current state of the AI integration as it exists in the deployed `e2i-dev` branch after syncing local development to the latest remote branch tip.

Use this document to answer these questions:

1. Is the teammate AI integration actually present in the current deployed branch?
2. How does the current AI flow work end to end?
3. What parts of the current AI flow align with the Sprint 5 report and RBAC architecture?
4. What parts are still disconnected, unsafe, or incomplete?
5. What should Sprint 6 do next before deeper camera analysis or camera control work begins?

Companion documents:

1. `docs/front_end/sprints/sprint_6/frontend-ai-integration-gaps.md`
2. `docs/back_end/sprints/sprint_6/backend-ai-integration-gaps.md`
3. `docs/back_end/sprints/sprint_6/backend-db-api-audit.md`
4. `docs/front_end/sprints/sprint_6/frontend-db-api-wiring-gaps.md`
5. `docs/back_end/sprints/sprint_7/backend-camera-data-lifecycle-strategy.md`
6. `docs/front_end/sprints/sprint_7/frontend-camera-ai-workflow-strategy.md`

## Branch And Merge Reality

The current deployed `e2i-dev` branch already contains the AI branch history.

Confirmed branch state:

1. local `e2i-dev` was synced to `origin/e2i-dev` at commit `de74777`
2. `origin/feature/ai-integration-drew` is at commit `6498b28`
3. `origin/e2i-dev` contains merge commit `db416bc`
4. `db416bc` is `Merge pull request #14 from jt-swppp/feature/ai-integration-drew`

Implication:

1. the AI branch is already merged into deployed `e2i-dev`
2. current AI analysis must be performed against deployed `e2i-dev`, not against the older standalone AI branch alone
3. the task is no longer "merge the AI branch"
4. the task is now "assess the merged AI implementation and reconcile it with current workflow architecture"

## Current Deployed AI Surface

The following AI-related files are present in deployed `e2i-dev`:

1. `AI_SETUP.md`
2. `AI-Integration/api.py`
3. `AI-Integration/main.py`
4. `AI-Integration/template.html`
5. `AI-Integration/car_schema.json`
6. `AI-Integration/requirements.txt`
7. `app/audit/page.tsx`
8. `app/dashboard/inspect/page.tsx`

The current AI feature is therefore real code in the deployed branch, not just documentation or a local-only reference branch.

## Current Deployed AI Workflow

The deployed AI flow currently works like this:

1. A user initiates a report from `Dashboard > Inspect`.
2. `app/dashboard/inspect/page.tsx` creates a report through the current report API.
3. After successful report initiation, the page redirects the browser to `/audit`.
4. `/audit` lets the user upload one or more local image files manually.
5. The audit page sends those files to a separate AI endpoint using `fetch(${process.env.NEXT_PUBLIC_API_URL}/audit-image)`.
6. The Python FastAPI sidecar analyzes the uploaded images with GPT-4o by default, or Gemini if configured differently.
7. The AI returns checklist results, a correction summary, weather text, and OCR-like timestamp text.
8. The user can edit the generated inspection answers and metadata in the browser.
9. The audit page sends the final edited payload to `generate-report`.
10. The FastAPI sidecar renders a PDF and returns it as a file response to the browser.

## Current Strengths

The current deployed AI integration already provides useful groundwork:

1. There is a real human-in-the-loop audit UI at `/audit`.
2. The sidecar accepts multiple images and analyzes them together.
3. The generated result uses the same 24-question SWPPP-style checklist structure every time.
4. The user can correct AI answers before final report generation.
5. The AI service already supports PDF generation.
6. `Inspect` now has a concrete handoff into the AI workflow instead of leaving report initiation as a dead-end.

## Congruence With Current App Architecture

There are a few areas where the AI sidecar already aligns directionally with the current product:

1. The AI flow starts from the existing report workflow entry point in `Inspect`.
2. The flow is inspector-oriented and conceptually matches the MVP's "AI verification workspace" direction.
3. The end result is still a PDF artifact, which matches the product's public-report direction.
4. The app already contains report lifecycle routes, role permissions, and site access rules that can eventually host AI-generated outputs cleanly.

These are the strongest integration anchors already present in `e2i-dev`.

## Key Mismatches And Gaps

The current AI sidecar is not yet integrated cleanly with the current application architecture.

### 1. The AI flow is not durably tied to the report record

Current behavior:

1. `Inspect` creates a report record first
2. browser then redirects to `/audit`
3. `/audit` does not receive or persist a `report_id`
4. `/audit` does not receive or persist a `site_id`
5. the AI-generated result is not saved back into the current `reports` workflow model

Implication:

1. the current AI flow is adjacent to the report lifecycle, not embedded within it
2. generated output and edits are not durably associated with the report record created by the app

### 2. The AI sidecar is unauthenticated

Current behavior:

1. the FastAPI endpoints `audit-image` and `generate-report` do not enforce JT-SWPPP auth
2. the sidecar CORS policy is effectively open to all origins
3. the current Next.js proxy protects `/api/*` only, not `/audit`
4. `/audit` itself is not under `/dashboard` and is not obviously protected by route middleware

Implication:

1. the AI path is not currently aligned with the app's RBAC model
2. the AI service does not currently inherit site, company, or report access constraints from the main application

### 3. The current runtime wiring is fragile

Current behavior:

1. `/audit` calls `${process.env.NEXT_PUBLIC_API_URL}/audit-image`
2. `/audit` calls `${process.env.NEXT_PUBLIC_API_URL}/generate-report`
3. `.env.example` documents `NEXT_PUBLIC_API_URL` mainly as a same-origin `/api` override pattern
4. there are no Next API routes for `/api/audit-image` or `/api/generate-report`
5. the repo `railway.toml` does not define a Python sidecar start command

Implication:

1. the AI integration depends on environment-specific runtime knowledge not codified in the repo
2. the deploy contract for the Python service is not fully represented in version control

### 4. The Python service uses shared mutable files

Current behavior:

1. `car_schema.json` is overwritten during PDF generation
2. `JTSWPPP_Final_Report.pdf` is generated using a single fixed output name
3. temporary image files are written directly to disk

Implication:

1. concurrent usage can cause collisions
2. one user's report generation can interfere with another user's run
3. the sidecar is not safe as a multi-user production workflow in its current form

### 5. The current Python file handling is working-directory sensitive

Current behavior:

1. `main.py` loads `template.html` from the current working directory
2. `api.py` references `CedarvilleCursive-Regular.ttf` by relative path
3. `api.py` reads and writes `car_schema.json` by relative path

Implication:

1. local setup may work when launched from `AI-Integration`
2. alternative process managers or deployment contexts can break file resolution

### 6. The AI flow is not yet camera-aware

Current behavior:

1. `/audit` expects manual local file upload
2. it does not pull from assigned jobsite cameras
3. it does not reference camera records from the current DB
4. it does not consume snapshots or thumbnails from `cameras`

Implication:

1. the current AI system is photo-upload based
2. it is not yet integrated with live camera analysis or scheduled snapshot analysis

## Camera Integration Readiness

The current application has useful camera foundations:

1. `cameras.site_id` is the canonical assignment model
2. cameras can be created, edited, reassigned, and deleted
3. the jobsite page already supports multi-camera display
4. the video player already reserves a PTZ control surface

But the current AI sidecar does not yet use those foundations.

What is missing for AI camera analysis:

1. a way to select one or more assigned cameras for an audit run
2. a persisted snapshot model or snapshot fetch contract
3. a stable file/object storage layer for image inputs and report outputs
4. a DB-level link between analyzed image set, camera ids, site id, and report id

What is missing for camera control:

1. provider-specific PTZ command routes
2. stream-provider integration
3. camera provisioning metadata such as fixed IP and credentials handling
4. a permissioned service boundary between UI PTZ controls and camera hardware

## Deployment Assessment

The current AI implementation should be treated as partially deployed, not fully production-hardened.

What is present:

1. AI code exists in `e2i-dev`
2. AI dependencies are listed in `AI-Integration/requirements.txt`
3. `Inspect` is linked to `/audit`

What is not codified well enough in the repo:

1. how Railway starts the Python sidecar
2. how the frontend reaches that sidecar in production
3. how `wkhtmltopdf` is installed and made available for `pdfkit`
4. how generated PDFs and uploaded images are stored durably

## Recommended Sprint 6 Strategy

### Phase 1: Assess And Stabilize The Current AI Flow

1. confirm how the deployed environment actually serves the FastAPI sidecar
2. document the exact env vars in use for production AI routing
3. verify whether `/audit` is intentionally public or needs auth gating immediately
4. verify whether the AI flow is currently used operationally or only as a staging path

### Phase 2: Move AI Behind The App's Auth And Report Model

1. pass `report_id` and `site_id` into the audit workflow explicitly
2. save AI output back to the current report lifecycle instead of using only transient browser state
3. introduce an internal authenticated boundary between the Next app and the AI worker
4. stop relying on open cross-origin browser calls directly to the sidecar

### Phase 3: Make PDF Generation Safe

1. stop overwriting shared `car_schema.json`
2. stop using a single fixed PDF output filename
3. store generated artifacts with unique identifiers
4. persist artifact references back to the report record

### Phase 4: Introduce Camera Analysis Properly

1. start with jobsite-camera snapshot selection, not live-stream inference
2. bind selected camera snapshots to a report
3. persist which cameras contributed to an audit
4. add durable image storage and retrieval

### Phase 5: Treat Camera Control As A Separate Integration

1. do not mix PTZ/provider control work into the same first AI refactor
2. design provider adapter boundaries separately
3. keep image analysis and camera control as adjacent but distinct systems

## Immediate Sprint 6 TODOs

1. map the current deployed `/audit` path to the authenticated JT-SWPPP role model
2. determine whether `/audit` should stay as a standalone route or become a report-specific route such as `/dashboard/inspect/[reportId]/audit`
3. define how AI findings should be stored:
   - temporary structured JSON on `reports.metadata`
   - or a dedicated inspection findings model
4. define a durable file strategy for:
   - uploaded images
   - generated PDFs
5. add a clear handoff contract from `Inspect` into AI audit with `site_id`, `report_id`, and possibly assigned inspector context
6. evaluate whether a Next API proxy/service layer should front the Python sidecar instead of direct browser fetches
7. define the first camera-analysis milestone as snapshot ingestion from assigned jobsite cameras

## Summary

The deployed `e2i-dev` branch does contain the teammate AI integration, but it is currently:

1. merged into the branch
2. only partially integrated into the existing report workflow
3. not yet aligned with the app's auth and RBAC model
4. not yet tied cleanly to current camera data and camera-control architecture
5. not yet safe enough to treat as a final production architecture

The right Sprint 6 goal is not to re-merge the AI branch.

The right Sprint 6 goal is to:

1. stabilize the merged AI sidecar
2. bind it to the authenticated report lifecycle
3. make artifact generation durable
4. prepare a camera-analysis contract before camera-control work begins
