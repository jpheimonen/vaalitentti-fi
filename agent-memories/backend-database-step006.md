# Step 006 — Backend Database Schema and Data Access Layer

## Database Setup

- PostgreSQL connection via `packages/backend/src/db/connection.ts`
- Environment variables: `VAALITENTTI_DB_*` (dev) and `VAALITENTTI_TEST_DB_*` (test)
- Test DB runs on port 5434 via Docker container `vaalitentti-test-pg`
- Test DB name: `vaalitentti_test`

## Drizzle ORM Notes (v0.33.0)

- **pgTable third arg** must return an object (NOT an array): `(table) => ({ idx: uniqueIndex(...) })`
- **drizzle()** takes the pool directly: `drizzle(pool)`, NOT `drizzle({ client: pool })`
- For FK references to non-PK columns, the referenced column needs `.unique()` on the column definition (not just a separate uniqueIndex) to ensure the UNIQUE CONSTRAINT exists before FK creation in migration SQL
- Migration generated via `npx drizzle-kit generate` from `packages/backend/`

## Schema (packages/backend/src/db/schema.ts)

- `candidates` table: slug has `.unique()`, vaalikoneAnswers as JSONB, optional fields nullable
- `tentti_sessions` table: unique index on candidateSlug, FK to candidates.slug, state index
- `chat_messages` table: FK to tenttiSessions.id, index on sessionId

## Data Access Layer (packages/backend/src/db/dal/)

- `candidates.ts`: getCandidateBySlug, getCandidateById, getAllCandidates, upsertCandidate
- `sessions.ts`: createSession (with DuplicateSessionError), getSessionByCandidateSlug/ById, updateSessionState, updateSessionActivity, getSessionsByState, getFinalizedSessions
- `messages.ts`: createMessage, getMessagesBySessionId, countMessagesBySessionId
- All DAL functions take `db: NodePgDatabase` as first param, return domain types (not raw rows)

## Seeding (packages/backend/src/db/seed.ts)

- `seedCandidates(db, dir?)` reads YAML via `loadAllCandidates()` from shared loaders
- Upserts by slug — idempotent, logs created vs updated
- Default candidates dir: `packages/content/data/candidates`

## Testing

- Test helpers: `packages/backend/src/db/__tests__/test-helpers.ts`
- `getTestDb()` creates connection + runs migrations
- `cleanTestData()` uses `TRUNCATE ... CASCADE` for clean slate
- Factory functions: `makeTestCandidate`, `insertTestCandidate`, `insertTestSession`, `insertTestMessage`
- vitest config: `fileParallelism: false`, `singleFork: true`, test env vars for port 5434
- 48 tests across 4 files: candidates.test.ts (13), sessions.test.ts (19), messages.test.ts (11), seed.test.ts (5)

## Running Tests

```bash
cd packages/backend && npx vitest run
```

Env vars are configured in vitest.config.ts, no need to set manually.
