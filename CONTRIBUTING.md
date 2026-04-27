# Contributing Guide (JT-SWPPP)

Thanks for contributing! This repo uses a lightweight, professional Git workflow:
**feature branches + Pull Requests (PRs)** into `e2i-dev`, keeping the stakeholder `main` branch stable.

---

## Permissions & Guardrails

Our current access includes **pull/push/triage**, but not maintain/admin.  
That means:

- We can create branches, push branches, open PRs, and review.
- We cannot enforce branch protection rules in GitHub settings (requires admin).

**Team rule (self-enforced): Do not push directly to `main` or `e2i-dev`.**  
All changes go through PRs.

---

## Branch Strategy

- `main` — Stakeholder stable branch (only updated after review/sign-off)
- `e2i-dev` — e2i integration branch (team “source of truth” for active development)

Work happens on short-lived branches:

- `feature/<ticket>-short-description`
- `bugfix/<ticket>-short-description`
- `chore/<ticket>-short-description`

Examples:

- `feature/134-add-inspection-form`
- `bugfix/155-fix-login-redirect`
- `chore/162-update-readme`

---

## Getting Started

1. Clone the repo:

   ```bash
   git clone <repo-url>
   cd JT-SWPPP

   ```

2. Consult README.md for setup instructions and code conventions.
