# Frontend Design System (Step 012)

## Brutalist Theme

- Tailwind CSS v4: theme defined in `@theme` block in `globals.css`, no separate tailwind.config.js
- Colors: `brutal-black` (#0a0a0a), `accent-red` (#ff2020), `accent-yellow` (#ffe000), `accent-blue` (#00bfff)
- Fonts: `--font-heading` (Arial Black/Impact), `--font-body` (Courier New/monospace)
- Base font: 18px, h1 = 4rem (text-5xl)

## Component Architecture

- All components that use `t()` from i18n must be `'use client'` with `initI18n()` at module scope
- Static components like CandidatePhoto and ContentContainer can be server components (no i18n calls)
- Components in `src/components/`, tests in `src/components/__tests__/`
- Barrel export via `src/components/index.ts`

## i18n Integration

- Import from `@vaalitentti/shared/i18n` (subpath export)
- Types from `@vaalitentti/shared/types` (subpath export)
- `t(key, locale?, values?)` - pass `undefined` for locale to use default when you need interpolation values

## ESLint Gotcha

- The `@next/next` ESLint plugin is NOT installed/configured
- DO NOT add `@next/next/no-img-element` eslint-disable comments — they cause build failure because the rule definition is missing
- Raw `<img>` is fine for static export (no image optimization API)

## Testing

- Uses `@testing-library/react` with vitest + jsdom
- Mock `next/link` with plain `<a>` for unit tests
- `vitest.config.ts` has `passWithNoTests: true` and excludes `e2e/**`
