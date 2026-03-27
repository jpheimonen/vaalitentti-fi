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
 * Execute a fetch and throw ApiError on network or HTTP errors.
 *
 * Returns the raw Response on success. Used by both apiFetch (JSON)
 * and the SSE streaming functions to avoid duplicating fetch + error handling.
 */
async function fetchWithErrorHandling(url: string, options: RequestInit = {}): Promise<Response> {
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

  return response;
}

/**
 * Execute a fetch request with error handling and JSON parsing.
 * Returns the parsed JSON response or throws ApiError.
 */
async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${getBaseUrl()}${path}`;
  const response = await fetchWithErrorHandling(url, options);

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

/**
 * Parse an SSE stream and dispatch events to a callback.
 *
 * Handles the common SSE protocol parsing (buffering, line splitting,
 * event/data extraction) that all three SSE consumers need.
 * The caller provides an onEvent handler for event-specific logic.
 *
 * @throws {ApiError} If the response body is empty.
 */
async function parseSSEStream(
  response: Response,
  onEvent: (eventName: string, data: string) => void,
): Promise<void> {
  const body = response.body;
  if (!body) {
    throw new ApiError('Empty response body from SSE stream', 'server');
  }

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = '';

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
          onEvent(currentEvent, line.slice(6));
        }
      }
    }
  } finally {
    reader.releaseLock();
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
 * Callbacks for streaming start events from the /start endpoint.
 */
export interface StreamStartCallbacks {
  /** Called when the session object is received. */
  onSession: (session: TenttiSession) => void;
  /** Called for each text chunk from the AI's opening message. */
  onTextDelta: (chunk: string) => void;
  /** Called when the AI opening message is complete. */
  onFinish: (message: ChatMessage) => void;
  /** Called when an AI error occurs during streaming. */
  onError: (error: string) => void;
}

/**
 * Start a new tentti session with SSE streaming support.
 *
 * POST /portal/tentti/start
 * When callbacks are provided, streams the opening AI message via SSE.
 * Without callbacks, falls back to consuming the full stream and returning
 * the result as a StartResponse.
 */
export async function startTenttiStreaming(
  language: SupportedLanguage,
  callbacks: StreamStartCallbacks,
): Promise<void> {
  const url = `${getBaseUrl()}/start`;
  const response = await fetchWithErrorHandling(url, {
    method: 'POST',
    body: JSON.stringify({ language }),
  });

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    await parseSSEStream(response, (eventName, data) => {
      dispatchStartSSEEvent(eventName, data, callbacks);
    });
    return;
  }

  // JSON fallback — deliver via callbacks.
  // Non-streaming backend returns { session, initialMessage } instead of
  // { session, messages }, so we handle both shapes.
  try {
    const raw = await response.json();
    const session = raw.session as TenttiSession;
    callbacks.onSession(session);
    const finishMessage =
      (raw.messages as ChatMessage[] | undefined)?.[0] ??
      (raw.initialMessage as ChatMessage | undefined);
    if (finishMessage) {
      callbacks.onFinish(finishMessage);
    }
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

/**
 * Dispatch a single SSE event from the /start stream to the appropriate callback.
 */
function dispatchStartSSEEvent(
  eventName: string,
  data: string,
  callbacks: StreamStartCallbacks,
): void {
  switch (eventName) {
    case 'session':
      try {
        callbacks.onSession(JSON.parse(data) as TenttiSession);
      } catch {
        /* skip */
      }
      break;
    case 'text-delta':
      callbacks.onTextDelta(data);
      break;
    case 'finish':
      try {
        callbacks.onFinish(JSON.parse(data) as ChatMessage);
      } catch {
        /* skip */
      }
      break;
    case 'error':
      try {
        const err = JSON.parse(data);
        callbacks.onError(err.error || 'AI error during start');
      } catch {
        callbacks.onError('AI error during start');
      }
      break;
  }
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
  const response = await fetchWithErrorHandling(url, {
    method: 'POST',
    body: JSON.stringify({ language }),
  });

  // Check if response is SSE
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    return collectStartSSEAsResponse(response);
  }

  // JSON fallback — normalize { session, initialMessage } to { session, messages }
  try {
    const raw = await response.json();
    const session = raw.session as TenttiSession;
    const messages =
      (raw.messages as ChatMessage[] | undefined) ??
      (raw.initialMessage ? [raw.initialMessage as ChatMessage] : []);
    return { session, messages };
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

/**
 * Consume the SSE stream from /start and collect into a StartResponse.
 *
 * Unlike the streaming variant, this ignores text-delta events and
 * captures the final message from the finish event.
 */
async function collectStartSSEAsResponse(response: Response): Promise<StartResponse> {
  let session: TenttiSession | null = null;
  const messages: ChatMessage[] = [];

  await parseSSEStream(response, (eventName, data) => {
    switch (eventName) {
      case 'session':
        try {
          session = JSON.parse(data) as TenttiSession;
        } catch {
          /* skip */
        }
        break;
      case 'finish':
        try {
          messages.push(JSON.parse(data) as ChatMessage);
        } catch {
          /* skip */
        }
        break;
      case 'error':
        try {
          const err = JSON.parse(data);
          throw new ApiError(err.error || 'AI error during start', 'server');
        } catch (e) {
          if (e instanceof ApiError) throw e;
        }
        break;
      // text-delta events are ignored — the full text
      // is captured in the finish event's message
    }
  });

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
 * Callbacks for streaming message events from the /message endpoint.
 */
export interface StreamMessageCallbacks {
  /** Called when the candidate's persisted message is received. */
  onCandidateMessage: (message: ChatMessage) => void;
  /** Called for each text chunk from the AI response. */
  onTextDelta: (chunk: string) => void;
  /** Called when the AI response is complete with the persisted message. */
  onFinish: (message: ChatMessage) => void;
  /** Called when an AI error occurs during streaming. */
  onError: (error: string) => void;
}

/**
 * Send a message in the active session with SSE streaming.
 *
 * POST /portal/tentti/message
 * The backend streams the AI response via SSE events:
 * - candidate-message: the persisted candidate message
 * - text-delta: AI response chunks
 * - finish: complete AI message
 * - error: AI error during generation
 *
 * Returns an AbortController that can be used to cancel the request.
 */
export async function sendMessageStreaming(
  content: string,
  callbacks: StreamMessageCallbacks,
): Promise<void> {
  const url = `${getBaseUrl()}/message`;
  const response = await fetchWithErrorHandling(url, {
    method: 'POST',
    body: JSON.stringify({ content }),
  });

  // Check if response is SSE
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    await parseSSEStream(response, (eventName, data) => {
      dispatchMessageSSEEvent(eventName, data, callbacks);
    });
    return;
  }

  // JSON fallback (non-streaming backend)
  try {
    const data = (await response.json()) as {
      candidateMessage: ChatMessage;
      aiMessage: ChatMessage;
    };
    callbacks.onCandidateMessage(data.candidateMessage);
    callbacks.onFinish(data.aiMessage);
  } catch {
    throw new ApiError('Failed to parse response', 'unknown');
  }
}

/**
 * Dispatch a single SSE event from the /message stream to the appropriate callback.
 */
function dispatchMessageSSEEvent(
  eventName: string,
  data: string,
  callbacks: StreamMessageCallbacks,
): void {
  switch (eventName) {
    case 'candidate-message':
      try {
        callbacks.onCandidateMessage(JSON.parse(data) as ChatMessage);
      } catch {
        /* skip */
      }
      break;
    case 'text-delta':
      callbacks.onTextDelta(data);
      break;
    case 'finish':
      try {
        callbacks.onFinish(JSON.parse(data) as ChatMessage);
      } catch {
        /* skip */
      }
      break;
    case 'error':
      try {
        const err = JSON.parse(data);
        callbacks.onError(err.error || 'AI error during response');
      } catch {
        callbacks.onError('AI error during response');
      }
      break;
  }
}

/**
 * Send a message in the active session (non-streaming fallback).
 *
 * POST /portal/tentti/message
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
