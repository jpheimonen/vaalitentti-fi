# Step 011 — Backend Transcript Export and Rebuild Trigger

## Architecture
The rebuild module lives at `packages/backend/src/rebuild/` with six files:
1. `rebuild-config.ts` — reads env vars for GitHub trigger + build secret
2. `github-trigger.ts` — sends `repository_dispatch` to GitHub API
3. `transcript-export.ts` — builds structured transcript data from finalized sessions
4. `post-finalization-hook.ts` — ties transcript logging + rebuild trigger together
5. `export-routes.ts` — Hono routes protected by build secret middleware
6. `index.ts` — module re-exports

## Key Files
- `src/rebuild/rebuild-config.ts` — `RebuildConfig`, `BuildSecretConfig`, `getRebuildConfig()`, `getBuildSecretConfig()`
- `src/rebuild/github-trigger.ts` — `triggerGitHubRebuild(config, candidateSlug)` → `TriggerResult`
- `src/rebuild/transcript-export.ts` — `exportAllTranscripts(db)`, `exportTranscriptByCandidateSlug(db, slug)`
- `src/rebuild/post-finalization-hook.ts` — `createPostFinalizationHook(rebuildConfig)` → `PostFinalizationHook`
- `src/rebuild/export-routes.ts` — `createExportRoutes(db, buildSecret)` → Hono app
- `src/rebuild/index.ts` — Re-exports everything

## Endpoints
- `GET /build/transcripts` — All finalized transcripts (protected by X-Build-Secret or Bearer token)
- `GET /build/transcripts/:candidateSlug` — Single transcript (404 if no session, 409 if not finalized)

## Environment Variables
- `REBUILD_ENABLED` — "true" to enable GitHub trigger (default: disabled)
- `GITHUB_REPO_OWNER` — Repository owner (required when enabled)
- `GITHUB_REPO_NAME` — Repository name (required when enabled)
- `GITHUB_TOKEN` — GitHub token for API auth (required when enabled)
- `GITHUB_EVENT_TYPE` — Event type for repository_dispatch (default: "transcript-published")
- `BUILD_SECRET` — Shared secret for export endpoint protection

## Integration Points
- `endTentti()` in `service.ts` now accepts an optional `PostFinalizationHook` parameter
- `TenttiRoutesOptions` has a new `postFinalizationHook` field
- `createTimeoutWorker` passes the hook to `runTimeoutCheck` → `enforceTimeout`
- `app.ts` has `mountExportRoutes(db, buildSecret)` for export routes at `/build/*`
- `index.ts` imports from `./rebuild/index.js` — getRebuildConfig, getBuildSecretConfig, createPostFinalizationHook

## Tests (41 total across 4 files in src/rebuild/__tests__/)
- `github-trigger.test.ts` — 11 tests (mocked fetch, covers success/failure/disabled)
- `transcript-export.test.ts` — 12 tests (real DB, covers bulk/single/errors)
- `post-finalization-hook.test.ts` — 6 tests (mocked trigger, covers sequencing/errors)
- `export-routes.test.ts` — 12 tests (real DB + Hono client, covers auth/routes/full flow)

## Important: Linter Auto-Import Issue
A previous agent run created duplicate files at `src/utils/github.ts`, `src/tentti/transcript-service.ts`, `src/tentti/post-finalization.ts`, `src/tentti/export-routes.ts`. These were removed during review. The linter auto-import tool tends to rewrite imports to point at these stale files — if `index.ts` shows imports from `./utils/` or `./tentti/post-finalization.js`, they're wrong and should point to `./rebuild/index.js`.

## Full Suite
297 tests across 22 files — all passing
