# Frontend Search & Translate Button (Step 015)

## Search Architecture

- **Search index**: Generated at build time in `search-index.ts` via `buildSearchIndex()`. Called from `content-loader.ts::getSearchIndexData()`.
- **Search index type**: `SearchIndexEntry` defined in `search-index.ts` (source of truth, has `searchText` field). `search-utils.ts` re-exports it.
- **Search logic**: `filterCandidates()` in `search-utils.ts` — pure function, case-insensitive, partial match using `searchText` (pre-lowercased "firstname lastname").
- **Zustand store**: `store/search-store.ts` — manages query, partyFilter, constituencyFilter, index, results. Eagerly recomputes on state change.
- **Search page**: Server component at `app/search/page.tsx` loads index, passes to `SearchPageClient.tsx` (client component).
- **NOT a separate JSON file**: The search index is embedded in the page's server component props, serialized by Next.js into the static HTML/JS.
- **Initial render fix**: `displayResults` falls back to `searchIndex.entries` from props before the Zustand store is initialized (avoids flash of "no results").

## Translate Button

- `TranslateButton.tsx` — uses `useState` for `showJoke` toggle
- Joke text from `t('translateButton.joke')`, dismiss label from `t('translateButton.dismiss')`
- Fixed overlay with red border, yellow text, "ENGLISH → SUOMI" header
- Backdrop click also dismisses (stopPropagation on inner div)

## Key Patterns

- Circular import danger: `search-index.ts` defines `SearchIndexEntry`, `search-utils.ts` imports from it. DO NOT reverse this.
- All search UI text comes from i18n `search.*` keys
- Header has both a search link button and the translate button in the top bar
- Navigation already had `/search` link from step 012
- The `Candidate` type requires `vaalikoneAnswers: VaalikoneAnswer[]` — pass `[]` when constructing from SearchIndexEntry

## Tests

- `lib/__tests__/search-utils.test.ts` — 16 tests for filterCandidates (uses `makeEntry` helper with `searchText`)
- `components/__tests__/TranslateButton.test.tsx` — 6 tests for show/hide/reshow
