# Sprint 5 UI Restructuring Plan

Last updated: March 19, 2026
Branch target: `feature/sprint-5-ui-refactor-clean`
Canonical source: MVP specification provided by PM/user, plus Sprint 5 workflow clarifications captured during implementation
Scope: information architecture reset, page responsibility mapping, current implementation status, and unresolved PM questions for Sprint 5 UI implementation

## Purpose

Sprint 5 should treat the MVP specification as the canonical UI architecture.

The current dashboard structure was built around an earlier IA and no longer matches the MVP cleanly. The Sprint 5 effort should therefore be treated as a UI restructuring pass, not just a visual redesign pass.

Use `frontend-sprint-5-current-state.md` as the current branch handoff. This document remains the architecture and open-questions note.

## Current Implementation Status

The Sprint 5 branch is no longer planning-only. The core IA reset has already been landed.

Implemented in the active branch:

1. top-level authenticated nav aligned to `Dashboard`, `Jobsites`, `Management`, `Pending`, `Inspect`, and `New Project`
2. role-aware gating for those routes
3. contractor signup constrained to `general_contractor`
4. contractor-created jobsites entering `pending`
5. admin and super-admin approval moving jobsites to `active`
6. Inspect-page KPI and queue logic for newly active jobsites and pending-review reports
7. public finalized-report routes and pages

Remaining work is now primarily refinement, workflow-hardening, and product-clarification work.

## Canonical MVP Navigation

The MVP defines the primary authenticated navigation as:

1. `Dashboard`
2. `Jobsites`
3. `Management`
4. `Pending`
5. `Inspect`
6. `New Project`

Role visibility from the MVP:

1. `Dashboard`: all authenticated users
2. `Jobsites`: all authenticated users
3. `Management`: admin and super admin only
4. `Pending`: admin and super admin only
5. `Inspect`: all except contractors
6. `New Project`: contractors, admin, and super admin

## Current UI Architecture Snapshot

The current dashboard structure is still organized around older top-level hubs:

1. `Jobsites`
2. `Cameras`
3. `Reports`
4. `Team`

The current app also still includes legacy routes and redirects such as:

1. `/dashboard/team`
2. `/dashboard/cameras`
3. `/dashboard/reports`
4. `/dashboard/sites`
5. `/dashboard/jobsites`
6. `/dashboard/manage-team`
7. `/dashboard/assignments`
8. `/dashboard/super-admin/admin-users`
9. `/dashboard/security-logs`
10. `/dashboard/alerts`
11. `/dashboard/compliance`

This was the primary mismatch Sprint 5 needed to correct. Most of this navigation drift has now been resolved in the active branch, though backend terminology and some legacy assumptions still remain.

## Required Restructuring Highlights

### 1. Replace Legacy Dashboard IA With MVP IA

Sprint 5 should replace the current top-level dashboard navigation model with the MVP navigation model.

This means the UI should no longer treat `Cameras`, `Reports`, and `Team` as separate top-level hubs in the primary nav.

### 2. Consolidate Admin Operations Under `Management`

Per MVP, the following need to live under one consolidated admin/super-admin surface:

1. `Users`
2. `Cameras`
3. `Jobsites`

This means current admin-oriented pages such as `team`, `cameras`, and some report/jobsite admin actions should be restructured into one `Management` page with tabs.

### 3. Standardize Product Terminology Around `Jobsites`

The codebase currently mixes `sites`, `jobsites`, and `projects` as UI-facing concepts.

Sprint 5 should standardize the UI language around `Jobsites` to match the MVP, even if backend entities continue to use `site` internally.

### 4. Distinguish Operational Pages From Management Pages

The MVP separates:

1. user-facing assigned-site browsing (`Jobsites`)
2. centralized admin management (`Management > Jobsites`)
3. approval workflow (`Pending`)
4. inspection workflow (`Inspect`)

These should not be treated as one page with minor tab changes. They represent different user intents.

### 5. Build `Inspect` As A Workflow Entry Point

The MVP references both:

1. an `Inspect` nav item
2. an `Individual Jobsite Inspection Portal`

Recommended interpretation:

