/**
 * Tentti session types — lifecycle tracking for AI chat sessions.
 */

import type { SessionState } from '../constants/session-states.js';
import type { SupportedLanguage } from '../constants/languages.js';

/** The reason a tentti session was finalized. */
export type FinalizationReason =
  | 'candidate' // candidate explicitly ended the session
  | 'timeout-response' // no response within the per-response timeout
  | 'timeout-hard-limit'; // session exceeded the total time limit

/** A tentti chat session between a candidate and the AI. */
export interface TenttiSession {
  /** Unique session identifier. */
  id: string;

  /** Slug of the candidate this session belongs to. */
  candidateSlug: string;

  /** Current state of the session. */
  state: SessionState;

  /** ISO 8601 timestamp when the session was created. */
  createdAt: string;

  /** ISO 8601 timestamp of the last activity (message sent or received). */
  lastActivityAt: string;

  /** ISO 8601 timestamp when the session was finalized, or null if still active. */
  finalizedAt: string | null;

  /** The language chosen for this session. */
  language: SupportedLanguage;

  /** The reason the session was finalized, or null if still active. */
  finalizationReason: FinalizationReason | null;
}
