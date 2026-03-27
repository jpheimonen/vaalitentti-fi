# Step 011 — Backend Transcript Export & Rebuild Trigger

## Architecture

Three new modules plus modifications to existing ones:

1. `src/tentti/transcript-service.ts` — Transcript formatting and export logic
2. `src/utils/github.ts` — GitHub Actions rebuild trigger via repository_dispatch
3. `src/tentti/post-finalization.ts` — Hook factory combining transcript prep + rebuild trigger
4. `src/tentti/export-routes.ts` — Build-secret-protected export endpoints

## Key Files

- `src/tentti/transcript-service.ts` — `exportAllTranscripts()`, `exportTranscriptBySlug()`, types: `ExportedTranscript`, `TranscriptExportResponse`
- `src/utils/github.ts` — `triggerRebuild()`, `getRebuildTriggerConfig()`, types: `RebuildTriggerConfig`, `RebuildTriggerPayload`, `RebuildTriggerResult`
- `src/tentti/post-finalization.ts` — `createPostFinalizationHook(db, rebuildConfig)` factory
- `src/tentti/export-routes.ts` — `createExportRoutes(db, buildSecret)` factory

## Endpoints

- `GET /build/transcripts` — All finalized transcripts (protected by build secret)
- `GET /build/transcripts/:slug` — Single transcript by candidate slug (protected by build secret)

## Authentication

- Export endpoints use shared secret via `X-Build-Secret` header or `Authorization: Bearer <secret>`
- Not behind candidate auth middleware (build-time data source, not user-facing)

## Environment Variables

- `BUILD_SECRET` — Shared secret for export endpoint authentication
- `REBUILD_TRIGGER_ENABLED` — 'true' or 'false' (default: 'false')
- `GITHUB_REPO_OWNER` — Repository owner for dispatch events
- `GITHUB_REPO_NAME` — Repository name
- `GITHUB_TOKEN` — PAT for GitHub API auth
- `REBUILD_EVENT_TYPE` — Event type (default: 'rebuild-site')

## Integration Points

- `endTentti()` in service.ts accepts optional `PostFinalizationHook` — already wired from previous steps
- `routes.ts` `TenttiRoutesOptions` includes `postFinalizationHook` — already wired
- `timeout-worker.ts` accepts `postFinalizationHook` — already wired
- `index.ts` creates the hook and passes it to both routes and timeout worker
- `app.ts` mounts export routes at `/build`

## Error Handling

- Rebuild trigger never throws — returns `RebuildTriggerResult` with success/failure
- Post-finalization hook logs errors but doesn't propagate them
- Both `endTentti` and `enforceTimeout` catch hook errors (don't roll back finalization)

## Tests (42 new tests)

- `src/tentti/__tests__/transcript-service.test.ts` — 12 tests (real DB)
- `src/utils/__tests__/github.test.ts` — 13 tests (mocked fetch)
- `src/tentti/__tests__/post-finalization.test.ts` — 5 tests (real DB + disabled rebuild)
- `src/tentti/__tests__/export-integration.test.ts` — 12 tests (full HTTP flow with DB)

## Total Test Suite

339 tests across 26 files — all passing
