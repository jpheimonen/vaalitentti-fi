/**
 * Tests for the tentti service layer.
 *
 * Uses the real test database to verify business logic with actual
 * DAL operations.
 *
 * Covers:
 * - startTentti: session creation, duplicate prevention, initial message
 * - resumeTentti: active sessions, finalized sessions, no session
 * - sendMessage: persistence, activity update, placeholder response, errors
 * - endTentti: finalization, already finalized, no session
 * - getSessionStatus: active, finalized, no session
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
  insertTestSession,
  insertTestMessage,
} from '../../db/__tests__/test-helpers.js';
import {
  startTentti,
  resumeTentti,
  sendMessage,
  endTentti,
  getSessionStatus,
  SessionAlreadyExistsError,
  NoSessionError,
  SessionFinalizedError,
} from '../service.js';

let db: NodePgDatabase;

beforeAll(async () => {
  const conn = await getTestDb();
  db = conn.db;
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await cleanTestData(db);
});

// ─── startTentti ────────────────────────────────────────────────────────────────

describe('startTentti', () => {
  it('creates a new session in the active state', async () => {
    await insertTestCandidate(db, { slug: 'new-candidate' });

    const result = await startTentti(db, 'new-candidate', 'fi');

    expect(result.session.candidateSlug).toBe('new-candidate');
    expect(result.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(result.session.language).toBe('fi');
    expect(result.session.finalizedAt).toBeNull();
    expect(result.session.finalizationReason).toBeNull();
  });

  it('includes the chosen language in the created session', async () => {
    await insertTestCandidate(db, { slug: 'en-candidate' });
    const result = await startTentti(db, 'en-candidate', 'en');
    expect(result.session.language).toBe('en');
  });

  it('persists an initial AI message', async () => {
    await insertTestCandidate(db, { slug: 'msg-candidate' });

    const result = await startTentti(db, 'msg-candidate', 'fi');

    expect(result.initialMessage).toBeDefined();
    expect(result.initialMessage.role).toBe('ai');
    expect(result.initialMessage.sessionId).toBe(result.session.id);
    expect(result.initialMessage.content).toBeTruthy();
  });

  it('throws SessionAlreadyExistsError if candidate has an active session', async () => {
    await insertTestCandidate(db, { slug: 'existing-candidate' });
    await insertTestSession(db, 'existing-candidate', { state: SESSION_STATES.ACTIVE });

    await expect(startTentti(db, 'existing-candidate', 'fi')).rejects.toThrow(
      SessionAlreadyExistsError,
    );
  });

  it('throws SessionAlreadyExistsError if candidate has a finalized session', async () => {
    await insertTestCandidate(db, { slug: 'finalized-candidate' });
    await insertTestSession(db, 'finalized-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    await expect(startTentti(db, 'finalized-candidate', 'fi')).rejects.toThrow(
      SessionAlreadyExistsError,
    );
  });
});

// ─── resumeTentti ───────────────────────────────────────────────────────────────

describe('resumeTentti', () => {
  it('returns null when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'no-session' });
    const result = await resumeTentti(db, 'no-session');
    expect(result).toBeNull();
  });

  it('returns session and messages for an active session', async () => {
    await insertTestCandidate(db, { slug: 'active-candidate' });
    const session = await insertTestSession(db, 'active-candidate');
    await insertTestMessage(db, session.id, 'ai', 'Hello, candidate!');
    await insertTestMessage(db, session.id, 'candidate', 'Hello, AI!');

    const result = await resumeTentti(db, 'active-candidate');

    expect(result).not.toBeNull();
    expect(result!.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(result!.messages).toHaveLength(2);
  });

  it('returns messages in chronological order', async () => {
    await insertTestCandidate(db, { slug: 'chrono-candidate' });
    const session = await insertTestSession(db, 'chrono-candidate');

    const t1 = new Date('2024-01-01T10:00:00Z');
    const t2 = new Date('2024-01-01T10:01:00Z');
    const t3 = new Date('2024-01-01T10:02:00Z');

    await insertTestMessage(db, session.id, 'ai', 'First', t1);
    await insertTestMessage(db, session.id, 'candidate', 'Second', t2);
    await insertTestMessage(db, session.id, 'ai', 'Third', t3);

    const result = await resumeTentti(db, 'chrono-candidate');

    expect(result!.messages[0].content).toBe('First');
    expect(result!.messages[1].content).toBe('Second');
    expect(result!.messages[2].content).toBe('Third');
  });

  it('returns session and messages for a finalized session (read-only)', async () => {
    await insertTestCandidate(db, { slug: 'done-candidate' });
    const session = await insertTestSession(db, 'done-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestMessage(db, session.id, 'ai', 'Hello!');

    const result = await resumeTentti(db, 'done-candidate');

    expect(result).not.toBeNull();
    expect(result!.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(result!.messages).toHaveLength(1);
  });

  it('returns full message history for a previously disconnected candidate', async () => {
    await insertTestCandidate(db, { slug: 'disconnected-candidate' });
    const session = await insertTestSession(db, 'disconnected-candidate');

    // Simulate messages before "disconnect"
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');
    await insertTestMessage(db, session.id, 'candidate', 'Thanks!');
    await insertTestMessage(db, session.id, 'ai', 'What do you think about...?');

    // Candidate "disconnects" — session stays active
    // Later, candidate "resumes"
    const result = await resumeTentti(db, 'disconnected-candidate');

    expect(result).not.toBeNull();
    expect(result!.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(result!.messages).toHaveLength(3);
  });
});

// ─── sendMessage ────────────────────────────────────────────────────────────────

describe('sendMessage', () => {
  it('persists the candidate message and returns a placeholder AI response', async () => {
    await insertTestCandidate(db, { slug: 'sender-candidate' });
    await insertTestSession(db, 'sender-candidate');

    const result = await sendMessage(db, 'sender-candidate', 'My answer to your question.');

    expect(result.candidateMessage.role).toBe('candidate');
    expect(result.candidateMessage.content).toBe('My answer to your question.');
    expect(result.aiMessage.role).toBe('ai');
    expect(result.aiMessage.content).toBeTruthy();
  });

  it('updates the session last activity timestamp', async () => {
    await insertTestCandidate(db, { slug: 'activity-candidate' });
    await insertTestSession(db, 'activity-candidate', {
      lastActivityAt: new Date('2024-01-01T00:00:00Z'),
    });

    const beforeSend = new Date();
    await sendMessage(db, 'activity-candidate', 'Test message');

    // Check via resumeTentti
    const result = await resumeTentti(db, 'activity-candidate');
    const lastActivity = new Date(result!.session.lastActivityAt);
    expect(lastActivity.getTime()).toBeGreaterThanOrEqual(beforeSend.getTime());
  });

  it('throws NoSessionError when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'nosession-candidate' });
    await expect(sendMessage(db, 'nosession-candidate', 'Hello')).rejects.toThrow(
      NoSessionError,
    );
  });

  it('throws SessionFinalizedError when session is finalized by candidate', async () => {
    await insertTestCandidate(db, { slug: 'final-candidate' });
    await insertTestSession(db, 'final-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    await expect(sendMessage(db, 'final-candidate', 'Hello')).rejects.toThrow(
      SessionFinalizedError,
    );
  });

  it('throws SessionFinalizedError when session is timed out', async () => {
    await insertTestCandidate(db, { slug: 'timeout-candidate' });
    await insertTestSession(db, 'timeout-candidate', {
      state: SESSION_STATES.TIMED_OUT_RESPONSE,
      finalizedAt: new Date(),
      finalizationReason: 'timeout-response',
    });

    await expect(sendMessage(db, 'timeout-candidate', 'Hello')).rejects.toThrow(
      SessionFinalizedError,
    );
  });
});

// ─── endTentti ──────────────────────────────────────────────────────────────────

describe('endTentti', () => {
  it('transitions session to finalized-by-candidate with correct reason', async () => {
    await insertTestCandidate(db, { slug: 'ender-candidate' });
    await insertTestSession(db, 'ender-candidate');

    const session = await endTentti(db, 'ender-candidate');

    expect(session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(session.finalizationReason).toBe('candidate');
    expect(session.finalizedAt).toBeTruthy();
  });

  it('sets the finalization timestamp', async () => {
    await insertTestCandidate(db, { slug: 'timestamp-candidate' });
    await insertTestSession(db, 'timestamp-candidate');

    const beforeEnd = new Date();
    const session = await endTentti(db, 'timestamp-candidate');

    expect(session.finalizedAt).not.toBeNull();
    const finalizedAt = new Date(session.finalizedAt!);
    expect(finalizedAt.getTime()).toBeGreaterThanOrEqual(beforeEnd.getTime());
  });

  it('throws NoSessionError when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'noend-candidate' });
    await expect(endTentti(db, 'noend-candidate')).rejects.toThrow(NoSessionError);
  });

  it('throws SessionFinalizedError when session is already finalized', async () => {
    await insertTestCandidate(db, { slug: 'already-done' });
    await insertTestSession(db, 'already-done', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    await expect(endTentti(db, 'already-done')).rejects.toThrow(SessionFinalizedError);
  });
});

// ─── getSessionStatus ───────────────────────────────────────────────────────────

describe('getSessionStatus', () => {
  it('returns null when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'status-none' });
    const status = await getSessionStatus(db, 'status-none');
    expect(status).toBeNull();
  });

  it('returns correct status for an active session', async () => {
    await insertTestCandidate(db, { slug: 'status-active' });
    const session = await insertTestSession(db, 'status-active', { language: 'fi' });
    await insertTestMessage(db, session.id, 'ai', 'Hello');
    await insertTestMessage(db, session.id, 'candidate', 'Hi');

    const status = await getSessionStatus(db, 'status-active');

    expect(status).not.toBeNull();
    expect(status!.state).toBe(SESSION_STATES.ACTIVE);
    expect(status!.language).toBe('fi');
    expect(status!.messageCount).toBe(2);
    expect(status!.createdAt).toBeTruthy();
    expect(status!.lastActivityAt).toBeTruthy();
    expect(status!.finalizedAt).toBeNull();
    expect(status!.finalizationReason).toBeNull();
  });

  it('returns finalization details for a finalized session', async () => {
    await insertTestCandidate(db, { slug: 'status-final' });
    await insertTestSession(db, 'status-final', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date('2024-06-15T12:00:00Z'),
      finalizationReason: 'candidate',
    });

    const status = await getSessionStatus(db, 'status-final');

    expect(status).not.toBeNull();
    expect(status!.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(status!.finalizedAt).toBeTruthy();
    expect(status!.finalizationReason).toBe('candidate');
  });
});
