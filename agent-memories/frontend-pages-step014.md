# Step 014 — Frontend Party Pages, Constituency Pages, Front Page

## New Files Created

- `packages/frontend/src/app/parties/[slug]/page.tsx` — Party page with roast, candidates, stats
- `packages/frontend/src/app/constituencies/[slug]/page.tsx` — Constituency page with candidates, party breakdown, stats
- `packages/frontend/src/app/constituencies/page.tsx` — Constituencies browse page listing all districts
- `packages/frontend/src/lib/ranking.ts` — Testable ranking algorithm for front page featured candidates
- `packages/frontend/src/lib/__tests__/ranking.test.ts` — 13 unit tests for ranking function

## Modified Files

- `packages/frontend/src/app/page.tsx` — Replaced placeholder with full front page (server component, async data loading)
- `packages/frontend/src/lib/content-loader.ts` — Extended with party roasts, candidatesByParty map, and new data accessors
- `packages/shared/src/i18n/locales/en.ts` — Added keys for partyPage.stats/meta, constituencyPage.partyBreakdown/stats/meta, constituenciesPage, frontPage.featuredParties/navigation

## URL Patterns (all plural, matching existing links)

- `/parties/[slug]` — e.g. `/parties/sdp`
- `/constituencies/[slug]` — e.g. `/constituencies/helsinki`
- `/constituencies` — browse page
- `/` — front page

## Content Loader New Functions

- `getAllPartySlugs()` / `getPartyPageData(slug)` → PartyPageData
- `getAllConstituencySlugs()` / `getConstituencyPageData(slug)` → ConstituencyPageData
- `getConstituenciesBrowseData()` → ConstituenciesBrowseData
- `getFrontPageData()` → FrontPageData (uses ranking algorithm)

## Ranking Algorithm

- Separate testable module at `src/lib/ranking.ts`
- Factors: roast existence (10pts), spiciness score (5pts per), transcript (50pts), recency boost (up to 30pts, decays over 90 days)
- Candidates without roasts are excluded
- Default maxResults: 12, stable sort by slug as tiebreaker

## Build Output

- 54 static pages total (28 candidates + 13 constituencies + 8 parties + 1 browse + 1 front + 1 not-found + 2 exports)
- All tests pass: 43 total (13 ranking + 30 existing component tests)
- Lint and typecheck clean

## Key Pattern Notes

- All page components are server components (async, no 'use client')
- `initI18n()` called at module level for server rendering
- `generateStaticParams()` + `generateMetadata()` pattern for static generation with SEO
- Params typed as `Promise<{ slug: string }>` and awaited (Next.js 15 pattern)
- Party roasts loaded via `loadAllPartyRoasts` from shared package
