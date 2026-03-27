# Step 014 — Party Pages, Constituency Pages, Front Page

## Key Files

- `packages/frontend/src/app/parties/[slug]/page.tsx` — Party page with roast, candidates, stats
- `packages/frontend/src/app/constituencies/[slug]/page.tsx` — Constituency page with candidates, party breakdown, stats
- `packages/frontend/src/app/constituencies/page.tsx` — Constituencies browse page (all districts)
- `packages/frontend/src/app/page.tsx` — Front page with hero, featured roasts, featured parties, nav shortcuts, about
- `packages/frontend/src/lib/ranking.ts` — Front page ranking algorithm (separate testable utility)
- `packages/frontend/src/lib/content-loader.ts` — Extended with party/constituency/front page data getters
- `packages/frontend/src/lib/__tests__/ranking.test.ts` — 13 tests for ranking function

## URL Patterns

- Party pages: `/parties/[slug]` (plural "parties", NOT "party")
- Constituency pages: `/constituencies/[slug]`
- Constituencies browse: `/constituencies`
- Front page: `/`

## Content Loader Extensions

- `getPartyPageData(slug)` — Returns party, partyRoast, candidates (as CandidateListItem[]), stats
- `getConstituencyPageData(slug)` — Returns constituency, candidates, partyBreakdown, stats
- `getConstituenciesBrowseData()` — Returns all constituencies with candidate counts
- `getFrontPageData()` — Returns featuredCandidates, featuredParties, stats
- `CandidateListItem` interface used across all pages for card rendering

## Ranking Algorithm

- Candidates without roasts are excluded
- Scoring: baseline (10) + spiciness \* 5 + transcript (50) + recency (0-30, linear decay over 90 days)
- Default limit: 12 candidates
- Injectable referenceDate for testing

## Featured Parties

- Only parties with party roasts are shown in the featured section
- Sorted by candidate count descending

## Data

- 8 party pages, 13 constituency pages, 1 browse page, 1 front page
- 2 party roasts exist (SDP, KOK); others show empty state
- 54 total static pages generated

## Build

- `SKIP_TRANSCRIPT_FETCH=true npx next build` for local dev
- All pages are server components (no 'use client' on page files)
- Design system components (CandidateCard, PartyCard, etc.) are 'use client'
