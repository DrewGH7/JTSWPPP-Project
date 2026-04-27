# Sprint 8 Backend Status Checkpoint

Last updated: April 20, 2026
Branch context: `e2i-dev`
Scope: quick backend sanity check for Sprint 8 work completed so far, current report-artifact status, KPI linkage status, and prioritized next tasks

## Purpose

This document captures the current backend state after the initial Sprint 8 implementation passes for:

1. live-stream proof-path exploration
2. AI inspection PDF artifact persistence
3. finalized report delivery through authenticated and public app routes
4. current KPI/compliance-score behavior

It is intended as a short checkpoint so the next coding session can resume from a stable understanding of what is already working, what is only partially wired, and what remains deferred.

## Completed Backend Work

### 1. Durable AI report PDF artifact storage is now implemented

The current `e2i-dev` baseline now persists generated AI inspection PDFs into object storage instead of treating the browser download as the system of record.

Implemented backend pieces:

1. `POST /api/reports/[id]/artifact` generates the PDF through the AI worker and uploads it into object storage
2. the report row is updated with:
   - a durable app-owned `report_path`
   - `file_size`
   - artifact metadata stored under `reports.metadata.pdfArtifact`
3. authenticated report retrieval is now served through `GET /api/reports/[id]/content`
4. public finalized report retrieval is now served through `GET /api/public/reports/[id]/content`

This means the canonical report artifact is now app-owned and no longer depends on the browser holding the original generated blob.

### 2. Finalized report display surfaces are now aligned with the stored artifact path

The current branch now has a clear backend path for report download/display across the main surfaces that depend on finalized reports:

1. authenticated report content route
2. public report detail route
3. public jobsite finalized-report listing route

Current behavior:

1. if stored artifact metadata exists, app-facing APIs return app-controlled content routes
2. if only a legacy `report_path` exists, the routes can still fall back to that path

This reduces the chance that finalized report pages and portal links break when the artifact is owned by the app rather than by a local browser download.

### 3. Report cleanup can now remove app-owned artifact storage along with the report row

The current backend delete path is now stronger than a DB-row-only cleanup.

Current behavior:

1. deleting a report still removes the report row through the normal authenticated report route
2. if the report owns a stored PDF artifact under `reports.metadata.pdfArtifact`, the delete path also removes that object from storage

This gives the team a safer way to clear stale report-generation artifacts from both the UI and the backend-owned storage path during testing.

### 4. Report lifecycle rules remain intact

The artifact work did not change the report lifecycle contract:

1. reports are still created as `draft` / `pending_review` / `reviewed` / `finalized`
2. public exposure still requires finalized status plus publication
3. public report listing and public report detail remain gated by `workflow_status`, `finalized_at`, `published_at`, and `report_path`

This is the right behavior. Artifact persistence and public publication are related, but they are not the same thing.

### 5. Audit PDF generation now drives finalization, while publication remains permission-gated

The current branch no longer stops at artifact creation alone.

Current backend-connected behavior:

1. the audit workspace generates the PDF through `POST /api/reports/[id]/artifact`
2. the audit workspace then finalizes the report through `POST /api/reports/[id]/review` with `action = finalize`
3. if the current actor has `publish_public_reports`, the audit workspace also calls `POST /api/reports/[id]/publish`
4. if the current actor lacks publish permission, the report can still become finalized and downloadable in authenticated/internal surfaces, but it will not appear on the public portal until a publish-capable user publishes it

This is an important distinction for testing:

1. internal finalized-report surfaces should appear after successful PDF generation/finalization
2. public portal visibility still depends on a later publish step unless the acting user can publish directly

### 6. Unpublish now only removes public visibility, not finalized report ownership

The current branch now has a clear distinction between:

1. finalizing a report
2. publishing a report publicly
3. unpublishing a report

Current backend behavior:

1. `DELETE /api/reports/[id]/publish` clears:
   - `published_at`
   - `published_by_user_id`
