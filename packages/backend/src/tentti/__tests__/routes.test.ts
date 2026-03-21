/**
 * Integration tests for tentti route handlers.
 *
 * Tests the full HTTP layer: request → auth middleware → route handler →
 * service → DAL → database → response.
 *
 * Uses a real test database and the stub auth provider.
 *
 * Covers:
 * - Full lifecycle: start → send messages → resume → end
 * - Auth enforcement (401 without credentials)
 * - Error responses for each endpoint
 * - Edge cases (finalized sessions, duplicate starts)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AuthContext } from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
  insertTestSession,
  insertTestMessage,
} from '../../db/__tests__/test-helpers.js';
import { createAuthMiddleware, type AuthVariables } from '../../auth/middleware.js';
import type { AuthProvider } from '../../auth/types.js';
import { AuthError } from '../../auth/types.js';
import { createTenttiRoutes } from '../routes.js';

let db: NodePgDatabase;

/** Simple test auth provider that reads candidate slug from header. */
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

/** Create a test app with auth middleware and tentti routes. */
function createTestApp(database: NodePgDatabase) {
  const app = new Hono<{ Variables: AuthVariables }>();
  app.use('*', createAuthMiddleware(createTestAuthProvider()));
  app.route('/tentti', createTenttiRoutes(database));
  return app;
}

