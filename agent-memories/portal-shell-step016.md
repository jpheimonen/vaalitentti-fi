# Portal Shell & Screens — Step 016

## Architecture

- Portal is a React SPA in `packages/portal/` using Vite, Tailwind CSS v4, Zustand
- Backend serves portal assets via `mountPortalStaticAssets()` in `packages/backend/src/app.ts`
- Vite proxy config in `packages/portal/vite.config.ts` proxies `/portal` and `/health` to `localhost:3001`

## Key Files

- `src/store/auth-store.ts` — Zustand store for stub auth (candidateSlug from localStorage or `?candidate=` URL param)
- `src/store/session-store.ts` — Zustand store driving routing: `screenForStatus()` maps session state to screen
- `src/lib/api-client.ts` — Typed API client with `ApiError`, SSE consumption for `/start` endpoint
- `src/App.tsx` — Root component with screen routing based on session store's `screen` state
- `src/components/DevAuthSelector.tsx` — Dev-only candidate selector with quick-select buttons
- `src/components/StartScreen.tsx` — Language selection + rules of engagement + start button
- `src/components/ChatScreen.tsx` — Placeholder for step 017, has end session with confirmation
- `src/components/CompletedScreen.tsx` — Read-only transcript, session summary, public page link

## Testing Gotchas

- Zustand stores are singletons: must use `useAuthStore.setState()` in tests, not just set localStorage
- CompletedScreen: use `useRef` guard to prevent infinite useEffect loop when `resumeSession` returns empty messages
- Both test files (22 + 15 = 37 tests) pass cleanly together

## API Client

- `startTentti()` handles both SSE and JSON responses (checks Content-Type header)
- `StartResponse` uses `messages: ChatMessage[]` (not `initialMessage`)
- Auth header: `x-candidate-slug` from localStorage key `vaalitentti-candidate-slug`

## i18n

- All portal i18n keys defined under `portal.` namespace in `packages/shared/src/i18n/locales/en.ts`
- Also reuses `candidatePage.transcript.*` and `chatTranscript.*` keys from public site
