/**
 * Unit tests for the chat Zustand store.
 *
 * Verifies chat state management: message addition, streaming state
 * transitions, error state, sendMessage integration, and initialization/reset.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ChatMessage } from '@vaalitentti/shared/types';
import type { SessionStatusResult } from '../lib/api-client';

// Mock localStorage (needed because chat store imports api-client which uses it)
const mockLocalStorage: Record<string, string> = {};
vi.stubGlobal('localStorage', {
  getItem: vi.fn((key: string) => mockLocalStorage[key] ?? null),
  setItem: vi.fn((key: string, value: string) => {
    mockLocalStorage[key] = value;
  }),
  removeItem: vi.fn((key: string) => {
    delete mockLocalStorage[key];
  }),
});

// Mock the api-client module so sendMessage/refreshSessionStatus can be tested
const mockSendMessageStreaming = vi.fn();
const mockGetStatus = vi.fn();

vi.mock('../lib/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api-client')>();
  return {
    ...actual,
    sendMessageStreaming: (...args: unknown[]) => mockSendMessageStreaming(...args),
    getStatus: (...args: unknown[]) => mockGetStatus(...args),
  };
});

import { useChatStore } from '../store/chat-store';

// ─── Test Data ──────────────────────────────────────────────────────

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: `msg-${Math.random().toString(36).slice(2)}`,
    sessionId: 'session-1',
    role: 'candidate',
    content: 'Test message',
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

function makeStatus(overrides: Partial<SessionStatusResult> = {}): SessionStatusResult {
  return {
    state: 'active',
    language: 'fi',
    createdAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    finalizedAt: null,
    finalizationReason: null,
    messageCount: 0,
    ...overrides,
  };
}

describe('Chat Store', () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    mockSendMessageStreaming.mockReset();
    mockGetStatus.mockReset();
  });

  afterEach(() => {
    Object.keys(mockLocalStorage).forEach((key) => delete mockLocalStorage[key]);
  });

  // ─── Initialization ─────────────────────────────────────────────

  describe('initialize', () => {
    it('sets messages and status from session data', () => {
      const messages = [
        makeMessage({ id: 'msg-1', role: 'ai', content: 'Hello candidate' }),
        makeMessage({ id: 'msg-2', role: 'candidate', content: 'Hello AI' }),
      ];
      const status = makeStatus({ messageCount: 2 });

      useChatStore.getState().initialize(messages, status);

      const state = useChatStore.getState();
      expect(state.messages).toHaveLength(2);
      expect(state.messages[0]!.id).toBe('msg-1');
      expect(state.messages[1]!.id).toBe('msg-2');
      expect(state.sessionStatus).toEqual(status);
    });

    it('resets streaming and error state on initialize', () => {
      const store = useChatStore.getState();
      store.startStreaming();
      store.appendStreamChunk('partial');
      store.setSendError('some error');

      store.initialize([], makeStatus());

      const state = useChatStore.getState();
      expect(state.isStreaming).toBe(false);
      expect(state.streamingContent).toBe('');
      expect(state.error).toBeNull();
      expect(state.errorType).toBeNull();
      expect(state.isSending).toBe(false);
    });
  });

  // ─── Input Text ─────────────────────────────────────────────────

  describe('setInputText', () => {
    it('updates the input text', () => {
      useChatStore.getState().setInputText('Hello world');
      expect(useChatStore.getState().inputText).toBe('Hello world');
    });
  });

  // ─── Sending Messages ──────────────────────────────────────────

  describe('sending flow', () => {
    it('startSending sets isSending and clears errors', () => {
      useChatStore.getState().setSendError('previous error');
      useChatStore.getState().startSending();

      const state = useChatStore.getState();
      expect(state.isSending).toBe(true);
      expect(state.error).toBeNull();
      expect(state.errorType).toBeNull();
    });

    it('addCandidateMessage appends message, clears input, stops sending', () => {
      useChatStore.getState().setInputText('My response');
      useChatStore.getState().startSending();

      const msg = makeMessage({ id: 'candidate-1', role: 'candidate', content: 'My response' });
      useChatStore.getState().addCandidateMessage(msg);

      const state = useChatStore.getState();
      expect(state.messages).toHaveLength(1);
      expect(state.messages[0]!.content).toBe('My response');
      expect(state.inputText).toBe('');
      expect(state.isSending).toBe(false);
    });
  });

  // ─── Streaming State Transitions ───────────────────────────────

  describe('streaming flow', () => {
    it('startStreaming resets streaming content and errors', () => {
      useChatStore.getState().setStreamError('old error');
      useChatStore.getState().startStreaming();

      const state = useChatStore.getState();
      expect(state.isStreaming).toBe(true);
      expect(state.streamingContent).toBe('');
      expect(state.error).toBeNull();
      expect(state.errorType).toBeNull();
    });

    it('appendStreamChunk accumulates content', () => {
      useChatStore.getState().startStreaming();
      useChatStore.getState().appendStreamChunk('Hello ');
      useChatStore.getState().appendStreamChunk('world');

      expect(useChatStore.getState().streamingContent).toBe('Hello world');
    });

    it('finishStreaming adds message and resets streaming state', () => {
      useChatStore.getState().startStreaming();
      useChatStore.getState().appendStreamChunk('Full response');

      const aiMsg = makeMessage({ id: 'ai-1', role: 'ai', content: 'Full response' });
      useChatStore.getState().finishStreaming(aiMsg);

      const state = useChatStore.getState();
      expect(state.isStreaming).toBe(false);
      expect(state.streamingContent).toBe('');
      expect(state.messages).toHaveLength(1);
      expect(state.messages[0]!.role).toBe('ai');
      expect(state.messages[0]!.content).toBe('Full response');
    });

    it('full send → stream → finish cycle', () => {
      const store = useChatStore.getState();

      // 1. Candidate starts sending
      store.setInputText('My question');
      store.startSending();
      expect(useChatStore.getState().isSending).toBe(true);

      // 2. Candidate message confirmed
      const candidateMsg = makeMessage({
        id: 'c-1',
        role: 'candidate',
        content: 'My question',
      });
      store.addCandidateMessage(candidateMsg);
      expect(useChatStore.getState().messages).toHaveLength(1);
      expect(useChatStore.getState().isSending).toBe(false);

      // 3. AI starts streaming
      store.startStreaming();
      expect(useChatStore.getState().isStreaming).toBe(true);

      // 4. AI sends chunks
      store.appendStreamChunk('Well, ');
      store.appendStreamChunk('let me ');
      store.appendStreamChunk('explain.');
      expect(useChatStore.getState().streamingContent).toBe('Well, let me explain.');

      // 5. AI finishes
      const aiMsg = makeMessage({
        id: 'ai-1',
        role: 'ai',
        content: 'Well, let me explain.',
      });
      store.finishStreaming(aiMsg);

      const finalState = useChatStore.getState();
      expect(finalState.messages).toHaveLength(2);
      expect(finalState.isStreaming).toBe(false);
      expect(finalState.streamingContent).toBe('');
      expect(finalState.inputText).toBe('');
      expect(finalState.isSending).toBe(false);
    });
  });

  // ─── Error State ──────────────────────────────────────────────

  describe('error handling', () => {
    it('setSendError stores error with send type and stops sending', () => {
      useChatStore.getState().startSending();
      useChatStore.getState().setSendError('Network failed');

      const state = useChatStore.getState();
      expect(state.error).toBe('Network failed');
      expect(state.errorType).toBe('send');
      expect(state.isSending).toBe(false);
    });

    it('setStreamError stores error with stream type and stops streaming', () => {
      useChatStore.getState().startStreaming();
      useChatStore.getState().appendStreamChunk('partial');
      useChatStore.getState().setStreamError('Provider unavailable');

      const state = useChatStore.getState();
      expect(state.error).toBe('Provider unavailable');
      expect(state.errorType).toBe('stream');
      expect(state.isStreaming).toBe(false);
      expect(state.streamingContent).toBe('');
    });

    it('clearError removes error and error type', () => {
      useChatStore.getState().setSendError('some error');
      useChatStore.getState().clearError();

      const state = useChatStore.getState();
      expect(state.error).toBeNull();
      expect(state.errorType).toBeNull();
    });
  });

  // ─── Session Status ───────────────────────────────────────────

  describe('session status', () => {
    it('updateSessionStatus updates cached status', () => {
      const status = makeStatus({ messageCount: 5 });
      useChatStore.getState().updateSessionStatus(status);

      expect(useChatStore.getState().sessionStatus).toEqual(status);
    });
  });

  // ─── sendMessage (integrated action) ────────────────────────

  describe('sendMessage', () => {
    it('does nothing if content is empty or whitespace', async () => {
      await useChatStore.getState().sendMessage('   ');
      expect(mockSendMessageStreaming).not.toHaveBeenCalled();
      expect(useChatStore.getState().isSending).toBe(false);
    });

    it('does nothing if already streaming', async () => {
      useChatStore.getState().startStreaming();
      await useChatStore.getState().sendMessage('test');
      expect(mockSendMessageStreaming).not.toHaveBeenCalled();
    });

    it('does nothing if already sending', async () => {
      useChatStore.getState().startSending();
      await useChatStore.getState().sendMessage('test');
      expect(mockSendMessageStreaming).not.toHaveBeenCalled();
    });

    it('clears input and transitions through send → stream → finish', async () => {
      useChatStore.getState().setInputText('My question');

      mockSendMessageStreaming.mockImplementation(
        async (
          _content: string,
          callbacks: {
            onCandidateMessage: (m: ChatMessage) => void;
            onTextDelta: (c: string) => void;
            onFinish: (m: ChatMessage) => void;
          },
        ) => {
          const candidateMsg = makeMessage({
            id: 'c-1',
            role: 'candidate',
            content: 'My question',
          });
          callbacks.onCandidateMessage(candidateMsg);
          callbacks.onTextDelta('Response');
          const aiMsg = makeMessage({ id: 'ai-1', role: 'ai', content: 'Response' });
          callbacks.onFinish(aiMsg);
        },
      );

      await useChatStore.getState().sendMessage('My question');

      const state = useChatStore.getState();
      expect(state.messages).toHaveLength(2);
      expect(state.messages[0]!.role).toBe('candidate');
      expect(state.messages[1]!.role).toBe('ai');
      expect(state.isStreaming).toBe(false);
      expect(state.isSending).toBe(false);
      expect(state.inputText).toBe('');
    });

    it('restores input text on network error (send failure)', async () => {
      mockSendMessageStreaming.mockRejectedValue(new Error('Network error'));

      await useChatStore.getState().sendMessage('My question');

      const state = useChatStore.getState();
      expect(state.error).toBe('Failed to send message');
      expect(state.errorType).toBe('send');
      expect(state.inputText).toBe('My question');
      expect(state.isSending).toBe(false);
    });

    it('handles stream error via onError callback', async () => {
      mockSendMessageStreaming.mockImplementation(
        async (
          _content: string,
          callbacks: { onCandidateMessage: (m: ChatMessage) => void; onError: (e: string) => void },
        ) => {
          const candidateMsg = makeMessage({ id: 'c-1', role: 'candidate', content: 'test' });
          callbacks.onCandidateMessage(candidateMsg);
          callbacks.onError('Provider unavailable');
        },
      );

      await useChatStore.getState().sendMessage('test');

      const state = useChatStore.getState();
      expect(state.error).toBe('Provider unavailable');
      expect(state.errorType).toBe('stream');
      expect(state.messages).toHaveLength(1);
    });

    it('restores input and marks send error when onError fires before candidate message', async () => {
      mockSendMessageStreaming.mockImplementation(
        async (_content: string, callbacks: { onError: (e: string) => void }) => {
          // Backend sends error before confirming candidate message
          callbacks.onError('AI processing failed');
        },
      );

      await useChatStore.getState().sendMessage('My question');

      const state = useChatStore.getState();
      expect(state.error).toBe('AI processing failed');
      expect(state.errorType).toBe('send');
      expect(state.inputText).toBe('My question');
      expect(state.isSending).toBe(false);
      expect(state.isStreaming).toBe(false);
      expect(state.messages).toHaveLength(0);
    });
  });

  // ─── refreshSessionStatus ─────────────────────────────────────

  describe('refreshSessionStatus', () => {
    it('updates session status from backend', async () => {
      const status = makeStatus({ messageCount: 5 });
      mockGetStatus.mockResolvedValue(status);

      await useChatStore.getState().refreshSessionStatus();

      expect(useChatStore.getState().sessionStatus).toEqual(status);
    });

    it('silently ignores errors', async () => {
      mockGetStatus.mockRejectedValue(new Error('Network error'));

      await useChatStore.getState().refreshSessionStatus();

      expect(useChatStore.getState().sessionStatus).toBeNull();
    });

    it('does not overwrite status when backend returns null', async () => {
      const existing = makeStatus({ messageCount: 3 });
      useChatStore.getState().updateSessionStatus(existing);
      mockGetStatus.mockResolvedValue(null);

      await useChatStore.getState().refreshSessionStatus();

      expect(useChatStore.getState().sessionStatus).toEqual(existing);
    });
  });

  // ─── Reset ────────────────────────────────────────────────────

  describe('reset', () => {
    it('resets all state to initial values', () => {
      const store = useChatStore.getState();
      store.initialize([makeMessage({ id: 'msg-1' })], makeStatus({ messageCount: 1 }));
      store.setInputText('in progress');
      store.startStreaming();
      store.appendStreamChunk('partial');
      store.setSendError('error');

      store.reset();

      const state = useChatStore.getState();
      expect(state.messages).toHaveLength(0);
      expect(state.isStreaming).toBe(false);
      expect(state.streamingContent).toBe('');
      expect(state.inputText).toBe('');
      expect(state.isSending).toBe(false);
      expect(state.error).toBeNull();
      expect(state.errorType).toBeNull();
      expect(state.sessionStatus).toBeNull();
    });
  });
});
