# Sprint 7 Backend Camera Data Lifecycle Strategy

Last updated: April 4, 2026
Branch context: Sprint 7 camera/media baseline merged into `e2i-dev@e5ff2dd`
Status: strategy baseline for Sprint 7 camera-to-AI implementation planning
Scope: Reolink camera ingestion, snapshot capture, storage, backend service boundaries, Railway deployment options, and AI/report integration

## Purpose

This document defines the recommended backend architecture for moving camera data from a physical Reolink camera into the JT-SWPPP product, then into AI-assisted inspection workflows.

Use this document to answer these questions:

1. What does the camera data lifecycle need to look like end to end?
2. What parts of that lifecycle already exist in the current codebase?
3. Which service boundaries should live in the web app versus a worker or sidecar?
4. Which Railway features are a good fit for this workflow?
5. What should Sprint 7 implement first?

Companion references:

1. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`
2. `docs/back_end/sprints/sprint_6/backend-ai-integration-gaps.md`
3. `docs/back_end/sprints/sprint_6/backend-db-api-audit.md`
4. `docs/front_end/sprints/sprint_7/frontend-camera-ai-workflow-strategy.md`

## Current Backend Baseline

The current deployed branch already has camera records, camera assignment, and a photo-upload AI prototype, but it does not have a real camera snapshot pipeline.

From a rollout perspective, this is a good starting point because the backend already has the right business seams:

1. site ownership
2. report ownership
3. camera ownership
4. an existing AI worker shape

The missing pieces are mostly trust-boundary, storage, and artifact-provenance gaps rather than a total lack of report or camera workflows.

Important product distinction:

1. live video is only required on the individual jobsite page hero camera portal
2. AI report generation still needs stable still-image inputs
3. therefore live stream delivery and AI snapshot capture should share camera metadata, but they should not be treated as the same pipeline

### What exists today

1. `cameras` stores assignment and display fields:
   - `site_id`
   - `name`
   - `location`
   - `status`
   - `thumbnail_url`
   - `last_active`
   - `compliance_status`
   - `"CameraLink"`
2. `photos` exists, but it is not used as a systematic snapshot-ingestion pipeline.
3. `sites.camera_uuids` is a denormalized cache rebuilt from `cameras.site_id`.
4. `VideoPlayer` displays either a `streamUrl` derived from `"CameraLink"` or a static image.
5. The AI workflow at `/audit` accepts manual file upload only.
6. The current AI sidecar does not consume `camera_id`, `site_id`, or `report_id` in a durable way.
7. Manager-initiated inspection reports now rely on the backend to resolve the assigned inspector from the jobsite assignment when exactly one active inspector is assigned.
8. Additional pending-workspace project details now persist through `sites.metadata` rather than dedicated schema columns.
9. `Inspected By` is intentionally not treated as pending-site data and should instead be captured later in the report sign-off workflow.

### What does not exist yet

1. No service captures snapshots from Reolink cameras.
2. No durable snapshot object storage contract exists.
3. No table maps snapshots to reports or AI runs.
4. No internal authenticated route exists for requesting snapshot capture.
5. No provider adapter exists for Reolink-specific capture or PTZ commands.

## Current Site Metadata Handling Rationale

The current local branch now carries more project-detail fields on the pending page, including owner, contractor of record, secondary contact details, permit details, title, and local jurisdiction.

These values currently persist under `sites.metadata` instead of dedicated columns.

That is the preferred handling for the current stage of the product because:

1. these fields are supplemental project metadata rather than core site identity fields
2. the app already has a working, backend-supported `metadata` merge path on both save and approve flows
3. the field set is still evolving and may change again with stakeholder feedback
4. using `metadata` avoids forcing a schema migration while the shape is still fluid
5. it keeps backward compatibility for older site rows that do not have these keys
6. it avoids widening the current DB contract while the live hosted schema is still carrying some legacy drift

What remains first-class site data:

1. `name`
2. `location`
3. `project_manager`
4. `phone`
5. `start_date`
6. `estimated_completion`
7. `site_contact_name`
8. `site_contact_phone`
9. `site_contact_email`

What is currently best treated as metadata:

1. project owner
2. contractor of record
3. other site contact and phone
4. permit number and expiration
5. local jurisdiction
6. report sign-off title until or unless user-profile/report-signoff modeling is widened later

Important caveat:

1. `metadata` is the best current implementation seam, not necessarily the forever model
2. if these fields become heavily queried, filtered, exported, or operationally mandatory, the stable ones should later be promoted into dedicated columns

## Summary Rationale For The Camera Rollout

The recommended rollout is snapshot-first because it uses the strongest parts of the current backend while containing the biggest security exposures.

Why this is the best current route:

1. the current AI worker already expects still-image inputs
2. the current report workflow already provides the right ownership model once `report_id` and `site_id` are enforced
3. a backend-only snapshot capture path is much easier to secure than a browser-visible live-control path
4. bucket-backed snapshots are easier to retain, audit, and attach to reports than transient live stream frames
5. the team can prove value with one narrow, authenticated capture route before adding PTZ or live streaming complexity

## Phase 0 Contract Carryovers

The older Sprint 7 Phase 0 contract has now been folded into this backend strategy.

The original contract decisions that still govern the backend are:

1. the browser should not call Reolink directly or hold raw camera credentials
2. the web app remains the authenticated control plane
3. canonical storage is still:
   - bucket or object storage for image bytes and generated artifacts
   - Postgres for metadata and ownership state
4. the core evidence seam still centers on:
   - `camera_snapshots`
   - `report_snapshot_selections`
   - `report_ai_runs`
5. `camera-worker` remains the right sidecar boundary for provider-specific capture, PTZ, and storage-object operations
6. live operational viewing and stored report evidence remain intentionally separate concerns

The implementation has since expanded that contract with:

1. encrypted per-camera credentials
2. curation state through `visibility_state`
3. snapshot tombstones plus cleanup-status tracking
4. Audit-first snapshot evidence selection
5. summary and preview routes for frontend hydration

## Current Camera Worker Validation

The current local branch now has a working MVP scaffold for the backend camera worker.

What is implemented:

1. a FastAPI `camera-worker`
2. a protected `POST /capture/reolink` endpoint
3. Reolink CGI login and token-authenticated `Snap` capture
4. S3-compatible upload support
5. app-side snapshot route wiring in `POST /api/cameras/[id]/snapshot`
6. a service-level `camera-worker/railway.toml` deployment config

What has been validated against a reachable live camera:

1. the device web interface is reachable
2. CGI `Login` succeeds with the corrected credentials
3. the camera returns a valid token
4. token-authenticated `Snap` returns a real `image/jpeg` payload
5. the Railway `camera-worker` service is deployed and healthy
6. the web app reaches the worker successfully over `http://camera-worker.railway.internal:8080`
7. the worker uploads the captured snapshot to the configured Railway bucket
8. the app persists a `camera_snapshots` row in Postgres with real capture metadata
9. a real `POST /api/cameras/[id]/snapshot` request now returns `201`
10. the web app now proxies stored snapshot bytes through `GET /api/snapshots/[id]/content`