1. `Inspect` = inspection queue / launch page
2. inspection portal = jobsite-specific report workspace

This should be designed as a parent-child workflow, not as two unrelated destinations.

### 6. Preserve The Jobsite Detail Page As The Command Center

The MVP individual jobsite page is still the core project-specific workspace.
It needs to contain:

1. expandable metadata header
2. live camera gallery / PTZ access
3. report dashboard

This should remain distinct from the `Inspect` route.

### 7. Treat Sprint 5 As Layout-First Where Tasks Explicitly Say Dummy Data

The Sprint 5 task list repeatedly specifies artifacts with dummy data.

That means the immediate goal is:

1. correct layout
2. correct IA
3. correct navigation
4. correct page shells

It does not require final backend wiring for every page in this sprint.

Implementation note:

1. the active branch now goes beyond dummy page shells for auth, jobsite lifecycle, approvals, inspection review, and public-report routing

## Current-to-MVP Route Mapping

Recommended target mapping for Sprint 5:

1. `/dashboard` -> `Dashboard`
2. `/dashboard/jobsites` -> canonical `Jobsites` hub
3. `/dashboard/jobsites/[id]` or `/dashboard/sites/[id]` -> canonical individual jobsite page
4. `/dashboard/management` -> new consolidated admin page
5. `/dashboard/pending` -> new pending jobsites page
6. `/dashboard/inspect` -> new inspection launch page
7. `/dashboard/new-project` -> contractor pending-project form

Recommended legacy handling:

1. `/dashboard/team` -> migrate into `Management > Users`
2. `/dashboard/cameras` -> migrate into `Management > Cameras`
3. `/dashboard/sites` -> merge conceptually into `Jobsites`
4. `/dashboard/reports` -> likely reduce to contextual report views from jobsites or inspect flow
5. `/dashboard/manage-team` -> redirect to `/dashboard/management?tab=users`
6. `/dashboard/assignments` -> redirect to `/dashboard/management?tab=users` or remove
7. `/dashboard/super-admin/admin-users` -> redirect to `/dashboard/management?tab=users`
8. `/dashboard/alerts` and `/dashboard/compliance` -> likely subordinate views, not top-level Sprint 5 nav items
9. `/dashboard/security-logs` -> not present in MVP nav; clarify whether deferred or hidden from primary nav

## Sprint 5 Task List vs MVP Gaps

The current Sprint 5 tasks explicitly cover:

1. Login Page
2. Jobsites Home Page
3. Management Page
4. Individual Jobsites Page
5. New Project Form
6. Pending Jobsites Page

The MVP also includes pages not explicitly called out in the current Sprint 5 task list:

1. `Dashboard`
2. `Inspect`
3. `Public Portal`
4. New User Form
5. Change Password Form

This creates a scope ambiguity.

Current branch outcome:

1. `Dashboard`, `Inspect`, and public-report surfaces are implemented at a usable branch level
2. new-user and change-password flows still need more deliberate product shaping if they become explicit Sprint 5 deliverables

## Meeting-Derived Confirmations From Sprint 5 Review

The Sprint 5 review meeting materially reinforces the MVP, but mostly around the inspection and reporting workflow rather than the full dashboard IA. The MVP should remain the canonical source for information architecture. The meeting adds stronger confirmation and refinement for the inspection surfaces.

### Confirmed Product Direction

1. The AI-assisted inspection form / inspector portal concept was affirmed as directionally correct.
   - The team described it as a near one-to-one remake of the prior inspection form, with a cleaner and more modern presentation.
   - The PM response was positive and did not request a structural rethink of the inspection flow.
2. The individual jobsite page remains the expected trigger point for report creation.
   - The meeting explicitly described a flow where clicking `Create Report` from the individual jobsite page launches the AI inspector workflow.
   - This reinforces the MVP connection between the jobsite detail surface and the inspection and report pipeline.
3. Manual photo upload remains required even if camera-triggered snapshots become the default later.
   - The PM explicitly asked to keep the `Choose Photos` capability because some clients may not have cameras and some inspections may still happen in person.
4. Corrective action entry should support multiple structured items.
   - The PM asked for corrective items to behave more like repeatable bullet-point entries with add-item behavior rather than one large freeform field.
