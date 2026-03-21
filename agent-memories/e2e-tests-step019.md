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

## Files Modified

### Data-testid attributes added to:

- `packages/frontend/src/app/page.tsx` — front-page, hero-section, featured-candidates
- `packages/frontend/src/components/CandidateCard.tsx` — candidate-card-{slug}
- `packages/frontend/src/components/TranslateButton.tsx` — translate-button, translate-joke-overlay, translate-joke-message, translate-dismiss-button
- `packages/frontend/src/components/EmptyStateNoRoast.tsx` — empty-state-no-roast
- `packages/frontend/src/components/EmptyStateNoTentti.tsx` — empty-state-no-tentti
- `packages/frontend/src/components/ContentContainer.tsx` — content-container-{variant}
- `packages/frontend/src/components/Navigation.tsx` — main-navigation
- `packages/frontend/src/app/search/SearchPageClient.tsx` — search-input, party-filter, constituency-filter, search-results
- `packages/portal/src/components/StartScreen.tsx` — start-screen, start-tentti-button, language-{code}
- `packages/portal/src/components/CompletedScreen.tsx` — completed-screen

### Config changes:

- `playwright.config.ts` — Added third "cross-system" project with testDir `./e2e` and dependencies on frontend+portal
- `packages/portal/vitest.config.ts` — Added `exclude: ['e2e/**', ...]` to prevent vitest from running Playwright tests

## Key Design Decisions

- Frontend tests use static site on port 3000 (served via `serve` from `packages/frontend/out/`)
- Portal tests use backend on port 3001 (serves both API and portal SPA)
- Auth in portal tests is set via `localStorage.setItem('vaalitentti-candidate-slug', slug)` before reload
- **Each test uses a unique candidate slug to avoid session conflicts with `fullyParallel: true`**
- **Tests that mutate shared state use `test.describe.configure({ mode: 'serial' })`** (Chat interaction, End session + Finalized)
- Cross-system test runs `npx next build` mid-test with `SKIP_TRANSCRIPT_FETCH=false` and `BUILD_SECRET=e2e-test-secret`
- Portal ChatScreen already had extensive data-testid attributes from step 017
- Auth store reads from URL params (`?candidate=slug`) with priority over localStorage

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

## Total: 37 tests in 9 files across 3 Playwright projects
