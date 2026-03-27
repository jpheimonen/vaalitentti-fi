# Backend AI Streaming (Step 009)

## Connection Drop Resilience Pattern

The SSE streaming routes use a `safeWriteSSE` wrapper that catches write errors silently, tracking a `clientConnected` flag. This ensures the `for await` loop over the AI SDK's `textStream` is **always fully consumed**, even if the client disconnects.

**Why this matters**: The Vercel AI SDK uses backpressure — tokens are only generated as they're consumed from `textStream`. If the loop breaks early (e.g., from a `writeSSE` throw), the SDK generation stalls and `fullText` never resolves. The `safeWriteSSE` pattern prevents this.

**Key detail**: The locally accumulated `fullText` string (built from chunks) is used for persistence instead of `await result.aiStream.fullText`, since the local accumulation is always available regardless of SDK stream state.

## Architecture

- `safeWriteSSE(event, data)` — wraps `stream.writeSSE()` in try-catch; sets `clientConnected = false` on failure
- Both `/start` and `/message` SSE handlers use this pattern
- AI response is always persisted to DB even if client is gone

## Test Commands

```bash
cd packages/backend && npx vitest run  # 213 tests across 14 files
npx turbo run typecheck --filter=@vaalitentti/backend
```
