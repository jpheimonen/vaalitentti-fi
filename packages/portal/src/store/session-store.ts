/**
 * Session store — manages the candidate's tentti session state.
 *
 * Drives the portal's routing: which screen to show is determined
 * by the session state (no session → start, active → chat, finalized → completed).
 *
 * Fetches status from the backend on initialization and after actions.
 */

import { create } from 'zustand';
import type { TenttiSession, ChatMessage } from '@vaalitentti/shared/types';
import type { SupportedLanguage } from '@vaalitentti/shared/constants';
import { SESSION_STATES } from '@vaalitentti/shared/constants';
import {
  getStatus,
  startTenttiStreaming,
  resumeSession as apiResume,
  endSession as apiEnd,
  ApiError,
  type SessionStatusResult,
} from '@/lib/api-client';
import { useChatStore } from '@/store/chat-store';

/** The screen the portal should display. */
export type PortalScreen = 'loading' | 'start' | 'chat' | 'completed';

export interface SessionStoreState {
  /** Current screen to display. */
  screen: PortalScreen;

  /** Session status from the backend (lightweight, no messages). */
  status: SessionStatusResult | null;

  /** Full session object (available after start/resume). */
  session: TenttiSession | null;

  /** Chat messages (available after start/resume). */
  messages: ChatMessage[];

  /** Whether an async operation is in progress. */
  loading: boolean;

  /** Error message from the last operation. */
  error: string | null;

  /** Check session status and determine which screen to show. */
  checkStatus: () => Promise<void>;

  /** Start a new tentti session. */
  startSession: (language: SupportedLanguage) => Promise<void>;

  /** Resume an existing active session (load messages). */
  resumeSession: () => Promise<void>;

  /** End the active session. */
  endSession: () => Promise<void>;

  /** Clear the session state (e.g., on auth change). */
  reset: () => void;

  /** Set error message. */
  setError: (error: string | null) => void;
}

/**
 * Determine which screen to show based on session status.
 */
export function screenForStatus(status: SessionStatusResult | null): PortalScreen {
  if (!status) return 'start';

  switch (status.state) {
    case SESSION_STATES.ACTIVE:
      return 'chat';
    case SESSION_STATES.FINALIZED_BY_CANDIDATE:
    case SESSION_STATES.TIMED_OUT_RESPONSE:
    case SESSION_STATES.TIMED_OUT_HARD_LIMIT:
      return 'completed';
    default:
      return 'start';
  }
}

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  screen: 'loading',
  status: null,
  session: null,
  messages: [],
  loading: false,
  error: null,

  checkStatus: async () => {
    set({ loading: true, error: null });
    try {
      const status = await getStatus();
      const screen = screenForStatus(status);
      set({ status, screen, loading: false });
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Failed to check session status';
      set({ error: message, loading: false, screen: 'start' });
    }
  },

  startSession: async (language: SupportedLanguage) => {
    set({ loading: true, error: null });

    const chatStore = useChatStore.getState();

    try {
      await startTenttiStreaming(language, {
        onSession: (session) => {
          const status: SessionStatusResult = {
            state: session.state,
            language: session.language,
            createdAt: session.createdAt,
            lastActivityAt: session.lastActivityAt,
            finalizedAt: session.finalizedAt,
            finalizationReason: session.finalizationReason,
            messageCount: 0,
          };
          set({
            session,
            messages: [],
            screen: 'chat',
            loading: false,
            status,
          });
          // Initialize chat store and start streaming indicator
          chatStore.initialize([], status);
          chatStore.startStreaming();
        },
        onTextDelta: (chunk) => {
          chatStore.appendStreamChunk(chunk);
        },
        onFinish: (message) => {
          chatStore.finishStreaming(message);
          // Update session store messages too
          set((state) => ({
            messages: [...state.messages, message],
          }));
        },
        onError: (errorMsg) => {
          chatStore.setStreamError(errorMsg);
        },
      });
    } catch (error) {
      if (error instanceof ApiError && error.type === 'conflict') {
        // Session already exists — re-check status to route correctly
        await get().checkStatus();
        return;
      }
      const message =
        error instanceof ApiError
          ? error.message
          : 'Failed to start tentti';
      set({ error: message, loading: false });
    }
  },

  resumeSession: async () => {
    set({ loading: true, error: null });
    try {
      const result = await apiResume();
      if (result.session) {
        // Keep the current screen — this may be called from chat or completed
        set({
          session: result.session,
          messages: result.messages,
          loading: false,
        });
      } else {
        // No session to resume — go to start
        set({ screen: 'start', loading: false });
      }
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Failed to resume session';
      set({ error: message, loading: false });
    }
  },

  endSession: async () => {
    set({ loading: true, error: null });
    try {
      const result = await apiEnd();
      set({
        session: result.session,
        screen: 'completed',
        loading: false,
        status: {
          state: result.session.state,
          language: result.session.language,
          createdAt: result.session.createdAt,
          lastActivityAt: result.session.lastActivityAt,
          finalizedAt: result.session.finalizedAt,
          finalizationReason: result.session.finalizationReason,
          messageCount: get().messages.length,
        },
      });
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Failed to end session';
      set({ error: message, loading: false });
    }
  },

  reset: () => {
    set({
      screen: 'loading',
      status: null,
      session: null,
      messages: [],
      loading: false,
      error: null,
    });
  },

  setError: (error: string | null) => {
    set({ error });
  },
}));