What this means:

1. the current implementation path is viable for the MVP
2. Railway service and storage wiring are now proven for the first tested camera
3. the app now has the first backend-supported retrieval path for stored snapshot display
4. the next backend step is to extend that retrieval path into report snapshot selection and broader artifact diagnostics

## Railway Deployment Baseline

The earlier standalone Railway setup checklist now lives here.

Recommended service shape:

1. `web`
2. `camera-worker`
3. `ai-worker`
4. `postgres`
5. `bucket`

Camera-worker deployment baseline:

1. root directory: `camera-worker`
2. Config-as-Code path: `/camera-worker/railway.toml`
3. install command: `pip install -r requirements.txt`
4. start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`

Important worker deployment rule:

1. do not let the worker inherit the repo-root `railway.toml`
2. otherwise it will try to run the web-app predeploy migration path

Current required worker environment groups:

1. worker auth:
   - `CAMERA_WORKER_TOKEN`
2. camera defaults and compatibility flags:
   - `REOLINK_HOST`
   - `REOLINK_PORT`
   - `REOLINK_USERNAME`
   - `REOLINK_PASSWORD`
   - `REOLINK_CHANNEL`
   - `REOLINK_USE_HTTPS`
   - `REOLINK_TIMEOUT_SECONDS`
   - `REOLINK_ALLOW_CREDENTIAL_QUERY_FALLBACK`
3. storage:
   - `SNAPSHOT_STORAGE_BUCKET`
   - `STORAGE_KEY_PREFIX`
   - `AWS_ACCESS_KEY_ID`
   - `AWS_SECRET_ACCESS_KEY`
   - `AWS_REGION`
   - `S3_ENDPOINT_URL`
   - `S3_FORCE_PATH_STYLE`

Current required web-service environment groups:

1. worker integration:
   - `CAMERA_WORKER_URL`
   - `CAMERA_WORKER_TOKEN`
2. storage:
   - `SNAPSHOT_STORAGE_BUCKET`

Important Railway networking notes:

1. the internal worker URL must include the port:
   - `http://camera-worker.railway.internal:8080`
2. use `http`, not `https`, on Railway private networking
3. do not rely on Railway volumes for canonical snapshot storage
4. buckets remain the durable store even though they are not on the private network

Operational verification order:

1. worker health endpoint responds
2. `POST /capture/reolink` succeeds through authenticated web-to-worker calls
3. bucket upload succeeds
4. `camera_snapshots` row is created
5. app retrieval through `GET /api/snapshots/[id]/content` succeeds

## External Platform Constraints

### Reolink facts that matter

Based on current official Reolink support docs:

1. RTSP is supported on many Reolink models, but it is not usable directly in a normal browser.
2. Reolink also supports CGI snapshot capture on supported models via `cmd=Snap`.
3. CGI, RTSP, and ONVIF support depends on the camera family and in some cases requires a Reolink Home Hub or NVR.
4. Battery-powered cameras have narrower third-party protocol support and may require a Hub or NVR before CGI or RTSP are available.

Implementation implication:

1. The browser should not talk directly to Reolink RTSP streams for AI snapshots.
2. The recommended backend baseline is provider-side snapshot capture through CGI where supported.
3. RTSP frame extraction should be a fallback path for cameras that expose stream access but not convenient JPEG capture.
4. The currently tested camera supports the CGI login plus token-authenticated snapshot path needed by the worker MVP.

### Railway facts that matter

Based on current official Railway docs:

1. Railway supports multiple services in one project.
2. Private networking allows service-to-service communication using `SERVICE_NAME.railway.internal`.
3. Cron jobs are suitable for short-lived scheduled tasks that start, do work, and exit.
4. Railway Buckets are private, S3-compatible object storage.
5. Buckets are not on the private network.
6. Volumes are attached to a single service, do not work well with replicas, and create deploy constraints.

Implementation implication:

1. Do not use a volume as the primary store for camera snapshots or generated PDFs.
2. Use a bucket for durable snapshot and report artifacts.
3. Use a persistent worker for on-demand capture and AI orchestration.
4. Use a scheduled job only for periodic snapshot capture or cleanup tasks.
5. Keep worker-to-worker traffic on Railway private networking where possible, but assume bucket access is over the public S3 endpoint.

## Recommended End-To-End Lifecycle

The recommended lifecycle is:

1. A camera is registered to a jobsite and tagged as a Reolink camera.
2. The app stores non-secret connection metadata and a reference to credentials, not raw credentials in the browser.
3. A user or backend workflow requests one or more snapshots for a site or report.
4. A backend capture service resolves the camera configuration and talks to Reolink.
5. The capture service retrieves a JPEG snapshot:
   - preferred: Reolink CGI `Snap`
   - fallback: RTSP frame extraction
