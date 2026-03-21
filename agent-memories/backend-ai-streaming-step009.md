# Step 009 — Backend AI Chat Integration with SSE Streaming

## What was implemented
- **AI Service** (`src/ai/ai-service.ts`): Core abstraction with `AIService` interface, `AIStreamResult` type, streaming via Vercel AI SDK `streamText`, mock service for testing, error classification
- **Provider** (`src/ai/provider.ts`): LLM provider config via env vars (`VAALITENTTI_AI_PROVIDER`, `VAALITENTTI_AI_MODEL`, `VAALITENTTI_AI_BASE_URL`), supports openai/anthropic/google
- **Prompt Builder** (`src/ai/prompt-builder.ts`): Template-based system prompt with `{{placeholder}}` substitution for candidate data, vaalikone answers, grilling rules, guardrails, language
- **Routes** (`src/tentti/routes.ts`): SSE streaming via `streamSSE` from `hono/streaming`. Events: `session`, `text-delta`, `candidate-message`, `finish`, `error`
- **Service** (`src/tentti/service.ts`): `startTenttiWithStreaming()`, `sendMessageWithStreaming()`, `persistAIResponse()` functions

## Key naming note
The Vercel AI SDK v4 uses `ModelMessage` not `CoreMessage`. The function is `chatMessagesToModelMessages` (not `chatMessagesToCoreMessages`).

## Tests
- `prompt-builder.test.ts`: 22 tests for prompt construction
- `ai-service.test.ts`: 13 tests for message conversion, mock service, error types
- `provider.test.ts`: 16 tests for env var config, API key validation
- `streaming.test.ts`: 18 tests for SSE streaming, persistence, error handling, connection drop resilience, full lifecycle
- All 213 backend tests pass

## Error handling
Error classes: `AIProviderUnavailableError`, `AIRateLimitError`, `AIContentFilterError`, `AIMalformedResponseError`
SSE error event types: `provider_unavailable`, `rate_limit`, `content_filter`, `ai_error`