# Step 011 — Backend Transcript Export & Rebuild Trigger

## Architecture

The rebuild module (`src/rebuild/`) is the canonical implementation. It contains:

1. `rebuild-config.ts` — Config reading from env vars (`RebuildConfig`, `BuildSecretConfig`)
2. `transcript-export.ts` — Transcript formatting/export (`exportAllTranscripts`, `exportTranscriptByCandidateSlug`)
3. `github-trigger.ts` — GitHub Actions rebuild trigger via `repository_dispatch`
4. `post-finalization-hook.ts` — Hook factory combining transcript logging + rebuild trigger
5. `export-routes.ts` — Build-secret-protected HTTP endpoints
6. `index.ts` — Re-exports public API

## Key Files

- `src/rebuild/rebuild-config.ts` — `getRebuildConfig()`, `getBuildSecretConfig()`
- `src/rebuild/transcript-export.ts` — `exportAllTranscripts(db)`, `exportTranscriptByCandidateSlug(db, slug)`
- `src/rebuild/github-trigger.ts` — `triggerGitHubRebuild(config, candidateSlug)`
- `src/rebuild/post-finalization-hook.ts` — `createPostFinalizationHook(rebuildConfig)` (no db param)
- `src/rebuild/export-routes.ts` — `createExportRoutes(db, buildSecret)`

## Endpoints

- `GET /build/transcripts` — All finalized transcripts
- `GET /build/transcripts/:candidateSlug` — Single transcript

## Auth

- Export endpoints use `X-Build-Secret` header or `Authorization: Bearer <secret>`

## Environment Variables

- `BUILD_SECRET` — Shared secret for export endpoints
- `REBUILD_ENABLED` — 'true' or 'false' (default: 'false')
- `GITHUB_REPO_OWNER` — Repository owner
- `GITHUB_REPO_NAME` — Repository name
- `GITHUB_TOKEN` — PAT for GitHub API
- `GITHUB_EVENT_TYPE` — Event type (default: 'transcript-published')

## Integration Points

- `service.ts` `endTentti()` accepts optional `PostFinalizationHook`, calls it after finalization
- `routes.ts` `TenttiRoutesOptions` includes `postFinalizationHook`, passed to `endTentti`
- `timeout-worker.ts` accepts `postFinalizationHook`, passed to `runTimeoutCheck`
- `index.ts` creates hook from rebuild config, passes to routes + timeout worker
- `app.ts` mounts export routes at `/build`

## API Shape Differences

- `ExportedTranscript` uses `metadata` (not `session`) for session metadata
- `exportTranscriptByCandidateSlug` returns `null` for non-existent sessions (not throw)
- `createPostFinalizationHook(config)` takes only config (no db), just logs transcript availability

## Tests (41 across 4 files in rebuild/**tests**/)

- `transcript-export.test.ts` — 12 tests (real DB)
- `github-trigger.test.ts` — 11 tests (mocked fetch via globalThis.fetch)
- `post-finalization-hook.test.ts` — 6 tests (mocked trigger via vi.mock)
- `export-routes.test.ts` — 12 tests (full HTTP flow with DB)

## Total Test Suite

297 tests across 22 files — all passing