6. The capture service writes the image to durable object storage.
7. The app writes a snapshot metadata row to Postgres.
8. The report workflow selects one or more stored snapshots.
9. The AI service analyzes that selected snapshot set.
10. The app persists AI findings, the selected snapshot references, and the generated artifact metadata back to the report.
11. The inspector or manager reviews, finalizes, and publishes from the existing report lifecycle.

## Current Implemented Snapshot Lifecycle

The current codebase now implements most of that lifecycle in production-shaped form.

### 1. Acquisition request

Snapshots are currently requested through backend-owned routes:

1. `POST /api/cameras/[id]/snapshot` is the canonical on-demand capture route
2. camera creation can trigger a best-effort bootstrap capture after successful onboarding
3. PTZ remains a separate control action; the expected evidence flow is PTZ first, then explicit snapshot capture

### 2. Transfer across service boundaries

The transfer path is now:

1. browser calls the web app
2. the web app resolves encrypted per-camera credentials
3. the web app calls the internal `camera-worker`
4. the worker captures a JPEG from Reolink CGI
5. the worker uploads the object to bucket storage
6. the web app persists a `camera_snapshots` row with capture metadata and storage key

This keeps camera credentials and provider behavior out of the browser.

### 3. Storage model

Snapshots are now stored through two coordinated artifacts:

1. bucket object for the binary image
2. `camera_snapshots` row for the durable metadata

The row now carries both review and deletion lifecycle state:

1. `visibility_state` distinguishes `transient`, `gallery`, and `report_selected`
2. `deleted_at` and `deleted_by_user_id` provide tombstone tracking
3. `storage_delete_status`, `storage_deleted_at`, and `storage_delete_error` track bucket cleanup state

The app now derives a second report-usage layer on top of that stored state:

1. `unbound`
2. `draft_attached`
3. `archived_evidence`

That distinction lets the UI release draft-bound snapshots back into the normal review flow while still protecting evidence already used by finalized or published reports.

### 4. Display hydration

Read paths now hydrate only active snapshots:

1. `GET /api/sites/[id]/snapshots/summary` drives the individual jobsite page
2. `GET /api/sites/snapshot-previews` drives the primary jobsites page
3. `GET /api/snapshots/[id]/content` proxies stored snapshot bytes for display
4. deleted snapshots are filtered out of hydration, preview, content, and report reads

### 5. Review and curation

The backend now supports a tiered lifecycle instead of treating every capture as gallery evidence:

1. new captures default to `transient`
2. `transient` captures are intended for operator review and short-lived operational use
3. `gallery` captures are curated evidence stills
4. `report_selected` still marks snapshots currently bound through report selection
5. only `transient` captures may be deleted
6. deletion first tombstones the row, then attempts bucket deletion through the worker
7. failed bucket deletion leaves `storage_delete_status = 'pending_cleanup'` for later reconciliation
8. snapshots attached only to non-finalized reports can now be released from those draft bindings and returned to the saved gallery
9. snapshots referenced by finalized or published reports are now treated as archived evidence and kept out of the active saved/review queues
10. the frontend now surfaces that release path through the same report-action slot:
    - `Use for report` for unbound saved snapshots
    - `Remove from report` for snapshots attached to the active draft
    - `Remove from draft` or `Remove from drafts` for snapshots attached to other editable drafts

### 6. Report selection and audit binding

Report binding now exists before AI generation:

1. `Inspect -> Start report` creates a draft report shell
2. Audit loads saved snapshots for the site plus the selected snapshot set for the draft report
3. `POST /api/reports/[id]/snapshots/select` persists report evidence ownership
4. `GET /api/reports/[id]/snapshots` returns the selected snapshot set for that report

### 7. Current audit execution path

The current AI handoff is functionally correct but not fully backend-owned yet:

1. Audit now uses report-selected snapshots as the primary evidence set
2. manual upload remains fallback only
3. current limitation: selected snapshot bytes are still fetched through the browser before the AI request is submitted
4. the next backend slice should move that evidence retrieval fully server-side

## Current MVP Security And Efficiency Assessment

### Security positives

1. the browser does not talk directly to the camera
2. the browser does not talk directly to the worker
3. app-to-worker bearer-token auth is supported
4. the worker is now explicitly Reolink-only for the current MVP route
5. canonical artifacts are intended for object storage rather than local disk

### Current security cautions

1. the tested camera interface is still publicly reachable over `http`
2. the less-safe credential-query fallback is now disabled by default and should remain off unless required for a specific device
3. the current worker still supports service-level default credentials, but the preferred path now resolves encrypted per-camera credentials in the web app before the worker call
4. app-level rate limiting and capture throttling are still future hardening work

### Efficiency positives

1. the current worker scope is narrow and deterministic
2. the upload path is direct from worker to storage
3. the storage client is now reused rather than rebuilt on every upload
4. the capture method avoids live-stream complexity for the MVP

### Current efficiency cautions

1. there is no retry/backoff policy yet for camera or storage failures
2. the worker is still a single-camera MVP shape rather than a generalized provider orchestration layer
3. the worker still collapses internal capture or upload failures into a generic `502`, so backend logging should be improved in a follow-up patch
4. worker failures still collapse internal capture or upload problems into generic `502` responses, so diagnostics should be improved in a follow-up patch

## Current Rendering And Preview Delivery Gaps

The current rendering path is functionally correct, but it still has backend-owned optimization headroom.

1. `GET /api/sites/snapshot-previews` and `GET /api/sites/[id]/snapshots/summary` now shape the correct metadata for the UI
2. cold preview cost is still dominated by `GET /api/snapshots/[id]/content`, because each image read proxies through the current web-app and worker path
3. stronger browser caching now helps revisits, but it does not eliminate the first cold image read
4. Audit still performs separate report-selection and saved-snapshot reads, which can create overlapping preview demand
5. report-selection metadata is not yet attached to the main hydrated snapshot summary payload

## Recommended Backend Optimization Order For Rendering