5. Certification must be explicit before PDF generation.
   - The meeting requested that the inspector see the certification language on the page and acknowledge it via a checkbox before `Generate PDF` is allowed.
6. Mobile usage is a real usage mode for the inspection experience.
   - The PM stated that inspectors usually use a mobile device, even if some work may later be finalized on a desktop or laptop.
7. Expanded project and client metadata needs a database home.
   - The meeting included a specific action item to ensure the database can store the full set of jobsite and client information discussed in the workflow.
8. AI integration is still local-branch work, not deployed production behavior.
   - The meeting explicitly described the AI branch as local-only and not yet deployed because the team did not want to disrupt the current Railway deployment.

### UI Implications For Sprint 5

1. The inspection and report surfaces are no longer speculative.
   - They should be treated as confirmed product direction, even if final runtime AI behavior is still deferred.
2. The jobsite page and inspect flow must be designed together.
   - The meeting confirms that jobsite-level `Create Report` should launch the inspection workflow.
   - That makes the relationship between `Jobsites`, individual jobsite detail, `Inspect`, and the inspection portal more important to resolve early.
3. The inspection form should not be treated as desktop-only.
   - Mobile constraints must influence spacing, field grouping, action placement, and photo handling.
4. Sprint 5 should preserve a manual inspection path.
   - The UI should not assume the presence of connected cameras for every workflow.
5. The report form needs structured corrective-action affordances and explicit certification gating.
   - These are concrete form-behavior requirements, not just styling preferences.
6. AI deployment should remain decoupled from UI restructuring.
   - The meeting supports continued UI progress without requiring the AI sidecar to be production-ready in the same sprint.

### Where The Meeting Does Not Replace The MVP

The meeting did not clearly settle the broader dashboard information architecture. It was much more specific about the inspection and report experience than about the top-level nav model.

That means:

1. the MVP still remains the canonical source for top-level navigation and page responsibility
2. the meeting should be treated as additional confirmation for inspection and report surfaces
3. unresolved IA questions around `Dashboard`, `Management`, `Pending`, and `Inspect` still need PM confirmation

## PM Questions / Product Decisions Needed

These questions should be forwarded to PM before implementation gets too deep.

## Key IA Questions That Must Be Resolved Before UI Refactoring

These are the highest-priority information architecture questions. They block confident Sprint 5 implementation because they affect route ownership, navigation, page scope, and whether work will need to be redone later.

### 1. What Is The Canonical Top-Level Authenticated Navigation?

Question:

1. Should Sprint 5 replace the current top-level dashboard navigation immediately with the MVP nav:
   - `Dashboard`
   - `Jobsites`
   - `Management`
   - `Pending`
   - `Inspect`
   - `New Project`

Why this matters:

1. The current app still uses a legacy nav centered around `Jobsites`, `Cameras`, `Reports`, and `Team`.
2. If the top-level nav is not locked first, page work will be built on the wrong IA and likely need to be restructured later.
3. This decision determines whether current top-level routes become:
   - canonical destinations
   - sub-tabs under `Management`
   - redirects
   - or removed from primary nav

### 2. What Is The Canonical Relationship Between `Jobsites`, `Management > Jobsites`, and `Pending`?

Question:

1. How should the product distinguish:
   - assigned-site browsing for all users
   - centralized admin jobsite management
   - pending-jobsite approval/finalization

Why this matters:

1. The MVP intentionally separates these three concerns, but the current app still mixes operational views and admin-management views.
2. Without a clear ownership model, the UI can easily duplicate actions across multiple pages.
3. This affects where users expect to:
   - browse assigned jobsites
   - edit active jobsite metadata
   - archive jobsites
   - activate pending jobsites
   - upload reports

### 3. What Is The Canonical Inspection Flow?

Question:

1. Is `Inspect` a queue/launcher page only, or should it also contain the actual inspection workspace?
2. How should it relate to the `Individual Jobsite Inspection Portal` described in the MVP?

Why this matters:

