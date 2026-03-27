/**
 * Data access layer — Chat Message operations.
 *
 * All functions return domain-typed ChatMessage objects from @vaalitentti/shared,
 * not raw database rows.
 */

import { eq, asc, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ChatMessage, MessageRole } from '@vaalitentti/shared';
import { chatMessages } from '../schema.js';

/**
 * Convert a raw database row to a domain-typed ChatMessage.
 */
function toDomainMessage(row: typeof chatMessages.$inferSelect): ChatMessage {
  return {
    id: row.id,
    sessionId: row.sessionId,
    role: row.role as MessageRole,
    content: row.content,
    timestamp: row.timestamp.toISOString(),
  };
}

/**
 * Create a new chat message.
 */
export async function createMessage(
  db: NodePgDatabase,
  sessionId: string,
  role: MessageRole,
  content: string,
): Promise<ChatMessage> {
  const [row] = await db
    .insert(chatMessages)
    .values({
      sessionId,
      role,
      content,
    })
    .returning();

  return toDomainMessage(row);
}

/**
 * Retrieve all messages for a session in chronological order.
 */
export async function getMessagesBySessionId(
  db: NodePgDatabase,
  sessionId: string,
): Promise<ChatMessage[]> {
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(asc(chatMessages.timestamp));

  return rows.map(toDomainMessage);
}

/**
 * Count messages in a session.
 */
export async function countMessagesBySessionId(
  db: NodePgDatabase,
  sessionId: string,
): Promise<number> {
  const [result] = await db
    .select({ count: count() })
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId));

  return result?.count ?? 0;
}
