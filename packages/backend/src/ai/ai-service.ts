/**
 * AI response generation service.
 *
 * Provides the core "generate AI response" function that the tentti service
 * calls. Abstracts all LLM-specific details — the service layer doesn't know
 * or care which provider is behind it.
 *
 * Supports streaming responses and handles errors with specific error types
 * that the route layer can map to appropriate HTTP responses.
 */

import { streamText, type LanguageModel, type ModelMessage } from 'ai';
import type {
  ChatMessage,
  Candidate,
  SupportedLanguage,
  AIPersonalityConfig,
} from '@vaalitentti/shared';
import { buildSystemPrompt, type PromptContext } from './prompt-builder.js';

// ─── Error Types ──────────────────────────────────────────────────────────────

/** Base error for all AI-related failures. */
export class AIError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AIError';
  }
}

/** The LLM provider is temporarily unavailable (connection error, timeout). */
export class AIProviderUnavailableError extends AIError {
  constructor(cause?: unknown) {
    super('The AI provider is temporarily unavailable. Please try again in a moment.');
    this.name = 'AIProviderUnavailableError';
    if (cause) this.cause = cause;
  }
}

/** The LLM provider returned a rate limit error. */
export class AIRateLimitError extends AIError {
  constructor(cause?: unknown) {
    super('The AI provider rate limit has been reached. Please try again in a moment.');
    this.name = 'AIRateLimitError';
    if (cause) this.cause = cause;
  }
}

/** The LLM provider's content/safety filters rejected the request. */
export class AIContentFilterError extends AIError {
  constructor(cause?: unknown) {
    super('The AI response was blocked by content filters. Please try rephrasing your message.');
    this.name = 'AIContentFilterError';
    if (cause) this.cause = cause;
  }
}

/** The LLM provider returned a malformed or unexpected response. */
export class AIMalformedResponseError extends AIError {
  constructor(cause?: unknown) {
    super('The AI returned an unexpected response. Please try again.');
    this.name = 'AIMalformedResponseError';
    if (cause) this.cause = cause;
  }
}

/**
 * Create an async iterable that immediately throws the given error.
 * Uses the iterator protocol directly to avoid a generator without `yield`.
 */
function createErrorStream(error: AIError): AsyncIterable<string> {
  return {
    [Symbol.asyncIterator]() {
      return {
        next(): Promise<IteratorResult<string>> {
          return Promise.reject(error);
        },
      };
    },
  };
}

// ─── Streaming Result Type ────────────────────────────────────────────────────

/**
 * Result from generating an AI response with streaming support.
 *
 * The `textStream` is an async iterable of text chunks for SSE streaming.
 * The `fullText` promise resolves to the complete response text after
 * the stream finishes — used for database persistence.
 */
export interface AIStreamResult {
  /** Async iterable of text chunks for streaming to the client. */
  textStream: AsyncIterable<string>;

  /** Promise that resolves to the complete response text after streaming. */
  fullText: Promise<string>;
}

// ─── AI Service Interface ─────────────────────────────────────────────────────

/**
 * Interface for the AI response generation service.
 *
 * This abstraction allows the service to be mocked in tests without
 * making real LLM API calls.
 */
