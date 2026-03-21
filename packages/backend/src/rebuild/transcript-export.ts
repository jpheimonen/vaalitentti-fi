/**
 * Transcript export service.
 *
 * Builds structured transcript data from finalized tentti sessions,
 * suitable for consumption by the frontend's static build process.
 *
 * Provides both bulk export (all finalized sessions) and single export
 * (one session by candidate slug or session ID).
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenttiSession, ChatMessage } from '@vaalitentti/shared';
import { getFinalizedSessions, getSessionByCandidateSlug } from '../db/dal/sessions.js';
import { getMessagesBySessionId } from '../db/dal/messages.js';
import { isFinalized } from '../tentti/state-machine.js';

// ─── Export Types ────────────────────────────────────────────────────────────────

/** A single message in an exported transcript. */
export interface ExportedMessage {
  role: ChatMessage['role'];
  content: string;
  timestamp: string;
}

/** Session metadata included in an exported transcript. */
export interface ExportedSessionMetadata {
  state: TenttiSession['state'];
  finalizationReason: TenttiSession['finalizationReason'];
  createdAt: string;
  finalizedAt: string | null;
  language: TenttiSession['language'];
}

/** A complete exported transcript for one session. */
export interface ExportedTranscript {
  candidateSlug: string;
  sessionId: string;
  metadata: ExportedSessionMetadata;
  messages: ExportedMessage[];
}

/** The response from the bulk export endpoint. */
export interface TranscriptExportResponse {
  transcripts: ExportedTranscript[];
  exportedAt: string;
}

/** Error when trying to export a non-finalized session. */
export class SessionNotFinalizedError extends Error {
  constructor(identifier: string) {
    super(
      `Cannot export transcript: session "${identifier}" is not finalized.`,
    );
    this.name = 'SessionNotFinalizedError';
  }
}

// ─── Service Functions ──────────────────────────────────────────────────────────

/**
 * Build an exported transcript from a session and its messages.
 */
function buildExportedTranscript(
  session: TenttiSession,
  messages: ChatMessage[],
): ExportedTranscript {
  return {
    candidateSlug: session.candidateSlug,
    sessionId: session.id,
    metadata: {
      state: session.state,
      finalizationReason: session.finalizationReason,
      createdAt: session.createdAt,
      finalizedAt: session.finalizedAt,
      language: session.language,
    },
    messages: messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp,
    })),
  };
}

/**
 * Export all finalized tentti transcripts.
 *
 * Returns transcripts for all sessions in any finalized state
 * (finalized-by-candidate, timed-out-response, timed-out-hard-limit).
 * Active sessions are never included.
 *
 * Each transcript includes the candidate's slug, session metadata,
 * and the full message history in chronological order.
 */
export async function exportAllTranscripts(
  db: NodePgDatabase,
): Promise<TranscriptExportResponse> {
  const finalizedSessions = await getFinalizedSessions(db);

  const transcripts: ExportedTranscript[] = [];

  for (const session of finalizedSessions) {
    const messages = await getMessagesBySessionId(db, session.id);
    transcripts.push(buildExportedTranscript(session, messages));
  }

  return {
    transcripts,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * Export a single finalized session's transcript by candidate slug.
 *
 * @throws {SessionNotFinalizedError} If the session exists but is not finalized.
 * @returns The exported transcript, or null if no session exists for the candidate.
 */
export async function exportTranscriptByCandidateSlug(
  db: NodePgDatabase,
  candidateSlug: string,
): Promise<ExportedTranscript | null> {
  const session = await getSessionByCandidateSlug(db, candidateSlug);

  if (!session) {
    return null;
  }

  if (!isFinalized(session.state)) {
    throw new SessionNotFinalizedError(candidateSlug);
  }

  const messages = await getMessagesBySessionId(db, session.id);
  return buildExportedTranscript(session, messages);
}
