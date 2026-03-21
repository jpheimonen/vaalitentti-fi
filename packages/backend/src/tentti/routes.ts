/**
 * Tentti session HTTP route handlers.
 *
 * Thin handlers that extract request parameters, delegate to service
 * functions, and format HTTP responses. No business logic here.
 *
 * The start and message endpoints support SSE streaming of AI responses.
 * When an AI service is configured, these endpoints stream the AI's
 * response in real-time. If the client disconnects during streaming,
 * the AI response is still generated and persisted on the backend.
 *
 * All routes are protected by auth middleware — the candidate identity
 * comes from `getAuthContext(c)`.
 */

import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { SupportedLanguage, AIPersonalityConfig } from '@vaalitentti/shared';
import { SUPPORTED_LANGUAGES } from '@vaalitentti/shared';
import { getAuthContext, type AuthVariables } from '../auth/middleware.js';
import {
  startTentti,
  startTenttiWithStreaming,
  resumeTentti,
  sendMessage,
  sendMessageWithStreaming,
  persistAIResponse,
  endTentti,
  getSessionStatus,
  SessionAlreadyExistsError,
  NoSessionError,
  SessionFinalizedError,
  CandidateNotFoundError,
} from './service.js';
import { InvalidStateTransitionError } from './state-machine.js';
import type { PostFinalizationHook } from './timeout-service.js';
import type { AIService } from '../ai/ai-service.js';
import {
  AIError,
  AIProviderUnavailableError,
  AIRateLimitError,
  AIContentFilterError,
} from '../ai/ai-service.js';

/**
 * Options for creating the tentti routes.
 */
export interface TenttiRoutesOptions {
  /** The AI service for generating responses. If not provided, uses placeholder responses. */
  aiService?: AIService;
  /** The AI personality config. Required when aiService is provided. */
  personality?: AIPersonalityConfig;
  /** Post-finalization hook called after candidate-initiated session end. */
  postFinalizationHook?: PostFinalizationHook;
}

/**
 * Create the tentti routes sub-application.
 *
 * @param db - The database instance for DAL operations.
 * @param options - Optional configuration including AI service and personality.
 * @returns A Hono app with all tentti routes registered.
 */
