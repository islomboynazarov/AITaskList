# Project Conventions & Guardrails

## Stack & Ports
- Monorepo: /backend (Node.js, Express, TypeScript, Prisma + SQLite on port 3001) and /frontend (React, Vite, TypeScript on port 5173).

## Build & Test Commands
- Build all: 
pm run build
- Backend test: 
pm --prefix backend test

## Non-Negotiable Rules
- Keep all task status transition logic strictly centralized inside ackend/src/services/TaskStateMachine.ts—never scatter status checks across routes.
- Never hard-delete tasks; always set deletedAt and filter out soft-deleted records (deletedAt != null) by default.
- Return consistent JSON error payloads ({ "error": "..." }) with proper HTTP status codes (400, 404, 409).
- Keep increments small (1 to 3 files per step) and never mark an increment completed in context/PLAN.md until 
pm run build and 
pm --prefix backend test pass.