1. finish backend-owned AI evidence consumption for report-selected snapshots
2. extend hydrated snapshot summary payloads with report-selection state
3. reduce duplicate preview reads on Audit by letting one hydrated contract drive both gallery and selected-evidence rendering
4. only then evaluate whether a faster preview-delivery contract is required beyond the current proxy route

Important boundary:

1. rendering optimization must not weaken auth or artifact ownership
2. do not make bucket objects public just to improve image speed
3. keep the snapshot-first evidence pipeline stable before optimizing toward live-view concerns

## Current Readiness For The Next Slice

The backend is ready to move forward, but with a narrow interpretation of readiness:

1. ready for deployment and verification of the saved-snapshot retrieval/display slice
2. ready for local-first PTZ transport verification on the tested camera
3. not yet ready for broad multi-camera stakeholder self-service onboarding

Why that distinction matters:

1. the worker, bucket, and database path are proven for the current tested camera
2. the app can now request, store, retrieve, and display snapshots through internal services
3. the local testing flow is now also proven, so Railway no longer has to be the first PTZ proving ground
4. camera onboarding now completes the first protected per-camera credential story, and the first PTZ transport slice is now landed locally, but PTZ verification, presets, and report-side snapshot selection still remain to be built
5. malformed `CameraLink` values such as bare `host:port` strings are now treated as invalid input so legacy live-view placeholders do not override the snapshot-first display path
6. app surfaces now derive operational readiness from evidence already held by the system, such as snapshot history and stream configuration, instead of treating the inventory status flag as a full capability guarantee

Current onboarding status:

1. `POST /api/cameras` and `PUT /api/cameras/[id]` now persist:
   - `site_id`
   - `name`
   - `location`
   - `status`
   - `thumbnail_url`
   - `last_active`
   - `compliance_status`
   - `CameraLink`
   - `provider_type`
   - `network_host`
   - `network_port`
   - `logical_channel`
   - `snapshot_method`
   - `supports_snapshot`
   - `supports_ptz`
   - `credential_secret_ref`
2. the create and edit flow now also accepts admin-entered camera username/password values and stores them in encrypted backend-only storage instead of the `cameras` row
3. the snapshot route now resolves those encrypted credentials server-side and passes them privately to the worker while preserving `credential_secret_ref` as the worker-facing reference
4. `CAMERA_CREDENTIALS_JSON` remains available only for bootstrap or fallback cases when the encrypted per-camera secret has not been stored yet

Still-deferred onboarding fields and behaviors:

1. stronger validation around snapshot-readiness versus legacy display-only cameras
2. richer per-camera protocol handling such as explicit `stream_protocol`
3. dedicated credential lifecycle operations such as explicit secret rotation and removal

Earlier concern that has now improved:

1. the admin flow was previously limited to display-oriented fields only
2. it now captures the key snapshot-routing fields such as:
   - `provider_type`
   - `network_host`
   - `network_port`
   - `logical_channel`
   - `snapshot_method`
   - `supports_snapshot`
   - `supports_ptz`

Implication:

1. a stakeholder can create a camera row and make it visible in current UI flows
2. a stakeholder can now also persist the core snapshot-routing fields needed for the current MVP path
3. but that still does not guarantee a newly created camera is fully configured for independent snapshot capture and report use when credentials differ from the worker defaults

## Next Proposed Backend Slice

The transient review-queue deletion slice is now implemented. The immediate backend priority is report-bound snapshot selection, followed later by retention automation and cleanup reconciliation.

What just landed:

1. deletion exists only for `Review queue` items
2. the operation is gated to `admin` and `super_admin`
3. migration `2026-04-04-013-camera-snapshot-deletion-lifecycle.sql` adds tombstone and cleanup-state fields on `camera_snapshots`
4. the web app now soft-deletes first and asks the worker to remove the bucket object
5. worker failures leave `storage_delete_status = 'pending_cleanup'` and `storage_delete_error` for later reconciliation
6. deleted snapshots are filtered out of site summary hydration, jobsites preview hydration, raw site snapshot reads, report snapshot reads, and content fetches

Why that order was correct:

1. the curation model already distinguishes `transient` from `gallery`
2. destructive cleanup belongs naturally at the transient review stage
3. this keeps destruction separate from evidence curation before report binding is introduced
4. the later report-selection slice can now operate on a cleaner saved-evidence surface

The next backend slice should be narrowly scoped:

1. treat draft reports as the owning boundary for AI-bound snapshot selections
2. use the existing `report_snapshot_selections` routes as the persistence contract for the next frontend slice
3. keep AI generation blocked on explicit snapshot selection rather than free-floating gallery state
4. keep retention-job automation deferred until the system can reliably tell whether a still is report-bound or still operationally disposable

Why this is the right next slice:

1. the camera path is already stable enough to capture, store, retrieve, review, and manually recapture snapshots from the jobsite page
2. the backend selection routes already exist, so the highest-value gap is now binding stored snapshots to draft reports and then into AI
3. report-first selection gives the data model a durable owner for snapshots before AI runs or deletion policies act on them
4. PTZ and preset refinement can continue later without blocking the report evidence pipeline

Current status:

1. report snapshot selection now persists through `report_snapshot_selections`
2. `camera_snapshots.visibility_state` now transitions between `gallery` and `report_selected` as selections change
3. the audit workspace can now load the site's saved snapshots, persist report evidence selection in place, and then load the selected snapshot set as the primary evidence source
4. the remaining limitation is that the browser still fetches the selected snapshot bytes and re-posts them to the AI endpoint

## Current Backend Rollout Order

The older shared Sprint 7 rollout and handoff notes now live here.

Current backend milestone order is:

1. backend-only snapshot capture and durable storage
2. snapshot hydration and preview delivery to jobsites, jobsite, and Audit
3. review-queue deletion with tombstone and cleanup-state tracking
4. draft-report snapshot selection and audit-first evidence selection
5. backend-owned AI evidence consumption
6. retention and cleanup reconciliation
7. only later:
   - scheduled capture at scale
   - live-stream delivery
   - preset persistence and preset-driven capture

