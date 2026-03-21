# Step 006 — Backend Database Schema & Data Access Layer

## Database Setup

- PostgreSQL via Docker: `docker run -d --name vaalitentti-test-pg -p 5434:5432 -e POSTGRES_DB=vaalitentti_test postgres:16-alpine`
- Drizzle ORM v0.33.0 with node-postgres (`pg`) driver
- Connection: `drizzle(pool)` — v0.33 takes a Pool directly, NOT `drizzle({ client: pool })`

## Key Files

- `packages/backend/src/db/connection.ts` — DB connection with env vars (`VAALITENTTI_DB_*` / `VAALITENTTI_TEST_DB_*`)
- `packages/backend/src/db/schema.ts` — Drizzle schema (candidates, tenttiSessions, chatMessages)
- `packages/backend/src/db/dal/` — Data access layer (candidates.ts, sessions.ts, messages.ts)
- `packages/backend/src/db/seed.ts` — Seeds DB from content package YAML files
- `packages/backend/src/db/migrate.ts` — Programmatic migration runner
- `packages/backend/src/db/__tests__/test-helpers.ts` — Test utilities
- `packages/backend/drizzle.config.ts` — Drizzle Kit config
- `packages/backend/drizzle/` — Generated migration SQL files

## Schema Design Notes

- `candidates.slug` has `.unique()` constraint directly on column (NOT via uniqueIndex in config) — required for FK references to work since FKs need unique/primary constraints present before the FK is added
- `tentti_sessions.candidate_slug` references `candidates.slug` with unique index (one session per candidate)
- `chat_messages.session_id` references `tentti_sessions.id`
- JSONB columns for vaalikoneAnswers, socialLinks, committeeMemberships
- All timestamps use `withTimezone: true`

## Drizzle v0.33 API Notes

- pgTable third arg (config) returns an object with named keys `{ slugIdx: uniqueIndex(...) }`, NOT an array
- `drizzle(pool)` — pass Pool directly, NOT `{ client: pool }`
- Import `NodePgDatabase` from `drizzle-orm/node-postgres`

## DAL Pattern

- All functions take `db: NodePgDatabase` as first parameter
- All return domain types from @vaalitentti/shared, NOT raw DB rows
- `toDomainCandidate()` / `toDomainSession()` / `toDomainMessage()` do the mapping
- Optional fields use conditional spread: `...(row.photoUrl != null && { photoUrl: row.photoUrl })`

## Testing

- 48 tests across 4 files (candidates, sessions, messages, seed)
- vitest config: `pool: 'forks'`, `poolOptions.forks.singleFork: true`, `fileParallelism: false`
- Test env vars set in vitest.config.ts `env` block (port 5434 for test DB)
- Each file uses `beforeEach → cleanTestData()` and `afterAll → closeTestDb()`
- `cleanTestData` deletes in FK order: messages → sessions → candidates
- Test helpers: `makeTestCandidate()`, `insertTestCandidate()`, `insertTestSession()`, `insertTestMessage()`

## Running

- Generate migrations: `npm run db:generate` (in backend dir)
- Run migrations: `npm run db:migrate`
- Seed DB: `npm run db:seed`
- Tests: `npm test` (requires test PostgreSQL on port 5434)
