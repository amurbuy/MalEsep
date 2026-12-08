# CLAUDE.md — MalEsep

Source of truth for requirements: @SPEC.md

## How to work in this repo
- Talk to the user in Russian. Code, identifiers and commits in English. UI strings only via `web/src/i18n/{kk,ru}.json`.
- Work **one stage / one task at a time**, in the order of SPEC.md §9. Before coding a task, show a short plan and wait for approval.
- Never build anything listed in SPEC.md §8 (Out of scope) unless the user explicitly asks.
- After finishing a task: run linters and tests, tick its checkbox in SPEC.md §9, and propose a commit message (Conventional Commits).
- If a requirement is unclear or contradicts the code, ask instead of guessing. If a decision changes, update SPEC.md (the user keeps a Word copy in sync separately).
- Explain what you did in simple terms: the user is learning FastAPI backend and AI engineering on this project.

## Hard rules
- Every DB query on farm data is scoped by the caller's farm membership.
- `events` are append-only: no UPDATE/DELETE endpoints.
- All CV detector usage goes through `app/cv/detector.py::Detector`.
- Vet triage never outputs dosages; doses come only from `vet_drugs` records.
- Never commit secrets, `.env`, raw training data or model weights.

## Commands
- Run: `docker compose up --build`
- Migrate: `docker compose exec api alembic upgrade head`
- Backend tests: `docker compose exec api pytest`
- Frontend: `cd web && npm run dev` / `npm test`
