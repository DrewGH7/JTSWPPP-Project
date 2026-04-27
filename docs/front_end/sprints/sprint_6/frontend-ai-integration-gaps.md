# Sprint 6 Frontend AI Integration Gaps

Last updated: March 27, 2026
Branch context: `e2i-dev`
Status: frontend technical-gap breakdown for the currently deployed AI audit flow
Scope: UI, routing, workflow handoff, and camera-facing gaps in the current `/audit` integration

## Purpose

This document isolates the frontend technical gaps in the currently deployed AI integration so Sprint 6 planning can track them separately from backend/service concerns.

Companion references:

1. `docs/back_end/sprints/sprint_6/backend-ai-integration-state.md`
2. `docs/back_end/sprints/sprint_6/backend-ai-integration-gaps.md`
3. `docs/front_end/sprints/sprint_6/frontend-db-api-wiring-gaps.md`
4. `docs/front_end/sprints/sprint_7/frontend-camera-ai-workflow-strategy.md`

## Current Frontend Baseline

The deployed frontend AI flow currently works like this:

1. `Dashboard > Inspect` creates a report record
2. `Inspect` redirects to `/audit`
3. `/audit` accepts manual local image upload
4. `/audit` shows AI-generated checklist answers and editable metadata
5. `/audit` sends the final edited payload to PDF generation

Current relevant files:

1. `app/dashboard/inspect/page.tsx`
2. `app/audit/page.tsx`

## Frontend Technical Gaps

### 1. Audit route is not properly embedded in the dashboard workflow

Current issue:

1. `/audit` is a standalone app route, not a dashboard route
2. it is not visibly tied into the dashboard shell, sidebar, or jobsite workspace context
3. the route does not clearly inherit the app's role-aware navigation model

Impact:

1. the AI workflow feels detached from the core product
2. users lose orientation when they leave the dashboard inspection workspace
3. route visibility and auth expectations are unclear

### 2. Inspect-to-audit handoff loses report and site context

Current issue:

1. `Inspect` redirects to `/audit`
2. the redirect does not pass a `report_id`
3. the redirect does not pass a `site_id`
4. the audit page does not read existing report context

Impact:

1. the created report record and the AI editing workspace are not explicitly linked
2. site metadata cannot be prefilled reliably from the actual selected jobsite
3. a user cannot safely resume a specific in-progress AI audit later

### 3. The audit page uses manual upload only

Current issue:

1. `/audit` expects users to upload local files manually
2. there is no UI to choose from assigned jobsite cameras
3. there is no UI to choose existing site photos or snapshots
4. there is no UI to indicate which camera or image set is being audited

Impact:

1. the AI workflow is not connected to the platform's camera model
2. the audit workflow does not yet resemble a camera-driven inspection experience
3. future camera analysis work has no current UX entry point

### 4. Audit state is transient and non-resumable

Current issue:

1. AI output lives in React state only
2. user edits live in React state only
3. there is no saved draft or recovery flow
4. refresh, navigation, or failure can drop the current audit session

Impact:

1. the workflow is fragile for real users
2. inspections cannot be paused and resumed cleanly
3. the current experience does not map well to an operational weekly-inspection workflow

### 5. No clear success path back into the report lifecycle

Current issue:

1. the audit page downloads a PDF directly to the browser
2. it does not clearly return the user to the report they started from
3. it does not clearly confirm that the generated file is now attached to a report in the system
4. it does not move the user cleanly into review/finalize/publication steps

Impact:

1. the user can generate a PDF without confidence that the app now owns the result
2. the workflow is disconnected from report status transitions
3. manager and inspector follow-up actions remain ambiguous

### 6. Config and failure states are under-exposed

Current issue:

1. the page depends on `NEXT_PUBLIC_API_URL` for AI requests
2. the page does not surface a strong configuration error when that URL is missing or wrong
3. upload, analysis, and PDF generation failure messaging is minimal
4. there is no visible loading or progress state for long-running AI work

Impact:

1. environment problems can look like generic failures
2. users lack confidence in what stage the AI process is in
3. support and debugging are harder than they need to be

### 7. The page is visually isolated from the current design system

Current issue:

1. `/audit` is built almost entirely with inline styles
2. it does not use the dashboard component system consistently
3. it does not follow the current pattern for feedback banners, cards, or form layout
4. several characters in the current file display as mojibake, such as bullet and checkmark glyphs

Impact:

1. the AI page looks and behaves like a bolt-on tool rather than part of the app
2. future UI maintenance is harder
3. encoding issues undermine trust and polish

### 8. No camera-control UX contract exists yet

Current issue:

1. the current AI UI has no relationship to PTZ controls
2. it does not offer a way to capture a frame from a live camera view
3. it does not offer a way to select which assigned cameras should participate in analysis

Impact:

1. there is no frontend contract yet for bridging AI analysis and camera-control work
2. future camera teammate integration has no defined handoff point in the current UX

## Recommended Frontend Resolution Order

1. Move the AI audit workspace into a report-aware dashboard route.
2. Pass `site_id` and `report_id` explicitly from `Inspect` into the audit workflow.
3. Replace transient audit state with persisted or resumable state.
4. Add a clear post-generation return path into the existing report lifecycle.
5. Add camera or snapshot selection UI before attempting deeper camera-analysis integration.
6. Rebuild the page with the current component system instead of inline-only styling.

## Immediate Sprint 6 Frontend TODOs

1. Decide whether the new canonical route should be under `dashboard/inspect` or `dashboard/jobsites/[id]`.
2. Add explicit audit context parameters to the current `Inspect -> /audit` redirect.
3. Define the first resumable draft UX for AI-generated inspection edits.
4. Define the first camera-image source selector:
   - local upload only
   - existing site photos
   - selected camera snapshots
5. Replace the current inline audit page structure with dashboard-consistent cards and feedback states.
6. Clean up encoding issues in the current audit UI.

## Summary

The frontend already has a real AI audit surface, but it is still:

1. detached from the dashboard information architecture
2. weakly connected to the report lifecycle
3. not camera-aware
4. not resumable
5. not yet ready to serve as the long-term inspection UX without refactoring