Current backend pickup point:

1. remove the browser relay from the AI evidence path
2. let report-selected snapshots be fetched server-side for AI analysis
3. attach report-selection state to hydrated snapshot payloads once the backend AI path is stable
4. reconcile `storage_delete_status = 'pending_cleanup'`
5. define timed retention for `transient`, `gallery`, and `report_selected`

The immediate backend priority is now:

1. let the AI/report generation path consume report-selected snapshots directly from backend storage
2. keep the browser out of the artifact relay path wherever possible
3. extend hydrated snapshot summary payloads with report-selection state once the AI artifact relay is backend-owned
4. only after that, add reconciliation for `storage_delete_status = 'pending_cleanup'` plus timed retention for transient captures

What should still wait:

1. snapshot deletion UI for report-capable galleries
2. scheduled hourly capture at scale
3. live-stream delivery architecture
4. preset persistence and preset-driven AI capture

### Intended operation

The intended backend flow for the next slice is:

1. `Inspect` creates a draft report row first
2. the jobsite page or audit workspace uses that `report_id` to persist selected camera snapshot ids
3. the audit workspace loads the report-selected snapshot set as the primary AI evidence collection
4. those selected snapshots become logically pinned or protected from casual deletion

### Rationale

1. the system already distinguishes `camera_snapshots` from `report_snapshot_selections`
2. a draft report shell is the cleanest durable owner for AI-bound evidence
3. this avoids temporary, ownerless snapshot selections that would otherwise complicate cleanup, permissions, and provenance
4. once report binding exists, later deletion and retention automation can safely differentiate `operational` stills from `report_bound` stills

## Stream And Snapshot Separation

The system should explicitly separate:

1. `live view delivery`
2. `report snapshot capture`

### Live view delivery

Use case:

1. the top camera portal on the individual jobsite page

Goal:

1. let the user observe current site conditions in near real time

Characteristics:

1. browser-facing
2. latency-sensitive
3. not necessarily durable
4. not the canonical evidence artifact for AI

### Report snapshot capture

Use case:

1. AI-assisted inspection reports

Goal:

1. create stable, repeatable still-image evidence

Characteristics:

1. backend-driven
2. durable
3. report-bound
4. camera-aware
5. suitable for AI analysis and later audit

This split is important because it keeps streaming complexity from infecting the first AI milestone.

## Recommended Service Architecture

### 1. Web app service

This remains the authenticated control plane.

Responsibilities:

1. enforce RBAC and site access
2. create reports and AI runs
3. request snapshots from the capture worker
4. return snapshot lists to the frontend
5. persist report, snapshot-selection, and artifact metadata

### 2. Camera capture worker

This should be a separate internal service.

Responsibilities:

1. talk to Reolink cameras
2. normalize provider-specific capture logic
3. upload snapshots to bucket storage
4. return capture results to the app
5. later host PTZ/provider control commands behind the same provider boundary
6. optionally request preset changes before snapshot capture

Why separate it:

1. camera networking is provider-specific and operationally noisy
2. retries and timeouts differ from normal request-response app traffic
3. this keeps secrets and device access away from browser code

### 3. AI worker

The current FastAPI sidecar can evolve into this role.

Responsibilities:

1. consume bucket-backed snapshot inputs
2. generate structured AI findings
3. generate report artifacts
4. return structured results and artifact references to the web app

### 4. Bucket storage

Use a Railway Bucket or equivalent S3-compatible object storage for:

1. captured camera snapshots
2. generated PDFs
3. optional intermediate audit artifacts

Do not treat a volume as the canonical storage layer for these artifacts.

## Recommended Data Model Additions

The current schema is too thin for this workflow. The minimum useful additions are:

### 1. Extend `cameras`

Add provider and capture metadata such as:

1. `provider_type` (`reolink`)
2. `network_host`
3. `network_port`
4. `logical_channel`
5. `snapshot_method` (`cgi`, `rtsp_frame`)
6. `stream_protocol`
7. `supports_snapshot`
8. `supports_ptz`
9. `fixed_ip`
10. `credential_secret_ref`
11. `last_snapshot_at`
12. `last_snapshot_status`

If preset-based capture is adopted, also add either:

1. `default_ai_preset_id`

or a separate preset table only.

Important:

1. Do not store raw camera passwords in frontend-visible records.
2. Prefer a secret reference or encrypted backend-only credential record.

### 2. Add `camera_snapshots`

Recommended fields:

1. `id`
2. `camera_id`
3. `site_id`
4. `report_id` nullable
5. `storage_key`
6. `storage_bucket`
7. `mime_type`
8. `captured_at`
9. `capture_source` (`manual`, `scheduled`, `report_request`, `incident`)
10. `capture_status`
11. `width`
12. `height`
13. `sha256`
14. `created_by_user_id` nullable
15. `metadata` jsonb

### 3. Add `report_snapshot_selections`

Recommended fields:

1. `id`
2. `report_id`
3. `snapshot_id`
4. `selected_by_user_id`
5. `selected_at`
6. `selection_order`

### 4. Add `report_ai_runs`

Recommended fields:

1. `id`
2. `report_id`
3. `site_id`
4. `requested_by_user_id`
5. `provider`
6. `model`
7. `status`
8. `started_at`
9. `completed_at`
10. `findings` jsonb
11. `artifact_storage_key` nullable
12. `metadata` jsonb

This creates durable provenance for the AI workflow.

### 5. Add `camera_presets`

Recommended if the team wants repeatable AI capture viewpoints:

1. `id`
2. `camera_id`
3. `site_id`
4. `name`
5. `provider_preset_id` nullable
6. `pan_value` nullable
7. `tilt_value` nullable
8. `zoom_value` nullable
9. `is_ai_default`
10. `created_by_user_id`
11. `created_at`
12. `updated_at`
13. `metadata` jsonb

Why this is useful:

