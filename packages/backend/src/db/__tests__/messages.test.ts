/**
 * Tests for the chat message data access layer.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  getTestDb,
  cleanTestData,
  closeTestDb,
  insertTestCandidate,
} from './test-helpers.js';
import { createSession } from '../dal/sessions.js';
import {
  createMessage,
  getMessagesBySessionId,
  countMessagesBySessionId,
} from '../dal/messages.js';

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

describe('createMessage', () => {
  it('creates a message with the correct role and content', async () => {
    await insertTestCandidate(db, { slug: 'msg-candidate' });
    const session = await createSession(db, 'msg-candidate');

    const message = await createMessage(db, session.id, 'ai', 'Hello, candidate!');

    expect(message.id).toBeDefined();
    expect(message.sessionId).toBe(session.id);
    expect(message.role).toBe('ai');
    expect(message.content).toBe('Hello, candidate!');
    expect(message.timestamp).toBeDefined();
  });

  it('creates messages with candidate role', async () => {
    await insertTestCandidate(db, { slug: 'cand-msg' });
    const session = await createSession(db, 'cand-msg');

    const message = await createMessage(db, session.id, 'candidate', 'I disagree!');

    expect(message.role).toBe('candidate');
    expect(message.content).toBe('I disagree!');
  });

  it('returns domain-typed ChatMessage with ISO timestamp', async () => {
    await insertTestCandidate(db, { slug: 'type-msg' });
    const session = await createSession(db, 'type-msg');

    const message = await createMessage(db, session.id, 'ai', 'Test');

    expect(typeof message.id).toBe('string');
    expect(typeof message.sessionId).toBe('string');
    expect(typeof message.role).toBe('string');
    expect(typeof message.content).toBe('string');
    expect(typeof message.timestamp).toBe('string');
    expect(new Date(message.timestamp).toISOString()).toBe(message.timestamp);
  });

  it('handles long message content', async () => {
    await insertTestCandidate(db, { slug: 'long-msg' });
    const session = await createSession(db, 'long-msg');
    const longContent = 'A'.repeat(10000);

    const message = await createMessage(db, session.id, 'ai', longContent);

    expect(message.content).toBe(longContent);
    expect(message.content.length).toBe(10000);
  });
});

describe('getMessagesBySessionId', () => {
  it('returns messages in chronological order', async () => {
    await insertTestCandidate(db, { slug: 'chrono' });
    const session = await createSession(db, 'chrono');

    // Create messages with slight delays to ensure ordering
    await createMessage(db, session.id, 'ai', 'First message');
    await new Promise((r) => setTimeout(r, 10));
    await createMessage(db, session.id, 'candidate', 'Second message');
    await new Promise((r) => setTimeout(r, 10));
    await createMessage(db, session.id, 'ai', 'Third message');

    const messages = await getMessagesBySessionId(db, session.id);

    expect(messages).toHaveLength(3);
    expect(messages[0].content).toBe('First message');
    expect(messages[0].role).toBe('ai');
    expect(messages[1].content).toBe('Second message');
    expect(messages[1].role).toBe('candidate');
    expect(messages[2].content).toBe('Third message');
    expect(messages[2].role).toBe('ai');

    // Verify chronological order
    for (let i = 1; i < messages.length; i++) {
      expect(new Date(messages[i].timestamp).getTime()).toBeGreaterThanOrEqual(
        new Date(messages[i - 1].timestamp).getTime(),
      );
    }
  });

  it('returns empty array for session with no messages', async () => {
    await insertTestCandidate(db, { slug: 'no-msgs' });
    const session = await createSession(db, 'no-msgs');

    const messages = await getMessagesBySessionId(db, session.id);

    expect(messages).toEqual([]);
  });

  it('returns messages only for the specified session', async () => {
    await insertTestCandidate(db, { slug: 'session-a' });
    await insertTestCandidate(db, { slug: 'session-b' });
    const sessionA = await createSession(db, 'session-a');
    const sessionB = await createSession(db, 'session-b');

    await createMessage(db, sessionA.id, 'ai', 'Message for A');
    await createMessage(db, sessionB.id, 'ai', 'Message for B');
    await createMessage(db, sessionA.id, 'candidate', 'Reply for A');

    const messagesA = await getMessagesBySessionId(db, sessionA.id);
    const messagesB = await getMessagesBySessionId(db, sessionB.id);

    expect(messagesA).toHaveLength(2);
    expect(messagesA.every((m) => m.sessionId === sessionA.id)).toBe(true);

    expect(messagesB).toHaveLength(1);
    expect(messagesB[0].sessionId).toBe(sessionB.id);
  });

  it('returns all domain-typed ChatMessage fields', async () => {
    await insertTestCandidate(db, { slug: 'domain-check' });
    const session = await createSession(db, 'domain-check');
    await createMessage(db, session.id, 'ai', 'Test message');

    const [message] = await getMessagesBySessionId(db, session.id);

    // Should have exactly the domain fields
    expect(message).toHaveProperty('id');
    expect(message).toHaveProperty('sessionId');
    expect(message).toHaveProperty('role');
    expect(message).toHaveProperty('content');
    expect(message).toHaveProperty('timestamp');
    // Should NOT have extra database fields
    const keys = Object.keys(message);
    expect(keys).toHaveLength(5);
  });
});

describe('countMessagesBySessionId', () => {
  it('returns 0 for session with no messages', async () => {
    await insertTestCandidate(db, { slug: 'count-zero' });
    const session = await createSession(db, 'count-zero');

    const count = await countMessagesBySessionId(db, session.id);

    expect(count).toBe(0);
  });

  it('returns correct count for session with messages', async () => {
    await insertTestCandidate(db, { slug: 'count-many' });
    const session = await createSession(db, 'count-many');

    await createMessage(db, session.id, 'ai', 'First');
    await createMessage(db, session.id, 'candidate', 'Second');
    await createMessage(db, session.id, 'ai', 'Third');
    await createMessage(db, session.id, 'candidate', 'Fourth');
    await createMessage(db, session.id, 'ai', 'Fifth');

    const count = await countMessagesBySessionId(db, session.id);

    expect(count).toBe(5);
  });

  it('counts only messages for the specified session', async () => {
    await insertTestCandidate(db, { slug: 'count-a' });
    await insertTestCandidate(db, { slug: 'count-b' });
    const sessionA = await createSession(db, 'count-a');
    const sessionB = await createSession(db, 'count-b');

    await createMessage(db, sessionA.id, 'ai', 'A1');
    await createMessage(db, sessionA.id, 'candidate', 'A2');
    await createMessage(db, sessionA.id, 'ai', 'A3');
    await createMessage(db, sessionB.id, 'ai', 'B1');

    expect(await countMessagesBySessionId(db, sessionA.id)).toBe(3);
    expect(await countMessagesBySessionId(db, sessionB.id)).toBe(1);
  });
});
