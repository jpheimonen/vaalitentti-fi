/**
 * Integration tests for SSE streaming AI responses.
 *
 * Tests the full flow with mock AI: start tentti → stream AI opening,
 * send message → stream AI response, error handling, and connection
 * drop resilience.
 *
 * Uses a mock AI service (no real LLM calls) with a real test database.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Hono } from 'hono';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AuthContext, AIPersonalityConfig } from '@vaalitentti/shared';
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
import {
  createMockAIService,
  AIProviderUnavailableError,
  AIRateLimitError,
  AIContentFilterError,
} from '../../ai/ai-service.js';

let db: NodePgDatabase;

/** Simple test auth provider. */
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

/** Minimal test personality config with required template placeholders. */
function makeTestPersonality(): AIPersonalityConfig {
  return {
    name: 'Test Griller',
    description: 'Test personality',
    systemPromptTemplate:
      'Interviewing {{candidateName}} from {{partyName}} in {{constituencyName}}.\n' +
      '{{vaalikoneAnswers}}\n{{candidateMetadata}}\n{{grillingRules}}\n{{guardrails}}\n' +
      'Conduct in {{language}}.',
    tone: { style: 'aggressive', formality: 'informal', directness: 'confrontational' },
    grillingRules: [{ id: 'test-rule', description: 'Test grilling rule.' }],
    guardrails: [{ id: 'test-guard', description: 'Test guardrail.' }],
  };
}

/** Create a test app with mock AI service. */
function createTestApp(
  database: NodePgDatabase,
  responseText: string = 'Mock AI: Let me grill you on your positions!',
  mockOptions: {
    error?: InstanceType<
      typeof AIProviderUnavailableError | typeof AIRateLimitError | typeof AIContentFilterError
    >;
    chunkCount?: number;
  } = {},
) {
  const app = new Hono<{ Variables: AuthVariables }>();
  app.use('*', createAuthMiddleware(createTestAuthProvider()));

  const aiService = createMockAIService(responseText, mockOptions);
  app.route(
    '/tentti',
    createTenttiRoutes(database, {
      aiService,
      personality: makeTestPersonality(),
    }),
  );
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

/**
 * Parse an SSE response body into events.
 *
 * Reads the complete response text and parses SSE events.
 */
async function parseSSEResponse(
  response: Response,
): Promise<Array<{ event: string; data: string }>> {
  const text = await response.text();
  const events: Array<{ event: string; data: string }> = [];

  // Split by double newline to get individual events
  const rawEvents = text.split('\n\n').filter((e) => e.trim().length > 0);

  for (const rawEvent of rawEvents) {
    const lines = rawEvent.split('\n');
    let event = '';
    let data = '';

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        event = line.slice(7);
      } else if (line.startsWith('data: ')) {
        data = line.slice(6);
      }
    }

    if (event || data) {
      events.push({ event, data });
    }
  }

  return events;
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

// ─── POST /tentti/start (Streaming) ─────────────────────────────────────────

