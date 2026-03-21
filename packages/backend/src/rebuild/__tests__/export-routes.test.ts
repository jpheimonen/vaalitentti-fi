/**
 * Integration tests for the transcript export routes and full finalization flow.
 *
 * Uses a real test database and the Hono test client.
 *
 * Covers:
 * - Build secret protection (401 without correct secret)
 * - Bulk export returns finalized transcripts with correct structure
 * - Bulk export excludes active sessions
 * - Single transcript export
 * - Full finalization flow: session ends → hook fires → transcript available
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { SESSION_STATES } from '@vaalitentti/shared';
import type { AuthContext } from '@vaalitentti/shared';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
  insertTestSession,
  insertTestMessage,
} from '../../db/__tests__/test-helpers.js';
import { createExportRoutes } from '../export-routes.js';
import { createAuthMiddleware, type AuthVariables } from '../../auth/middleware.js';
import type { AuthProvider } from '../../auth/types.js';
import { AuthError } from '../../auth/types.js';
import { createTenttiRoutes, type TenttiRoutesOptions } from '../../tentti/routes.js';
import type { PostFinalizationHook } from '../../tentti/timeout-service.js';

const BUILD_SECRET = 'test-build-secret-123';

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

/** Create a test app with export routes mounted at /build. */
function createExportTestApp(database: NodePgDatabase, secret: string = BUILD_SECRET) {
  const app = new Hono();
  app.route('/build', createExportRoutes(database, secret));
  return app;
}

/** Helper to make requests with the build secret. */
function buildSecretHeaders(): Record<string, string> {
  return { 'X-Build-Secret': BUILD_SECRET };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function jsonBody(res: Response): Promise<any> {
  return res.json();
}

// ═══════════════════════════════════════════════════════════════════════════════
// Build Secret Protection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Build secret protection', () => {
  it('returns 401 when no secret is provided', async () => {
    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts');

    expect(res.status).toBe(401);
    const body = await jsonBody(res);
    expect(body.error).toBe('Unauthorized');
  });

  it('returns 401 when an incorrect secret is provided', async () => {
    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: { 'X-Build-Secret': 'wrong-secret' },
    });

    expect(res.status).toBe(401);
  });

  it('allows access with correct X-Build-Secret header', async () => {
    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });

    expect(res.status).toBe(200);
  });

  it('allows access with correct Authorization: Bearer header', async () => {
    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: { Authorization: `Bearer ${BUILD_SECRET}` },
    });

    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Bulk transcript export
// ═══════════════════════════════════════════════════════════════════════════════

describe('GET /build/transcripts', () => {
  it('returns all finalized transcripts with candidate slugs, metadata, and messages', async () => {
    await insertTestCandidate(db, { slug: 'candidate-a' });
    const session = await insertTestSession(db, 'candidate-a', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
      language: 'fi',
    });
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');
    await insertTestMessage(db, session.id, 'candidate', 'Hello');

    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);

    expect(body.transcripts).toHaveLength(1);
    const transcript = body.transcripts[0];

    // Candidate slug
    expect(transcript.candidateSlug).toBe('candidate-a');

    // Session metadata
    expect(transcript.metadata.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(transcript.metadata.finalizationReason).toBe('candidate');
    expect(transcript.metadata.createdAt).toBeDefined();
    expect(transcript.metadata.finalizedAt).toBeDefined();
    expect(transcript.metadata.language).toBe('fi');

    // Messages
    expect(transcript.messages).toHaveLength(2);
    expect(transcript.messages[0].role).toBe('ai');
    expect(transcript.messages[0].content).toBe('Welcome!');
    expect(transcript.messages[0].timestamp).toBeDefined();
    expect(transcript.messages[1].role).toBe('candidate');
    expect(transcript.messages[1].content).toBe('Hello');
  });

  it('does not include active sessions', async () => {
    await insertTestCandidate(db, { slug: 'active-one' });
    await insertTestCandidate(db, { slug: 'finalized-one' });

    await insertTestSession(db, 'active-one', { state: SESSION_STATES.ACTIVE });
    await insertTestSession(db, 'finalized-one', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });

    const body = await jsonBody(res);
    expect(body.transcripts).toHaveLength(1);
    expect(body.transcripts[0].candidateSlug).toBe('finalized-one');
  });

  it('returns messages in chronological order', async () => {
    await insertTestCandidate(db, { slug: 'chrono-candidate' });
    const session = await insertTestSession(db, 'chrono-candidate', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });

    await insertTestMessage(db, session.id, 'ai', 'First', new Date('2024-01-01T00:00:00Z'));
    await insertTestMessage(
      db,
      session.id,
      'candidate',
      'Second',
      new Date('2024-01-01T00:01:00Z'),
    );
    await insertTestMessage(db, session.id, 'ai', 'Third', new Date('2024-01-01T00:02:00Z'));

    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });

    const body = await jsonBody(res);
    const messages = body.transcripts[0].messages;
    expect(messages[0].content).toBe('First');
    expect(messages[1].content).toBe('Second');
    expect(messages[2].content).toBe('Third');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Single transcript export
// ═══════════════════════════════════════════════════════════════════════════════

