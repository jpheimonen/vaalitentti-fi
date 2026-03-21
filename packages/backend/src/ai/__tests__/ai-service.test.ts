/**
 * Tests for the AI service layer.
 *
 * Tests the mock AI service, message conversion, error classification,
 * and streaming behavior.
 *
 * Pure unit tests — no real LLM API calls.
 */

import { describe, it, expect } from 'vitest';
import type { ChatMessage } from '@vaalitentti/shared';
import {
  createMockAIService,
  chatMessagesToModelMessages,
  buildTenttiSystemPrompt,
  AIProviderUnavailableError,
  AIRateLimitError,
  AIContentFilterError,
  AIMalformedResponseError,
} from '../ai-service.js';

// ─── chatMessagesToModelMessages ─────────────────────────────────────────────

describe('chatMessagesToModelMessages', () => {
  it('converts ai role to assistant role', () => {
    const messages: ChatMessage[] = [
      {
        id: '1',
        sessionId: 's1',
        role: 'ai',
        content: 'Hello!',
        timestamp: '2024-01-01T00:00:00Z',
      },
    ];

    const result = chatMessagesToModelMessages(messages);

    expect(result).toHaveLength(1);
    expect(result[0].role).toBe('assistant');
    expect(result[0].content).toBe('Hello!');
  });

  it('converts candidate role to user role', () => {
    const messages: ChatMessage[] = [
      {
        id: '1',
        sessionId: 's1',
        role: 'candidate',
        content: 'Hi!',
        timestamp: '2024-01-01T00:00:00Z',
      },
    ];

    const result = chatMessagesToModelMessages(messages);

    expect(result).toHaveLength(1);
    expect(result[0].role).toBe('user');
    expect(result[0].content).toBe('Hi!');
  });

  it('converts a full conversation correctly', () => {
    const messages: ChatMessage[] = [
      {
        id: '1',
        sessionId: 's1',
        role: 'ai',
        content: 'Welcome!',
        timestamp: '2024-01-01T10:00:00Z',
      },
      {
        id: '2',
        sessionId: 's1',
        role: 'candidate',
        content: 'Thanks!',
        timestamp: '2024-01-01T10:01:00Z',
      },
      {
        id: '3',
        sessionId: 's1',
        role: 'ai',
        content: 'What about taxes?',
        timestamp: '2024-01-01T10:02:00Z',
      },
      {
        id: '4',
        sessionId: 's1',
        role: 'candidate',
        content: 'I support higher taxes.',
        timestamp: '2024-01-01T10:03:00Z',
      },
    ];

    const result = chatMessagesToModelMessages(messages);

    expect(result).toHaveLength(4);
    expect(result[0].role).toBe('assistant');
    expect(result[1].role).toBe('user');
    expect(result[2].role).toBe('assistant');
    expect(result[3].role).toBe('user');
    expect(result[3].content).toBe('I support higher taxes.');
  });

  it('handles empty message array', () => {
    const result = chatMessagesToModelMessages([]);
    expect(result).toHaveLength(0);
  });
});

// ─── buildTenttiSystemPrompt ─────────────────────────────────────────────────

describe('buildTenttiSystemPrompt', () => {
  it('integrates personality config, candidate data, and language', () => {
    const personality = {
      name: 'Test',
      description: 'Test personality',
      systemPromptTemplate:
        'Interviewing {{candidateName}} from {{partyName}} in {{constituencyName}}.\n' +
        '{{vaalikoneAnswers}}\n{{candidateMetadata}}\n{{grillingRules}}\n{{guardrails}}\n' +
        'Language: {{language}}.',
      tone: { style: 'aggressive', formality: 'informal', directness: 'direct' },
      grillingRules: [{ id: 'rule1', description: 'Test rule.' }],
      guardrails: [{ id: 'guard1', description: 'Test guardrail.' }],
    };

    const candidate = {
      firstName: 'Anna',
      lastName: 'Korhonen',
      slug: 'anna-korhonen',
      partySlug: 'vihr',
      constituencySlug: 'tampere',
      incumbent: false,
      vaalikoneAnswers: [{ questionText: 'Question?', answer: 'Yes' }],
    };

    const prompt = buildTenttiSystemPrompt(personality, candidate, 'en', false);

    expect(prompt).toContain('Anna Korhonen');
    expect(prompt).toContain('vihr');
    expect(prompt).toContain('tampere');
    expect(prompt).toContain('Question?');
    expect(prompt).toContain('Test rule.');
    expect(prompt).toContain('Test guardrail.');
    expect(prompt).toContain('English');
  });
});

// ─── createMockAIService ─────────────────────────────────────────────────────

describe('createMockAIService', () => {
  it('streams the provided response text', async () => {
    const service = createMockAIService('Hello, candidate!');
    const result = service.generateResponse('system prompt', []);

    const chunks: string[] = [];
    for await (const chunk of result.textStream) {
      chunks.push(chunk);
    }

    expect(chunks.join('')).toBe('Hello, candidate!');
  });

  it('resolves fullText to the complete response', async () => {
    const service = createMockAIService('Complete response text.');
    const result = service.generateResponse('system prompt', []);

    const text = await result.fullText;
    expect(text).toBe('Complete response text.');
  });

  it('splits response into specified number of chunks', async () => {
    const service = createMockAIService('ABCDEF', { chunkCount: 3 });
    const result = service.generateResponse('system prompt', []);

    const chunks: string[] = [];
    for await (const chunk of result.textStream) {
      chunks.push(chunk);
    }

    expect(chunks.length).toBe(3);
    expect(chunks.join('')).toBe('ABCDEF');
  });

  it('simulates an error when configured', async () => {
    const error = new AIProviderUnavailableError();
    const service = createMockAIService('', { error });
    const result = service.generateResponse('system prompt', []);

    // textStream should throw
    await expect(async () => {
      for await (const _ of result.textStream) {
        // consume
      }
    }).rejects.toThrow(AIProviderUnavailableError);

    // fullText should reject
    await expect(result.fullText).rejects.toThrow(AIProviderUnavailableError);
  });

  it('simulates rate limit error', async () => {
    const error = new AIRateLimitError();
    const service = createMockAIService('', { error });
    const result = service.generateResponse('system prompt', []);

    await expect(result.fullText).rejects.toThrow(AIRateLimitError);
  });

  it('simulates content filter error', async () => {
    const error = new AIContentFilterError();
    const service = createMockAIService('', { error });
    const result = service.generateResponse('system prompt', []);

    await expect(result.fullText).rejects.toThrow(AIContentFilterError);
  });

  it('simulates malformed response error', async () => {
    const error = new AIMalformedResponseError();
    const service = createMockAIService('', { error });
    const result = service.generateResponse('system prompt', []);

    await expect(result.fullText).rejects.toThrow(AIMalformedResponseError);
  });

  it('uses default response text when none provided', async () => {
    const service = createMockAIService();
    const result = service.generateResponse('system prompt', []);
    const text = await result.fullText;
    expect(text).toBe('Mock AI response for testing.');
  });
});
