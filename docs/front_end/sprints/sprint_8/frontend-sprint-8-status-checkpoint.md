# Sprint 8 Frontend Status Checkpoint

Last updated: April 20, 2026
Branch context: `e2i-dev`
Scope: quick frontend sanity check for completed Sprint 8 tasks, current report-delivery behavior, KPI display status, and prioritized next tasks

## Purpose

This document captures the current frontend checkpoint after the latest Sprint 8 work so the next session can resume from a clean understanding of:

1. what UI changes are already implemented
2. what report-download/display behavior is now wired
3. what KPI behavior is still provisional
4. what frontend tasks should be executed next

## Completed Frontend Work

### 1. Create Camera form helper text was simplified

The `Create Camera` experience on the management page has been simplified to keep:

1. labels
2. in-field prompts/placeholders

while removing the longer helper-description paragraphs that were adding noise to the form.

This keeps the page closer to the operator task and reduces unnecessary guidance once the form labels are already explicit.

### 2. PTZ controls were redesigned into a dial-style layout

The jobsite hero PTZ controls below the hero display were redesigned to feel more like a directional control surface instead of a plain button cluster.

Implemented frontend result:

1. directional controls now map visually to compass positions
2. zoom remains available in the same control card
3. snapshot/preset controls remain in the same overall surface
4. the PTZ command plumbing did not need to change

This was a UI/interaction improvement, not a backend/PTZ contract change.

### 3. Audit PDF generation now routes through the app-owned artifact path

The audit workspace no longer treats PDF generation as a direct one-off browser download from the AI sidecar.

Current frontend behavior:

1. the audit page submits the report metadata and inspection results to the app-owned artifact route
2. the app responds with a persisted `fileUrl`
3. the audit page updates the local report state and opens the stored artifact

This aligns the audit workspace with the rest of the app, which expects reports to exist as durable artifacts referenced by the report row.

### 4. The audit workspace now carries the user directly into review/sign-off on the same page

The audit flow does not redirect to a separate inspector-signature page. `/audit` is already the review/sign-off workspace.

Current frontend behavior:

1. after `Analyze selected snapshots`, the page scrolls to the generated report review section
2. the workspace shows success guidance that tells the inspector to review, certify, and generate the PDF
3. a `Jump to report review` action is available if the operator wants to return to that section quickly

This closes the earlier UX gap where AI analysis completed but the page gave little indication that review/sign-off lived further down the same screen.

### 5. Inspect now stays aligned to the MVP sections

The `Inspect` page has been pulled back toward the MVP shape so the main operator-facing lists stay focused on:

1. `Initial Inspection Queue`
2. `Finalized Reports`

Current frontend behavior:

1. in-progress draft/review-state reports are no longer exposed as separate primary sections
2. report action buttons are standardized for spacing and alignment across the list cards
3. finalized report rows now support cleanup actions without breaking the main MVP layout

### 6. Inspection report propagation and display are now working end-to-end at MVEB

The current branch now meets the minimum-viable expected behavior for the inspection report workflow.

Verified frontend behavior:

1. `Analyze selected snapshots` now carries the operator into the audit review/sign-off portion of the same `/audit` workspace
2. after sign-off and PDF generation, the stored PDF opens successfully in a separate browser tab
3. the new report appears under `Inspect > Finalized Reports`
4. the same report appears under the jobsite `[id]` downloadable reports surface
5. when published by a role with publication rights, the report also appears on the public portal reachable from the jobsite QR path

This confirms that the UI flow from snapshot selection to report review to finalized/public report display is now materially in place for Sprint 8.

This keeps the page closer to the documented MVP while reducing visual clutter from stale test artifacts.

### 7. Unpublish now only removes the report from public-facing surfaces

The current frontend behavior now reflects a clean distinction between finalized status and published status.

Current UI behavior:

1. a finalized report remains visible in internal authenticated surfaces after unpublish
2. the same report stops appearing in public-portal report listings and public report detail/content routes once unpublished
3. unpublish does not remove the stored PDF artifact and does not roll the report back out of the finalized state

This matches the intended operator model: finalized reports remain internal records, while publication controls whether the public portal can see them.

### 8. AI analysis state is now clearer when provider failures occur

Recent Railway testing confirmed that:

1. GPT can return an empty response body for some snapshot-analysis requests
2. Gemini can still complete successfully on the same request
3. the UI now surfaces real analysis failures instead of appearing to hang with no visible outcome

This reduces ambiguity in the snapshot-selection stage and makes it easier to distinguish AI-provider failure from report-lifecycle failure.

## Current Frontend Report Delivery State

### What now works in the current branch

