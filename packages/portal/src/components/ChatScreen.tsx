/**
 * Chat screen — the core interactive tentti experience.
 *
 * Displays the full message history with AI/candidate distinction,
 * streams AI responses in real-time via SSE, manages input state
 * (disabled during streaming), auto-scrolls, shows session info,
 * and provides end session control with confirmation.
 *
 * All state is managed via the chat Zustand store (chat-store.ts).
 * The session store handles lifecycle (start/resume/end).
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import type { ChatMessage } from '@vaalitentti/shared/types';
import { useSessionStore } from '@/store/session-store';
import { useChatStore } from '@/store/chat-store';
import {
  resumeSession as apiResume,
  type SessionStatusResult,
} from '@/lib/api-client';
import { useAutoScroll } from '@/hooks/useAutoScroll';
import { LoadingBlock } from './LoadingBlock';

// Timeout constants (matching backend configuration)
const RESPONSE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const HARD_LIMIT_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

initI18n();

export function ChatScreen() {
  const sessionMessages = useSessionStore((s) => s.messages);
  const sessionStatus = useSessionStore((s) => s.status);
  const sessionLoading = useSessionStore((s) => s.loading);
  const endSession = useSessionStore((s) => s.endSession);
  const resumeSession = useSessionStore((s) => s.resumeSession);

  const messages = useChatStore((s) => s.messages);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const streamingContent = useChatStore((s) => s.streamingContent);
  const inputText = useChatStore((s) => s.inputText);
  const isSending = useChatStore((s) => s.isSending);
  const error = useChatStore((s) => s.error);
  const errorType = useChatStore((s) => s.errorType);
  const chatStatus = useChatStore((s) => s.sessionStatus);
  const initialize = useChatStore((s) => s.initialize);
  const setInputText = useChatStore((s) => s.setInputText);
  const chatSendMessage = useChatStore((s) => s.sendMessage);
  const clearError = useChatStore((s) => s.clearError);
  const refreshSessionStatus = useChatStore((s) => s.refreshSessionStatus);

  const [showConfirm, setShowConfirm] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const initRef = useRef(false);

  // Auto-scroll: re-trigger on messages change and streaming content growth
  const { containerRef, bottomRef } = useAutoScroll([
    messages.length,
    streamingContent,
  ]);

  // Initialize chat store from session store data (resume flow)
  // For streaming start flow, chat store is initialized by the session store directly
  useEffect(() => {
    if (!initRef.current && sessionMessages.length > 0) {
      initialize(sessionMessages, sessionStatus);
      initRef.current = true;
    } else if (!initRef.current && messages.length > 0) {
      // Chat store already has messages (from streaming start flow)
      initRef.current = true;
    }
  }, [sessionMessages, sessionStatus, initialize, messages.length]);

  // Resume session on mount to load message history if chat store is empty
  useEffect(() => {
    if (messages.length === 0 && sessionMessages.length === 0 && !isStreaming) {
      resumeSession();
    }
  }, []); // eslint-disable-line

  // Periodically refresh session status
  useEffect(() => {
    refreshSessionStatus();
    const interval = setInterval(refreshSessionStatus, 60_000);
    return () => clearInterval(interval);
  }, [refreshSessionStatus]);

  // Reconnection: re-fetch full history on visibility change (tab refocus)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isStreaming) {
        // Re-fetch full session to catch any messages we missed while away
        apiResume()
          .then((result) => {
            if (result.session && result.messages.length > 0) {
              useChatStore.getState().initialize(
                result.messages,
                useChatStore.getState().sessionStatus,
              );
            }
          })
          .catch(() => {
            // Silently ignore reconnection errors
          });
        refreshSessionStatus();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isStreaming, refreshSessionStatus]);

  // Handle sending a message — delegates to chat store
  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || isSending || isStreaming) return;
    await chatSendMessage(text);
    refreshSessionStatus();
  }, [inputText, isSending, isStreaming, chatSendMessage, refreshSessionStatus]);

  // Handle keyboard events in textarea
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  // Auto-resize textarea
  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInputText(e.target.value);
      // Auto-resize
      const textarea = e.target;
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
    },
    [setInputText],
  );

  // Handle end session
  const handleEnd = useCallback(() => {
    setShowConfirm(false);
    endSession();
  }, [endSession]);

  // Show loading if ending session
  if (sessionLoading) {
    return <LoadingBlock message={t('portal.status.endingSession')} />;
  }

  const inputDisabled = isStreaming || isSending;
  const displayStatus = chatStatus || sessionStatus;

  return (
    <div className="flex h-[calc(100vh-130px)] flex-col">
      {/* Session info bar */}
      <SessionInfoBar status={displayStatus} messageCount={messages.length} />

      {/* Messages area (scrollable) */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto"
        data-testid="chat-messages-container"
      >
        <div className="mx-auto max-w-3xl">
          {/* Message list */}
          {messages.map((message) => (
            <ChatMessageBubble key={message.id} message={message} />
          ))}

          {/* Currently streaming AI message */}
          {isStreaming && streamingContent && (
            <StreamingMessage content={streamingContent} />
          )}

          {/* Streaming indicator (no content yet) */}
          {isStreaming && !streamingContent && <StreamingIndicator />}

          {/* Error display */}
          {error && (
            <ChatError
              error={error}
              errorType={errorType}
              onClear={clearError}
            />
          )}

          {/* Bottom sentinel for auto-scroll */}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input area */}
      <div className="border-t-[3px] border-brutal-gray bg-brutal-darker">
        <div className="mx-auto max-w-3xl p-4">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder={t('portal.chat.inputPlaceholder')}
                disabled={inputDisabled}
                rows={1}
                className="w-full resize-none border-[3px] border-brutal-gray bg-brutal-dark p-3 text-base text-brutal-light placeholder-brutal-muted outline-none transition-colors focus:border-accent-blue disabled:cursor-not-allowed disabled:opacity-40"
                style={{ fontFamily: 'var(--font-body)', maxHeight: '200px' }}
                data-testid="chat-input"
              />
            </div>
            <button
              onClick={handleSend}
              disabled={inputDisabled || !inputText.trim()}
              className="self-end border-[3px] border-accent-blue px-6 py-3 text-sm font-bold uppercase tracking-wider text-accent-blue transition-colors hover:bg-accent-blue hover:text-brutal-black disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-accent-blue"
              data-testid="chat-send-button"
            >
              {isSending ? t('portal.chat.sending') : t('portal.chat.sendButton')}
            </button>
          </div>
          <p className="mt-1 text-xs text-brutal-muted">
            {t('portal.chat.enterToSend')}
          </p>
        </div>
      </div>

      {/* End session control (fixed bottom-right) */}
      <EndSessionControl
        showConfirm={showConfirm}
        onShowConfirm={() => setShowConfirm(true)}
        onConfirm={handleEnd}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────

