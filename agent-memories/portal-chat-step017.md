# Portal Chat — Step 017

## What was built

Live chat with SSE streaming in the portal frontend:

- **chat-store.ts**: Zustand store with `sendMessage` (SSE flow orchestration) and `refreshSessionStatus`
- **ChatScreen.tsx**: Full chat UI with message display, streaming indicators, auto-scroll, session info bar with timeout info, end session modal, error handling, connection resilience
- **session-store.ts**: Updated `startSession` to use `startTenttiStreaming` with callbacks to chat store
- **api-client.ts**: `sendMessageStreaming` and `startTenttiStreaming` SSE streaming functions (already scaffolded)
- **useAutoScroll.ts**: Hook with 80px threshold for smart pause/resume

## Key architecture decisions

- SSE orchestration lives in chat store's `sendMessage` for message sending, session store's `startSession` for opening message
- `sendMessage` saves input text for error recovery, clears optimistically, restores on send failure
- `onError` callback checks `isSending` state to distinguish pre-confirmation errors (restore input, errorType='send') from post-confirmation errors (errorType='stream')
- Connection resilience: `visibilitychange` → `apiResume()` directly (not through session store to avoid screen redirect)
- Session info bar calculates timeout remaining from constants (7d response, 30d hard limit)

## Bug found and fixed during self-review

- `onError` in `sendMessage` originally didn't reset `isSending` — if backend sent error before `candidate-message` event, UI locked. Fixed to check `isSending` state and restore input when true.

## Test structure

- 66 portal tests pass (4 test files)
- chat-store.test.ts: 24 tests including sendMessage integration and refreshSessionStatus
- auto-scroll.test.tsx: 5 tests
- app-routing.test.tsx: 15 tests (needed `resumeSession` mock for ChatScreen mount)
- api-client.test.ts: 22 tests

## Important patterns

- NEVER import from `@vaalitentti/shared` directly — use subpath exports (`@vaalitentti/shared/i18n`, `@vaalitentti/shared/types`)
- `t()` signature: `t(key, locale?, values?)` — pass `undefined` for locale when using default
- ChatScreen calls `resumeSession()` on mount when messages are empty — tests must mock this
- `initI18n()` called at module level in ChatScreen (registers English locale)
- Run portal tests with `cd packages/portal && npx vitest run` (not from monorepo root)
