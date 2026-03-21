/**
 * Tentti session business logic service.
 *
 * Orchestrates the session lifecycle operations by calling DAL functions
 * and enforcing business rules. Route handlers delegate to these functions.
 *
 * AI responses are generated via the AIService abstraction, which can be
 * swapped between a real LLM provider and a mock for testing.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  TenttiSession,
  ChatMessage,
  SupportedLanguage,
  AIPersonalityConfig,
} from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  createSession,
  getSessionByCandidateSlug,
  updateSessionActivity,
  updateSessionState,
  DuplicateSessionError,
} from '../db/dal/sessions.js';
import {
  createMessage,
  getMessagesBySessionId,
  countMessagesBySessionId,
} from '../db/dal/messages.js';
import { getCandidateBySlug } from '../db/dal/candidates.js';
import { validateTransition, isFinalized, getFinalizationReason } from './state-machine.js';
import type { PostFinalizationHook } from './timeout-service.js';
import type { AIService, AIStreamResult } from '../ai/ai-service.js';
import {
  chatMessagesToModelMessages,
  buildTenttiSystemPrompt,
} from '../ai/ai-service.js';

// ─── Error Types ────────────────────────────────────────────────────────────────

/** Error when a candidate tries to start a second session. */
export class SessionAlreadyExistsError extends Error {
  constructor(candidateSlug: string) {
    super(
      `Candidate "${candidateSlug}" already has a tentti session. Only one session per candidate is allowed.`,
    );
    this.name = 'SessionAlreadyExistsError';
  }
}

/** Error when no session exists for the candidate. */
export class NoSessionError extends Error {
  constructor(candidateSlug: string) {
    super(`No tentti session found for candidate "${candidateSlug}".`);
    this.name = 'NoSessionError';
  }
}

/** Error when an operation requires an active session but the session is finalized. */
export class SessionFinalizedError extends Error {
  constructor(candidateSlug: string) {
    super(
      `The tentti session for candidate "${candidateSlug}" has been finalized and cannot accept new messages.`,
    );
    this.name = 'SessionFinalizedError';
  }
}

/** Error when the candidate cannot be found in the database. */
export class CandidateNotFoundError extends Error {
  constructor(candidateSlug: string) {
    super(`Candidate "${candidateSlug}" not found in the database.`);
    this.name = 'CandidateNotFoundError';
  }
}

// ─── Result Types ───────────────────────────────────────────────────────────────

export interface StartTenttiResult {
  session: TenttiSession;
  initialMessage: ChatMessage;
}

/**
 * Result from starting a tentti with streaming.
 *
 * Contains the session and a streaming AI result. The route handler
 * streams the text chunks to the client and persists the full message
 * after the stream finishes.
 */
export interface StartTenttiStreamResult {
  session: TenttiSession;
  aiStream: AIStreamResult;
}

export interface ResumeTenttiResult {
  session: TenttiSession;
  messages: ChatMessage[];
}

export interface SendMessageResult {
  candidateMessage: ChatMessage;
  aiMessage: ChatMessage;
}

/**
 * Result from sending a message with streaming.
 *
 * Contains the candidate message and a streaming AI result.
 */
export interface SendMessageStreamResult {
  candidateMessage: ChatMessage;
  aiStream: AIStreamResult;
  sessionId: string;
}

export interface SessionStatusResult {
  state: TenttiSession['state'];
  language: TenttiSession['language'];
  createdAt: string;
  lastActivityAt: string;
  finalizedAt: string | null;
  finalizationReason: TenttiSession['finalizationReason'];
  messageCount: number;
}

// ─── Service Functions ──────────────────────────────────────────────────────────

/**
 * Start a new tentti session for a candidate (non-streaming version).
 *
 * Used when no AI service is available (e.g., in tests with mock responses).
 *
 * @throws {SessionAlreadyExistsError} If the candidate already has any session.
 */
