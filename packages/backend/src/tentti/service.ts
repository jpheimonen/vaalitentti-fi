/**
 * Tentti session business logic service.
 *
 * Orchestrates the session lifecycle operations by calling DAL functions
 * and enforcing business rules. Route handlers delegate to these functions.
 *
 * AI responses are stubbed in this step — step 009 replaces the placeholder
 * with actual LLM integration.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  TenttiSession,
  ChatMessage,
  SupportedLanguage,
} from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  createSession,
  getSessionByCandidateSlug,
  updateSessionState,
  updateSessionActivity,
  DuplicateSessionError,
} from '../db/dal/sessions.js';
import {
  createMessage,
  getMessagesBySessionId,
  countMessagesBySessionId,
} from '../db/dal/messages.js';
import { validateTransition, isFinalized, getFinalizationReason } from './state-machine.js';
import { InvalidStateTransitionError } from './state-machine.js';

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

// ─── Result Types ───────────────────────────────────────────────────────────────

export interface StartTenttiResult {
  session: TenttiSession;
  initialMessage: ChatMessage;
}

export interface ResumeTenttiResult {
  session: TenttiSession;
  messages: ChatMessage[];
}

export interface SendMessageResult {
  candidateMessage: ChatMessage;
  aiMessage: ChatMessage;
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

// ─── Placeholder AI Response ────────────────────────────────────────────────────

/**
 * Generate a placeholder AI response message.
 * In step 009, this will be replaced with actual LLM streaming.
 */
function getPlaceholderAiResponse(): string {
  return 'Thank you for your message. The AI grilling will begin once the LLM integration is complete.';
}

/**
 * Generate a placeholder initial AI message for a new session.
 */
function getPlaceholderInitialMessage(): string {
  return 'Welcome to your vaalitentti session. The AI interviewer will be ready once the LLM integration is complete. For now, you can send messages to test the system.';
}

// ─── Service Functions ──────────────────────────────────────────────────────────

/**
 * Start a new tentti session for a candidate.
 *
 * Enforces one-session-per-candidate. Creates the session in the active state
 * and persists an initial AI message.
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

    // Create the initial AI message
    const initialMessage = await createMessage(
      db,
      session.id,
      'ai',
      getPlaceholderInitialMessage(),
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
 * Send a message in an active tentti session.
 *
 * Persists the candidate's message, updates the session's last activity
 * timestamp, and generates a placeholder AI response.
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
  const aiMessage = await createMessage(db, session.id, 'ai', getPlaceholderAiResponse());

  return { candidateMessage, aiMessage };
}

/**
 * End a tentti session (candidate-initiated finalization).
 *
 * @throws {NoSessionError} If no session exists.
 * @throws {SessionFinalizedError} If the session is already finalized.
 * @throws {InvalidStateTransitionError} If the state transition is invalid.
 */
export async function endTentti(
  db: NodePgDatabase,
  candidateSlug: string,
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
