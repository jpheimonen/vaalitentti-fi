/**
 * Portal API client — thin wrapper around fetch for backend communication.
 *
 * All requests include the auth identity (x-candidate-slug header) from
 * the auth store. Each function maps to a backend endpoint and returns
 * typed responses with proper error handling.
 */

import type { TenttiSession, ChatMessage } from '@vaalitentti/shared/types';
import type { SupportedLanguage } from '@vaalitentti/shared/constants';

// ─── Response Types ─────────────────────────────────────────────────

/** Lightweight session status returned by /status */
export interface SessionStatusResult {
  state: TenttiSession['state'];
  language: TenttiSession['language'];
  createdAt: string;
  lastActivityAt: string;
  finalizedAt: string | null;
  finalizationReason: TenttiSession['finalizationReason'];
  messageCount: number;
}

/** Response from GET /portal/tentti/status */
export interface StatusResponse {
  status: SessionStatusResult | null;
}

/** Response from GET /portal/tentti/resume */
export interface ResumeResponse {
  session: TenttiSession | null;
  messages: ChatMessage[];
}

/** Response from POST /portal/tentti/start (JSON or SSE) */
export interface StartResponse {
  session: TenttiSession;
  messages: ChatMessage[];
}

/** Response from POST /portal/tentti/end */
export interface EndResponse {
  session: TenttiSession;
}

// ─── Error Types ────────────────────────────────────────────────────

export type ApiErrorType =
  | 'network'
  | 'auth'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'server'
  | 'unknown';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly type: ApiErrorType,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── Internal Helpers ───────────────────────────────────────────────

/** Resolve the API base URL. In dev, Vite proxy handles /portal. */
function getBaseUrl(): string {
  return '/portal/tentti';
}

/**
 * Get the candidate slug to send with requests.
 * Reads from the auth store's localStorage key.
 */
function getCandidateSlug(): string | null {
  try {
    return localStorage.getItem('vaalitentti-candidate-slug');
  } catch {
    return null;
  }
}

/** Build common headers including auth identity. */
function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };

  const slug = getCandidateSlug();
  if (slug) {
    headers['x-candidate-slug'] = slug;
  }

  return headers;
}

/**
 * Map HTTP status codes to ApiErrorType.
 */
function classifyStatus(status: number): ApiErrorType {
  if (status === 401 || status === 403) return 'auth';
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 400) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

/**
 * Execute a fetch request with error handling.
 * Returns the parsed JSON response or throws ApiError.
 */
async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${getBaseUrl()}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers: buildHeaders(options.headers as Record<string, string> | undefined),
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : 'Network request failed',
      'network',
    );
  }

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) {
        errorMessage = body.error;
      }
    } catch {
      // Could not parse error body — use default message
    }

    throw new ApiError(errorMessage, classifyStatus(response.status), response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

// ─── Public API ─────────────────────────────────────────────────────

/**
 * Check the candidate's session status.
 *
 * GET /portal/tentti/status
 * Returns null if no session exists.
 */
export async function getStatus(): Promise<SessionStatusResult | null> {
  const data = await apiFetch<StatusResponse>('/status');
  return data.status;
}

/**
 * Resume an existing session with full message history.
 *
 * GET /portal/tentti/resume
 * Returns null session if no session exists.
 */
export async function resumeSession(): Promise<ResumeResponse> {
  return apiFetch<ResumeResponse>('/resume');
}

/**
 * Start a new tentti session.
 *
 * POST /portal/tentti/start
 * The backend may respond with SSE streaming (when AI is configured)
 * or with a JSON response (fallback). We handle both cases: SSE is
 * consumed to extract the session and any initial AI message, JSON
 * is returned directly.
 */
export async function startTentti(language: SupportedLanguage): Promise<StartResponse> {
  const url = `${getBaseUrl()}/start`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: buildHeaders(),
      body: JSON.stringify({ language }),
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : 'Network request failed',
      'network',
    );
  }

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    try {
      const body = await response.json();
      if (body?.error) {
        errorMessage = body.error;
      }
    } catch {
      // Could not parse error body
    }
    throw new ApiError(errorMessage, classifyStatus(response.status), response.status);
  }

  // Check if response is SSE
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    return consumeStartSSE(response);
  }

  // JSON fallback
  try {
    return (await response.json()) as StartResponse;
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

/**
 * Consume the SSE stream from /start and extract session + messages.
 * This bridges the SSE response into the same StartResponse shape.
 */
async function consumeStartSSE(response: Response): Promise<StartResponse> {
  const body = response.body;
  if (!body) {
    throw new ApiError('Empty response body from SSE stream', 'server');
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let session: TenttiSession | null = null;
  let currentEvent = '';
  const messages: ChatMessage[] = [];

  try {
    let streamDone = false;
    while (!streamDone) {
      const { done, value } = await reader.read();
      if (done) {
        streamDone = true;
        continue;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7).trim();
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (currentEvent === 'session') {
            try {
              session = JSON.parse(data) as TenttiSession;
            } catch { /* skip unparseable */ }
          } else if (currentEvent === 'finish') {
            try {
              const msg = JSON.parse(data) as ChatMessage;
              messages.push(msg);
            } catch { /* skip unparseable */ }
          } else if (currentEvent === 'error') {
            try {
              const err = JSON.parse(data);
              throw new ApiError(err.error || 'AI error during start', 'server');
            } catch (e) {
              if (e instanceof ApiError) throw e;
            }
          }
          // text-delta events are ignored here — the full text
          // is captured in the finish event's message
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!session) {
    throw new ApiError('No session received from SSE stream', 'server');
  }

  return { session, messages };
}

/**
 * End the active tentti session.
 *
 * POST /portal/tentti/end
 */
export async function endSession(): Promise<EndResponse> {
  return apiFetch<EndResponse>('/end', {
    method: 'POST',
  });
}

/**
 * Send a message in the active session.
 *
 * POST /portal/tentti/message
 * Similar to startTentti — the streaming case is handled in step 017.
 */
export async function sendMessage(content: string): Promise<{
  candidateMessage: ChatMessage;
  aiMessage: ChatMessage;
}> {
  return apiFetch('/message', {
    method: 'POST',
    body: JSON.stringify({ content }),
  });
}
