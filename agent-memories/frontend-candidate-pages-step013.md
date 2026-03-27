# Step 013 — Frontend Candidate Pages

## Key Files

- `packages/frontend/src/app/candidates/[slug]/page.tsx` — Main candidate page with static generation
- `packages/frontend/src/lib/content-loader.ts` — Build-time data loader (YAML + transcript fetching)
- `packages/frontend/src/components/VaalikoneAnswers.tsx` — Client component for vaalikone answer display

## Architecture

- Server component page (not 'use client') with `generateStaticParams()` and `generateMetadata()`
- Content loader uses module-level cache (`let contentPromise`) but cache doesn't persist across Next.js worker processes
- Transcript fetching from backend's `GET /build/transcripts` with 10s timeout and graceful failure
- Backend message roles ('user'/'assistant') are mapped to frontend roles ('candidate'/'ai') by `mapMessageRole()`

## Environment Variables

- `SKIP_TRANSCRIPT_FETCH=true` — Skip transcript fetch entirely (for local dev)
- `TRANSCRIPT_EXPORT_URL` — Full URL to transcript endpoint (default: http://localhost:3001/build/transcripts)
- `BUILD_SECRET` — Shared secret sent as `X-Build-Secret` header
- These are declared in `turbo.json` under `build.passThroughEnv`

## URL Pattern

- Candidate pages at `/candidates/[slug]` (note: plural "candidates")
- Navigation links use `/constituencies/[slug]` and `/parties/[slug]`

## Page Sections (in order)

1. Navigation breadcrumbs (constituency link, party link)
2. Header (name, party, constituency, photo/placeholder, incumbent badge)
3. Metadata (social links, website, political history, committees, voting record — omitted when absent)
4. Roast section (ContentContainer variant="roast" or EmptyStateNoRoast)
5. Transcript section (ContentContainer variant="transcript" with ChatTranscript or EmptyStateNoTentti)
6. Vaalikone answers (collapsible, shows 3 initially)
7. Prev/next candidate navigation (within same constituency)

## Data Flow

- `loadAllCandidatePageData()` → loads all YAML + transcripts in parallel → cached
- `getCandidatePageData(slug)` → returns combined data for one candidate
- Roasts matched by `candidateSlug` field
- Transcripts matched by `candidateSlug` field
- Candidates sorted by lastName within constituency for prev/next navigation

## i18n Keys Used

- `candidatePage.roast.*`, `candidatePage.transcript.*`, `candidatePage.metadata.*`
- `candidatePage.vaalikone.*`, `candidatePage.navigation.*`, `candidatePage.meta.*`
- `emptyState.noRoast.*`, `emptyState.noTentti.*`, `common.meta.incumbent`

## Build Output

- 28 candidate HTML files in `out/candidates/`
- Each file includes OG tags (title, description, image, type=profile)