2. it does not change:
   - `workflow_status`
   - `finalized_at`
   - `report_path`
   - stored artifact metadata / stored PDF object
3. internal authenticated report surfaces continue to treat the report as finalized and downloadable
4. public portal listing/detail/content routes stop exposing the report because publication is no longer active

This is the correct contract. Unpublish removes public visibility only. It does not delete the finalized report or roll it back to an in-progress state.

### 7. Inspection report propagation has now been verified across the intended Sprint 8 surfaces

The current branch has now met the minimum-viable expected behavior for report propagation after AI report generation.

Verified behavior:

1. selecting snapshots and running AI analysis keeps the operator inside the audit workspace and carries them into review/sign-off
2. after sign-off and PDF generation, the stored PDF opens successfully
3. the finalized report then appears in the authenticated finalized-report list on `Inspect`
4. the same finalized report appears in the jobsite `[id]` downloadable reports surface
5. when published by a publish-capable role, the report also appears through the public portal / QR flow

This is an important Sprint 8 milestone because it confirms that the artifact route, report finalization, publication gating, and display surfaces are now working together as a usable end-to-end report lifecycle.

### 8. AI analysis now fails closed and prefers Gemini first when both model keys exist

The current AI worker behavior is now more predictable than earlier Sprint 8 passes.

Current backend-connected behavior:

1. the worker prefers Gemini when both `GEMINI_API_KEY` and `OPENAI_API_KEY` are configured
2. GPT remains available as fallback rather than as the first attempted provider
3. if a provider returns an empty or unusable analysis payload, the worker now fails that attempt instead of returning a misleading success response
4. the web app now surfaces analysis failures rather than silently stalling at the snapshot-analysis stage

This change was made after Railway testing showed repeated empty-body responses from GPT while Gemini completed successfully for the same inspection image inputs.

## Current Backend Gaps

### 1. Structured inspection answers are not yet durably written back to the report row

The current audit page sends:

1. report metadata
2. `inspection_report`
3. corrections

to the artifact-generation route.

However, the current artifact route only persists:

1. `report_path`
2. `file_size`
3. artifact metadata

It does not yet persist the normalized inspection-answer set or the completed report form fields back to the report row as structured data for future analytics or rehydration.

Impact:

1. the system can regenerate and serve the PDF artifact
2. the system cannot yet reliably derive KPI values or audit trends from the completed answer set
3. later "explain this compliance score" or "rebuild from saved answers" flows remain weak

### 2. `sites.compliance_score` is still independent from report completion

The current dashboard/jobsite compliance metric shown throughout the app is the stored field:

1. `sites.compliance_score`

It is not currently auto-derived from completed inspection reports.

Current backend behavior:

1. sites are created with `compliance_score = 0` unless explicitly provided
2. managers can edit `compliance_score` directly through the site update path
3. no backend finalize/review route currently recalculates site compliance from report answers

Impact:

1. the app can display a compliance score
2. that score is not yet guaranteed to reflect the latest finalized inspection report
3. report completion and KPI updates are still separate concerns

### 3. Dashboard metrics remain conceptually separate from report persistence

The new artifact storage flow improves report durability, but it does not yet complete the KPI pipeline.

Still missing:

1. a defined backend rule for converting inspection answers into compliance percentages
2. a site-level update step on review/finalize
3. a backend-owned dashboard metrics contract that consumes real report-derived KPI data

### 4. AI findings provenance is still only partially durable

The PDF artifact is now durable, but the broader AI result set is still not fully first-class in the data model.

Still missing:

1. persistent normalized inspection answers
2. persistent audit summary/corrections as structured report fields or metadata
3. a clear model for versioning regenerated PDFs versus older runs

### 5. Finalized inspection records are still artifact-first instead of analytics-first

The report lifecycle now reliably produces and propagates a finalized PDF artifact, but the system still treats the finalized inspection primarily as a document rather than as a structured analytic record.