1. The MVP references both an `Inspect` nav destination and a jobsite-specific inspection portal.
2. If this relationship is not defined up front, the team may design two overlapping inspection experiences.
3. This decision affects:
   - navigation hierarchy
   - page layouts
   - CTA placement
   - report creation flow
   - role visibility for inspectors/admins/super-admins

### 4. Which Legacy Routes Survive Sprint 5 And Which Become Redirects?

Question:

1. Should legacy surfaces like `Team`, `Cameras`, `Reports`, `Assignments`, and `Admin Users` remain visible during transition, or should Sprint 5 retire them from primary nav immediately?

Why this matters:

1. The current codebase already has these pages and redirects.
2. Sprint 5 can either:
   - preserve them temporarily to reduce disruption
   - or treat the MVP structure as a clean break
3. This affects implementation cost, redirect strategy, and user confusion during the transition.

### 5. What Is In Sprint 5 Scope Versus Post-Sprint 5 Scope?

Question:

1. Are `Dashboard`, `Inspect`, `Public Portal`, `New User Form`, and `Change Password Form` part of Sprint 5 deliverables, or only part of the broader MVP?

Why this matters:

1. The MVP includes more surfaces than the current Sprint 5 task list.
2. If scope is not clarified, the team can overbuild or underbuild the sprint.
3. This directly affects schedule, artifact expectations, and what “done” means for the Sprint 5 branch.

### 6. What Product Terminology Should Be Treated As Canonical In The UI?

Question:

1. Should the UI standardize on `Jobsite` everywhere, even if backend models still use `site` internally?

Why this matters:

1. The current codebase and docs mix `site`, `jobsite`, and `project`.
2. Inconsistent naming makes IA harder to understand and weakens navigation clarity.
3. This decision affects:
   - nav labels
   - page titles
   - filters
   - table headers
   - CTA wording
   - design-system copy consistency

### 7. How Much Role Difference Should Be Visible In The UI?

Question:

1. Do admin and super admin have meaningfully different UI experiences in Sprint 5, or mostly the same layout with limited behavioral differences?
2. Can contractors edit active jobsite information from `Jobsites`, or only create pending projects through `New Project`?
3. Do contractors get PTZ access on jobsite pages even though they are excluded from the `Inspect` workflow?

Why this matters:

1. Role differences drive whether one page shell can be reused cleanly or whether separate affordances are required.
2. This affects action visibility, CTA placement, tab visibility, and whether the same layout can satisfy all user types.
3. Without this clarity, the UI will either overexpose actions or require avoidable rework later.

### 8. How Should Inspection-Form-Specific Requirements Be Modeled?

Question:

1. Should corrective actions be implemented as repeatable structured items in Sprint 5, or is a layout placeholder acceptable until the inspection workflow is fully wired?
2. Is the certification checkbox a Sprint 5 UI requirement, or should it wait for the full inspection form implementation?
3. Is mobile optimization for the inspection form expected in Sprint 5, or only documented as a follow-up requirement?

Why this matters:

1. The Sprint 5 meeting gave concrete feedback on inspection-form behavior, not just appearance.
2. These decisions affect form structure, validation, mobile layout, and what the team considers final for the inspection UI.
3. If unresolved, the team may either underbuild the form behaviors or invest in functionality that is not yet in sprint scope.

## Recommended PM Escalation Priority

If PM only answers a few questions first, these should be answered in this order:

1. canonical top-level nav
2. canonical relationship between `Jobsites`, `Management > Jobsites`, and `Pending`
3. canonical inspection flow (`Inspect` vs inspection portal)
4. Sprint 5 scope boundaries
5. legacy route survival vs redirect strategy
6. inspection-form behavior requirements (corrective items, certification gate, mobile expectation)

## PM Quick-Response Packet

If PM only has time to answer the minimum blocker questions, send this exact packet.

### 1. Confirm The Canonical Top-Level Nav

Question:

Should Sprint 5 fully replace the current dashboard nav with:

1. `Dashboard`
2. `Jobsites`
3. `Management`
4. `Pending`
5. `Inspect`
6. `New Project`

Why this blocks implementation:

