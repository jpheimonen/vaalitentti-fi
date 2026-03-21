/**
 * Tests for transcript export service.
 *
 * Integration tests using the real test database.
 *
 * Covers:
 * - exportAllTranscripts: returns only finalized sessions with correct data
 * - exportAllTranscripts: excludes active sessions
 * - exportTranscriptByCandidateSlug: single export for finalized session
 * - exportTranscriptByCandidateSlug: error for non-finalized session
 * - exportTranscriptByCandidateSlug: null for non-existent session
 * - Message ordering (chronological)
 * - Session metadata completeness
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
  exportAllTranscripts,
  exportTranscriptByCandidateSlug,
  SessionNotFinalizedError,
} from '../transcript-export.js';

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

// ─── exportAllTranscripts ────────────────────────────────────────────────────────

describe('exportAllTranscripts', () => {
  it('returns an empty array when no sessions exist', async () => {
    const result = await exportAllTranscripts(db);

    expect(result.transcripts).toEqual([]);
    expect(result.exportedAt).toBeDefined();
  });

  it('returns only finalized sessions', async () => {
    await insertTestCandidate(db, { slug: 'active-candidate' });
    await insertTestCandidate(db, { slug: 'finalized-candidate' });

    // Active session — should NOT be included
    await insertTestSession(db, 'active-candidate', { state: SESSION_STATES.ACTIVE });

    // Finalized session — should be included
    const finalizedSession = await insertTestSession(db, 'finalized-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestMessage(db, finalizedSession.id, 'ai', 'Hello!');
    await insertTestMessage(db, finalizedSession.id, 'candidate', 'Hi there!');

    const result = await exportAllTranscripts(db);

    expect(result.transcripts).toHaveLength(1);
    expect(result.transcripts[0].candidateSlug).toBe('finalized-candidate');
  });

  it('includes all finalized states (candidate, response timeout, hard limit)', async () => {
    await insertTestCandidate(db, { slug: 'candidate-ended' });
    await insertTestCandidate(db, { slug: 'response-timeout' });
    await insertTestCandidate(db, { slug: 'hard-limit' });

    await insertTestSession(db, 'candidate-ended', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestSession(db, 'response-timeout', {
      state: SESSION_STATES.TIMED_OUT_RESPONSE,
      finalizedAt: new Date(),
      finalizationReason: 'timeout-response',
    });
    await insertTestSession(db, 'hard-limit', {
      state: SESSION_STATES.TIMED_OUT_HARD_LIMIT,
      finalizedAt: new Date(),
      finalizationReason: 'timeout-hard-limit',
    });

    const result = await exportAllTranscripts(db);

    expect(result.transcripts).toHaveLength(3);
    const slugs = result.transcripts.map((t) => t.candidateSlug).sort();
    expect(slugs).toEqual(['candidate-ended', 'hard-limit', 'response-timeout']);
  });

  it('includes messages in chronological order', async () => {
    await insertTestCandidate(db, { slug: 'ordered-candidate' });
    const session = await insertTestSession(db, 'ordered-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    const t1 = new Date('2024-01-01T10:00:00Z');
    const t2 = new Date('2024-01-01T10:01:00Z');
    const t3 = new Date('2024-01-01T10:02:00Z');

    await insertTestMessage(db, session.id, 'ai', 'Welcome!', t1);
    await insertTestMessage(db, session.id, 'candidate', 'Thanks', t2);
    await insertTestMessage(db, session.id, 'ai', 'Next question...', t3);

    const result = await exportAllTranscripts(db);

    expect(result.transcripts[0].messages).toHaveLength(3);
    expect(result.transcripts[0].messages[0].role).toBe('ai');
    expect(result.transcripts[0].messages[0].content).toBe('Welcome!');
    expect(result.transcripts[0].messages[1].role).toBe('candidate');
    expect(result.transcripts[0].messages[1].content).toBe('Thanks');
    expect(result.transcripts[0].messages[2].role).toBe('ai');
    expect(result.transcripts[0].messages[2].content).toBe('Next question...');
  });

  it('includes each message with role, content, and timestamp', async () => {
    await insertTestCandidate(db, { slug: 'msg-candidate' });
    const session = await insertTestSession(db, 'msg-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    await insertTestMessage(db, session.id, 'ai', 'Hello there!');

    const result = await exportAllTranscripts(db);
    const msg = result.transcripts[0].messages[0];

    expect(msg.role).toBe('ai');
    expect(msg.content).toBe('Hello there!');
    expect(msg.timestamp).toBeDefined();
    // Timestamp should be an ISO 8601 string
    expect(new Date(msg.timestamp).toISOString()).toBe(msg.timestamp);
  });

  it('includes session metadata: state, finalizationReason, createdAt, finalizedAt, language', async () => {
    await insertTestCandidate(db, { slug: 'meta-candidate' });
    await insertTestSession(db, 'meta-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date('2024-06-15T12:00:00Z'),
      finalizationReason: 'candidate',
      language: 'fi',
    });

    const result = await exportAllTranscripts(db);
    const metadata = result.transcripts[0].metadata;

    expect(metadata.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(metadata.finalizationReason).toBe('candidate');
    expect(metadata.createdAt).toBeDefined();
    expect(metadata.finalizedAt).toBeDefined();
    expect(metadata.language).toBe('fi');
  });

  it('includes candidateSlug and sessionId for each transcript', async () => {
    await insertTestCandidate(db, { slug: 'slug-candidate' });
    const session = await insertTestSession(db, 'slug-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    const result = await exportAllTranscripts(db);

    expect(result.transcripts[0].candidateSlug).toBe('slug-candidate');
    expect(result.transcripts[0].sessionId).toBe(session.id);
  });

  it('includes an exportedAt timestamp', async () => {
    const before = new Date().toISOString();
    const result = await exportAllTranscripts(db);
    const after = new Date().toISOString();

    expect(result.exportedAt >= before).toBe(true);
    expect(result.exportedAt <= after).toBe(true);
  });
});

// ─── exportTranscriptByCandidateSlug ─────────────────────────────────────────────

describe('exportTranscriptByCandidateSlug', () => {
  it('returns the transcript for a finalized session', async () => {
    await insertTestCandidate(db, { slug: 'single-candidate' });
    const session = await insertTestSession(db, 'single-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestMessage(db, session.id, 'ai', 'First message');

    const result = await exportTranscriptByCandidateSlug(db, 'single-candidate');

    expect(result).not.toBeNull();
    expect(result!.candidateSlug).toBe('single-candidate');
    expect(result!.messages).toHaveLength(1);
    expect(result!.messages[0].content).toBe('First message');
  });

  it('returns null when no session exists for the candidate', async () => {
    const result = await exportTranscriptByCandidateSlug(db, 'nonexistent-candidate');

    expect(result).toBeNull();
  });

  it('throws SessionNotFinalizedError for an active session', async () => {
    await insertTestCandidate(db, { slug: 'active-candidate' });
    await insertTestSession(db, 'active-candidate', { state: SESSION_STATES.ACTIVE });

    await expect(
      exportTranscriptByCandidateSlug(db, 'active-candidate'),
    ).rejects.toThrow(SessionNotFinalizedError);
  });

  it('returns transcript for timed-out sessions', async () => {
    await insertTestCandidate(db, { slug: 'timeout-candidate' });
    await insertTestSession(db, 'timeout-candidate', {
      state: SESSION_STATES.TIMED_OUT_RESPONSE,
      finalizedAt: new Date(),
      finalizationReason: 'timeout-response',
    });

    const result = await exportTranscriptByCandidateSlug(db, 'timeout-candidate');

    expect(result).not.toBeNull();
    expect(result!.metadata.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
    expect(result!.metadata.finalizationReason).toBe('timeout-response');
  });
});
