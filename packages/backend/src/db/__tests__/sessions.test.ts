/**
 * Tests for the tentti session data access layer.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
} from './test-helpers.js';
import {
  createSession,
  getSessionByCandidateSlug,
  getSessionById,
  updateSessionState,
  updateSessionActivity,
  getSessionsByState,
  getFinalizedSessions,
  DuplicateSessionError,
} from '../dal/sessions.js';
import { SESSION_STATES } from '@vaalitentti/shared';

let db: NodePgDatabase;

beforeAll(async () => {
  const conn = await getTestDb();
  db = conn.db;
});

beforeEach(async () => {
  await cleanTestData(db);
});

afterAll(async () => {
  await closeTestDb();
});

describe('createSession', () => {
  it('creates a session with initial active state', async () => {
    await insertTestCandidate(db, { slug: 'session-candidate' });

    const session = await createSession(db, 'session-candidate');

    expect(session.id).toBeDefined();
    expect(session.candidateSlug).toBe('session-candidate');
    expect(session.state).toBe('active');
    expect(session.language).toBe('en');
    expect(session.createdAt).toBeDefined();
    expect(session.lastActivityAt).toBeDefined();
    expect(session.finalizedAt).toBeNull();
    expect(session.finalizationReason).toBeNull();
  });

  it('creates a session with the specified language', async () => {
    await insertTestCandidate(db, { slug: 'fi-candidate' });

    const session = await createSession(db, 'fi-candidate', 'fi');

    expect(session.language).toBe('fi');
  });

  it('returns a domain-typed TenttiSession with ISO timestamps', async () => {
    await insertTestCandidate(db, { slug: 'type-check' });

    const session = await createSession(db, 'type-check');

    // Timestamps should be ISO 8601 strings
    expect(typeof session.createdAt).toBe('string');
    expect(typeof session.lastActivityAt).toBe('string');
    expect(new Date(session.createdAt).toISOString()).toBe(session.createdAt);
  });

  it('throws DuplicateSessionError for second session', async () => {
    await insertTestCandidate(db, { slug: 'one-session' });
    await createSession(db, 'one-session');

    await expect(createSession(db, 'one-session')).rejects.toThrow(DuplicateSessionError);
    await expect(createSession(db, 'one-session')).rejects.toThrow(
      'A tentti session already exists for candidate "one-session"',
    );
  });
});

describe('getSessionByCandidateSlug', () => {
  it('retrieves a session by candidate slug', async () => {
    await insertTestCandidate(db, { slug: 'get-by-slug' });
    const created = await createSession(db, 'get-by-slug');

    const retrieved = await getSessionByCandidateSlug(db, 'get-by-slug');

    expect(retrieved).not.toBeNull();
    expect(retrieved!.id).toBe(created.id);
    expect(retrieved!.candidateSlug).toBe('get-by-slug');
  });

  it('returns null when no session exists', async () => {
    const result = await getSessionByCandidateSlug(db, 'no-session');
    expect(result).toBeNull();
  });
});

describe('getSessionById', () => {
  it('retrieves a session by ID', async () => {
    await insertTestCandidate(db, { slug: 'by-id' });
    const created = await createSession(db, 'by-id');

    const retrieved = await getSessionById(db, created.id);

    expect(retrieved).not.toBeNull();
    expect(retrieved!.candidateSlug).toBe('by-id');
  });

  it('returns null for nonexistent ID', async () => {
    const result = await getSessionById(db, '00000000-0000-0000-0000-000000000000');
    expect(result).toBeNull();
  });
});

describe('updateSessionState', () => {
  it('updates state from active to finalized-by-candidate', async () => {
    await insertTestCandidate(db, { slug: 'finalize' });
    const session = await createSession(db, 'finalize');

    const updated = await updateSessionState(
      db,
      session.id,
      SESSION_STATES.FINALIZED_BY_CANDIDATE,
      'candidate',
    );

    expect(updated).not.toBeNull();
    expect(updated!.state).toBe('finalized-by-candidate');
    expect(updated!.finalizedAt).not.toBeNull();
    expect(updated!.finalizationReason).toBe('candidate');
  });

  it('updates state to timed-out-response', async () => {
    await insertTestCandidate(db, { slug: 'timeout-resp' });
    const session = await createSession(db, 'timeout-resp');

    const updated = await updateSessionState(
      db,
      session.id,
      SESSION_STATES.TIMED_OUT_RESPONSE,
      'timeout-response',
    );

    expect(updated!.state).toBe('timed-out-response');
    expect(updated!.finalizedAt).not.toBeNull();
    expect(updated!.finalizationReason).toBe('timeout-response');
  });

  it('updates state to timed-out-hard-limit', async () => {
    await insertTestCandidate(db, { slug: 'timeout-hard' });
    const session = await createSession(db, 'timeout-hard');

    const updated = await updateSessionState(
      db,
      session.id,
      SESSION_STATES.TIMED_OUT_HARD_LIMIT,
      'timeout-hard-limit',
    );

    expect(updated!.state).toBe('timed-out-hard-limit');
    expect(updated!.finalizedAt).not.toBeNull();
    expect(updated!.finalizationReason).toBe('timeout-hard-limit');
  });

  it('reflects updated state on subsequent retrieval', async () => {
    await insertTestCandidate(db, { slug: 'verify-state' });
    const session = await createSession(db, 'verify-state');

    await updateSessionState(
      db,
      session.id,
      SESSION_STATES.FINALIZED_BY_CANDIDATE,
      'candidate',
    );

    const retrieved = await getSessionById(db, session.id);
    expect(retrieved!.state).toBe('finalized-by-candidate');
    expect(retrieved!.finalizationReason).toBe('candidate');
  });

  it('returns null for nonexistent session', async () => {
    const result = await updateSessionState(
      db,
      '00000000-0000-0000-0000-000000000000',
      SESSION_STATES.FINALIZED_BY_CANDIDATE,
      'candidate',
    );
    expect(result).toBeNull();
  });
});

describe('updateSessionActivity', () => {
  it('updates the last activity timestamp', async () => {
    await insertTestCandidate(db, { slug: 'activity' });
    const session = await createSession(db, 'activity');
    const originalActivity = session.lastActivityAt;

    // Small delay to ensure timestamp difference
    await new Promise((r) => setTimeout(r, 50));

    const updated = await updateSessionActivity(db, session.id);

    expect(updated).not.toBeNull();
    expect(updated!.lastActivityAt).not.toBe(originalActivity);
    expect(new Date(updated!.lastActivityAt).getTime()).toBeGreaterThan(
      new Date(originalActivity).getTime(),
    );
  });

  it('reflects updated timestamp on retrieval', async () => {
    await insertTestCandidate(db, { slug: 'activity-check' });
    const session = await createSession(db, 'activity-check');

    await new Promise((r) => setTimeout(r, 50));
    await updateSessionActivity(db, session.id);

    const retrieved = await getSessionById(db, session.id);
    expect(new Date(retrieved!.lastActivityAt).getTime()).toBeGreaterThan(
      new Date(session.lastActivityAt).getTime(),
    );
  });
});

describe('getSessionsByState', () => {
  it('returns only sessions matching the requested state', async () => {
    await insertTestCandidate(db, { slug: 'active-1' });
    await insertTestCandidate(db, { slug: 'active-2' });
    await insertTestCandidate(db, { slug: 'finalized-1' });

    await createSession(db, 'active-1');
    await createSession(db, 'active-2');
    const finalizedSession = await createSession(db, 'finalized-1');
    await updateSessionState(
      db,
      finalizedSession.id,
      SESSION_STATES.FINALIZED_BY_CANDIDATE,
      'candidate',
    );

    const activeSessions = await getSessionsByState(db, SESSION_STATES.ACTIVE);
    expect(activeSessions).toHaveLength(2);
    expect(activeSessions.every((s) => s.state === 'active')).toBe(true);

    const finalizedSessions = await getSessionsByState(db, SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(finalizedSessions).toHaveLength(1);
    expect(finalizedSessions[0].state).toBe('finalized-by-candidate');
  });

  it('returns empty array when no sessions match', async () => {
    const result = await getSessionsByState(db, SESSION_STATES.TIMED_OUT_RESPONSE);
    expect(result).toEqual([]);
  });
});

describe('getFinalizedSessions', () => {
  it('returns sessions finalized by any reason', async () => {
    await insertTestCandidate(db, { slug: 'fin-candidate' });
    await insertTestCandidate(db, { slug: 'fin-timeout' });
    await insertTestCandidate(db, { slug: 'fin-hard' });
    await insertTestCandidate(db, { slug: 'still-active' });

    // Create and finalize sessions with different reasons
    const s1 = await createSession(db, 'fin-candidate');
    await updateSessionState(db, s1.id, SESSION_STATES.FINALIZED_BY_CANDIDATE, 'candidate');

    const s2 = await createSession(db, 'fin-timeout');
    await updateSessionState(db, s2.id, SESSION_STATES.TIMED_OUT_RESPONSE, 'timeout-response');

    const s3 = await createSession(db, 'fin-hard');
    await updateSessionState(db, s3.id, SESSION_STATES.TIMED_OUT_HARD_LIMIT, 'timeout-hard-limit');

    // One still active
    await createSession(db, 'still-active');

    const finalized = await getFinalizedSessions(db);

    expect(finalized).toHaveLength(3);
    const states = finalized.map((s) => s.state);
    expect(states).toContain('finalized-by-candidate');
    expect(states).toContain('timed-out-response');
    expect(states).toContain('timed-out-hard-limit');
    // Active session should not be included
    expect(states).not.toContain('active');
  });

  it('returns empty array when no finalized sessions exist', async () => {
    const result = await getFinalizedSessions(db);
    expect(result).toEqual([]);
  });
});
