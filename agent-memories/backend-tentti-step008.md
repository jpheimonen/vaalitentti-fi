# Step 008 — Backend Tentti Session Lifecycle Management

## Architecture

- Tentti module lives at `packages/backend/src/tentti/`
- Clean separation: state machine → service layer → route handlers
- Routes mounted under `/portal/tentti` with auth middleware

## Key Files

- `src/tentti/state-machine.ts` — Valid state transitions, `isFinalized()`, `getFinalizationReason()`, `InvalidStateTransitionError`
- `src/tentti/service.ts` — Business logic: `startTentti()`, `resumeTentti()`, `sendMessage()`, `endTentti()`, `getSessionStatus()`
- `src/tentti/routes.ts` — Thin Hono route handlers, `createTenttiRoutes(db)` factory
- `src/tentti/index.ts` — Public re-exports
- `src/app.ts` — `mountPortalRoutes(authProvider, db)` wires auth + tentti routes
- `src/index.ts` — Entry point that creates DB connection, registers auth providers, mounts portal routes

## Route Mounting

- `app.ts` has `mountPortalRoutes(authProvider, db)` that creates a portalApp sub-Hono with auth middleware
- Tentti routes are mounted at `/portal/tentti/*`
- All portal routes are protected by auth middleware

## Endpoints

- `POST /portal/tentti/start` — Create session (body: `{ language: 'fi'|'en' }`), returns 201
- `GET /portal/tentti/resume` — Get session + messages, returns null session if none exists
- `POST /portal/tentti/message` — Send message (body: `{ content: string }`), returns candidate + AI messages
- `POST /portal/tentti/end` — Finalize session
- `GET /portal/tentti/status` — Lightweight status check

## Service Layer Error Types

- `SessionAlreadyExistsError` — One session per candidate
- `NoSessionError` — No session found
- `SessionFinalizedError` — Session is finalized, can't accept messages

## AI Responses

- Placeholder stub in step 008: `getPlaceholderAiResponse()` and `getPlaceholderInitialMessage()`
- Will be replaced by real LLM integration in step 009

## Tests (70 tentti-specific tests)

- `src/tentti/__tests__/state-machine.test.ts` — 22 tests (pure logic, no DB)
- `src/tentti/__tests__/service.test.ts` — 22 tests (real test DB)
- `src/tentti/__tests__/routes.test.ts` — 26 tests (Hono test client + test DB, includes auth enforcement + full lifecycle integration)

## Running Tests

```bash
cd packages/backend && npx vitest run
```

Total: 144 tests across 10 files (includes DAL, auth, tentti)