export function createTenttiRoutes(
  db: NodePgDatabase,
  options: TenttiRoutesOptions = {},
): Hono<{ Variables: AuthVariables }> {
  const tentti = new Hono<{ Variables: AuthVariables }>();
  const { aiService, personality, postFinalizationHook } = options;

  /**
   * POST /start — Create a new tentti session.
   *
   * If an AI service is configured, streams the AI's opening message via SSE.
   * Otherwise, returns a JSON response with a placeholder message.
   *
   * SSE format:
   * - event: session → session data
   * - event: text-delta → text chunk
   * - event: finish → complete, message persisted
   * - event: error → AI error occurred
   */
  tentti.post('/start', async (c) => {
    const auth = getAuthContext(c);

    let body: { language?: string };
    try {
      const parsed = await c.req.json();
      if (!parsed || typeof parsed !== 'object') {
        return c.json({ error: 'Request body must be a JSON object.' }, 400);
      }
      body = parsed;
    } catch {
      return c.json({ error: 'Invalid JSON in request body.' }, 400);
    }

    const language = body.language;
    if (!language || !isValidLanguage(language)) {
      return c.json(
        {
          error: `Invalid or missing language. Supported languages: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
        },
        400,
      );
    }

    // If AI service is available, use streaming
    if (aiService && personality) {
      try {
        const result = await startTenttiWithStreaming(
          db,
          auth.candidateSlug,
          language as SupportedLanguage,
          aiService,
          personality,
        );

        return streamSSE(c, async (stream) => {
          // Track whether the client is still connected
          let clientConnected = true;

          const safeWriteSSE = async (event: string, data: string) => {
            if (!clientConnected) return;
            try {
              await stream.writeSSE({ event, data });
            } catch {
              clientConnected = false;
            }
          };

          // Send the session data first
          await safeWriteSSE('session', JSON.stringify(result.session));

          let fullText = '';
          let streamingError: AIError | null = null;

          try {
            // Stream AI text chunks.
            // Individual writeSSE calls are wrapped in safeWriteSSE so that
            // a client disconnect does NOT break the for-await loop. This
            // ensures the stream is fully consumed even when the client is
            // gone, which is critical: the Vercel AI SDK uses backpressure,
            // so generation only completes when the stream is consumed.
            for await (const chunk of result.aiStream.textStream) {
              fullText += chunk;
              await safeWriteSSE('text-delta', chunk);
            }
          } catch (error) {
            streamingError = error instanceof AIError ? error : null;
            // Even on streaming error, persist what we have if any
          }

          // Persist the AI message regardless of client connection.
          // Use locally accumulated fullText — it's always available and
          // doesn't depend on the SDK's fullText promise resolving.
          try {
            if (streamingError && fullText.length === 0) {
              // No text collected and AI errored — send error event
              await safeWriteSSE(
                'error',
                JSON.stringify({
                  error: streamingError.message,
                  type: getErrorType(streamingError),
                }),
              );
              return;
            }

            const textToSave = fullText;
            const aiMessage = await persistAIResponse(db, result.session.id, textToSave);

            await safeWriteSSE('finish', JSON.stringify(aiMessage));
          } catch (error) {
            const aiError = error instanceof AIError ? error : null;
            await safeWriteSSE(
              'error',
              JSON.stringify({
                error: aiError?.message || 'Failed to generate AI response.',
                type: aiError ? getErrorType(aiError) : 'unknown',
              }),
            );
          }
        });
      } catch (error) {
        if (error instanceof SessionAlreadyExistsError) {
          return c.json({ error: error.message }, 409);
        }
        if (error instanceof CandidateNotFoundError) {
          return c.json({ error: error.message }, 404);
        }
        throw error;
      }
    }

    // Fallback: no AI service, use placeholder
    try {
      const result = await startTentti(db, auth.candidateSlug, language as SupportedLanguage);
      return c.json(result, 201);
    } catch (error) {
      if (error instanceof SessionAlreadyExistsError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * GET /resume — Resume an existing tentti session.
   *
   * Success: 200 { session, messages }
   * No session: 200 { session: null }
   */
  tentti.get('/resume', async (c) => {
    const auth = getAuthContext(c);
    const result = await resumeTentti(db, auth.candidateSlug);

    if (!result) {
      return c.json({ session: null, messages: [] });
    }

    return c.json(result);
  });

  /**
   * POST /message — Send a message in the active session.
   *
   * If an AI service is configured, streams the AI's response via SSE.
   * Otherwise, returns a JSON response with a placeholder message.
   *
   * SSE format:
   * - event: candidate-message → the persisted candidate message
   * - event: text-delta → text chunk from AI
   * - event: finish → complete AI message persisted
   * - event: error → AI error occurred
   */
  tentti.post('/message', async (c) => {
    const auth = getAuthContext(c);

    let body: { content?: string };
    try {
      const parsed = await c.req.json();
      if (!parsed || typeof parsed !== 'object') {
        return c.json({ error: 'Request body must be a JSON object.' }, 400);
      }
      body = parsed;
    } catch {
      return c.json({ error: 'Invalid JSON in request body.' }, 400);
    }

    const content = body.content;
    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return c.json({ error: 'Message content is required and must be a non-empty string.' }, 400);
    }

    // If AI service is available, use streaming
    if (aiService && personality) {
      try {
        const result = await sendMessageWithStreaming(
          db,
          auth.candidateSlug,
          content.trim(),
          aiService,
          personality,
        );

        return streamSSE(c, async (stream) => {
          let clientConnected = true;

          const safeWriteSSE = async (event: string, data: string) => {
            if (!clientConnected) return;
            try {
              await stream.writeSSE({ event, data });
            } catch {
              clientConnected = false;
            }
          };

          // Send the candidate message first
          await safeWriteSSE('candidate-message', JSON.stringify(result.candidateMessage));

          let fullText = '';
          let streamingError: AIError | null = null;

          try {
            // Stream AI text chunks (see /start handler for rationale
            // on safeWriteSSE and backpressure resilience).
            for await (const chunk of result.aiStream.textStream) {
              fullText += chunk;
              await safeWriteSSE('text-delta', chunk);
            }
          } catch (error) {
            streamingError = error instanceof AIError ? error : null;
          }

          // Persist the AI message regardless of client connection
          try {
            if (streamingError && fullText.length === 0) {
              await safeWriteSSE(
                'error',
                JSON.stringify({
                  error: streamingError.message,
                  type: getErrorType(streamingError),
                }),
              );
              return;
            }

            const textToSave = fullText;
            const aiMessage = await persistAIResponse(db, result.sessionId, textToSave);

            await safeWriteSSE('finish', JSON.stringify(aiMessage));
          } catch (error) {
            const aiError = error instanceof AIError ? error : null;
            await safeWriteSSE(
              'error',
              JSON.stringify({
                error: aiError?.message || 'Failed to generate AI response.',
                type: aiError ? getErrorType(aiError) : 'unknown',
              }),
            );
          }
        });
      } catch (error) {
        if (error instanceof NoSessionError) {
          return c.json({ error: error.message }, 404);
        }
        if (error instanceof SessionFinalizedError) {
          return c.json({ error: error.message }, 409);
        }
        if (error instanceof CandidateNotFoundError) {
          return c.json({ error: error.message }, 404);
        }
        throw error;
      }
    }

    // Fallback: no AI service, use placeholder
    try {
      const result = await sendMessage(db, auth.candidateSlug, content.trim());
      return c.json(result);
    } catch (error) {
      if (error instanceof NoSessionError) {
        return c.json({ error: error.message }, 404);
      }
      if (error instanceof SessionFinalizedError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * POST /end — Finalize the active session (candidate-initiated).
   *
   * Success: 200 { session }
   * Error: 404 if no session, 409 if already finalized
   */
  tentti.post('/end', async (c) => {
    const auth = getAuthContext(c);

    try {
      const session = await endTentti(db, auth.candidateSlug, postFinalizationHook);
      return c.json({ session });
    } catch (error) {
      if (error instanceof NoSessionError) {
        return c.json({ error: error.message }, 404);
      }
      if (error instanceof SessionFinalizedError) {
        return c.json({ error: error.message }, 409);
      }
      if (error instanceof InvalidStateTransitionError) {
        return c.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  /**
   * GET /status — Get lightweight session status.
   *
   * Success: 200 { status: SessionStatusResult }
   * No session: 200 { status: null }
   */
  tentti.get('/status', async (c) => {
    const auth = getAuthContext(c);
    const status = await getSessionStatus(db, auth.candidateSlug);

    return c.json({ status });
  });

  return tentti;
}

/**
 * Check if a language code is a supported language.
 */
function isValidLanguage(language: string): boolean {
  return language in SUPPORTED_LANGUAGES;
}

/**
 * Map an AI error to a type string for the client.
 */
function getErrorType(error: AIError): string {
  if (error instanceof AIProviderUnavailableError) return 'provider_unavailable';
  if (error instanceof AIRateLimitError) return 'rate_limit';
  if (error instanceof AIContentFilterError) return 'content_filter';
  return 'ai_error';
}
