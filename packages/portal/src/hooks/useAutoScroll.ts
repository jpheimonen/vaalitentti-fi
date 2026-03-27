/**
 * Auto-scroll hook — manages auto-scrolling behavior for the chat.
 *
 * Auto-scrolls to the bottom when new content arrives (messages, streaming chunks).
 * Pauses auto-scroll when the user scrolls up to review history.
 * Resumes auto-scroll when the user scrolls back to the bottom.
 */

import { useRef, useCallback, useEffect } from 'react';

/** Threshold in pixels — if user is within this distance of bottom, auto-scroll stays active. */
const SCROLL_THRESHOLD = 80;

export interface UseAutoScrollResult {
  /** Ref to attach to the scrollable container. */
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** Ref to attach to a sentinel element at the bottom. */
  bottomRef: React.RefObject<HTMLDivElement | null>;
  /** Whether auto-scroll is currently active. */
  isAutoScrollActive: boolean;
  /** Scroll to the bottom programmatically. */
  scrollToBottom: () => void;
}

export function useAutoScroll(deps: unknown[] = []): UseAutoScrollResult {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isAutoScrollActiveRef = useRef(true);
  // Also keep a state-like ref for returning to consumers
  const isAutoScrollActive = isAutoScrollActiveRef.current;

  const scrollToBottom = useCallback(() => {
    if (bottomRef.current && typeof bottomRef.current.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  // Handle user scroll to determine if auto-scroll should be active
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
      isAutoScrollActiveRef.current = distanceFromBottom <= SCROLL_THRESHOLD;
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-scroll when deps change (new messages, streaming content)
  useEffect(() => {
    if (
      isAutoScrollActiveRef.current &&
      bottomRef.current &&
      typeof bottomRef.current.scrollIntoView === 'function'
    ) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, deps); // eslint-disable-line

  return {
    containerRef,
    bottomRef,
    isAutoScrollActive,
    scrollToBottom,
  };
}
