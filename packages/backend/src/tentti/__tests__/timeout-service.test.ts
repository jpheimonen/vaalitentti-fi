/**
 * Tests for timeout detection and enforcement.
 *
 * Unit tests for detectTimedOutSessions (pure logic, no DB).
 * Integration tests for enforceTimeout and runTimeoutCheck (real test DB).
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenttiSession, SessionState, SupportedLanguage } from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
  insertTestSession,
} from '../../db/__tests__/test-helpers.js';
import {
  detectTimedOutSessions,
  enforceTimeout,
  runTimeoutCheck,
  type TimedOutSession,
  type PostFinalizationHook,
} from '../timeout-service.js';
import type { TimeoutConfig } from '../timeout-config.js';
import { getSessionById, updateSessionState, updateSessionActivity } from '../../db/dal/sessions.js';
import type { tenttiSessions } from '../../db/schema.js';

// ─── Helper: convert a raw DB row to a TenttiSession for test setup ─────────────

function rowToSession(row: typeof tenttiSessions.$inferSelect): TenttiSession {
  return {
    id: row.id,
    candidateSlug: row.candidateSlug,
    state: row.state as SessionState,
    language: row.language as SupportedLanguage,
    createdAt: row.createdAt.toISOString(),
    lastActivityAt: row.lastActivityAt.toISOString(),
    finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
    finalizationReason: null,
  };
}

// ─── Helper: create a mock TenttiSession ────────────────────────────────────────

function makeSession(overrides: Partial<TenttiSession> = {}): TenttiSession {
  const now = new Date();
  return {
    id: 'test-session-id',
    candidateSlug: 'test-candidate',
    state: SESSION_STATES.ACTIVE,
    language: 'en',
    createdAt: now.toISOString(),
    lastActivityAt: now.toISOString(),
    finalizedAt: null,
    finalizationReason: null,
    ...overrides,
  };
}

// ─── Helper: short timeout config for tests ─────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;

function makeConfig(overrides: Partial<TimeoutConfig> = {}): TimeoutConfig {
  return {
    responseTimeoutMs: 7 * DAY_MS,   // 7 days
    hardLimitMs: 30 * DAY_MS,         // 30 days
    checkIntervalMs: 5 * 60 * 1000,   // 5 minutes
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Unit tests: detectTimedOutSessions (pure logic, no DB)
// ═══════════════════════════════════════════════════════════════════════════════

describe('detectTimedOutSessions', () => {
  const config = makeConfig();
  const now = new Date('2025-06-15T12:00:00Z');

  it('detects sessions exceeding the response timeout', () => {
    const session = makeSession({
      id: 'response-timeout',
      createdAt: new Date('2025-06-10T12:00:00Z').toISOString(), // 5 days ago
      lastActivityAt: new Date('2025-06-07T11:00:00Z').toISOString(), // 8+ days ago
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe('response');
    expect(result[0].targetState).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
  });

  it('detects sessions exceeding the hard limit', () => {
    const session = makeSession({
      id: 'hard-limit',
      createdAt: new Date('2025-05-15T11:00:00Z').toISOString(), // 31 days ago
      lastActivityAt: new Date('2025-06-14T12:00:00Z').toISOString(), // 1 day ago (recent)
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe('hard-limit');
    expect(result[0].targetState).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
  });

  it('hard limit takes precedence when both timeouts apply', () => {
    const session = makeSession({
      id: 'both-timeouts',
      createdAt: new Date('2025-05-14T12:00:00Z').toISOString(), // 32 days ago
      lastActivityAt: new Date('2025-06-01T12:00:00Z').toISOString(), // 14 days ago
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe('hard-limit');
    expect(result[0].targetState).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
  });

  it('does not flag active sessions within timeout windows', () => {
    const session = makeSession({
      id: 'within-window',
      createdAt: new Date('2025-06-14T12:00:00Z').toISOString(), // 1 day ago
      lastActivityAt: new Date('2025-06-15T11:00:00Z').toISOString(), // 1 hour ago
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(0);
  });

  it('does not flag sessions at exactly the timeout boundary', () => {
    // Exactly 7 days ago = not exceeded (we check > not >=)
    const session = makeSession({
      id: 'exact-boundary',
      createdAt: new Date('2025-06-10T12:00:00Z').toISOString(), // 5 days ago
      lastActivityAt: new Date('2025-06-08T12:00:00Z').toISOString(), // exactly 7 days
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(0);
  });

  it('detects sessions just past the response timeout boundary', () => {
    const session = makeSession({
      id: 'just-past',
      createdAt: new Date('2025-06-10T12:00:00Z').toISOString(), // 5 days ago
      lastActivityAt: new Date('2025-06-08T11:59:59Z').toISOString(), // 7 days + 1s ago
    });

    const result = detectTimedOutSessions([session], config, now);

    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe('response');
  });

  it('handles multiple sessions with mixed timeout conditions', () => {
    const sessions = [
      makeSession({
        id: 'active-ok',
        candidateSlug: 'active-ok',
        createdAt: new Date('2025-06-14T12:00:00Z').toISOString(),
        lastActivityAt: new Date('2025-06-15T11:00:00Z').toISOString(),
      }),
      makeSession({
        id: 'response-timeout',
        candidateSlug: 'response-timeout',
        createdAt: new Date('2025-06-10T12:00:00Z').toISOString(),
        lastActivityAt: new Date('2025-06-07T11:00:00Z').toISOString(),
      }),
      makeSession({
        id: 'hard-limit',
        candidateSlug: 'hard-limit',
        createdAt: new Date('2025-05-14T12:00:00Z').toISOString(),
        lastActivityAt: new Date('2025-06-14T12:00:00Z').toISOString(),
      }),
    ];

    const result = detectTimedOutSessions(sessions, config, now);

    expect(result).toHaveLength(2);
    expect(result.find((r) => r.session.id === 'response-timeout')?.reason).toBe('response');
    expect(result.find((r) => r.session.id === 'hard-limit')?.reason).toBe('hard-limit');
  });

  it('returns empty array when no sessions are provided', () => {
    const result = detectTimedOutSessions([], config, now);
    expect(result).toEqual([]);
  });

  it('works with custom timeout durations (short for testing)', () => {
    const shortConfig = makeConfig({
      responseTimeoutMs: 1000, // 1 second
      hardLimitMs: 5000,       // 5 seconds
    });
    const testNow = new Date('2025-06-15T12:00:05Z');

    const session = makeSession({
      id: 'short-timeout',
      createdAt: new Date('2025-06-15T12:00:02Z').toISOString(), // 3 seconds ago
      lastActivityAt: new Date('2025-06-15T12:00:02Z').toISOString(), // 3 seconds ago
    });

    const result = detectTimedOutSessions([session], shortConfig, testNow);

    expect(result).toHaveLength(1);
    expect(result[0].reason).toBe('response');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Integration tests: enforceTimeout (real DB)
// ═══════════════════════════════════════════════════════════════════════════════

describe('enforceTimeout (DB integration)', () => {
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

  const config = makeConfig();

  it('finalizes a session with response timeout', async () => {
    await insertTestCandidate(db, { slug: 'timeout-candidate' });
    const row = await insertTestSession(db, 'timeout-candidate', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS), // 8 days ago
    });

    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    const result = await enforceTimeout(db, timedOut, config);

    expect(result.success).toBe(true);
    expect(result.reason).toBe('response');

    // Verify in database
    const updated = await getSessionById(db, row.id);
    expect(updated!.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
    expect(updated!.finalizationReason).toBe('timeout-response');
    expect(updated!.finalizedAt).not.toBeNull();
  });

  it('finalizes a session with hard limit timeout', async () => {
    await insertTestCandidate(db, { slug: 'hard-limit-candidate' });
    const row = await insertTestSession(db, 'hard-limit-candidate', {
      createdAt: new Date(Date.now() - 31 * DAY_MS), // 31 days ago
      lastActivityAt: new Date(Date.now() - 1 * DAY_MS), // 1 day ago (recent)
    });

    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'hard-limit',
      targetState: SESSION_STATES.TIMED_OUT_HARD_LIMIT,
    };

    const result = await enforceTimeout(db, timedOut, config);

    expect(result.success).toBe(true);
    expect(result.reason).toBe('hard-limit');

    const updated = await getSessionById(db, row.id);
    expect(updated!.state).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
    expect(updated!.finalizationReason).toBe('timeout-hard-limit');
    expect(updated!.finalizedAt).not.toBeNull();
  });

  it('skips a session whose state changed since detection (already finalized)', async () => {
    await insertTestCandidate(db, { slug: 'already-finalized' });
    const row = await insertTestSession(db, 'already-finalized', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    // Finalize the session between detection and enforcement (simulate candidate action)
    await updateSessionState(db, row.id, SESSION_STATES.FINALIZED_BY_CANDIDATE, 'candidate');

    // Build the TimedOutSession using the row state at detection time (active)
    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    const result = await enforceTimeout(db, timedOut, config);

    expect(result.success).toBe(false);
    expect(result.skippedReason).toBe('state-changed');

    // Session should retain its candidate-finalized state
    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
  });

  it('skips a session whose last activity was updated since detection (race condition)', async () => {
    await insertTestCandidate(db, { slug: 'race-condition' });
    const row = await insertTestSession(db, 'race-condition', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS), // 8 days ago at detection
    });

    // Capture the session snapshot at detection time (with old lastActivityAt)
    const detectedSession = rowToSession(row);

    // Simulate candidate sending a message between detection and enforcement
    await updateSessionActivity(db, row.id); // Updates lastActivityAt to now

    const timedOut: TimedOutSession = {
      session: detectedSession,
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    const result = await enforceTimeout(db, timedOut, config);

    expect(result.success).toBe(false);
    expect(result.skippedReason).toBe('activity-updated');

    // Session should still be active
    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.ACTIVE);
  });

  it('calls the post-finalization hook on successful finalization', async () => {
    await insertTestCandidate(db, { slug: 'hook-candidate' });
    const row = await insertTestSession(db, 'hook-candidate', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    const hookCalls: TenttiSession[] = [];
    const hook: PostFinalizationHook = async (session) => {
      hookCalls.push(session);
    };

    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    await enforceTimeout(db, timedOut, config, hook);

    expect(hookCalls).toHaveLength(1);
    expect(hookCalls[0].id).toBe(row.id);
    expect(hookCalls[0].state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
  });

  it('does not fail if post-finalization hook throws', async () => {
    await insertTestCandidate(db, { slug: 'hook-error-candidate' });
    const row = await insertTestSession(db, 'hook-error-candidate', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    const failingHook: PostFinalizationHook = async () => {
      throw new Error('Hook failed!');
    };

    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    // Should not throw
    const result = await enforceTimeout(db, timedOut, config, failingHook);

    // Finalization still succeeded even though hook failed
    expect(result.success).toBe(true);

    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
  });

  it('logs finalization action with candidate identifier and timestamps', async () => {
    const consoleSpy = vi.spyOn(console, 'log');

    await insertTestCandidate(db, { slug: 'log-candidate' });
    const row = await insertTestSession(db, 'log-candidate', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    const timedOut: TimedOutSession = {
      session: rowToSession(row),
      reason: 'response',
      targetState: SESSION_STATES.TIMED_OUT_RESPONSE,
    };

    await enforceTimeout(db, timedOut, config);

    // Check that the finalization was logged with required details
    const logCalls = consoleSpy.mock.calls.map((c) => c[0]);
    const finalizationLog = logCalls.find(
      (log) => typeof log === 'string' && log.includes('[timeout] Finalized session'),
    );

    expect(finalizationLog).toBeDefined();
    expect(finalizationLog).toContain('log-candidate');
    expect(finalizationLog).toContain('response');
    expect(finalizationLog).toContain('created:');
    expect(finalizationLog).toContain('lastActivity:');
    expect(finalizationLog).toContain('finalizedAt:');

    consoleSpy.mockRestore();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Integration tests: runTimeoutCheck (full flow with real DB)
// ═══════════════════════════════════════════════════════════════════════════════

describe('runTimeoutCheck (full flow)', () => {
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

  const config = makeConfig();

  it('detects and finalizes response-timed-out sessions', async () => {
    await insertTestCandidate(db, { slug: 'timeout-full-1' });
    const row = await insertTestSession(db, 'timeout-full-1', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    const results = await runTimeoutCheck(db, config);

    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].reason).toBe('response');

    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
  });

  it('detects and finalizes hard-limit-timed-out sessions', async () => {
    await insertTestCandidate(db, { slug: 'hard-full-1' });
    const row = await insertTestSession(db, 'hard-full-1', {
      createdAt: new Date(Date.now() - 31 * DAY_MS),
      lastActivityAt: new Date(Date.now() - 1 * DAY_MS),
    });

    const results = await runTimeoutCheck(db, config);

    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].reason).toBe('hard-limit');

    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
  });

  it('does not affect active sessions within timeout windows', async () => {
    await insertTestCandidate(db, { slug: 'active-ok-1' });
    const row = await insertTestSession(db, 'active-ok-1', {
      lastActivityAt: new Date(Date.now() - 1 * DAY_MS), // 1 day ago
    });

    const results = await runTimeoutCheck(db, config);

    expect(results).toHaveLength(0);

    const session = await getSessionById(db, row.id);
    expect(session!.state).toBe(SESSION_STATES.ACTIVE);
  });

  it('does not process already-finalized sessions', async () => {
    await insertTestCandidate(db, { slug: 'already-done-1' });
    await insertTestSession(db, 'already-done-1', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS), // old, but already finalized
    });

    const results = await runTimeoutCheck(db, config);

    // Should not pick up finalized sessions at all (getSessionsByState filters by ACTIVE)
    expect(results).toHaveLength(0);
  });

  it('handles mixed sessions: some timed out, some ok, some already finalized', async () => {
    // Active, within window
    await insertTestCandidate(db, { slug: 'mix-active' });
    await insertTestSession(db, 'mix-active', {
      lastActivityAt: new Date(Date.now() - 1 * DAY_MS),
    });

    // Active, response timeout exceeded
    await insertTestCandidate(db, { slug: 'mix-timeout' });
    await insertTestSession(db, 'mix-timeout', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    // Already finalized
    await insertTestCandidate(db, { slug: 'mix-finalized' });
    await insertTestSession(db, 'mix-finalized', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    const results = await runTimeoutCheck(db, config);

    expect(results).toHaveLength(1);
    expect(results[0].candidateSlug).toBe('mix-timeout');
    expect(results[0].success).toBe(true);
  });

  it('returns empty results when no active sessions exist', async () => {
    const results = await runTimeoutCheck(db, config);
    expect(results).toEqual([]);
  });

  it('calls post-finalization hook for each finalized session', async () => {
    await insertTestCandidate(db, { slug: 'hook-flow-1' });
    await insertTestSession(db, 'hook-flow-1', {
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    await insertTestCandidate(db, { slug: 'hook-flow-2' });
    await insertTestSession(db, 'hook-flow-2', {
      createdAt: new Date(Date.now() - 31 * DAY_MS),
      lastActivityAt: new Date(Date.now() - 8 * DAY_MS),
    });

    const hookCalls: TenttiSession[] = [];
    const hook: PostFinalizationHook = async (session) => {
      hookCalls.push(session);
    };

    await runTimeoutCheck(db, config, hook);

    expect(hookCalls).toHaveLength(2);
    const slugs = hookCalls.map((s) => s.candidateSlug).sort();
    expect(slugs).toEqual(['hook-flow-1', 'hook-flow-2']);
  });

  it('works with very short timeout durations (for testing)', async () => {
    const shortConfig = makeConfig({
      responseTimeoutMs: 100, // 100ms
      hardLimitMs: 200,        // 200ms
    });

    await insertTestCandidate(db, { slug: 'short-timeout-candidate' });
    await insertTestSession(db, 'short-timeout-candidate', {
      lastActivityAt: new Date(Date.now() - 500), // 500ms ago
    });

    const results = await runTimeoutCheck(db, shortConfig);

    expect(results).toHaveLength(1);
    expect(results[0].success).toBe(true);
    expect(results[0].reason).toBe('response');
  });
});