1. it lets the team define repeatable viewpoints for inspections
2. the same preset can be reused across weekly reports
3. it creates a clean bridge between PTZ controls and AI snapshot selection

## Recommended API Contract

The user-facing app should expose authenticated routes like:

1. `POST /api/cameras/[id]/snapshot`
2. `POST /api/sites/[id]/snapshots/capture`
3. `GET /api/sites/[id]/snapshots`
4. `POST /api/reports/[id]/snapshots/select`
5. `GET /api/reports/[id]/snapshots`
6. `POST /api/reports/[id]/ai-runs`
7. `GET /api/reports/[id]/ai-runs`
8. `GET /api/snapshots/[id]`
9. `POST /api/cameras/[id]/presets`
10. `GET /api/cameras/[id]/presets`
11. `POST /api/cameras/[id]/snapshot-from-preset`

Internal service-to-service routes can remain private, for example:

1. `POST http://camera-worker.railway.internal/capture/reolink`
2. `POST http://ai-worker.railway.internal/analyze/snapshots`

The browser should not call either worker directly.

## Reolink Capture Strategy

### Candidate provider adapter

The most promising current integration candidate is the community Python client `reolinkapipy`.

Why it is attractive:

1. it already handles camera login and token-oriented communication
2. it has coverage for stream, PTZ, zoom, focus, and image-related operations
3. it is a better starting point than building every device call from scratch
4. it fits naturally into a Python `camera-worker`, which aligns with the repo's existing Python AI sidecar

Recommended use:

1. first for still snapshot capture
2. later for PTZ and preset control
3. never directly from the browser

### Licensing caution

`reolinkapipy` is published under `GPL-3.0`.

Why that matters:

1. GPL is a strong copyleft license
2. if the project incorporates GPL-covered code into a distributed application or service component in a way that creates a derivative work, the team may have reciprocal source-disclosure obligations
3. that may conflict with how the JT-SWPPP codebase is intended to be shared, deployed, or licensed
4. even if the legal answer turns out to be acceptable, that answer should be deliberate rather than assumed

Practical risk:

1. the technical choice could become a legal/process blocker late in the integration effort
2. the team could implement around the library, then be forced to replace it later

Recommended handling:

1. treat this as a legal and project-policy check, not just an engineering decision
2. if the license is approved, use `reolinkapipy` as the backend provider adapter
3. if the license is not approved, implement a thinner in-house Reolink adapter around official CGI snapshot capture and any required RTSP frame extraction

This is not legal advice. It is a technical risk flag that should be cleared before the team commits to this dependency in production.

### MVP capture method

Use HTTPS snapshot capture through Reolink CGI where available.

Why:

1. it produces exactly the artifact the AI flow needs: a JPEG
2. it avoids browser RTSP issues
3. it is simpler than live stream decoding
4. it fits the current AI sidecar, which already expects still images

### Fallback capture method

Use RTSP frame extraction when CGI snapshot capture is unavailable but the camera still exposes RTSP.

This should happen only in the worker, not in the browser.

### Deferred work

PTZ and live stream control should be a follow-on track after snapshot ingestion works.

### Preset-driven AI capture

The user suggestion of using PTZ presets for AI snapshots is sound, but it should be layered on top of the base snapshot pipeline rather than replacing it.

Recommended model:

1. user uses PTZ controls on the jobsite page
2. user saves one or more named presets
3. one preset can be marked as the `AI default` for a camera or site
4. when a report requests a snapshot, the worker can:
   - move camera to preset
   - wait for a short settle interval
   - capture JPEG
   - store the result as a report-bound snapshot

Benefits:

1. more repeatable evidence across inspections
2. better alignment between what the user sees and what AI analyzes
3. stronger operational value from PTZ controls

Risks:

1. preset support may vary by device
2. movement plus capture introduces timing and state complexity
3. if added too early, it can slow the first snapshot milestone

Recommended handling:

1. support presets in the data model early
2. defer preset-driven capture until the base non-PTZ snapshot path is stable

## Bucket Handling Requirements

Railway Buckets are a good fit for artifact storage, but they need deliberate handling because they are not on Railway private networking.

What that means in practice:

1. the `camera-worker` and `ai-worker` will talk to the bucket over the bucket's public S3-compatible endpoint
2. that traffic is still backend-to-storage traffic, but it is not internal `.railway.internal` traffic
3. bucket credentials therefore become a real application secret surface

Required handling:

1. keep bucket credentials in service-level environment variables only
2. never expose raw bucket credentials to the browser
3. upload from workers using backend credentials
4. serve browser downloads and previews via app-controlled routes or short-lived presigned URLs
5. namespace storage keys by environment, site, report, and run id
6. store checksum and mime metadata in Postgres
7. apply retention and cleanup rules for temporary or superseded artifacts
8. plan for upload retries and partial-failure cleanup

Recommended storage-key shape:

1. `env/sites/{site_id}/cameras/{camera_id}/snapshots/{snapshot_id}.jpg`
2. `env/reports/{report_id}/artifacts/{ai_run_id}.pdf`

Why this matters:

1. it avoids filename collisions
2. it makes forensic/debug tracing easier
3. it makes retention and cleanup jobs simpler

Recommended browser pattern:

1. browser asks the web app for a preview or download
2. web app checks RBAC and report/site access
3. web app returns a short-lived presigned URL or proxies the file

That keeps the bucket as backend infrastructure rather than a browser-owned integration.

## Recommended Storage Growth Control

The snapshot bucket should be treated as a retention-controlled evidence store rather than an unlimited image archive.

Important separation:

1. frontend media galleries may intentionally show only a small recent window, such as the latest 12 snapshots for operator review
2. that UI cap must not be treated as the retention policy itself
3. storage growth still needs explicit lifecycle metadata, cleanup jobs, and monitoring

Recommended operating model:

1. classify snapshots into three retention classes:
   - `transient` for manual tests, debug captures, and short-lived ad hoc imagery
   - `operational` for routine jobsite viewing snapshots
   - `report_bound` for snapshots explicitly attached to a report or selected for AI generation
