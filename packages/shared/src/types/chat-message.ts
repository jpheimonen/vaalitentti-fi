/**
 * Chat message types — individual messages within a tentti session.
 */

/** Who sent the message. */
export type MessageRole = 'ai' | 'candidate';

/** A single message in a tentti session. */
export interface ChatMessage {
  /** Unique message identifier. */
  id: string;

  /** ID of the tentti session this message belongs to. */
  sessionId: string;

  /** Who sent this message. */
  role: MessageRole;

  /** The message text content. */
  content: string;

  /** ISO 8601 timestamp when the message was sent or generated. */
  timestamp: string;
}
