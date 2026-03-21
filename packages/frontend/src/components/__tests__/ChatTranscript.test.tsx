import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ChatTranscript } from '../ChatTranscript';
import type { ChatMessage } from '@vaalitentti/shared/types';

const messages: ChatMessage[] = [
  {
    id: 'msg-1',
    sessionId: 'sess-1',
    role: 'ai',
    content: 'Tell me about your tax policy.',
    timestamp: '2027-01-15T10:00:00Z',
  },
  {
    id: 'msg-2',
    sessionId: 'sess-1',
    role: 'candidate',
    content: 'I believe in progressive taxation.',
    timestamp: '2027-01-15T10:01:00Z',
  },
];

describe('ChatTranscript', () => {
  it('renders all messages', () => {
    render(<ChatTranscript messages={messages} />);

    expect(screen.getByText('Tell me about your tax policy.')).toBeDefined();
    expect(screen.getByText('I believe in progressive taxation.')).toBeDefined();
  });

  it('distinguishes AI and candidate messages with labels', () => {
    render(<ChatTranscript messages={messages} />);

    expect(screen.getByText('🎙️ AI INTERVIEWER')).toBeDefined();
    expect(screen.getByText('🗣️ CANDIDATE')).toBeDefined();
  });

  it('displays timestamps', () => {
    render(<ChatTranscript messages={messages} />);

    const timeElements = screen.getAllByRole('time');
    expect(timeElements).toHaveLength(2);
    expect(timeElements[0].getAttribute('datetime')).toBe('2027-01-15T10:00:00Z');
    expect(timeElements[1].getAttribute('datetime')).toBe('2027-01-15T10:01:00Z');
  });

  it('returns null for empty messages array', () => {
    const { container } = render(<ChatTranscript messages={[]} />);
    expect(container.innerHTML).toBe('');
  });
});