2. give each class a different retention window:
   - short retention for `transient`
   - medium retention for `operational`
   - long retention for `report_bound` based on product and compliance policy
3. persist retention intent in Postgres alongside the snapshot metadata so cleanup decisions are auditable
4. protect report-selected or report-attached snapshots from ordinary cleanup
5. run scheduled cleanup against expired, unpinned snapshots rather than relying on manual bucket review

Current implementation note:

1. `camera_snapshots.visibility_state` now separates transient operational captures from curated gallery evidence
2. new snapshot captures default to `transient` unless they are created directly for a report-bound flow
3. report snapshot selection can now promote existing snapshots to `report_selected` without changing the latest-by-camera hydration model
4. the frontend gallery can stay curated by default while backend capture and PTZ verification remain fast and automatic

Suggested backend controls:

1. add snapshot lifecycle fields such as `retention_class`, `expires_at`, `pinned_at`, and `deleted_at`
2. add a scheduled cleanup job that:
   - deletes expired snapshot objects from the bucket
   - marks or removes the corresponding `camera_snapshots` rows
   - records bytes reclaimed and failures
3. add capture throttling and per-camera quotas so storage growth is bounded before full automation is enabled
4. add reconciliation checks for:
   - rows that exist in Postgres but not in bucket storage
   - bucket objects that exist without a matching row

Suggested monitoring:

1. total bucket bytes
2. total object count
3. daily bytes added and deleted
4. per-site storage usage
5. per-camera storage usage
6. snapshot count by retention class
7. cleanup job success or failure
8. orphaned row or object count

Why this is the recommended approach:

1. it prevents the bucket from becoming an unbounded operational cost center
2. it preserves report evidence while allowing routine imagery to age out safely
3. it makes storage growth predictable before scheduled capture volume expands
4. it gives stakeholder-facing reporting on usage, cleanup, and abnormal growth
5. it keeps the camera MVP aligned with compliance and auditability rather than convenience-only storage

## Recommended Railway Topology

### MVP deployment shape

1. `web` service:
   - current Next.js app
2. `camera-worker` service:
   - Reolink capture adapter
   - optional preset control and snapshot sequencing
3. `ai-worker` service:
   - current FastAPI sidecar after cleanup
4. `postgres`:
   - existing hosted database
5. `bucket`:
   - snapshots and PDFs

Current implementation note:

1. the repository now includes a first `camera-worker/` FastAPI scaffold
2. the current worker MVP path is one real snapshot endpoint rather than a full control surface
3. the snapshot path uses official Reolink CGI capture first because it is the most deterministic still-image route for the first milestone
4. `reolinkapi` is included in the worker dependencies so later PTZ and preset work can move into a richer provider layer without restructuring the service boundary

### Optional scheduled jobs

1. `snapshot-cron`:
   - scheduled daily or hourly capture for selected cameras
2. `retention-cron`:
   - cleanup or retention tagging

### What not to do

1. do not make the browser talk directly to Reolink
2. do not keep generated snapshots only on a service filesystem
3. do not rely on a volume as the canonical artifact store
4. do not keep the AI worker directly exposed to unauthenticated browser calls
5. do not make live stream delivery a prerequisite for AI snapshots

## Critical Risks And Mitigations

### 1. Browser talks directly to Reolink

Why it is risky:

1. camera credentials would have to reach the browser or be indirectly exposed
2. the browser would be able to talk to hardware outside the app's RBAC boundary
3. the app would lose control over which user accessed which camera and when

Mitigation:

1. browser only calls authenticated JT-SWPPP routes
2. web app delegates snapshot requests to the private `camera-worker`
3. camera credentials stay backend-only
4. every snapshot request is logged with `user_id`, `site_id`, and `camera_id`

### 2. Snapshots kept only on local service disk

Why it is risky:

1. files disappear on redeploy, restart, or scale event
2. artifacts are not shared across replicas
3. report generation cannot rely on durable inputs

Mitigation:

1. treat local disk as temporary staging only
2. upload canonical artifacts to bucket storage immediately
3. persist storage metadata to Postgres

### 3. AI runs without `report_id` and `site_id`

Why it is risky:

1. output cannot be traced back to a report
2. the audit workflow stays detached from compliance operations
3. review, publication, and auditability become unreliable

Mitigation:

1. make `report_id` and `site_id` mandatory at AI-run creation
2. persist selected snapshots against the report before the AI call
3. persist AI findings and artifact references back to the same report lifecycle

### 4. PTZ/control added to the first snapshot MVP

Why it is risky:

1. PTZ adds provider command complexity, state management, and UX scope
2. it expands the surface area before the snapshot path is proven
3. it creates too many moving parts in the first milestone

Mitigation:

1. phase the work
2. prove snapshot capture and AI analysis first
3. add PTZ and presets only after still-image capture is stable

### 5. RTSP used in-browser for AI capture

Why it is risky:

1. browsers do not natively support RTSP in a straightforward way
2. stream adaptation adds avoidable playback and transcoding complexity
3. the AI flow needs still images, not live transport control

Mitigation:

1. keep RTSP in the worker only, if needed at all
2. use CGI JPEG snapshot capture as the primary method
3. use RTSP frame extraction only as a backend fallback

## Critical Risk Framing

The key strategic point is this:

1. the first milestone should not be "camera streaming"
2. the first milestone should not be "PTZ control"
3. the first milestone should be "trusted, durable, report-bound snapshot capture"

The user-facing product can still have live video on the jobsite page while keeping this rule intact. Live view is a display concern. AI evidence capture is a report concern.

If that milestone is achieved, the rest of the roadmap becomes much safer:

1. AI can analyze known-good still images
2. reports can own the artifacts
3. camera analysis can scale incrementally
4. PTZ and live-view features can be layered on later without re-architecting the core

If that milestone is skipped, the team risks building a technically impressive but operationally detached prototype.

## Recommended Resolution Order