describe('POST /tentti/start (streaming)', () => {
  it('streams SSE events: session → text-delta chunks → finish', async () => {
    await insertTestCandidate(db, { slug: 'stream-start' });
    const app = createTestApp(db, 'Hello, candidate! Let me grill you.');

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-start'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const events = await parseSSEResponse(res);

    // First event should be the session
    const sessionEvent = events.find((e) => e.event === 'session');
    expect(sessionEvent).toBeDefined();
    const session = JSON.parse(sessionEvent!.data);
    expect(session.candidateSlug).toBe('stream-start');
    expect(session.state).toBe(SESSION_STATES.ACTIVE);

    // Should have text-delta events
    const textDeltas = events.filter((e) => e.event === 'text-delta');
    expect(textDeltas.length).toBeGreaterThan(0);

    // Text deltas should reconstruct the full response
    const fullText = textDeltas.map((e) => e.data).join('');
    expect(fullText).toBe('Hello, candidate! Let me grill you.');

    // Should have a finish event with the persisted AI message
    const finishEvent = events.find((e) => e.event === 'finish');
    expect(finishEvent).toBeDefined();
    const aiMessage = JSON.parse(finishEvent!.data);
    expect(aiMessage.role).toBe('ai');
    expect(aiMessage.content).toBe('Hello, candidate! Let me grill you.');
    expect(aiMessage.sessionId).toBe(session.id);
  });

  it('persists the AI message to the database after streaming', async () => {
    await insertTestCandidate(db, { slug: 'persist-start' });
    const app = createTestApp(db, 'Persisted opening message.');

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('persist-start'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(200);
    await res.text(); // consume the stream

    // Resume to verify the message was persisted
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('persist-start'),
    });
    const resumeBody = await jsonBody(resumeRes);

    expect(resumeBody.messages).toHaveLength(1);
    expect(resumeBody.messages[0].role).toBe('ai');
    expect(resumeBody.messages[0].content).toBe('Persisted opening message.');
  });

  it('returns 409 when session already exists', async () => {
    await insertTestCandidate(db, { slug: 'stream-dup' });
    await insertTestSession(db, 'stream-dup');
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-dup'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(409);
    const body = await jsonBody(res);
    expect(body.error).toBeTruthy();
  });

  it('returns 400 for invalid language', async () => {
    await insertTestCandidate(db, { slug: 'stream-bad-lang' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-bad-lang'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'klingon' }),
    });

    expect(res.status).toBe(400);
  });

  it('sends error event when AI provider is unavailable', async () => {
    await insertTestCandidate(db, { slug: 'stream-error' });
    const app = createTestApp(db, '', { error: new AIProviderUnavailableError() });

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-error'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    expect(res.status).toBe(200);
    const events = await parseSSEResponse(res);

    // Should still have the session event
    const sessionEvent = events.find((e) => e.event === 'session');
    expect(sessionEvent).toBeDefined();

    // Should have an error event
    const errorEvent = events.find((e) => e.event === 'error');
    expect(errorEvent).toBeDefined();
    const errorData = JSON.parse(errorEvent!.data);
    expect(errorData.type).toBe('provider_unavailable');
    expect(errorData.error).toContain('temporarily unavailable');

    // No AI message should be persisted when error occurs
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('stream-error'),
    });
    const resumeBody = await jsonBody(resumeRes);
    expect(resumeBody.messages).toHaveLength(0);
  });

  it('sends error event when rate limited', async () => {
    await insertTestCandidate(db, { slug: 'stream-rate' });
    const app = createTestApp(db, '', { error: new AIRateLimitError() });

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-rate'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    const events = await parseSSEResponse(res);
    const errorEvent = events.find((e) => e.event === 'error');
    expect(errorEvent).toBeDefined();
    const errorData = JSON.parse(errorEvent!.data);
    expect(errorData.type).toBe('rate_limit');
  });

  it('sends error event when content filtered', async () => {
    await insertTestCandidate(db, { slug: 'stream-filter' });
    const app = createTestApp(db, '', { error: new AIContentFilterError() });

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-filter'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });

    const events = await parseSSEResponse(res);
    const errorEvent = events.find((e) => e.event === 'error');
    expect(errorEvent).toBeDefined();
    const errorData = JSON.parse(errorEvent!.data);
    expect(errorData.type).toBe('content_filter');
  });

  it('session remains active after AI error', async () => {
    await insertTestCandidate(db, { slug: 'stream-survive' });
    const app = createTestApp(db, '', { error: new AIProviderUnavailableError() });

    const res = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('stream-survive'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    await res.text(); // consume

    // Session should still exist and be active
    const statusRes = await app.request('/tentti/status', {
      headers: authHeaders('stream-survive'),
    });
    const statusBody = await jsonBody(statusRes);
    expect(statusBody.status).not.toBeNull();
    expect(statusBody.status.state).toBe(SESSION_STATES.ACTIVE);
  });
});

// ─── POST /tentti/message (Streaming) ────────────────────────────────────────

