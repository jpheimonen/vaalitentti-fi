# Step 010 — Backend Session Timeout Enforcement

## Architecture

The timeout system has three layers:

1. `timeout-config.ts` — reads env vars for timeout durations and check interval
2. `timeout-service.ts` — detection logic (`detectTimedOutSessions`) and enforcement with race condition handling (`enforceTimeout`, `runTimeoutCheck`)
3. `timeout-worker.ts` — periodic scheduler (`createTimeoutWorker`) using `setInterval`

## Key Files

- `src/tentti/timeout-config.ts` — `TimeoutConfig` interface, `getTimeoutConfig()` reads from env
- `src/tentti/timeout-service.ts` — Detection + enforcement + `PostFinalizationHook` type
- `src/tentti/timeout-worker.ts` — `createTimeoutWorker()` with start/stop/isRunning/runOnce
- `src/tentti/index.ts` — Re-exports all timeout types and functions
- `src/index.ts` — Integrates timeout worker with server lifecycle (start on boot, stop on SIGINT/SIGTERM)

## Environment Variables

- `TIMEOUT_RESPONSE_DAYS` — Per-response timeout in days (default: 7)
- `TIMEOUT_HARD_LIMIT_DAYS` — Hard limit in days (default: 30)
- `TIMEOUT_CHECK_INTERVAL_MS` — Check interval in milliseconds (default: 300000 = 5 minutes)

## Two-Phase Detection/Enforcement

1. Phase 1: Query all active sessions, compare timestamps against thresholds
2. Phase 2: Before finalizing, re-read session from DB to handle race conditions
   - Skip if state changed (e.g., candidate finalized their own session)
   - Skip if lastActivityAt updated (e.g., candidate sent a message during check window)

## Post-Finalization Hook

- `PostFinalizationHook` type: `(session: TenttiSession) => Promise<void>`
- Default: no-op (step 011 implements transcript publication)
- Hook errors are logged but don't fail the finalization

## Tests (31 total)

- `timeout-service.test.ts` — 24 tests (9 unit for detection, 15 integration with real DB)
- `timeout-worker.test.ts` — 7 tests (mocked runTimeoutCheck, tests scheduling/resilience)

## Notes

- Some pre-existing test failures in full suite (DB state cleanup issues between test files), not related to step 010
- TypeScript compiles cleanly with `--noEmit`