That means:

1. the PDF is durable
2. the lifecycle state is durable
3. the answer set that should drive KPI/compliance logic is not yet durably owned by the database in a structured form

This is now the highest-value backend gap because it blocks trustworthy KPI derivation from completed inspections.

## Current KPI Status

This should be treated as the current authoritative Sprint 8 checkpoint on KPI behavior:

1. compliance percentages shown in the dashboard and jobsite pages currently come from `sites.compliance_score`
2. they are not currently recalculated from the completed audit answer set
3. dashboard metrics are therefore still provisional relative to the AI inspection workflow
4. this remains an intentional revisit item rather than a solved Sprint 8 behavior

This matches the broader historical uncertainty already captured in earlier planning: the exact compliance-score derivation rule from inspection answers has not been fully codified in backend logic yet.

## Current Status Of The AI Report Download/Display Objective

The overarching objective was to make AI inspection reports durable and available for download/display where the app expects them.

That objective is now partially satisfied.

### What is now working in the current branch

1. the audit workspace no longer has to rely on a one-off browser blob as the only PDF output
2. generated PDFs can now be uploaded into durable object storage
3. the report row can now point at an app-controlled authenticated content route
4. public finalized-report surfaces can now use an app-controlled public content route
5. the audit workspace now finalizes the report after successful PDF artifact generation
6. users with `publish_public_reports` can also publish from that same flow without a separate manual backend step
7. the end-to-end report propagation into `Inspect`, jobsite downloadable reports, and the public portal has now been confirmed in the current branch

### What remains incomplete

1. public portal visibility is still role-gated and depends on successful publication
2. structured answer metadata is not yet stored for downstream KPI use
3. the app still needs explicit deployment env configuration for object storage and AI worker access before this flow is operational in a deployed environment

### Current assessment

The report artifact propagation task is no longer a concept-only gap. It now has a working backend path.  
The remaining work is not "can the app serve a durable PDF artifact?" but rather:

1. can the completed inspection dataset also be made durable
2. can that dataset drive KPI/compliance calculations
3. can the full report lifecycle expose that consistently across finalized/public surfaces

## Recommended Next Backend Task Order

1. persist finalized `inspection_report` answers plus finalized report metadata in a structured backend-owned format during artifact generation or finalization
2. decide whether that structured persistence should live in:
   - normalized JSON under `reports.metadata`
   - dedicated report-analysis columns
   - or a new related table for finalized findings / answer rows
3. define the compliance-score calculation rule from finalized inspection answers
4. update `sites.compliance_score` and related site inspection timestamps when a report is finalized
5. replace provisional/mock dashboard KPI behavior with backend-owned aggregates
6. add artifact/version provenance rules so regenerated PDFs do not silently overwrite the meaning of earlier runs
7. only after that, optimize report generation UX or artifact preview ergonomics further

## Next Session Pick-Up Point

If the next session starts cold, resume here first:

1. inspect the current report finalize/artifact paths and identify the precise write point for structured finalized-answer persistence
2. implement the first durable schema step for finalized `inspection_report` data
3. keep the KPI rule work immediately after that, not before
4. branch future RTSP/live-stream hardening from updated `e2i-dev` and do not let it block the finalized-report analytics path

Recommended session order:

1. backend schema / persistence design for finalized inspection answers
2. backend finalize-path write implementation
3. frontend/report-detail usage of persisted answer data if time remains
4. PTZ responsive cleanup follow-up
5. live-stream / substream RTSP investigation only after the report-data persistence step is clearly underway

## Stop/Resume Guidance

If the next session needs to prioritize the most valuable backend follow-up, do this first:

1. make the report row own the structured completed inspection data

That unlocks:

1. KPI derivation
2. auditability
3. explainable compliance scoring
4. better finalized-report provenance

Without that step, the app can serve PDFs, but it still cannot fully treat completed inspections as durable analytic records.
