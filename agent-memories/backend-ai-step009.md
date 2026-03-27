# Step 009 — Backend AI Chat Integration with SSE Streaming

## Architecture

- AI module lives at `packages/backend/src/ai/`
- Clean abstraction: AIService interface → mock/real implementation → prompt builder → provider config
- SSE streaming via Hono's `streamSSE` helper

## Key Files

- `src/ai/prompt-builder.ts` — `buildSystemPrompt(context)` combines personality config with candidate data
- `src/ai/provider.ts` — `getAIProviderConfig()`, `createLanguageModel()`, `AIProviderConfigError`
- `src/ai/ai-service.ts` — `AIService` interface, `createAIService(model)`, `createMockAIService()`, error types
- `src/ai/index.ts` — Public re-exports

## AI Service Interface

- `AIService.generateResponse(systemPrompt, conversationHistory)` returns `AIStreamResult`
- `AIStreamResult` has `textStream: AsyncIterable<string>` and `fullText: Promise<string>`
- Mock service: `createMockAIService(text, { error?, chunkCount? })`

## Provider Config (Environment Variables)

- `VAALITENTTI_AI_PROVIDER`: 'openai' | 'anthropic' | 'google' (default: 'openai')
- `VAALITENTTI_AI_MODEL`: model ID (defaults per provider)
- `VAALITENTTI_AI_BASE_URL`: custom base URL for OpenAI-compatible
- Provider-specific API keys: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`

## SSE Streaming Protocol

- `POST /start`: events `session` → `text-delta`\* → `finish` (or `error`)
- `POST /message`: events `candidate-message` → `text-delta`\* → `finish` (or `error`)
- Error events include `{ error: string, type: 'provider_unavailable' | 'rate_limit' | 'content_filter' | 'ai_error' }`

## Service Layer Changes

- `startTenttiWithStreaming()` and `sendMessageWithStreaming()` added alongside originals
- `persistAIResponse(db, sessionId, content)` saves AI message + updates activity
- Routes use AI service if configured, fallback to placeholder if not

## Error Types

- `AIError` (base), `AIProviderUnavailableError`, `AIRateLimitError`, `AIContentFilterError`, `AIMalformedResponseError`
- Error classification via string matching on error messages

## Vercel AI SDK

- Using `ai@^6.0.134` (v6 — uses `ModelMessage` not `CoreMessage`)
- Providers: `@ai-sdk/openai@^3`, `@ai-sdk/anthropic@^3`, `@ai-sdk/google@^3`
- `streamText()` with `system`, `messages`, `onError`, `onFinish` callbacks

## Tests (69 new tests, 213 total)

- `src/ai/__tests__/prompt-builder.test.ts` — 22 tests (pure unit, no DB)
- `src/ai/__tests__/ai-service.test.ts` — 13 tests (mock service, message conversion)
- `src/ai/__tests__/provider.test.ts` — 16 tests (env var config, API key validation)
- `src/tentti/__tests__/streaming.test.ts` — 18 tests (SSE streaming integration with mock AI + real DB)
- All 144 existing tests continue to pass unchanged

## Running Tests

```bash
cd packages/backend && npx vitest run
```
