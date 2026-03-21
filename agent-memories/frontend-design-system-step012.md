# Frontend Design System (Step 012)

## Key Architecture Decision: Subpath Imports
The `@vaalitentti/shared` barrel export includes Node.js-only content loaders (fs, path, url). 
Frontend components MUST import from subpath exports to avoid webpack errors:
- `@vaalitentti/shared/i18n` - for `t`, `initI18n`
- `@vaalitentti/shared/types` - for `Candidate`, `Party`, `ChatMessage`, etc.
- `@vaalitentti/shared/constants` - for `SESSION_STATES`, `SUPPORTED_LANGUAGES`, etc.

These subpath exports were added to `packages/shared/package.json` in step 012.

## i18n Usage Pattern
Components that use i18n need `'use client'` directive and:
```tsx
import { t, initI18n } from '@vaalitentti/shared/i18n';
initI18n(); // Safe to call multiple times
```

## Component Structure
All components are in `packages/frontend/src/components/`:
- Layout: Header, Navigation, Footer, TranslateButton
- Cards: CandidateCard, PartyCard
- Content: ContentContainer (roast/transcript variants), ChatTranscript
- Photos: CandidatePhoto (with initials fallback)
- Empty states: EmptyStateNoRoast, EmptyStateNoTentti, EmptyStateNoPartyRoast
- Barrel export: `index.ts`

## Tailwind v4 Theme
Configured via CSS `@theme` directive in `globals.css` (not tailwind.config.js).
Custom color tokens: `brutal-black`, `brutal-darker`, `brutal-dark`, `brutal-gray`, `brutal-muted`, `brutal-light`, `brutal-white`, `brutal-pure-white`, and accent colors.
Custom font families: `--font-heading` (Arial Black), `--font-body` (Courier New monospace).

## Vitest Config
`packages/frontend/vitest.config.ts` excludes `e2e/**` to prevent Playwright tests from running in vitest.