The main report download/display surfaces are now aligned with the new artifact path:

1. authenticated report routes can serve stored artifacts
2. finalized report listings can point at app-owned content routes
3. public portal report pages can link to stored finalized PDFs through public content routes
4. the audit page can finalize the report after successful PDF generation
5. the audit page can auto-publish only when the current user has `publish_public_reports`

This means the app now has a viable end-to-end display pattern for generated inspection PDFs rather than depending only on ephemeral browser downloads.

### What still controls whether the user sees a downloadable report

The visible report links throughout the app still depend on the report lifecycle state.

That means:

1. a stored artifact alone is not the whole story
2. finalized/private/public surfaces still depend on `workflowStatus`, `finalizedAt`, `publishedAt`, and `fileUrl`

This is correct and should remain that way.

## Current KPI Display Status

The UI currently displays compliance metrics, but those values are not yet being recalculated from completed inspection answers.

Current frontend reality:

1. jobsite and dashboard compliance displays consume `site.complianceScore`
2. the frontend is not deriving that value from the report's `inspection_report`
3. the dashboard metrics contract is still provisional in practice
4. the AI inspection workflow and KPI workflow are not yet fully joined together

This means the current KPI display should be treated as operational UI state, not as proven report-derived analytics.

## Current Gaps

### 1. Completed inspection answers are not yet re-hydratable in the UI as structured report data

The frontend can now trigger PDF persistence, but it does not yet have a strong structured-data path for:

1. reopening the finalized answer set from the stored report record
2. showing exactly which answers drove the resulting compliance metric
3. auditing AI-generated answers versus inspector-adjusted answers later

This is now the main frontend dependency on the backend analytics work. Until the finalized answer set is durably stored, the UI cannot explain or audit the compliance metric with confidence.

### 2. KPI behavior remains visually present but semantically provisional

The UI shows compliance metrics today, but it is not yet safe to describe them as being computed from the finalized report answer set.

This should be documented clearly so future work does not assume a completed analytics path already exists.

### 3. The report artifact flow is stronger than the report-analytics flow

At this point the UI is closer to solving:

1. report artifact persistence
2. report artifact download
3. report artifact public display

than it is to solving:

1. KPI derivation from answers
2. report analytics
3. traceable compliance-scoring explanations

## Current Assessment Of The AI Report Download/Display Objective

The app is now materially closer to the intended report behavior.

### Status

1. the audit page can request a durable artifact
2. the app can expose authenticated and public content routes for that artifact
3. the existing report surfaces can consume the returned `fileUrl` model
4. the finalized report has now been verified as visible in the intended authenticated and public UI surfaces when lifecycle conditions are met

### Remaining limitations

1. public portal visibility still depends on role-gated publication
2. the audit answer set itself is not yet durably exposed for later UI use
3. KPI displays still do not prove that they are based on the finalized report answers
4. the PTZ dial redesign on the jobsite page still needs a responsive revisit before it should be treated as complete across smaller widths

### Overall judgment

The "make AI reports durable and downloadable where the app expects them" task is now in a substantially better state than before.  
The next frontend work is no longer about inventing the artifact path. It is about:

1. making the persisted report data more inspectable
2. aligning KPI displays with real finalized inspection data
3. polishing how operators understand generated report state in the workflow

## Recommended Next Frontend Task Order

1. expose persisted finalized `inspection_report` answer data in the UI once the backend stores it durably
2. align finalized-report views and report detail with any structured AI/inspector answer payload that becomes available
3. update KPI displays only after the backend defines a real compliance-score calculation contract
4. add clearer "artifact saved / finalized / published" state messaging where needed in the inspection workflow, especially around role-based publish outcomes
5. revisit the PTZ responsive layout under narrower widths once the report-data persistence work is underway
6. keep live-stream work parked unless operational priorities explicitly pull it back in scope

## Next Session Pick-Up Point

If the next session resumes from this checkpoint, the frontend priority order should be:

1. stay aligned to the backend work that stores finalized `inspection_report` data structurally
2. once that data exists, expose it in finalized report views so the UI can explain what was finalized
3. only then revisit KPI/compliance presentation so the UI is grounded in real report data
4. after the report-data path is clearer, return to the remaining PTZ responsive cleanup
5. branch future streaming hardening from updated `e2i-dev` and do not let it interrupt the report-data/KPI path

## Stop/Resume Guidance

If the next session only has time for one high-value frontend follow-up, the best choice is:

1. wire the UI to real persisted report-answer data once the backend owns it

That is the missing bridge between:

1. generated PDF artifacts
2. explainable compliance metrics
3. trustworthy finalized-report UX
