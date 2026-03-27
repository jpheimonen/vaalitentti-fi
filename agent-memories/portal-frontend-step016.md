# Portal Frontend (Step 016)

## Package Structure

- `packages/portal/` — React SPA (Vite + Tailwind v4 + Zustand)
- Entry: `src/main.tsx` → `src/App.tsx`
- CSS: `src/index.css` with brutalist design system matching frontend's `globals.css`

## Critical Import Rule

- **NEVER import from `@vaalitentti/shared` (main entry)** in portal code — it pulls in Node.js loaders (`node:fs`, `node:path`) that can't be bundled for browser
- Instead use subpath exports: `@vaalitentti/shared/types`, `@vaalitentti/shared/constants`, `@vaalitentti/shared/i18n`

## Architecture

- **Auth store** (`store/auth-store.ts`): Zustand store, persists `candidateSlug` to localStorage `vaalitentti-candidate-slug`. Dev auth via URL param `?candidate=slug` or `DevAuthSelector` component
- **Session store** (`store/session-store.ts`): Zustand store with screen routing (`loading | start | chat | completed`), uses `screenForStatus()` to map session states to screens
- **API client** (`lib/api-client.ts`): Typed functions for `/portal/tentti/*` endpoints. Auth via `x-candidate-slug` header. `ApiError` class with type classification. `startTentti()` handles both JSON and SSE responses
- **Routing**: No React Router — `App.tsx` switches on `screen` state from session store

## Screens

- `DevAuthSelector` — shown when no candidate selected (dev-only, hardcoded English acceptable)
- `StartScreen` — language selection + rules + start button
- `ChatScreen` — placeholder for step 017 (SSE streaming chat)
- `CompletedScreen` — read-only transcript + session summary + public page link. Uses `useRef` guard to prevent infinite fetch loop

## i18n Keys

- Portal i18n keys defined in `packages/shared/src/i18n/locales/en.ts` under `portal.*`
- Step 016 added: `portal.tentti.rulesTitle`, `portal.tentti.ruleOneSession`, `portal.tentti.rulePublished`, `portal.tentti.ruleTimeout`, `portal.tentti.ruleMaxDuration`, `portal.completed.viewPublicPage`, `portal.completed.summaryStarted`, `portal.completed.summaryEnded`, `portal.completed.summaryHowEnded`, `portal.completed.summaryMessages`, `portal.completed.summaryLanguage`, `portal.status.endingSession`
- All user-facing portal text MUST use `t()` — no hardcoded English strings (except dev-only DevAuthSelector labels)

## Backend Integration

- `backend/src/app.ts`: `mountPortalStaticAssets()` serves `portal/dist/` via Hono serve-static
- Vite dev proxy forwards `/portal` and `/health` to `localhost:3001`

## Tests

- 22 API client tests + 15 routing tests = 37 total
- Tests use `useAuthStore.setState()` / `useSessionStore.setState()` to set store state (Zustand singletons)
- API client tests mock `fetch` globally
- Routing tests mock `../lib/api-client` module

## Lint Notes

- ESLint doesn't have `react-hooks/exhaustive-deps` rule — use `// eslint-disable-line` (not specific rule name)
- Avoid `while (true)` — use `while (!done)` pattern for SSE streaming loops
