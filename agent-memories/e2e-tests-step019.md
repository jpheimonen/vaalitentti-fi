# E2E Tests — Step 019

## Files Created

### Frontend E2E tests (packages/frontend/e2e/)

- `front-page.spec.ts` — Hero section, navigation, featured candidates
- `candidate-page.spec.ts` — Roast display, empty states, navigation from front page
- `party-page.spec.ts` — Party roast (KOK has one, KESK doesn't), candidate listing
- `constituency-page.spec.ts` — Constituency listing, candidate listing (Helsinki)
- `search.spec.ts` — Name search, party filter, constituency filter, combined
- `translate-button.spec.ts` — Joke overlay show/dismiss

### Portal E2E tests (packages/portal/e2e/)

- `auth.spec.ts` — DevAuthSelector, quick select, localStorage, URL param auth
- `tentti-flow.spec.ts` — Start with language, chat interaction, persistence, end session, finalized view, language selection

### Cross-system E2E tests (e2e/)

- `cross-system.spec.ts` — Full pipeline: portal chat → end session → frontend rebuild → transcript on public site. Tagged via separate Playwright project with `dependencies: ['frontend', 'portal']`

## Key Design Decisions

- Frontend tests use static site on port 3000 (served via `serve` from `packages/frontend/out/`)
- Portal tests use backend on port 3001 (serves both API and portal SPA)
- Auth in portal tests is set via `localStorage.setItem('vaalitentti-candidate-slug', slug)` before reload
- **Each test uses a unique candidate slug to avoid session conflicts with `fullyParallel: true`**
- **Tests that mutate shared state use `test.describe.configure({ mode: 'serial' })`** (Chat interaction, End session + Finalized)
- Cross-system test runs `npx next build` mid-test with `SKIP_TRANSCRIPT_FETCH=false` and `BUILD_SECRET=e2e-test-secret`
- **e2e-env.sh truncates `chat_messages` and `tentti_sessions` after seeding** to prevent stale sessions from previous runs causing failures

## Important: Database session cleanup

The E2E environment script (`scripts/e2e-env.sh`) truncates `chat_messages` and `tentti_sessions` tables after seeding. This is critical because portal tests create sessions for specific candidates, and without cleanup, subsequent runs would find existing sessions and show CHAT/COMPLETED screens instead of the expected START screen.

## Test Candidates Used (unique per test group)

- Matti Virtanen (KOK, Helsinki) — has roast, used for frontend roast display tests
- Aki Nurmi (VAS, Oulu) — no roast, used for frontend empty state tests
- Annika Laakso — start screen read-only test (no session created)
- Tiina Koskinen — start session test
- Jenni Saarinen — chat interaction tests (serial)
- Erkki Haapala — persistence test
- Riikka Toivonen — end session + finalized tests (serial)
- Paavo Lahti — language selection test
- Olli Niskanen — cross-system test

## Supported Languages (portal)

Only `en` (English) and `fi` (Finnish) are supported. Default language is `en`.
No Swedish (`sv`) — `SUPPORTED_LANGUAGES` in `packages/shared/src/constants/languages.ts` only has `en` and `fi`.

## Total: 37 tests in 9 files across 3 Playwright projects