1. The current app still uses legacy top-level sections like `Team`, `Cameras`, and `Reports`.
2. We cannot safely redesign the sidebar, route shells, or page hierarchy until the canonical nav is locked.
3. This decision determines which routes become:
   - primary pages
   - management sub-tabs
   - redirects
   - or deprecated surfaces

### 2. Confirm The Ownership Split Between `Jobsites`, `Management > Jobsites`, and `Pending`

Question:

How should these three surfaces divide responsibility:

1. `Jobsites` = assigned-site browsing for all users
2. `Management > Jobsites` = admin management table
3. `Pending` = approval/finalization workflow

Why this blocks implementation:

1. These pages currently overlap in actions like editing sites, archiving sites, activating pending sites, and uploading reports.
2. Without a clear ownership model, the UI will duplicate controls across multiple pages.
3. This affects page layout, tab structure, CTA placement, and which routes need to exist at all.

### 3. Confirm The Inspection Flow Structure

Question:

Is `Inspect`:

1. a queue / launcher page only, with a separate jobsite-specific inspection portal
2. or the full inspection workspace itself

Also:

3. should `Create Report` on the individual jobsite page launch that inspection workflow

Why this blocks implementation:

1. The MVP references both `Inspect` and an individual inspection portal.
2. The Sprint 5 meeting strongly suggests jobsite `Create Report` should launch the AI inspection flow.
3. Until this is defined, we cannot confidently design the route structure, page handoff, or report-workflow CTAs.

### 4. Confirm What Is Actually In Sprint 5 Scope

Question:

For Sprint 5, are these required now or later:

1. `Dashboard`
2. `Inspect`
3. `Public Portal`
4. `New User Form`
5. `Change Password Form`

Why this blocks implementation:

1. The MVP includes more surfaces than the current Sprint 5 task list.
2. If scope is unclear, we risk building too much or leaving out required page shells.
3. This directly affects branch scope, route setup, and the definition of done for the sprint.

### 5. Confirm Whether Legacy Pages Should Survive Or Redirect

Question:

Should these legacy routes remain temporarily, or should Sprint 5 retire them from primary nav:

1. `Team`
2. `Cameras`
3. `Reports`
4. `Assignments`
5. `Admin Users`

Why this blocks implementation:

1. These pages already exist in the codebase.
2. We need to know whether Sprint 5 is a clean IA break or a staged transition.
3. This affects redirect logic, sidebar cleanup, route preservation, and how much UI duplication we tolerate.

### 6. Confirm Inspection-Form-Specific Requirements

Question:

Should Sprint 5 treat these as required behavior now:

1. corrective actions as repeatable structured entries
2. certification checkbox required before `Generate PDF`
3. mobile-first inspection layout expectations
4. keep manual `Choose Photos` flow even if camera capture is later primary

Why this blocks implementation:

1. The Sprint 5 meeting gave explicit feedback on these behaviors.
2. These are not just styling details; they affect component structure, validation rules, and responsive layout.
3. If unresolved, we may either underbuild the inspection UI or hardcode behaviors that are not actually in sprint scope.

### IA / Scope

1. Is Sprint 5 expected to include the final `Dashboard` page, or is that deferred despite being part of the MVP?
2. Is Sprint 5 expected to include the `Inspect` page shell, or is that a later sprint?
3. Is the `Public Portal` part of Sprint 5, or is it outside current sprint scope?

### Auth Surface

4. Should the `New User Form` from the MVP be implemented as a real workflow in Sprint 5, or should the UI only show a finalized layout while the backend flow remains deferred?
5. Should the `Change Password Form` from the MVP be implemented now, or should it remain a later auth slice?

### Navigation / Naming

6. Should the product term be standardized to `Jobsites` everywhere in UI, even if backend APIs and code continue using `site` internally?
7. Should legacy routes like `Team`, `Cameras`, `Reports`, and `Assignments` disappear from the primary nav immediately in Sprint 5, or remain temporarily as redirects?

### Permissions / Role Experience

8. Can contractors edit active jobsite information from the `Jobsites` page as implied in the MVP, or should contractor editing be limited to pending-jobsite initialization only?
9. Do admins and super admins have identical UI capabilities in `Management`, or should Sprint 5 reflect meaningful differences between those roles?
10. The MVP says universal PTZ access for all authorized users on a jobsite, but also excludes contractors from the `Inspect` workflow. Should contractors still have PTZ access from the individual jobsite page?

