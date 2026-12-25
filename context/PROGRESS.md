# Progress

## INC-02 — Centralized state machine & input validation
- Added `backend/src/services/TaskStateMachine.ts` with centralized transition rules, archived-edit guard, and postpone logic (future-date check, status set to POSTPONED, postponeCount increment).
- Added `backend/src/services/taskValidation.ts` for title/notes/dueDate/priority/status validation with 400-compatible `AppError`s.
- Added `backend/tests/TaskStateMachine.test.ts` covering legal/illegal transitions, archived edit/postpone rejection, postpone rules, and validation failures.
- Verified: `npm run build` and `npm --prefix backend test` pass.