describe('POST /tentti/message (streaming)', () => {
  it('streams SSE events: candidate-message → text-delta chunks → finish', async () => {
    await insertTestCandidate(db, { slug: 'stream-msg' });
    const session = await insertTestSession(db, 'stream-msg');
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');

    const app = createTestApp(db, 'That is an interesting position. How do you reconcile...');

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('stream-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I support universal healthcare.' }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const events = await parseSSEResponse(res);

    // First event: the persisted candidate message
    const candidateEvent = events.find((e) => e.event === 'candidate-message');
    expect(candidateEvent).toBeDefined();
    const candidateMsg = JSON.parse(candidateEvent!.data);
    expect(candidateMsg.role).toBe('candidate');
    expect(candidateMsg.content).toBe('I support universal healthcare.');

    // Text deltas
    const textDeltas = events.filter((e) => e.event === 'text-delta');
    expect(textDeltas.length).toBeGreaterThan(0);
    const fullText = textDeltas.map((e) => e.data).join('');
    expect(fullText).toBe('That is an interesting position. How do you reconcile...');

    // Finish event with persisted AI message
    const finishEvent = events.find((e) => e.event === 'finish');
    expect(finishEvent).toBeDefined();
    const aiMessage = JSON.parse(finishEvent!.data);
    expect(aiMessage.role).toBe('ai');
    expect(aiMessage.content).toBe('That is an interesting position. How do you reconcile...');
  });

  it('persists both candidate and AI messages', async () => {
    await insertTestCandidate(db, { slug: 'persist-msg' });
    const session = await insertTestSession(db, 'persist-msg');
    await insertTestMessage(db, session.id, 'ai', 'Welcome!');

    const app = createTestApp(db, 'Follow-up response.');

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('persist-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'My answer.' }),
    });
    await res.text(); // consume

    // Resume to check all messages
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('persist-msg'),
    });
    const resumeBody = await jsonBody(resumeRes);

    // Welcome + candidate answer + AI follow-up = 3 messages
    expect(resumeBody.messages).toHaveLength(3);
    expect(resumeBody.messages[0].content).toBe('Welcome!');
    expect(resumeBody.messages[1].content).toBe('My answer.');
    expect(resumeBody.messages[1].role).toBe('candidate');
    expect(resumeBody.messages[2].content).toBe('Follow-up response.');
    expect(resumeBody.messages[2].role).toBe('ai');
  });

  it('updates session last activity timestamp', async () => {
    const oldDate = new Date('2024-01-01T00:00:00Z');
    await insertTestCandidate(db, { slug: 'activity-msg' });
    await insertTestSession(db, 'activity-msg', { lastActivityAt: oldDate });

    const app = createTestApp(db, 'Response.');

    const beforeSend = new Date();
    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('activity-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'My message.' }),
    });
    await res.text(); // consume

    // Check via resume
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('activity-msg'),
    });
    const resumeBody = await jsonBody(resumeRes);
    const lastActivity = new Date(resumeBody.session.lastActivityAt);
    expect(lastActivity.getTime()).toBeGreaterThanOrEqual(beforeSend.getTime());
  });

  it('returns 404 when no session exists', async () => {
    await insertTestCandidate(db, { slug: 'no-sess-msg' });
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('no-sess-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hello' }),
    });

    expect(res.status).toBe(404);
  });

  it('returns 409 when session is finalized', async () => {
    await insertTestCandidate(db, { slug: 'final-msg' });
    await insertTestSession(db, 'final-msg', {
      state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
      finalizedAt: new Date(),
      finalizationReason: 'candidate',
    });
    const app = createTestApp(db);

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('final-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Hello' }),
    });

    expect(res.status).toBe(409);
  });

  it('persists candidate message even when AI fails', async () => {
    await insertTestCandidate(db, { slug: 'ai-fail-msg' });
    const _session = await insertTestSession(db, 'ai-fail-msg');

    const app = createTestApp(db, '', { error: new AIProviderUnavailableError() });

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('ai-fail-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'My message before AI fails.' }),
    });

    const events = await parseSSEResponse(res);

    // Candidate message should be in the events
    const candidateEvent = events.find((e) => e.event === 'candidate-message');
    expect(candidateEvent).toBeDefined();
    const candidateMsg = JSON.parse(candidateEvent!.data);
    expect(candidateMsg.content).toBe('My message before AI fails.');

    // Error event should be present
    const errorEvent = events.find((e) => e.event === 'error');
    expect(errorEvent).toBeDefined();

    // Resume: candidate message persisted, no AI message
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('ai-fail-msg'),
    });
    const resumeBody = await jsonBody(resumeRes);
    expect(resumeBody.messages).toHaveLength(1);
    expect(resumeBody.messages[0].role).toBe('candidate');
    expect(resumeBody.messages[0].content).toBe('My message before AI fails.');
  });

  it('sends error type for rate limiting', async () => {
    await insertTestCandidate(db, { slug: 'rate-msg' });
    await insertTestSession(db, 'rate-msg');

    const app = createTestApp(db, '', { error: new AIRateLimitError() });

    const res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('rate-msg'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Test' }),
    });

    const events = await parseSSEResponse(res);
    const errorEvent = events.find((e) => e.event === 'error');
    expect(errorEvent).toBeDefined();
    const errorData = JSON.parse(errorEvent!.data);
    expect(errorData.type).toBe('rate_limit');
  });
});