describe('GET /build/transcripts/:candidateSlug', () => {
  it('returns the transcript for a finalized session', async () => {
    await insertTestCandidate(db, { slug: 'single-test' });
    const session = await insertTestSession(db, 'single-test', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestMessage(db, session.id, 'ai', 'Hello single!');

    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts/single-test', {
      headers: buildSecretHeaders(),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.transcript.candidateSlug).toBe('single-test');
    expect(body.transcript.messages).toHaveLength(1);
  });

  it('returns 404 for non-existent candidate', async () => {
    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts/nonexistent', {
      headers: buildSecretHeaders(),
    });

    expect(res.status).toBe(404);
  });

  it('returns 409 for an active (non-finalized) session', async () => {
    await insertTestCandidate(db, { slug: 'active-single' });
    await insertTestSession(db, 'active-single', { state: SESSION_STATES.ACTIVE });

    const app = createExportTestApp(db);
    const res = await app.request('/build/transcripts/active-single', {
      headers: buildSecretHeaders(),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toContain('not finalized');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Full finalization flow integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Full finalization flow', () => {
  /** Create a test auth provider. */
  function createTestAuthProvider(): AuthProvider {
    return {
      name: 'test',
      async resolve(request: Request): Promise<AuthContext> {
        const slug = request.headers.get('x-candidate-slug');
        if (!slug) {
          throw new AuthError('No authentication provided');
        }
        return { candidateSlug: slug, providerType: 'stub' };
      },
    };
  }

  /** Create a combined app with portal routes and export routes. */
  function createCombinedApp(database: NodePgDatabase, options: TenttiRoutesOptions = {}) {
    const app = new Hono();

    // Portal routes (authenticated)
    const portalApp = new Hono<{ Variables: AuthVariables }>();
    portalApp.use('*', createAuthMiddleware(createTestAuthProvider()));
    portalApp.route('/tentti', createTenttiRoutes(database, options));
    app.route('/portal', portalApp);

    // Export routes (build secret)
    app.route('/build', createExportRoutes(database, BUILD_SECRET));

    return app;
  }

  it('makes transcript available via export endpoint after candidate-initiated finalization', async () => {
    const hookCalls: string[] = [];

    // Create a mock post-finalization hook that tracks calls
    const mockHook: PostFinalizationHook = async (session) => {
      hookCalls.push(session.candidateSlug);
    };

    await insertTestCandidate(db, { slug: 'flow-candidate' });

    const app = createCombinedApp(db, { postFinalizationHook: mockHook });

    // Start a session
    const startRes = await app.request('/portal/tentti/start', {
      method: 'POST',
      headers: {
        'x-candidate-slug': 'flow-candidate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ language: 'fi' }),
    });
    expect(startRes.status).toBe(201);

    // Send a message
    const msgRes = await app.request('/portal/tentti/message', {
      method: 'POST',
      headers: {
        'x-candidate-slug': 'flow-candidate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ content: 'My answer to the question' }),
    });
    expect(msgRes.status).toBe(200);

    // End the session
    const endRes = await app.request('/portal/tentti/end', {
      method: 'POST',
      headers: { 'x-candidate-slug': 'flow-candidate' },
    });
    expect(endRes.status).toBe(200);

    // Verify the post-finalization hook was called
    expect(hookCalls).toContain('flow-candidate');

    // Verify transcript is available via export endpoint
    const exportRes = await app.request('/build/transcripts/flow-candidate', {
      headers: buildSecretHeaders(),
    });
    expect(exportRes.status).toBe(200);

    const body = await jsonBody(exportRes);
    expect(body.transcript.candidateSlug).toBe('flow-candidate');
    expect(body.transcript.metadata.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(body.transcript.messages.length).toBeGreaterThanOrEqual(2); // initial AI + candidate + AI response

    // Verify transcript is also in the bulk export
    const bulkRes = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });
    expect(bulkRes.status).toBe(200);
    const bulkBody = await jsonBody(bulkRes);
    expect(
      bulkBody.transcripts.some(
        (t: { candidateSlug: string }) => t.candidateSlug === 'flow-candidate',
      ),
    ).toBe(true);
  });

  it('handles multiple rapid finalizations without crashes', async () => {
    const hookCalls: string[] = [];

    const mockHook: PostFinalizationHook = async (session) => {
      hookCalls.push(session.candidateSlug);
    };

    // Create multiple candidates with active sessions
    for (let i = 1; i <= 3; i++) {
      await insertTestCandidate(db, { slug: `rapid-candidate-${i}` });
    }

    const app = createCombinedApp(db, { postFinalizationHook: mockHook });

    // Start sessions for all candidates
    for (let i = 1; i <= 3; i++) {
      const res = await app.request('/portal/tentti/start', {
        method: 'POST',
        headers: {
          'x-candidate-slug': `rapid-candidate-${i}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ language: 'en' }),
      });
      expect(res.status).toBe(201);
    }

    // End all sessions rapidly
    const endPromises = [];
    for (let i = 1; i <= 3; i++) {
      endPromises.push(
        app.request('/portal/tentti/end', {
          method: 'POST',
          headers: { 'x-candidate-slug': `rapid-candidate-${i}` },
        }),
      );
    }
    const endResults = await Promise.all(endPromises);

    // All should succeed
    for (const res of endResults) {
      expect(res.status).toBe(200);
    }

    // All hooks should have been called
    expect(hookCalls).toHaveLength(3);

    // All transcripts should be available in bulk export
    const exportRes = await app.request('/build/transcripts', {
      headers: buildSecretHeaders(),
    });
    expect(exportRes.status).toBe(200);
    const body = await jsonBody(exportRes);
    expect(body.transcripts).toHaveLength(3);
  });
});
