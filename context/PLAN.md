# PLAN: Smart Tasklist Application (v1)

Source of truth: `TASK.md`. Guardrails: `AGENTS.md`.
Root `package.json` defines `npm run build` (`backend` + `frontend`); backend tests run via `npm --prefix backend test`.

## Conventions enforced across all increments
- All status transition rules live strictly in `backend/src/services/TaskStateMachine.ts`; routes/services never scatter status checks.
- Never hard-delete tasks: `DELETE` sets `deletedAt = now()`, and all reads filter `deletedAt: null`.
- All error responses use `{ "error": "..." }` with HTTP 400 (invalid input), 404 (missing/soft-deleted task), 409 (illegal transition or edit on ARCHIVED).
- 1–3 files per increment; an increment may only be marked `Status: completed` after both `npm run build` and `npm --prefix backend test` pass.
- Out of scope (v1): auth, notifications, recurring tasks, subtasks, attachments.

## Interpretations of damaged bytes in TASK.md
- `title`: required string, 1–120 characters.
- `notes`: optional string; `postponeCount`: Int default `0`; `newDueDate`: ISO date strictly in the future.
- `status`: `PENDING`, `POSTPONED`, `COMPLETED`, `ARCHIVED` (default `PENDING`); `priority`: `LOW`, `MEDIUM`, `HIGH` (default `MEDIUM`).

## INC-01 — Backend scaffold & Prisma data model
Status: completed
Files: `backend/package.json`, `backend/tsconfig.json`, `backend/prisma/schema.prisma`, `backend/src/index.ts`, `backend/src/index.test.ts`
- Configure backend scripts (`build`, `test`), TypeScript compilation, Express/TypeScript/Vitest/Prisma dependencies, and SQLite datasource.
- Define `Task` model with `id` (UUID string), `title`, `notes`, `dueDate`, `priority`, `status`, `postponeCount` (default 0), `deletedAt`, `createdAt`, and enums; generate Prisma client on build.
- Single `GET /api/health` endpoint in `backend/src/index.ts` with one passing health check test.
- Done when: `npm run build` and `npm --prefix backend test` succeed with the backend scaffold in place.

## INC-02 — Centralized state machine & input validation
Status: completed
Files (3): `backend/src/services/TaskStateMachine.ts`, `backend/src/services/taskValidation.ts`, `backend/tests/TaskStateMachine.test.ts`
- Encode the transition table in `TaskStateMachine.ts`: `PENDING -> COMPLETED | POSTPONED | ARCHIVED`, `POSTPONED -> PENDING | COMPLETED | ARCHIVED`, `COMPLETED -> PENDING | ARCHIVED`, `ARCHIVED` terminal; reject illegal transitions (including any edits on ARCHIVED) with 409.
- Encode postpone rule: valid `newDueDate` strictly in the future, sets `dueDate`, `status = POSTPONED`, increments `postponeCount` by 1; expose validation for empty/overlong titles (>120 chars), invalid ISO dates, and invalid enum values (400).
- Unit-test every legal/illegal transition and validation failure.
- Done when: `npm run build` and `npm --prefix backend test` pass with all state-machine unit tests green.

## INC-03 — Task REST API
Status: completed
Files (3): `backend/src/routes/tasks.ts`, `backend/src/app.ts`, `backend/src/index.ts`
- `POST /api/tasks` (create with defaults), `GET /api/tasks` (filter by status/priority, exclude `deletedAt != null`), `GET /api/tasks/:id`, `PATCH /api/tasks/:id` (field edits and status transitions via `TaskStateMachine` only), `POST /api/tasks/:id/postpone`, `DELETE /api/tasks/:id` (soft delete via `deletedAt = now()`).
- Centralized error middleware returns `{ "error": "..." }` with 400/404/409; server listens on port 3001.
- Done when: `npm run build` and `npm --prefix backend test` pass and the API is reachable on port 3001.

## INC-04 — Backend API integration tests
Status: completed
Files (1): `backend/tests/tasks.api.test.ts`
- Cover create + 400 validation, list filtering + soft-delete exclusion, 404 for missing or deleted IDs, all legal transitions and 409 rejections, ARCHIVED immutability, future-date postpone with `postponeCount` increment and `dueDate` update, and consistent `{ "error": "..." }` payloads.
- Done when: `npm run build` and `npm --prefix backend test` pass with integration tests green.

## INC-05 — Frontend task manager UI
Status: completed
Files (3): `frontend/package.json`, `frontend/index.html`, `frontend/src/App.tsx`
- Vite + React + TypeScript entry on port 5173 wired to the backend API on port 3001.
- UI for creating tasks, filtering by status/priority, completing/reopening/archiving/postponing (with future due date input), and soft-deleting tasks; surfaces `{ "error": "..." }` messages inline.
- Done when: `npm run build` builds both packages and `npm --prefix backend test` passes.
