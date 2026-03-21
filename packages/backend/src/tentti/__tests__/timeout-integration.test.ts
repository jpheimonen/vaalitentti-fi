/**
 * Integration tests for the full timeout enforcement flow.
 *
 * These tests create sessions, configure very short timeouts,
 * wait for the timeout to pass, and verify the sessions are
 * auto-finalized with the correct reason.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
} from '../../db/__tests__/test-helpers.js';
import { createSession, getSessionById, updateSessionActivity, updateSessionState } from '../../db/dal/sessions.js';
import { createTimeoutWorker, type TimeoutWorker } from '../timeout-worker.js';
import type { TimeoutConfig } from '../timeout-config.js';
import type { PostFinalizationHook } from '../timeout-service.js';
import type { TenttiSession } from '@vaalitentti/shared';

describe('Timeout enforcement integration', () => {
  let db: NodePgDatabase;
  let worker: TimeoutWorker;

  beforeAll(async () => {
    const conn = await getTestDb();
    db = conn.db;
  });

  beforeEach(async () => {
    await cleanTestData(db);
  });

  afterEach(() => {
    worker?.stop();
  });

  afterAll(async () => {
    await closeTestDb();
  });

  it('auto-finalizes a session after response timeout passes', async () => {
    // Configure a very short response timeout
    const config: TimeoutConfig = {
      responseTimeoutMs: 100,          // 100ms
      hardLimitMs: 60 * 60 * 1000,     // 1 hour (won't trigger)
      checkIntervalMs: 50,             // Check every 50ms
    };

    await insertTestCandidate(db, { slug: 'integration-resp' });
    const session = await createSession(db, 'integration-resp');

    // Wait for the response timeout to pass
    await new Promise((r) => setTimeout(r, 200));

    // Create and run the worker
    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    // Verify the session was finalized
    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
    expect(updated!.finalizationReason).toBe('timeout-response');
    expect(updated!.finalizedAt).not.toBeNull();
  });

  it('auto-finalizes a session after hard limit passes', async () => {
    // Configure a very short hard limit
    const config: TimeoutConfig = {
      responseTimeoutMs: 60 * 60 * 1000, // 1 hour (won't trigger by response alone)
      hardLimitMs: 100,                   // 100ms hard limit
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'integration-hard' });
    const session = await createSession(db, 'integration-hard');

    // Keep updating activity so response timeout doesn't trigger
    await new Promise((r) => setTimeout(r, 50));
    await updateSessionActivity(db, session.id);
    await new Promise((r) => setTimeout(r, 100));

    // Run the check
    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    // Verify the session was finalized with hard limit reason
    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
    expect(updated!.finalizationReason).toBe('timeout-hard-limit');
    expect(updated!.finalizedAt).not.toBeNull();
  });

  it('does not finalize a session that is still within the timeout window', async () => {
    const config: TimeoutConfig = {
      responseTimeoutMs: 10000,    // 10 seconds
      hardLimitMs: 60000,          // 60 seconds
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'integration-ok' });
    const session = await createSession(db, 'integration-ok');

    // Run check immediately — session was just created, so it's within window
    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    // Session should still be active
    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.ACTIVE);
  });

  it('handles race condition: candidate sends message between detection and enforcement', async () => {
    const config: TimeoutConfig = {
      responseTimeoutMs: 100,
      hardLimitMs: 60 * 60 * 1000,
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'race-integration' });
    const session = await createSession(db, 'race-integration');

    // Wait for response timeout
    await new Promise((r) => setTimeout(r, 200));

    // Simulate candidate responding just before enforcement
    await updateSessionActivity(db, session.id);

    // Run the check — the session's lastActivityAt was updated
    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    // Session should still be active — the candidate just responded
    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.ACTIVE);
  });

  it('handles race condition: candidate finalizes own session between detection and enforcement', async () => {
    const config: TimeoutConfig = {
      responseTimeoutMs: 100,
      hardLimitMs: 60 * 60 * 1000,
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'self-finalize' });
    const session = await createSession(db, 'self-finalize');

    // Wait for response timeout
    await new Promise((r) => setTimeout(r, 200));

    // Candidate finalizes their own session
    await updateSessionState(db, session.id, SESSION_STATES.FINALIZED_BY_CANDIDATE, 'candidate');

    // Run the check
    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    // Session should retain candidate-finalized state, not timeout state
    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(updated!.finalizationReason).toBe('candidate');
  });

  it('calls post-finalization hook for auto-finalized sessions', async () => {
    const config: TimeoutConfig = {
      responseTimeoutMs: 100,
      hardLimitMs: 60 * 60 * 1000,
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'hook-integration' });
    const session = await createSession(db, 'hook-integration');

    await new Promise((r) => setTimeout(r, 200));

    const hookCalls: TenttiSession[] = [];
    const hook: PostFinalizationHook = async (s) => {
      hookCalls.push(s);
    };

    worker = createTimeoutWorker({ db, config, postFinalizationHook: hook });
    await worker.runOnce();

    expect(hookCalls).toHaveLength(1);
    expect(hookCalls[0].id).toBe(session.id);
    expect(hookCalls[0].state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
  });

  it('hard limit takes precedence when both timeouts apply', async () => {
    const config: TimeoutConfig = {
      responseTimeoutMs: 100,
      hardLimitMs: 150,
      checkIntervalMs: 50,
    };

    await insertTestCandidate(db, { slug: 'precedence-candidate' });
    const session = await createSession(db, 'precedence-candidate');

    // Wait for both timeouts to pass
    await new Promise((r) => setTimeout(r, 300));

    worker = createTimeoutWorker({ db, config });
    await worker.runOnce();

    const updated = await getSessionById(db, session.id);
    expect(updated!.state).toBe(SESSION_STATES.TIMED_OUT_HARD_LIMIT);
    expect(updated!.finalizationReason).toBe('timeout-hard-limit');
  });
});
