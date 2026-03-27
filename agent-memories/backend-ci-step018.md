# CI/CD Workflows — Step 018

## Files Created

- `.github/workflows/ci.yml` — Main CI workflow (push + PR)
- `.github/workflows/rebuild.yml` — Static site rebuild on repository_dispatch
- `scripts/e2e-env.sh` — E2E test environment setup script (CI + local)
- `packages/portal/e2e/placeholder.spec.ts` — Portal E2E placeholder test

## Files Modified

- `package.json` — Added `serve` devDependency, `test:e2e:full` and `test:e2e:local` scripts
- `playwright.config.ts` — Split into two projects: "frontend" (port 3000) and "portal" (port 3001)

## CI Workflow Structure

1. `quality` job (typecheck + lint + format) — runs first, gates everything
2. `validate-content` job — validates YAML content (parallel with quality)
3. `test` job — vitest + postgres service container (depends on quality)
4. `build` job — turbo build all packages (depends on quality)
5. `e2e` job — playwright via e2e-env.sh (depends on quality + test + build)

## Key Design Decisions

- No AI API keys in CI → backend auto-falls back to placeholder responses (mock LLM)
- Stub auth is the default (no special config needed)
- Both VAALITENTTI*DB*_ and VAALITENTTI*TEST_DB*_ point to the same CI postgres service
- Frontend build uses `SKIP_TRANSCRIPT_FETCH=true` in CI (except rebuild workflow)
- Rebuild workflow uses repository_dispatch type `transcript-published` (matches backend's github-trigger.ts default)
- E2E script uses `--local` flag to spin up docker postgres for local dev

## Ports

- Backend: 3001 (PORT env var)
- Frontend static serve: 3000
- Portal: served by backend on 3001