/** Session info bar at the top of the chat — shows duration, message count, timeout info. */
function SessionInfoBar({
  status,
  messageCount,
}: {
  status: SessionStatusResult | null;
  messageCount: number;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Update "now" every 30 seconds for live duration/timeout display
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  if (!status) return null;

  const createdAt = new Date(status.createdAt).getTime();
  const lastActivityAt = new Date(status.lastActivityAt).getTime();
  const duration = now - createdAt;
  const responseTimeLeft = Math.max(0, RESPONSE_TIMEOUT_MS - (now - lastActivityAt));
  const hardTimeLeft = Math.max(0, HARD_LIMIT_MS - (now - createdAt));
  const displayCount = messageCount || status.messageCount;

  return (
    <div
      className="border-b-[3px] border-brutal-gray bg-brutal-darker"
      data-testid="session-info-bar"
    >
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
        {/* Left: active indicator + duration */}
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 bg-accent-green brutal-pulse" />
          <span className="text-xs font-bold uppercase tracking-widest text-accent-green">
            {t('portal.session.active')}
          </span>
          <span className="text-xs text-brutal-muted" data-testid="session-duration">
            {t('portal.chat.duration', undefined, { duration: formatDurationMs(duration) })}
          </span>
        </div>

        {/* Right: message count + timeout info */}
        <div className="flex items-center gap-4 text-xs text-brutal-muted">
          <span data-testid="session-message-count">
            {t('portal.chat.messageCount', undefined, {
              count: String(displayCount),
            })}
          </span>
          <span data-testid="session-response-timeout">
            {t('portal.chat.responseTimeout', undefined, {
              remaining: formatDurationMs(responseTimeLeft),
            })}
          </span>
          <span data-testid="session-hard-limit">
            {t('portal.chat.hardLimit', undefined, {
              remaining: formatDurationMs(hardTimeLeft),
            })}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Individual chat message bubble. */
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
      data-testid={`chat-message-${message.role}`}
    >
      {/* Role label + timestamp */}
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <span
          className={`text-xs font-bold uppercase tracking-widest ${
            isAI ? 'text-accent-red' : 'text-accent-blue'
          }`}
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {isAI ? t('portal.chat.ai') : t('portal.chat.you')}
        </span>
        <time
          dateTime={message.timestamp}
          className="flex-shrink-0 text-xs text-brutal-muted"
          style={{ fontFamily: 'var(--font-body)' }}
          data-testid="message-timestamp"
        >
          {timestamp}
        </time>
      </div>

      {/* Message content */}
      <div
        className={`whitespace-pre-wrap text-base leading-relaxed md:text-lg ${
          isAI ? 'font-bold text-brutal-light' : 'text-brutal-light'
        }`}
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {message.content}
      </div>
    </div>
  );
}

/** Currently streaming AI message — grows in real-time. */
function StreamingMessage({ content }: { content: string }) {
  return (
    <div
      className="border-b-[2px] border-brutal-gray border-l-[4px] border-l-accent-red bg-brutal-darker p-4 md:p-6"
      data-testid="streaming-message"
    >
      <div className="mb-2 flex items-baseline gap-4">
        <span
          className="text-xs font-bold uppercase tracking-widest text-accent-red"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('portal.chat.ai')}
        </span>
        <span className="text-xs text-brutal-muted brutal-pulse">
          {t('portal.chat.aiTyping')}
        </span>
      </div>
      <div
        className="whitespace-pre-wrap text-base font-bold leading-relaxed text-brutal-light md:text-lg"
        style={{ fontFamily: 'var(--font-body)' }}
      >
        {content}
        <span
          className="inline-block h-5 w-2 translate-y-1 bg-accent-red brutal-pulse"
          data-testid="streaming-cursor"
        />
      </div>
    </div>
  );
}

