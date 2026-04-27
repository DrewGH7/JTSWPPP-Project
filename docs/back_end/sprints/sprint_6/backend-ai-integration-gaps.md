# Sprint 6 Backend AI Integration Gaps

Last updated: March 27, 2026
Branch context: `e2i-dev`
Status: backend technical-gap breakdown for the currently deployed AI audit flow
Scope: service architecture, persistence, security, deployment, and camera-integration gaps in the current AI sidecar

## Purpose

This document isolates the backend and service-side technical gaps in the currently deployed AI integration so Sprint 6 work can be planned against concrete system weaknesses instead of general concerns.

Companion reference:

1. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`
2. `docs/back_end/sprints/sprint_6/backend-db-api-audit.md`
3. `docs/back_end/sprints/sprint_7/backend-camera-data-lifecycle-strategy.md`

## Current Backend Baseline

The deployed backend AI flow currently consists of:

1. a Python FastAPI sidecar under `AI-Integration/`
2. `POST /audit-image` for image analysis
3. `POST /generate-report` for PDF generation
4. existing JT-SWPPP report routes under `app/api/reports`
5. a browser redirect from `Inspect` into `/audit`

The AI service uses GPT-4o by default and can optionally use Gemini.

## Backend Technical Gaps

### 1. The AI sidecar is outside the main auth boundary

Current issue:

1. FastAPI endpoints do not consume JT-SWPPP auth sessions
2. sidecar requests do not enforce company, site, or report access
3. the sidecar currently accepts requests without inheriting the app's RBAC model
4. CORS is broadly open

Impact:

1. the AI analysis path is not protected by the same authorization model as the rest of the product
2. the service boundary is weak for a multi-tenant application

### 2. AI outputs are not durably bound to report records

Current issue:

1. the sidecar does not appear to receive a canonical `report_id`
2. the sidecar does not persist AI findings into the main DB model
3. generated PDFs are returned to the browser without a clear backend attachment step
4. current `reports` workflow state is not enriched with AI findings or artifact metadata

Impact:

1. the AI workflow is not yet a first-class part of the report lifecycle
2. later review, finalization, and publication steps lack durable provenance

### 3. The sidecar relies on shared mutable files

Current issue:

1. `car_schema.json` is overwritten during report generation
2. `JTSWPPP_Final_Report.pdf` uses a single shared filename
3. uploaded images are staged as temporary local files with simple names

Impact:

1. concurrent users can collide
2. repeated runs can overwrite earlier artifacts
3. the service is not safe for scaled or concurrent production usage

### 4. The deployment contract is incomplete in version control

Current issue:

1. `railway.toml` documents only the Node app pre-deploy migration
2. the repo does not codify how the Python sidecar is started in deployment
3. the repo does not codify how `wkhtmltopdf` is installed for `pdfkit`
4. the frontend-to-sidecar routing contract depends on environment configuration not fully documented in the main deploy path

Impact:

1. deployment behavior is implicit rather than portable
2. it is difficult to verify that local, Railway, and teammate environments are equivalent

### 5. The Python service is working-directory sensitive

Current issue:

1. the code uses relative paths for the font, template, and schema files
2. that works only if the service is started from the expected folder
3. no robust path-resolution layer exists in the deployed branch

Impact:

1. service behavior can break depending on process launch location
2. deployment and local execution are brittle

### 6. The current data model is too thin for AI audit persistence

Current issue:

1. no dedicated AI findings or inspection submission model exists
2. no durable mapping exists between analyzed image set and report record
3. no durable mapping exists between AI-generated findings and later inspector edits
4. current report routes are still oriented around lifecycle state and a file path

Impact:

1. the current data model cannot fully support auditability or resumable AI-assisted inspections
2. using only transient payloads or generic JSON will become costly as the workflow grows

### 7. No durable artifact storage contract exists

Current issue:

1. generated PDFs are not clearly stored in durable object storage
2. uploaded source images are not clearly stored durably
3. there is no explicit artifact metadata model for source images, generated outputs, or versions

Impact:

1. the AI workflow cannot yet serve as a robust operational record
2. public-report publication remains loosely coupled to local generation behavior

### 8. No camera-ingestion backend contract exists yet

Current issue:

1. the AI sidecar accepts manually uploaded files only
2. it does not consume camera ids, camera snapshots, or stored site-photo references
3. it does not know which jobsite camera produced which image
4. no pipeline exists for scheduled snapshot analysis

Impact:

1. the AI service is not yet integrated with the camera model
2. future camera-analysis work has no current backend contract to extend

### 9. No camera-control provider boundary exists yet

Current issue:

1. the current codebase has placeholder PTZ UI
2. there are no backend PTZ or provider routes in the deployed branch
3. no provider abstraction exists for issuing camera control commands safely

Impact:

1. camera analysis and camera control are still separate future concerns
2. the AI sidecar cannot yet be meaningfully coordinated with camera control operations

### 10. Observability and auditability are minimal

Current issue:

1. no durable audit trail exists for AI requests
2. no run metadata is stored for which provider or prompt produced a result
3. no structured logging or trace model exists for AI analysis runs

Impact:

1. support, debugging, and stakeholder validation are harder
2. model output cannot be explained or audited cleanly later

## Recommended Backend Resolution Order

1. Place the AI service behind an authenticated application-controlled boundary.
2. Introduce a durable report-aware persistence contract for AI findings and artifacts.
3. Replace shared mutable files with unique per-run artifacts.
4. Codify deployment and runtime assumptions for the Python service in version control.
5. Define a first-class image-ingestion contract tied to site, report, and camera.
6. Treat PTZ and provider control as a separate follow-on integration.

## Immediate Sprint 6 Backend TODOs

1. decide whether the AI sidecar should remain a separate service or be fronted by internal Next API routes
2. define the first persisted AI payload model
3. define how generated PDFs are stored and linked back to reports
4. define how source images are stored and linked back to sites, reports, and cameras
5. remove shared global file mutation from the current Python workflow
6. document the real production deploy path for the sidecar and `wkhtmltopdf`
7. define the first camera-snapshot ingestion interface before PTZ work begins

## Summary

The backend AI integration in deployed `e2i-dev` is useful as a proof of concept and workflow seed, but it still has major gaps in:

1. auth and RBAC alignment
2. persistence
3. storage
4. concurrency safety
5. deployment codification
6. camera integration
7. auditability

Sprint 6 should treat the current sidecar as a working prototype embedded in the deployed branch, not as the final backend architecture.
