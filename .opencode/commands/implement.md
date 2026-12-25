---
description: Implement a single increment from context/PLAN.md, verify build/tests, review, and commit.
---
Execute ONLY increment **$ARGUMENTS** from `context/PLAN.md`:
1. Read `AGENTS.md`, `TASK.md`, and the `$ARGUMENTS` section of `context/PLAN.md`.
2. Write the production code and automated tests required for `$ARGUMENTS` (keep scope strictly limited to this increment).
3. Run `npm run build` and `npm --prefix backend test`. Fix any errors until both pass 100%.
4. Delegate to `@reviewer` to audit `git diff` against `AGENTS.md`. Fix any `FAIL` findings and re-run tests.
5. Update `context/PLAN.md` to mark `$ARGUMENTS` as `completed`, append a brief summary to `context/PROGRESS.md`, and commit via `git add -A && git commit -m "feat($ARGUMENTS): complete increment"`.