/** Helper to make authenticated requests. */
function authHeaders(candidateSlug: string): Record<string, string> {
  return { 'x-candidate-slug': candidateSlug };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function jsonBody(res: Response): Promise<any> {
  return res.json();
}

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

// ─── Auth Enforcement ───────────────────────────────────────────────────────────

describe('authentication enforcement', () => {
  it('returns 401 for POST /tentti/start without auth', async () => {
    const app = createTestApp(db);
    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    expect(res.status).toBe(401);
  });

  it('returns 401 for GET /tentti/resume without auth', async () => {
    const app = createTestApp(db);
    const res = await app.request('/tentti/resume');
    expect(res.status).toBe(401);
  });

  it('returns 401 for POST /tentti/message without auth', async () => {
    const app = createTestApp(db);
    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hello' }),
    });
    expect(res.status).toBe(401);
  });

  it('returns 401 for POST /tentti/end without auth', async () => {
    const app = createTestApp(db);
    const res = await app.request('/tentti/end', { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('returns 401 for GET /tentti/status without auth', async () => {
    const app = createTestApp(db);
    const res = await app.request('/tentti/status');
    expect(res.status).toBe(401);
  });
});

// ─── POST /tentti/start ─────────────────────────────────────────────────────────

describe('POST /tentti/start', () => {
  it('creates a session and returns 201 with session and initial message', async () => {
    await insertTestCandidate(db, { slug: 'route-start' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-start'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(201);
    const body = await jsonBody(res);
    expect(body.session.candidateSlug).toBe('route-start');
    expect(body.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(body.session.language).toBe('fi');
    expect(body.initialMessage.role).toBe('ai');
    expect(body.initialMessage.content).toBeTruthy();
  });

  it('returns 409 when session already exists (active)', async () => {
    await insertTestCandidate(db, { slug: 'route-dup-active' });
    await insertTestSession(db, 'route-dup-active');
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-dup-active'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 409 when session already exists (finalized)', async () => {
    await insertTestCandidate(db, { slug: 'route-dup-final' });
    await insertTestSession(db, 'route-dup-final', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-dup-final'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'en' }),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 for invalid language', async () => {
    await insertTestCandidate(db, { slug: 'route-bad-lang' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-bad-lang'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'klingon' }),
    });

    expect(res.status).toBe(400);
  });

  it('returns 400 for missing language', async () => {
    await insertTestCandidate(db, { slug: 'route-no-lang' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-no-lang'), 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
  });

  it('returns 400 for invalid JSON body', async () => {
    await insertTestCandidate(db, { slug: 'route-bad-json' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('route-bad-json'), 'Content-Type': 'application/json' },
      body: 'not json',
    });

    expect(res.status).toBe(400);
  });
});

// ─── GET /tentti/resume ─────────────────────────────────────────────────────────

describe('GET /tentti/resume', () => {
  it('returns session: null when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'route-no-resume' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/resume', {
      headers: authHeaders('route-no-resume'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.session).toBeNull();
    expect(body.messages).toEqual([]);
  });

  it('returns session and messages for active session', async () => {
    await insertTestCandidate(db, { slug: 'route-resume' });
    const session = await insertTestSession(db, 'route-resume');
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');
    await insertTestMessage(db, session.id, 'candidate', 'Thank you');
    const app = createTestApp(db);

    const res = await app.request('/tentti/resume', {
      headers: authHeaders('route-resume'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(body.messages).toHaveLength(2);
  });

  it('returns finalized session with messages (read-only view)', async () => {
    await insertTestCandidate(db, { slug: 'route-resume-final' });
    const session = await insertTestSession(db, 'route-resume-final', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');
    const app = createTestApp(db);

    const res = await app.request('/tentti/resume', {
      headers: authHeaders('route-resume-final'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(body.messages).toHaveLength(1);
  });
});

// ─── POST /tentti/message ───────────────────────────────────────────────────────

describe('POST /tentti/message', () => {
  it('persists message and returns candidate + AI messages', async () => {
    await insertTestCandidate(db, { slug: 'route-msg' });
    await insertTestSession(db, 'route-msg');
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('route-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I believe in free healthcare.' }),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.candidateMessage.role).toBe('candidate');
    expect(body.candidateMessage.content).toBe('I believe in free healthcare.');
    expect(body.aiMessage.role).toBe('ai');
    expect(body.aiMessage.content).toBeTruthy();
  });

  it('returns 404 when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'route-msg-none' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('route-msg-none'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hello' }),
    });

    expect(res.status).toBe(404);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 409 when session is finalized', async () => {
    await insertTestCandidate(db, { slug: 'route-msg-final' });
    await insertTestSession(db, 'route-msg-final', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('route-msg-final'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hello' }),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 for empty message content', async () => {
    await insertTestCandidate(db, { slug: 'route-msg-empty' });
    await insertTestSession(db, 'route-msg-empty');
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('route-msg-empty'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '' }),
    });

    expect(res.status).toBe(400);
  });

  it('returns 400 for missing content field', async () => {
    await insertTestCandidate(db, { slug: 'route-msg-nofield' });
    await insertTestSession(db, 'route-msg-nofield');
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('route-msg-nofield'), 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
  });
});

// ─── POST /tentti/end ───────────────────────────────────────────────────────────

describe('POST /tentti/end', () => {
  it('finalizes the session and returns the updated session', async () => {
    await insertTestCandidate(db, { slug: 'route-end' });
    await insertTestSession(db, 'route-end');
    const app = createTestApp(db);

    const res = await app.request('/tentti/end', {
      method: 'POST',
      headers: authHeaders('route-end'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(body.session.finalizationReason).toBe('candidate');
    expect(body.session.finalizedAt).toBeTruthy();
  });

  it('returns 404 when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'route-end-none' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/end', {
      method: 'POST',
      headers: authHeaders('route-end-none'),
    });

    expect(res.status).toBe(404);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 409 when session is already finalized', async () => {
    await insertTestCandidate(db, { slug: 'route-end-dup' });
    await insertTestSession(db, 'route-end-dup', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    const app = createTestApp(db);

    const res = await app.request('/tentti/end', {
      method: 'POST',
      headers: authHeaders('route-end-dup'),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });
});

// ─── GET /tentti/status ─────────────────────────────────────────────────────────

describe('GET /tentti/status', () => {
  it('returns status: null when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'route-status-none' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/status', {
      headers: authHeaders('route-status-none'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.status).toBeNull();
  });

  it('returns correct status for an active session', async () => {
    await insertTestCandidate(db, { slug: 'route-status-active' });
    const session = await insertTestSession(db, 'route-status-active', { language: 'fi' });
    await insertTestMessage(db, session.id, 'ai', 'Hello');
    const app = createTestApp(db);

    const res = await app.request('/tentti/status', {
      headers: authHeaders('route-status-active'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.status.state).toBe(SESSION_STATES.ACTIVE);
    expect(body.status.language).toBe('fi');
    expect(body.status.messageCount).toBe(1);
    expect(body.status.createdAt).toBeTruthy();
    expect(body.status.lastActivityAt).toBeTruthy();
    expect(body.status.finalizedAt).toBeNull();
    expect(body.status.finalizationReason).toBeNull();
  });

  it('returns finalization details for a finalized session', async () => {
    await insertTestCandidate(db, { slug: 'route-status-final' });
    await insertTestSession(db, 'route-status-final', {
      state: SESSION_STATES.TIMED_OUT_RESPONSE,
      finalizedAt: new Date(),
      finalizationReason: 'timeout-response',
    });
    const app = createTestApp(db);

    const res = await app.request('/tentti/status', {
      headers: authHeaders('route-status-final'),
    });

    expect(res.status).toBe(200);
    const body = await jsonBody(res);
    expect(body.status.state).toBe(SESSION_STATES.TIMED_OUT_RESPONSE);
    expect(body.status.finalizedAt).toBeTruthy();
    expect(body.status.finalizationReason).toBe('timeout-response');
  });
});

// ─── Full Lifecycle ─────────────────────────────────────────────────────────────

describe('full lifecycle integration', () => {
  it('start → send messages → resume → end', async () => {
    await insertTestCandidate(db, { slug: 'lifecycle-candidate' });
    const app = createTestApp(db);
    const headers = authHeaders('lifecycle-candidate');

    // 1. Start session
    const startRes = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    expect(startRes.status).toBe(201);
    const startBody = await jsonBody(startRes);
    expect(startBody.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(startBody.session.language).toBe('fi');

    // 2. Send first message
    const msg1Res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I support higher taxes for the wealthy.' }),
    });
    expect(msg1Res.status).toBe(200);
    const msg1Body = await jsonBody(msg1Res);
    expect(msg1Body.candidateMessage.content).toBe(
      'I support higher taxes for the wealthy.',
    );

    // 3. Send second message
    const msg2Res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Climate change is our biggest challenge.' }),
    });
    expect(msg2Res.status).toBe(200);

    // 4. Resume (check full history)
    const resumeRes = await app.request('/tentti/resume', { headers });
    expect(resumeRes.status).toBe(200);
    const resumeBody = await jsonBody(resumeRes);
    expect(resumeBody.session.state).toBe(SESSION_STATES.ACTIVE);
    // Initial AI message (from start) + 2 candidate messages + 2 AI responses
    expect(resumeBody.messages.length).toBeGreaterThanOrEqual(5);

    // 5. Check status
    const statusRes = await app.request('/tentti/status', { headers });
    expect(statusRes.status).toBe(200);
    const statusBody = await jsonBody(statusRes);
    expect(statusBody.status.state).toBe(SESSION_STATES.ACTIVE);
    expect(statusBody.status.messageCount).toBeGreaterThanOrEqual(5);

    // 6. End session
    const endRes = await app.request('/tentti/end', {
      method: 'POST',
      headers,
    });
    expect(endRes.status).toBe(200);
    const endBody = await jsonBody(endRes);
    expect(endBody.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(endBody.session.finalizationReason).toBe('candidate');

    // 7. Verify finalized session is read-only via resume
    const postEndResumeRes = await app.request('/tentti/resume', { headers });
    expect(postEndResumeRes.status).toBe(200);
    const postEndResumeBody = await jsonBody(postEndResumeRes);
    expect(postEndResumeBody.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);

    // 8. Cannot send messages after finalization
    const postEndMsgRes = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Attempt after finalization' }),
    });
    expect(postEndMsgRes.status).toBe(409);

    // 9. Cannot start a new session after finalization
    const postEndStartRes = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    expect(postEndStartRes.status).toBe(409);

    // 10. Cannot end again
    const postEndEndRes = await app.request('/tentti/end', {
      method: 'POST',
      headers,
    });
    expect(postEndEndRes.status).toBe(409);
  });
});
