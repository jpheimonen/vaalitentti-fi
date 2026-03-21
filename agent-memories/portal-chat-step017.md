# Portal Chat Step 017 — Live Chat with SSE Streaming

## What was implemented
- **Chat Zustand store** (`packages/portal/src/store/chat-store.ts`): Separate store for live chat state, including messages, streaming state, input text, errors, and session status. Has integrated `sendMessage` action that calls `sendMessageStreaming` internally, and `refreshSessionStatus` for periodic status refresh.
- **SSE streaming in API client** (`packages/portal/src/lib/api-client.ts`): Added `sendMessageStreaming()` and `startTenttiStreaming()` with callback-based SSE consumption. Events: `session`, `candidate-message`, `text-delta`, `finish`, `error`.
- **Auto-scroll hook** (`packages/portal/src/hooks/useAutoScroll.ts`): 80px threshold, pauses on user scroll up, resumes when back at bottom. Uses `typeof scrollIntoView === 'function'` guard for jsdom compatibility.
- **ChatScreen component** (`packages/portal/src/components/ChatScreen.tsx`): Full chat UI with message bubbles (red=AI, blue=candidate), streaming display, session info bar with live duration, end session with confirmation, error handling, connection resilience via `visibilitychange`.
- **Session store updated** to use `startTenttiStreaming` instead of `startTentti`.

## Test files
- `packages/portal/src/__tests__/chat-store.test.ts` — 23 tests
- `packages/portal/src/__tests__/auto-scroll.test.tsx` — 5 tests  
- `packages/portal/src/__tests__/app-routing.test.tsx` — 15 tests (updated mocks)

## Key patterns
- Chat store owns the send flow: component calls `store.sendMessage(content)`, store manages all transitions
- SSE parsed via `ReadableStream` reader with `TextDecoder`, not Vercel AI SDK hooks
- `vi.mock('../lib/api-client', async (importOriginal) => ...)` pattern for partial mocking in tests
- Mock `localStorage` with `vi.stubGlobal` before any store imports

## Gotchas
- `scrollIntoView` doesn't exist in jsdom — always guard with `typeof` check
- Portal must import from `@vaalitentti/shared/types` (subpath), never from `@vaalitentti/shared` main entry
- Run tests from `packages/portal/` directory, not root (vitest project filter doesn't find them from root)