export interface AIService {
  /**
   * Generate a streaming AI response for a tentti session.
   *
   * @param systemPrompt - The complete system prompt.
   * @param conversationHistory - The conversation history (may be empty for opening).
   * @returns A streaming result with text chunks and full text promise.
   */
  generateResponse(systemPrompt: string, conversationHistory: ModelMessage[]): AIStreamResult;
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

/**
 * Convert chat messages from the database format to Vercel AI SDK ModelMessage format.
 */
export function chatMessagesToModelMessages(messages: ChatMessage[]): ModelMessage[] {
  return messages.map((msg) => ({
    role: msg.role === 'ai' ? 'assistant' : 'user',
    content: msg.content,
  })) as ModelMessage[];
}

/**
 * Build a system prompt for a tentti session from the given context.
 *
 * Convenience wrapper that creates a PromptContext and calls buildSystemPrompt.
 */
export function buildTenttiSystemPrompt(
  personality: AIPersonalityConfig,
  candidate: Candidate,
  language: SupportedLanguage,
  isOpening: boolean,
): string {
  const context: PromptContext = {
    personality,
    candidate,
    language,
    isOpening,
  };
  return buildSystemPrompt(context);
}

// ─── Real AI Service Implementation ───────────────────────────────────────────

/**
 * Classify an error from the Vercel AI SDK into a specific AI error type.
 */
function classifyAIError(error: unknown): AIError {
  if (error instanceof AIError) {
    return error;
  }

  const message = error instanceof Error ? error.message : String(error);
  const lowerMessage = message.toLowerCase();

  // Rate limiting
  if (
    lowerMessage.includes('rate limit') ||
    lowerMessage.includes('rate_limit') ||
    lowerMessage.includes('429') ||
    lowerMessage.includes('too many requests')
  ) {
    return new AIRateLimitError(error);
  }

  // Content filtering
  if (
    lowerMessage.includes('content filter') ||
    lowerMessage.includes('content_filter') ||
    lowerMessage.includes('safety') ||
    lowerMessage.includes('blocked') ||
    lowerMessage.includes('harmful')
  ) {
    return new AIContentFilterError(error);
  }

  // Connection/availability errors
  if (
    lowerMessage.includes('econnrefused') ||
    lowerMessage.includes('econnreset') ||
    lowerMessage.includes('enotfound') ||
    lowerMessage.includes('timeout') ||
    lowerMessage.includes('network') ||
    lowerMessage.includes('fetch failed') ||
    lowerMessage.includes('connection') ||
    lowerMessage.includes('503') ||
    lowerMessage.includes('502') ||
    lowerMessage.includes('500')
  ) {
    return new AIProviderUnavailableError(error);
  }

  // Default: malformed response
  return new AIMalformedResponseError(error);
}

/**
 * Create the real AI service that calls the LLM via the Vercel AI SDK.
 *
 * @param model - The Vercel AI SDK language model to use.
 * @returns An AIService implementation.
 */
export function createAIService(model: LanguageModel): AIService {
  return {
    generateResponse(systemPrompt: string, conversationHistory: ModelMessage[]): AIStreamResult {
      // Track whether we've successfully started streaming
      let streamError: AIError | null = null;
      let fullTextResolve: (value: string) => void;
      let fullTextReject: (reason: unknown) => void;

      const fullText = new Promise<string>((resolve, reject) => {
        fullTextResolve = resolve;
        fullTextReject = reject;
      });

      // Prevent unhandled rejection warnings when consumer only reads textStream.
      // Awaiting fullText will still surface the rejection to the caller.
      fullText.catch(() => {});

      let result: ReturnType<typeof streamText>;

      try {
        result = streamText({
          model,
          system: systemPrompt,
          messages: conversationHistory,
          onError({ error }) {
            streamError = classifyAIError(error);
          },
          onFinish({ text }) {
            if (streamError) {
              fullTextReject!(streamError);
            } else {
              fullTextResolve!(text);
            }
          },
        });
      } catch (error) {
        // Synchronous errors during setup
        const classifiedError = classifyAIError(error);
        const rejectedFullText = Promise.reject(classifiedError);
        rejectedFullText.catch(() => {}); // Prevent unhandled rejection
        return {
          textStream: createErrorStream(classifiedError),
          fullText: rejectedFullText,
        };
      }

      // Create an async iterable that wraps the SDK's text stream
      // and properly propagates errors
      const textStream = (async function* () {
        try {
          for await (const chunk of result.textStream) {
            if (streamError) {
              throw streamError;
            }
            yield chunk;
          }
        } catch (error) {
          if (error instanceof AIError) {
            throw error;
          }
          throw classifyAIError(error);
        }
      })();

      return { textStream, fullText };
    },
  };
}

/**
 * Create a mock AI service for testing.
 *
 * Returns a fixed response, optionally with simulated streaming.
 *
 * @param responseText - The text to return.
 * @param options - Optional configuration.
 * @returns A mock AIService.
 */
export function createMockAIService(
  responseText: string = 'Mock AI response for testing.',
  options: {
    /** Simulate an error instead of returning a response. */
    error?: AIError;
    /** Number of chunks to split the response into. */
    chunkCount?: number;
  } = {},
): AIService {
  return {
    generateResponse(): AIStreamResult {
      if (options.error) {
        const fullText = Promise.reject(options.error);
        // Attach a no-op catch to prevent unhandled rejection warnings
        // (the consumer may only read textStream and not fullText)
        fullText.catch(() => {});
        return {
          textStream: createErrorStream(options.error),
          fullText,
        };
      }

      const chunks = splitIntoChunks(responseText, options.chunkCount || 3);

      const textStream = (async function* () {
        for (const chunk of chunks) {
          yield chunk;
        }
      })();

      return {
        textStream,
        fullText: Promise.resolve(responseText),
      };
    },
  };
}

/**
 * Split a string into roughly equal chunks.
 */
function splitIntoChunks(text: string, count: number): string[] {
  if (count <= 1) return [text];

  const chunkSize = Math.ceil(text.length / count);
  const chunks: string[] = [];

  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.slice(i, i + chunkSize));
  }

  return chunks;
}