// ─── Connection Drop Resilience ──────────────────────────────────────────────

describe('connection drop resilience', () => {
  it('AI message is available on resume after stream completes', async () => {
    await insertTestCandidate(db, { slug: 'reconnect-candidate' });
    const app = createTestApp(db, 'AI message after reconnect.');

    // Start the tentti
    const startRes = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('reconnect-candidate'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    await startRes.text(); // consume stream

    // Simulate reconnect by resuming
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('reconnect-candidate'),
    });
    const resumeBody = await jsonBody(resumeRes);

    expect(resumeBody.session.state).toBe(SESSION_STATES.ACTIVE);
    expect(resumeBody.messages).toHaveLength(1);
    expect(resumeBody.messages[0].role).toBe('ai');
    expect(resumeBody.messages[0].content).toBe('AI message after reconnect.');
  });

  it('conversation history includes all messages after reconnect', async () => {
    await insertTestCandidate(db, { slug: 'history-candidate' });
    const app = createTestApp(db, 'AI response.');

    // Start tentti
    const startRes = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...authHeaders('history-candidate'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'en' }),
    });
    await startRes.text();

    // Send a message
    const msgRes = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...authHeaders('history-candidate'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'My position on taxes.' }),
    });
    await msgRes.text();

    // Simulate reconnect
    const resumeRes = await app.request('/tentti/resume', {
      headers: authHeaders('history-candidate'),
    });
    const resumeBody = await jsonBody(resumeRes);

    // Opening AI + candidate message + follow-up AI = 3 messages
    expect(resumeBody.messages).toHaveLength(3);
    expect(resumeBody.messages[0].role).toBe('ai');
    expect(resumeBody.messages[1].role).toBe('candidate');
    expect(resumeBody.messages[1].content).toBe('My position on taxes.');
    expect(resumeBody.messages[2].role).toBe('ai');
  });
});

// ─── Full Lifecycle with Streaming ───────────────────────────────────────────

describe('full lifecycle with streaming', () => {
  it('start → send messages → resume → end (with mock AI)', async () => {
    await insertTestCandidate(db, { slug: 'lifecycle-stream' });
    const app = createTestApp(db, 'Mock AI grilling response.');
    const headers = authHeaders('lifecycle-stream');

    // 1. Start session (streaming)
    const startRes = await app.request('/tentti/start', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'fi' }),
    });
    expect(startRes.status).toBe(200);
    const startEvents = await parseSSEResponse(startRes);
    const sessionEvent = startEvents.find((e) => e.event === 'session');
    expect(sessionEvent).toBeDefined();

    // 2. Send first message (streaming)
    const msg1Res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'I support higher taxes for the wealthy.' }),
    });
    expect(msg1Res.status).toBe(200);
    await msg1Res.text();

    // 3. Send second message
    const msg2Res = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Climate change is critical.' }),
    });
    expect(msg2Res.status).toBe(200);
    await msg2Res.text();

    // 4. Resume — check full history
    const resumeRes = await app.request('/tentti/resume', { headers });
    const resumeBody = await jsonBody(resumeRes);
    expect(resumeBody.session.state).toBe(SESSION_STATES.ACTIVE);
    // Opening AI + msg1 + AI response + msg2 + AI response = 5
    expect(resumeBody.messages).toHaveLength(5);

    // 5. Check status
    const statusRes = await app.request('/tentti/status', { headers });
    const statusBody = await jsonBody(statusRes);
    expect(statusBody.status.state).toBe(SESSION_STATES.ACTIVE);
    expect(statusBody.status.messageCount).toBe(5);

    // 6. End session
    const endRes = await app.request('/tentti/end', {
      method: 'POST',
      headers,
    });
    expect(endRes.status).toBe(200);
    const endBody = await jsonBody(endRes);
    expect(endBody.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);

    // 7. Verify finalized session is read-only
    const postEndResumeRes = await app.request('/tentti/resume', { headers });
    const postEndBody = await jsonBody(postEndResumeRes);
    expect(postEndBody.session.state).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
    expect(postEndBody.messages).toHaveLength(5);

    // 8. Cannot send messages after finalization
    const postEndMsgRes = await app.request('/tentti/message', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Attempt after finalization' }),
    });
    expect(postEndMsgRes.status).toBe(409);
  });
});
