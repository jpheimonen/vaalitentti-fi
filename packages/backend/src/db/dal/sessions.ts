/**
 * Data access layer — Tentti Session operations.
 *
 * All functions return domain-typed TenttiSession objects from @vaalitentti/shared,
 * not raw database rows.
 */

import { eq, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type {
  TenttiSession,
  SessionState,
  SupportedLanguage,
  FinalizationReason,
} from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import { tenttiSessions } from '../schema.js';

/** Error thrown when a session already exists for a candidate. */
export class DuplicateSessionError extends Error {
  constructor(candidateSlug: string) {
    super(`A tentti session already exists for candidate "${candidateSlug}"`);
    this.name = 'DuplicateSessionError';
  }
}

/**
 * Convert a raw database row to a domain-typed TenttiSession.
 */
function toDomainSession(row: typeof tenttiSessions.$inferSelect): TenttiSession {
  return {
    id: row.id,
    candidateSlug: row.candidateSlug,
    state: row.state as SessionState,
    language: row.language as SupportedLanguage,
    createdAt: row.createdAt.toISOString(),
    lastActivityAt: row.lastActivityAt.toISOString(),
    finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
    finalizationReason: row.finalizationReason
      ? (row.finalizationReason as FinalizationReason)
      : null,
  };
}

/**
 * Create a new tentti session for a candidate.
 *
 * Enforces one-session-per-candidate at the application level.
 * The database unique constraint on candidate_slug provides a safety net.
 *
 * @throws {DuplicateSessionError} If the candidate already has a session.
 */
export async function createSession(
  db: NodePgDatabase,
  candidateSlug: string,
  language: SupportedLanguage = 'en',
): Promise<TenttiSession> {
  // Check for existing session first for a clear error message
  const existing = await db
    .select({ id: tenttiSessions.id })
    .from(tenttiSessions)
    .where(eq(tenttiSessions.candidateSlug, candidateSlug))
    .limit(1);

  if (existing.length > 0) {
    throw new DuplicateSessionError(candidateSlug);
  }

  const [row] = await db
    .insert(tenttiSessions)
    .values({
      candidateSlug,
      language,
      state: SESSION_STATES.ACTIVE,
    })
    .returning();

  return toDomainSession(row);
}

/**
 * Retrieve a session by candidate slug.
 */
export async function getSessionByCandidateSlug(
  db: NodePgDatabase,
  candidateSlug: string,
): Promise<TenttiSession | null> {
  const rows = await db
    .select()
    .from(tenttiSessions)
    .where(eq(tenttiSessions.candidateSlug, candidateSlug))
    .limit(1);

  return rows.length > 0 ? toDomainSession(rows[0]) : null;
}

/**
 * Retrieve a session by session ID.
 */
export async function getSessionById(
  db: NodePgDatabase,
  sessionId: string,
): Promise<TenttiSession | null> {
  const rows = await db
    .select()
    .from(tenttiSessions)
    .where(eq(tenttiSessions.id, sessionId))
    .limit(1);

  return rows.length > 0 ? toDomainSession(rows[0]) : null;
}

/**
 * Update a session's state.
 *
 * For finalization, also sets finalizedAt and finalizationReason.
 */
export async function updateSessionState(
  db: NodePgDatabase,
  sessionId: string,
  state: SessionState,
  finalizationReason?: FinalizationReason,
): Promise<TenttiSession | null> {
  const isFinalized = state !== SESSION_STATES.ACTIVE;
  const now = new Date();

  const rows = await db
    .update(tenttiSessions)
    .set({
      state,
      ...(isFinalized && { finalizedAt: now }),
      ...(finalizationReason && { finalizationReason }),
    })
    .where(eq(tenttiSessions.id, sessionId))
    .returning();

  return rows.length > 0 ? toDomainSession(rows[0]) : null;
}

/**
 * Update the last activity timestamp on a session.
 */
export async function updateSessionActivity(
  db: NodePgDatabase,
  sessionId: string,
): Promise<TenttiSession | null> {
  const rows = await db
    .update(tenttiSessions)
    .set({ lastActivityAt: new Date() })
    .where(eq(tenttiSessions.id, sessionId))
    .returning();

  return rows.length > 0 ? toDomainSession(rows[0]) : null;
}

/**
 * Retrieve all sessions in a specific state.
 */
export async function getSessionsByState(
  db: NodePgDatabase,
  state: SessionState,
): Promise<TenttiSession[]> {
  const rows = await db
    .select()
    .from(tenttiSessions)
    .where(eq(tenttiSessions.state, state));

  return rows.map(toDomainSession);
}

/**
 * Retrieve all finalized sessions (any finalization reason).
 */
export async function getFinalizedSessions(db: NodePgDatabase): Promise<TenttiSession[]> {
  const rows = await db
    .select()
    .from(tenttiSessions)
    .where(
      or(
        eq(tenttiSessions.state, SESSION_STATES.FINALIZED_BY_CANDIDATE),
        eq(tenttiSessions.state, SESSION_STATES.TIMED_OUT_RESPONSE),
        eq(tenttiSessions.state, SESSION_STATES.TIMED_OUT_HARD_LIMIT),
      ),
    );

  return rows.map(toDomainSession);
}