export async function startTentti(
  db: NodePgDatabase,
  candidateSlug: string,
  language: SupportedLanguage,
): Promise<StartTenttiResult> {
  try {
    const session = await createSession(db, candidateSlug, language);

    // Create a placeholder initial AI message
    const initialMessage = await createMessage(
      db,
      session.id,
      'ai',
      'Welcome to your vaalitentti session. The AI interviewer will be ready once the LLM integration is complete. For now, you can send messages to test the system.',
    );

    return { session, initialMessage };
  } catch (error) {
    if (error instanceof DuplicateSessionError) {
      throw new SessionAlreadyExistsError(candidateSlug);
    }
    throw error;
  }
}

/**
 * Start a new tentti session with streaming AI response.
 *
 * Creates the session and returns a streaming result. The caller (route handler)
 * is responsible for streaming the response to the client and persisting the
 * complete message after streaming finishes.
 *
 * @throws {SessionAlreadyExistsError} If the candidate already has any session.
 * @throws {CandidateNotFoundError} If the candidate is not found in the database.
 */
export async function startTenttiWithStreaming(
  db: NodePgDatabase,
  candidateSlug: string,
  language: SupportedLanguage,
  aiService: AIService,
  personality: AIPersonalityConfig,
): Promise<StartTenttiStreamResult> {
  // Fetch the candidate data for prompt construction
  const candidate = await getCandidateBySlug(db, candidateSlug);
  if (!candidate) {
    throw new CandidateNotFoundError(candidateSlug);
  }

  try {
    const session = await createSession(db, candidateSlug, language);

    // Build the system prompt for the opening message
    const systemPrompt = buildTenttiSystemPrompt(
      personality,
      candidate,
      language,
      true, // isOpening
    );

    // Generate the AI's opening message (streaming)
    const aiStream = aiService.generateResponse(systemPrompt, []);

    return { session, aiStream };
  } catch (error) {
    if (error instanceof DuplicateSessionError) {
      throw new SessionAlreadyExistsError(candidateSlug);
    }
    throw error;
  }
}

/**
 * Resume a tentti session — retrieve session and message history.
 *
 * Returns null if no session exists (this is not an error — the candidate
 * simply hasn't started yet).
 */
export async function resumeTentti(
  db: NodePgDatabase,
  candidateSlug: string,
): Promise<ResumeTenttiResult | null> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);
  if (!session) {
    return null;
  }

  const messages = await getMessagesBySessionId(db, session.id);

  return { session, messages };
}

/**
 * Send a message in an active tentti session (non-streaming version).
 *
 * Used when no AI service is available (e.g., in tests with mock responses).
 *
 * @throws {NoSessionError} If no session exists.
 * @throws {SessionFinalizedError} If the session is finalized.
 */
export async function sendMessage(
  db: NodePgDatabase,
  candidateSlug: string,
  content: string,
): Promise<SendMessageResult> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);
  if (!session) {
    throw new NoSessionError(candidateSlug);
  }

  if (isFinalized(session.state)) {
    throw new SessionFinalizedError(candidateSlug);
  }

  // Persist the candidate's message
  const candidateMessage = await createMessage(db, session.id, 'candidate', content);

  // Update last activity timestamp
  await updateSessionActivity(db, session.id);

  // Generate and persist placeholder AI response
  const aiMessage = await createMessage(
    db,
    session.id,
    'ai',
    'Thank you for your message. The AI grilling will begin once the LLM integration is complete.',
  );

  return { candidateMessage, aiMessage };
}

/**
 * Send a message with streaming AI response.
 *
 * Persists the candidate's message, then starts streaming the AI response.
 * The caller is responsible for streaming to the client and persisting
 * the AI message after the stream completes.
 *
 * @throws {NoSessionError} If no session exists.
 * @throws {SessionFinalizedError} If the session is finalized.
 * @throws {CandidateNotFoundError} If the candidate is not found.
 */