/** Streaming indicator — shown when AI is generating but no content yet. */
function StreamingIndicator() {
  return (
    <div
      className="border-b-[2px] border-brutal-gray border-l-[4px] border-l-accent-red bg-brutal-darker p-4 md:p-6"
      data-testid="streaming-indicator"
    >
      <div className="flex items-center gap-3">
        <span
          className="text-xs font-bold uppercase tracking-widest text-accent-red"
          style={{ fontFamily: 'var(--font-body)' }}
        >
          {t('portal.chat.ai')}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div
          className="h-3 w-3 bg-accent-red"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out infinite' }}
        />
        <div
          className="h-3 w-3 bg-accent-red"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out 0.2s infinite' }}
        />
        <div
          className="h-3 w-3 bg-accent-red"
          style={{ animation: 'brutal-pulse 1.2s ease-in-out 0.4s infinite' }}
        />
        <span className="ml-2 text-sm text-brutal-muted brutal-pulse">
          {t('portal.chat.aiTyping')}
        </span>
      </div>
    </div>
  );
}

/** Inline error display in the chat. */
function ChatError({
  error,
  errorType,
  onClear,
}: {
  error: string;
  errorType: 'send' | 'stream' | null;
  onClear: () => void;
}) {
  return (
    <div
      className="border-b-[2px] border-brutal-gray border-l-[4px] border-l-accent-red bg-brutal-darker p-4 md:p-6"
      data-testid="chat-error"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-accent-red">
            {t('portal.status.error')}
          </span>
          <p className="mt-1 text-sm font-bold text-accent-red">{error}</p>
          <p className="mt-1 text-xs text-brutal-muted">
            {errorType === 'send'
              ? t('portal.chat.sendFailed')
              : t('portal.chat.streamFailed')}
          </p>
        </div>
        <button
          onClick={onClear}
          className="text-xs font-bold uppercase tracking-widest text-brutal-muted hover:text-brutal-pure-white"
        >
          {t('common.buttons.close')}
        </button>
      </div>
    </div>
  );
}

/** End session button and confirmation dialog. */
function EndSessionControl({
  showConfirm,
  onShowConfirm,
  onConfirm,
  onCancel,
}: {
  showConfirm: boolean;
  onShowConfirm: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (showConfirm) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-brutal-black/80 p-4">
        <div className="w-full max-w-md border-[4px] border-accent-red bg-brutal-darker p-6">
          <h4 className="mb-2 text-lg text-accent-red">
            {t('portal.session.endConfirmTitle')}
          </h4>
          <p className="mb-4 text-sm text-brutal-light">
            {t('portal.session.endConfirmMessage')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={onConfirm}
              className="flex-1 border-[3px] border-accent-red bg-accent-red px-4 py-2 text-sm font-bold uppercase tracking-wider text-brutal-black hover:bg-accent-red-dark"
              data-testid="end-session-confirm"
            >
              {t('portal.session.endConfirmYes')}
            </button>
            <button
              onClick={onCancel}
              className="flex-1 border-[3px] border-brutal-gray px-4 py-2 text-sm font-bold uppercase tracking-wider text-brutal-light hover:border-accent-blue"
              data-testid="end-session-cancel"
            >
              {t('portal.session.endConfirmNo')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t-[2px] border-brutal-gray bg-brutal-darker">
      <div className="mx-auto max-w-3xl px-4 py-2">
        <button
          onClick={onShowConfirm}
          className="text-xs font-bold uppercase tracking-wider text-brutal-muted transition-colors hover:text-accent-red"
          data-testid="end-session-button"
        >
          {t('portal.session.endSession')}
        </button>
      </div>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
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

function formatDurationMs(ms: number): string {
  if (ms <= 0) return '0m';
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  if (days > 0) {
    return `${days}d ${remainingHours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}