### Reports / Workflow Ownership

11. The MVP allows report upload both on the individual jobsite page and within `Management > Jobsites`. Which is the canonical place for report administration, and is the management-tab upload intended for bulk/admin-only correction workflows?
12. Should `Create Report` exist only from the inspection workflow, or also directly from the jobsite page?

### Pending / Project Lifecycle

13. Can admins create a pending jobsite and activate it entirely from `Management > Jobsites`, bypassing the `Pending` page, or should `Pending` remain the only finalization surface?
14. Are contractors always auto-assigned to the pending jobsite they create, and does that assignment remain after activation unless removed by admin?

### Data Requirements / Metadata

15. Which jobsite data fields are required versus optional at each stage of the lifecycle? This needs Sprint Review clarification because downstream IA surfaces already assume location metadata such as project address, and the current contractor `New Project` form does not yet collect the full set of fields implied by `Jobsites`, individual jobsite detail, public reporting, and management views.

### KPI Definitions

16. What exact KPI cards must appear on the `Dashboard` page in Sprint 5?
17. Is the compliance score always derived from the most recent weekly report using `x / 24`, or are there additional weighting rules planned later?
18. Is the `inspection pending` tag always refreshed every Monday, or should the UI simply consume a backend-provided boolean when available?
19. What exact parameters determine when a jobsite is due for inspection? Sprint Review still needs to define whether this is driven by weekly cadence, approval date, last finalized inspection date, report initiation state, or a backend-computed due flag so the frontend can calculate Inspect-page KPIs consistently.
20. Should corrective actions in the inspection workflow be modeled as repeatable structured bullet items in Sprint 5, or just represented visually for now?
21. Is the certification checkbox a required Sprint 5 interaction before `Generate PDF`, or only a later workflow rule once the inspection form is fully integrated?
22. Is mobile-first optimization of the inspection experience part of Sprint 5 acceptance, or only a known follow-up priority?

## Current Known Gaps

The main remaining gaps after the current implementation round are:

1. jobsite-user assignment still relies on `Users.sites_assigned` instead of a canonical assignment table
2. assignment audit metadata such as `assigned_at` and `assigned_by` is not stored yet
3. the contractor new-project form captures fewer fields than some downstream IA surfaces appear to expect
4. Inspect-page KPI logic is intentionally provisional until PM confirms exact inspection-due parameters
5. AI-driven PDF generation and storage are still not fully integrated
6. public QR behavior is represented by public routes, but QR asset generation itself is still pending

## Recommended Implementation Order

To minimize churn, implement Sprint 5 in this order:

1. establish the new canonical nav and route shells
2. finalize the `Jobsites` hub shell and card/table layouts
3. finalize the individual jobsite page shell
4. build the consolidated `Management` page with three tabs
5. build the `Pending` page shell
6. build the `New Project` form shell
7. add the `Dashboard` and `Inspect` shells if confirmed in Sprint 5 scope
8. apply final login-page layout updates
9. convert or redirect legacy routes after the new IA is in place

## Recommendation For Tomorrow's Starting Point

Tomorrow's UI work should begin from the clean UI branch and treat this document as the working architecture note.

Use:

1. branch: `feature/sprint-5-ui-refactor-clean`
2. worktree: `e:\MCS College Course Notes and Content\e2i\JT SWPPP project\jt_swppp_code_repo\JT-SWPPP-sprint5-ui`

The MVP should be treated as canonical unless PM resolves one of the questions above differently.

notes: one on one meeting with pm - 
1. 2 methods for creating a user account:
   1. GA account for contractors default RBAC
   2. super admin creates an account for them and assigns them to a jobsite
2. QR code : public portal: determine RBAC privileges. 

3. jobsite creation:
   1. 1. GA project / site creation / must be approved by admin
   2. 2. Super admin / admin: can create jobs: no approval needed.

4. jobsite creation:

5. super admin will be able to elevate or deactivate admin accounts within management page / users tab. 
