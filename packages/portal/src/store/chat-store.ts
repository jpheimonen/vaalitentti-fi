/**
 * Chat store — manages the live chat state during an active tentti session.
 *
 * Separated from the session store to keep chat-specific concerns (streaming,
 * input state, error recovery) isolated. The session store handles lifecycle
 * (start, resume, end), while this store handles the real-time chat experience.
 *
 * State includes:
 * - Messages: the full message list, updated in real-time
 * - Streaming: whether the AI is currently generating, with partial content
 * - Input: current text and enabled/disabled state
 * - Error: last error from send or stream failure
 * - Session metadata: cached status info (duration, message count, timeouts)
 */

import { create } from 'zustand';
import type { ChatMessage } from '@vaalitentti/shared/types';
import {
  sendMessageStreaming,
  getStatus,
  ApiError,
  type SessionStatusResult,
} from '@/lib/api-client';

// ─── Types ──────────────────────────────────────────────────────────

export interface ChatStoreState {
  /** All messages in the current session, in chronological order. */
  messages: ChatMessage[];

  /** Whether the AI is currently streaming a response. */
  isStreaming: boolean;

  /** Partial content from the currently streaming AI response. */
  streamingContent: string;

  /** Current text in the message input. */
  inputText: string;

  /** Whether a message is currently being sent (before streaming starts). */
  isSending: boolean;

  /** Error from the last message send or AI response stream. */
  error: string | null;

  /** Whether the error is a send error (message stayed in input) vs stream error. */
  errorType: 'send' | 'stream' | null;

  /** Cached session status info (updated periodically). */
  sessionStatus: SessionStatusResult | null;

  // ─── Actions ────────────────────────────────────────────────────

  /** Initialize the store with messages and status from session load. */
  initialize: (messages: ChatMessage[], status: SessionStatusResult | null) => void;

  /** Send a candidate message and stream the AI response via SSE. */
  sendMessage: (content: string) => Promise<void>;

  /** Set the input text. */
  setInputText: (text: string) => void;

  /** Mark the start of sending a message (disables input). */
  startSending: () => void;

  /** Add the candidate's sent message to the list and clear input. */
  addCandidateMessage: (message: ChatMessage) => void;

  /** Mark the start of AI streaming. */
  startStreaming: () => void;

  /** Append a text chunk to the streaming content. */
  appendStreamChunk: (chunk: string) => void;

  /** Complete the AI stream: add the final message and reset streaming state. */
  finishStreaming: (message: ChatMessage) => void;

  /** Handle a send error (message stays in input for retry). */
  setSendError: (error: string) => void;

  /** Handle a stream error (AI response failed). */
  setStreamError: (error: string) => void;

  /** Clear the current error. */
  clearError: () => void;

  /** Update the cached session status. */
  updateSessionStatus: (status: SessionStatusResult) => void;

  /** Refresh session status from the backend. */
  refreshSessionStatus: () => Promise<void>;

  /** Reset the store (on session end or auth change). */
  reset: () => void;
}

const initialState = {
  messages: [] as ChatMessage[],
  isStreaming: false,
  streamingContent: '',
  inputText: '',
  isSending: false,
  error: null as string | null,
  errorType: null as 'send' | 'stream' | null,
  sessionStatus: null as SessionStatusResult | null,
};

export const useChatStore = create<ChatStoreState>((set, get) => ({
  ...initialState,

  initialize: (messages, status) => {
    set({
      messages,
      sessionStatus: status,
      isStreaming: false,
      streamingContent: '',
      inputText: '',
      isSending: false,
      error: null,
      errorType: null,
    });
  },

  sendMessage: async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || get().isStreaming || get().isSending) return;

    // Save the input text in case we need to restore it on error
    const savedInput = trimmed;

    // Clear error, disable input, mark sending
    set({
      isSending: true,
      inputText: '',
      error: null,
      errorType: null,
    });

    try {
      await sendMessageStreaming(trimmed, {
        onCandidateMessage: (message) => {
          // Server confirmed the message — add to list, start streaming
          set((state) => ({
            messages: [...state.messages, message],
            isSending: false,
            isStreaming: true,
            streamingContent: '',
          }));
        },
        onTextDelta: (chunk) => {
          set((state) => ({
            streamingContent: state.streamingContent + chunk,
          }));
        },
        onFinish: (message) => {
          set((state) => ({
            messages: [...state.messages, message],
            isStreaming: false,
            streamingContent: '',
          }));
        },
        onError: (errorMsg) => {
          const currentState = get();
          if (currentState.isSending) {
            // Error arrived before candidate message was confirmed —
            // restore the input text so the user can retry
            set({
              isSending: false,
              isStreaming: false,
              streamingContent: '',
              inputText: savedInput,
              error: errorMsg,
              errorType: 'send',
            });
          } else {
            // Candidate message was sent, but AI response stream failed
            set({
              isSending: false,
              isStreaming: false,
              streamingContent: '',
              error: errorMsg,
              errorType: 'stream',
            });
          }
        },
      });
    } catch (error) {
      // If the candidate message was never confirmed by the server,
      // this is a send error — restore the input text
      const state = get();
      const wasSending = state.isSending;
      const errorMessage =
        error instanceof ApiError
          ? error.message
          : 'Failed to send message';

      if (wasSending) {
        // Message never made it to the server — restore input for retry
        set({
          isSending: false,
          isStreaming: false,
          streamingContent: '',
          inputText: savedInput,
          error: errorMessage,
          errorType: 'send',
        });
      } else {
        // Message was sent but stream failed
        set({
          isSending: false,
          isStreaming: false,
          streamingContent: '',
          error: errorMessage,
          errorType: 'stream',
        });
      }
    }
  },

  setInputText: (text) => {
    set({ inputText: text });
  },

  startSending: () => {
    set({ isSending: true, error: null, errorType: null });
  },

  addCandidateMessage: (message) => {
    set((state) => ({
      messages: [...state.messages, message],
      inputText: '',
      isSending: false,
    }));
  },

  startStreaming: () => {
    set({ isStreaming: true, streamingContent: '', error: null, errorType: null });
  },

  appendStreamChunk: (chunk) => {
    set((state) => ({
      streamingContent: state.streamingContent + chunk,
    }));
  },

  finishStreaming: (message) => {
    set((state) => ({
      messages: [...state.messages, message],
      isStreaming: false,
      streamingContent: '',
    }));
  },

  setSendError: (error) => {
    set({ isSending: false, error, errorType: 'send' });
  },

  setStreamError: (error) => {
    set({ isStreaming: false, streamingContent: '', error, errorType: 'stream' });
  },

  clearError: () => {
    set({ error: null, errorType: null });
  },

  updateSessionStatus: (status) => {
    set({ sessionStatus: status });
  },

  refreshSessionStatus: async () => {
    try {
      const status = await getStatus();
      if (status) {
        set({ sessionStatus: status });
      }
    } catch {
      // Silently fail — session info is non-critical
    }
  },

  reset: () => {
    set({ ...initialState });
  },
}));
