'use client';

import type { ChatMessage } from '@vaalitentti/shared/types';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { MarkdownText } from './MarkdownText';

// Ensure i18n is initialized
initI18n();

/**
 * Props for the ChatTranscript component.
 */
export interface ChatTranscriptProps {
  /** The messages to render, in chronological order. */
  messages: ChatMessage[];
}

/**
 * Chat transcript component — renders a tentti chat transcript.
 *
 * Clear visual distinction between AI messages (authoritative, aggressive)
 * and candidate messages (neutral, distinct).
 * Full messages displayed — no truncation. Timestamps on each message.
 *
 * Reused on candidate pages (step 013), portal read-only (step 016),
 * and live chat display (step 017).
 */
export function ChatTranscript({ messages }: ChatTranscriptProps) {
  if (messages.length === 0) {
    return null;
  }

  return (
    <div className="space-y-0">
      {messages.map((message) => (
        <ChatMessageBubble key={message.id} message={message} />
      ))}
    </div>
  );
}

/**
 * Individual chat message — styled differently for AI vs. candidate.
 */
function ChatMessageBubble({ message }: { message: ChatMessage }) {
  const isAI = message.role === 'ai';

  const timestamp = formatTimestamp(message.timestamp);

  return (
    <div
      className={`border-b-[2px] border-brutal-gray p-4 md:p-6 ${
        isAI
          ? 'border-l-[4px] border-l-accent-red bg-brutal-darker'
          : 'border-l-[4px] border-l-accent-blue bg-brutal-dark'
      }`}
    >
      {/* Role label + timestamp */}
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <span
          className={`text-xs font-bold uppercase tracking-widest ${
            isAI ? 'text-accent-red' : 'text-accent-blue'
          }`}
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {isAI ? t('chatTranscript.aiLabel') : t('chatTranscript.candidateLabel')}
        </span>
        <time
          dateTime={message.timestamp}
          className="flex-shrink-0 text-xs text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {timestamp}
        </time>
      </div>

      {/* Message content — full text, no truncation */}
      {isAI ? (
        <MarkdownText
          content={message.content}
          className="text-base font-bold leading-relaxed text-brutal-light md:text-lg"
        />
      ) : (
        <div
          className="whitespace-pre-wrap text-base leading-relaxed text-brutal-light md:text-lg"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {message.content}
        </div>
      )}
    </div>
  );
}

/**
 * Format an ISO 8601 timestamp for display.
 * Returns a human-readable date and time string.
 */
function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    if (isNaN(date.getTime())) {
      return iso;
    }
    return date.toLocaleString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
