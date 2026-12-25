# Progress

## INC-02 — Centralized state machine & input validation
- Added `backend/src/services/TaskStateMachine.ts` with centralized transition rules, archived-edit guard, and postpone logic (future-date check, status set to POSTPONED, postponeCount increment).
- Added `backend/src/services/taskValidation.ts` for title/notes/dueDate/priority/status validation with 400-compatible `AppError`s.
- Added `backend/tests/TaskStateMachine.test.ts` covering legal/illegal transitions, archived edit/postpone rejection, postpone rules, and validation failures.
- Verified: `npm run build` and `npm --prefix backend test` pass.

## INC-03 — Task REST API
- Added `backend/src/routes/tasks.ts` with create, list (status/priority filters, `deletedAt: null`), get, patch, postpone, and soft-delete endpoints delegating all status rules to `TaskStateMachine`.
- Added `backend/src/app.ts` mounting `/api/tasks` and `/api/health` with centralized `{ "error": "..." }` error middleware (400/404/409).
- Updated `backend/src/index.ts` to re-export `app` and listen on port 3001.
- Verified: `npm run build`, `npm --prefix backend test`, API smoke checks on port 3001, and `@reviewer` audit all pass.

## INC-04 — Backend API integration tests
- Added `backend/tests/tasks.api.test.ts` covering create/400 validation, list filtering + soft-delete exclusion, 404 for missing/deleted IDs, all legal transitions + 409 illegal/ARCHIVED cases, postpone future-date behavior (`postponeCount` increment, `dueDate` update) and invalid-date 400s, and consistent `{ "error": "..." }` payloads.
- Verified: `npm run build` and `npm --prefix backend test` pass (34 tests); `@reviewer` audit passed after adding missing legal-transition cases.

## INC-05 — Frontend task manager UI
- Implemented full React task manager in `frontend/src/App.tsx` wired to `http://localhost:3001/api`: create form, status/priority filters, complete/reopen/archive/postpone (future due date input), and soft-delete actions.
- All mutations delegate to backend REST endpoints; `{ "error": "..." }` messages from 400/404/409 responses are displayed inline via `role="alert"`.
- Verified: `npm run build` (backend + frontend Vite/TypeScript) and `npm --prefix backend test` (34 tests) pass; `@reviewer` audit PASS.