export async function sendMessageWithStreaming(
  db: NodePgDatabase,
  candidateSlug: string,
  content: string,
  aiService: AIService,
  personality: AIPersonalityConfig,
): Promise<SendMessageStreamResult> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);
  if (!session) {
    throw new NoSessionError(candidateSlug);
  }

  if (isFinalized(session.state)) {
    throw new SessionFinalizedError(candidateSlug);
  }

  // Fetch the candidate data for prompt construction
  const candidate = await getCandidateBySlug(db, candidateSlug);
  if (!candidate) {
    throw new CandidateNotFoundError(candidateSlug);
  }

  // Persist the candidate's message first
  const candidateMessage = await createMessage(db, session.id, 'candidate', content);

  // Build the system prompt (not opening)
  const systemPrompt = buildTenttiSystemPrompt(
    personality,
    candidate,
    session.language as SupportedLanguage,
    false, // not opening
  );

  // Get full conversation history (including the just-sent message)
  const messages = await getMessagesBySessionId(db, session.id);
  const conversationHistory = chatMessagesToModelMessages(messages);

  // Generate the AI's response (streaming)
  const aiStream = aiService.generateResponse(systemPrompt, conversationHistory);

  return { candidateMessage, aiStream, sessionId: session.id };
}

/**
 * Persist the AI response after streaming completes and update session activity.
 *
 * Called by the route handler after the stream finishes, regardless of
 * whether the client is still connected. This ensures no data is lost
 * if the client disconnects mid-stream.
 */
export async function persistAIResponse(
  db: NodePgDatabase,
  sessionId: string,
  content: string,
): Promise<ChatMessage> {
  const aiMessage = await createMessage(db, sessionId, 'ai', content);
  await updateSessionActivity(db, sessionId);
  return aiMessage;
}

/**
 * End a tentti session (candidate-initiated finalization).
 *
 * After finalization, calls the post-finalization hook (if provided) for
 * transcript publication and rebuild triggering. Hook errors are logged
 * but do not affect the finalization result.
 *
 * @throws {NoSessionError} If no session exists.
 * @throws {SessionFinalizedError} If the session is already finalized.
 * @throws {InvalidStateTransitionError} If the state transition is invalid.
 */
export async function endTentti(
  db: NodePgDatabase,
  candidateSlug: string,
  postFinalizationHook?: PostFinalizationHook,
): Promise<TenttiSession> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);
  if (!session) {
    throw new NoSessionError(candidateSlug);
  }

  if (isFinalized(session.state)) {
    throw new SessionFinalizedError(candidateSlug);
  }

  // Validate the state transition
  const targetState = SESSION_STATES.FINALIZED_BY_CANDIDATE;
  validateTransition(session.state, targetState);

  const reason = getFinalizationReason(targetState)!;
  const updated = await updateSessionState(db, session.id, targetState, reason);

  if (!updated) {
    throw new Error(`Failed to update session state for candidate "${candidateSlug}".`);
  }

  // Call the post-finalization hook if provided
  if (postFinalizationHook) {
    try {
      await postFinalizationHook(updated);
    } catch (hookError) {
      // Log hook errors but don't fail the finalization
      console.error(
        `[endTentti] Post-finalization hook failed for session ${updated.id}: ` +
          `${hookError instanceof Error ? hookError.message : String(hookError)}`,
      );
    }
  }

  return updated;
}

/**
 * Get lightweight session status for a candidate.
 *
 * Returns null if no session exists (valid state for candidates who
 * haven't started).
 */
export async function getSessionStatus(
  db: NodePgDatabase,
  candidateSlug: string,
): Promise<SessionStatusResult | null> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);
  if (!session) {
    return null;
  }

  const messageCount = await countMessagesBySessionId(db, session.id);

  return {
    state: session.state,
    language: session.language,
    createdAt: session.createdAt,
    lastActivityAt: session.lastActivityAt,
    finalizedAt: session.finalizedAt,
    finalizationReason: session.finalizationReason,
    messageCount,
  };
}
