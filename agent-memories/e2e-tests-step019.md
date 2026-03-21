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
  - **IMPORTANT: Do NOT use `-s` (SPA mode) flag with `serve` — Next.js static export needs real file routing, not SPA fallback**
- Portal tests use backend on port 3001 (serves both API and portal SPA)
- Auth in portal tests is set via `localStorage.setItem('vaalitentti-candidate-slug', slug)` before reload
- **Each test uses a unique candidate slug to avoid session conflicts with `fullyParallel: true`**
- **Tests that mutate shared state use `test.describe.configure({ mode: 'serial' })`** (Chat interaction, End session + Finalized)
- Cross-system test runs `npx next build` mid-test with `SKIP_TRANSCRIPT_FETCH=false` and `BUILD_SECRET=e2e-test-secret`
- Auth store reads from URL params (`?candidate=slug`) with priority over localStorage

## Critical Selector Patterns

- **Use `main h1` instead of `h1.first()`** — the site header contains an h1 ("VAALITENTTI.FI") that appears on every page before the page content h1
- **Use `.first()` on ambiguous text selectors** — candidate slugs appear in both desktop and mobile header spans
- **Use `{ exact: true }` for abbreviations** like `getByText('KOK', { exact: true })` — "KOK" appears in "Kokoomus" text throughout the page
- **Use `selectOption({ value: 'kok' })` not `{ label: /regex/ }`** — Playwright doesn't support regex in selectOption label
- **Use `a[href="..."]` selectors** for complex links (like constituency cards) instead of `getByRole('link', { name })` which may not match complex accessible names
- **Constituency names are Finnish**: "Helsingin vaalipiiri" not "Helsinki"

## Language Configuration

- Only FI (Finnish) and EN (English) are supported (defined in `SUPPORTED_LANGUAGES`)
- **Default language is EN (English)**, not FI
- No Swedish (SV) language option exists

## Running E2E Tests

- **IMPORTANT: Truncate `chat_messages` and `tentti_sessions` before each test run** to avoid stale session state from previous runs
- Tests are NOT idempotent — portal tests create sessions that persist across runs
- Command: `docker exec <pg-container> psql -U postgres -d vaalitentti_test -c "TRUNCATE chat_messages, tentti_sessions CASCADE;"`
- Then: `npx playwright test --project frontend --project portal`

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

## Total: 36 tests in 9 files across 3 Playwright projects (excluding cross-system)