### Phase 1: Stabilize current AI/report boundary

1. pass `site_id` and `report_id` into the AI workflow
2. persist AI output back into the current report lifecycle
3. stop relying on unauthenticated browser-to-sidecar calls

### Phase 2: Introduce on-demand snapshot capture

1. add provider metadata to `cameras`
2. add `camera_snapshots`
3. build `POST /api/cameras/[id]/snapshot`
4. capture via Reolink CGI and store in bucket

Current status:

1. complete for the first tested camera and bucket path

### Phase 3: Bind snapshots to reports

1. add `report_snapshot_selections`
2. allow report workflows to pick or capture images
3. send selected snapshot references to the AI worker

### Phase 4: Harden artifacts and concurrency

1. stop using shared mutable files in the AI worker
2. store generated PDFs in bucket storage
3. create `report_ai_runs`

### Phase 5: Add scheduled capture and PTZ later

1. scheduled snapshots for recurring inspections
2. provider command routes for PTZ and presets
3. capture-from-live-view UX only after backend capture is reliable

## Immediate Sprint 7 TODOs

1. expose latest stored snapshots back through app-facing retrieval and display flows
2. improve worker-side exception logging so storage and camera failures are easier to diagnose
3. bind snapshot selection into the report workflow
4. decide whether the current FastAPI sidecar will become the long-term AI worker or be fronted strictly behind internal Next routes
5. plan scheduled hourly capture after latest-snapshot display is in place

## Summary

The right backend approach is:

1. snapshot-first, not live-stream-first
2. worker-based, not browser-to-camera
3. bucket-backed, not volume-backed
4. report-aware and site-aware
5. private-service-oriented on Railway
6. designed so camera analysis and camera control can evolve separately

That gives the app a clean path from Reolink device data to stored snapshots, to AI analysis, to report generation, without coupling the entire feature to the current manual-upload prototype.

## Next Session Pickup Point

The current merged Sprint 7 backend baseline is now:

1. snapshot capture, storage, retrieval, and curation are live in the app contract
2. review-queue deletion uses tombstones plus worker-backed object cleanup
3. report-bound selection exists before AI generation
4. archived evidence is derived from finalized or published report bindings

The next backend task order should be:

1. remove the browser relay from AI evidence submission so report-selected snapshots are fetched and handed to AI server-side
2. attach report-selection state directly to hydrated snapshot summary payloads to eliminate separate selection lookups
3. add reconciliation for `storage_delete_status = 'pending_cleanup'`
4. define timed retention policy and cleanup automation for `transient`, `gallery`, and archived/report-bound snapshots
5. keep live-stream transport and richer PTZ/preset orchestration deferred until the backend-owned evidence path is complete

## Post Sprint 7 Backend Resolution Status

As of April 6, 2026, the backend baseline now includes several workflow changes that were still open in the frontend meeting notes.

### 1. Pending Assign Team is now backed by current user-to-jobsite assignment state

1. the assignment source of truth remains `Users.sites_assigned`
2. the pending workspace now reloads assigned users through `GET /api/sites/[id]/users` so the frontend can reflect live backend state for the selected jobsite
3. explicit assignment changes made through `PUT /api/users/[id]` from the management workflow now propagate into the pending workspace without relying on approval-time `assigned_user_ids` edits
4. the site-users route now includes `company_id` in its payload so the frontend can correctly label explicit cross-company assignments instead of silently hiding them
5. operationally, this means `Pending -> Assign Team` is now a mirror of backend association state, not the primary place where assignments are authored

### 2. Manager-created jobsites now enter `pending`

1. initial lifecycle resolution for manager-created jobsites now defaults to `pending`
2. this applies to `admin` and `super_admin` initiated jobsite creation, not only contractor-created jobsites
3. activation therefore remains an explicit approval operation rather than an automatic side effect of manager creation

### 3. QR delivery is now an authenticated backend route

1. `GET /api/sites/[id]/qr-code` now generates a PNG QR image from the jobsite public portal URL
2. the route rejects pending jobsites and jobsites without a configured `public_slug`
3. the same route supports inline preview by default and attachment download via `?download=1`
4. the current design generates the QR image on demand instead of persisting a separate stored image asset
5. this keeps the QR delivery path lightweight while ensuring the downloadable code always points at the current public reports portal URL

### 4. Current visibility rules are important when validating site lists

1. `GET /api/sites` remains company-scoped for `admin`
2. `super_admin` remains unscoped by company
3. if a site appears present in the database but not in the UI, verify the active session role and company scope before treating that as data loss
4. this was validated directly against current site rows during post-meeting verification and explains why switching from `super_admin` to `admin` changes the visible jobsites and pending queue contents

### 5. Current backend branch baseline after merge prep

1. the current Sprint 7 branch has now been merged forward with the latest `e2i-dev` state
2. the only merge conflict during that sync was in the frontend `video-player` hook; the backend workflow changes above carried forward into the merged branch baseline
3. validation after the merge sync included targeted workflow tests, lint, and production build verification

### 6. Public QR host resolution and finalized-artifact filtering were corrected after deployment validation

1. `GET /api/sites/[id]/qr-code` now builds the public portal URL from a canonical app-origin resolver instead of always using the incoming request origin
2. the resolver prefers `RAILWAY_PUBLIC_DOMAIN`, then `APP_URL`, then `NEXT_PUBLIC_APP_URL`, and only falls back to forwarded or request hosts when no explicit public host is configured
3. this corrects the earlier failure mode where locally generated QR images encoded `localhost` and produced unreachable scans on external devices
4. deployment verification confirmed that the public portal route for a real slug remains anonymously reachable and returns a stable empty-state payload when no finalized published reports exist
5. report rows shown in the authenticated jobsite reports workspace are now filtered to finalized entries with a non-null `report_path`, so draft report shells no longer masquerade as downloadable artifacts
6. this keeps the jobsite download surface aligned with the existing backend publication rule that only finalized reports with a real file path are distributable
