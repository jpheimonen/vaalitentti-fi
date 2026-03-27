/**
 * Unit tests for the auto-scroll hook.
 *
 * Verifies:
 * - Auto-scrolls to bottom when deps change (new messages, streaming)
 * - Pauses auto-scroll when user scrolls up
 * - Resumes auto-scroll when user scrolls back to bottom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutoScroll } from '../hooks/useAutoScroll';

// ─── Mock scrollIntoView ────────────────────────────────────────────

const mockScrollIntoView = vi.fn();

beforeEach(() => {
  mockScrollIntoView.mockReset();

  // Mock Element.prototype.scrollIntoView for jsdom
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = mockScrollIntoView;
  } else {
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(mockScrollIntoView);
  }
});

describe('useAutoScroll', () => {
  it('returns containerRef, bottomRef, and scrollToBottom', () => {
    const { result } = renderHook(() => useAutoScroll([]));

    expect(result.current.containerRef).toBeDefined();
    expect(result.current.bottomRef).toBeDefined();
    expect(typeof result.current.scrollToBottom).toBe('function');
  });

  it('calls scrollIntoView when deps change and auto-scroll is active', () => {
    // Create a real DOM element for bottomRef
    const bottomEl = document.createElement('div');
    bottomEl.scrollIntoView = mockScrollIntoView;

    let depValue = 0;
    const { rerender } = renderHook(
      ({ deps }) => {
        const result = useAutoScroll(deps);
        // Manually assign the bottom ref to a real element
        (result.bottomRef as React.MutableRefObject<HTMLDivElement | null>).current = bottomEl;
        return result;
      },
      { initialProps: { deps: [depValue] } },
    );

    // Initial render might call scrollIntoView
    mockScrollIntoView.mockClear();

    // Change deps — should trigger auto-scroll
    depValue = 1;
    rerender({ deps: [depValue] });

    expect(mockScrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('pauses auto-scroll when user scrolls up', () => {
    const containerEl = document.createElement('div');
    const bottomEl = document.createElement('div');
    bottomEl.scrollIntoView = mockScrollIntoView;

    // Simulate container dimensions
    Object.defineProperty(containerEl, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(containerEl, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(containerEl, 'scrollTop', {
      value: 200,
      writable: true,
      configurable: true,
    });

    let depValue = 0;
    const { rerender } = renderHook(
      ({ deps }) => {
        const result = useAutoScroll(deps);
        (result.containerRef as React.MutableRefObject<HTMLDivElement | null>).current =
          containerEl;
        (result.bottomRef as React.MutableRefObject<HTMLDivElement | null>).current = bottomEl;
        return result;
      },
      { initialProps: { deps: [depValue] } },
    );

    mockScrollIntoView.mockClear();

    // Simulate user scrolling up (scrollTop = 200, far from bottom at 500)
    // distanceFromBottom = 1000 - 200 - 500 = 300, which is > 80 threshold
    act(() => {
      containerEl.dispatchEvent(new Event('scroll'));
    });

    // Change deps — should NOT trigger auto-scroll (user scrolled up)
    depValue = 1;
    rerender({ deps: [depValue] });

    expect(mockScrollIntoView).not.toHaveBeenCalled();
  });

  it('resumes auto-scroll when user scrolls back to bottom', () => {
    const containerEl = document.createElement('div');
    const bottomEl = document.createElement('div');
    bottomEl.scrollIntoView = mockScrollIntoView;

    Object.defineProperty(containerEl, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(containerEl, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(containerEl, 'scrollTop', {
      value: 200,
      writable: true,
      configurable: true,
    });

    let depValue = 0;
    const { rerender } = renderHook(
      ({ deps }) => {
        const result = useAutoScroll(deps);
        (result.containerRef as React.MutableRefObject<HTMLDivElement | null>).current =
          containerEl;
        (result.bottomRef as React.MutableRefObject<HTMLDivElement | null>).current = bottomEl;
        return result;
      },
      { initialProps: { deps: [depValue] } },
    );

    mockScrollIntoView.mockClear();

    // Simulate user scrolling up
    act(() => {
      containerEl.dispatchEvent(new Event('scroll'));
    });

    // Simulate user scrolling back to bottom
    // distanceFromBottom = 1000 - 460 - 500 = 40, which is < 80 threshold
    Object.defineProperty(containerEl, 'scrollTop', {
      value: 460,
      writable: true,
      configurable: true,
    });
    act(() => {
      containerEl.dispatchEvent(new Event('scroll'));
    });

    // Change deps — should trigger auto-scroll again
    depValue = 2;
    rerender({ deps: [depValue] });

    expect(mockScrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('scrollToBottom calls scrollIntoView on bottomRef', () => {
    const bottomEl = document.createElement('div');
    bottomEl.scrollIntoView = mockScrollIntoView;

    const { result } = renderHook(() => {
      const hookResult = useAutoScroll([]);
      (hookResult.bottomRef as React.MutableRefObject<HTMLDivElement | null>).current = bottomEl;
      return hookResult;
    });

    mockScrollIntoView.mockClear();

    act(() => {
      result.current.scrollToBottom();
    });

    expect(mockScrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});
