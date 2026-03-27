/**
 * Unit tests for the portal routing logic.
 *
 * Tests the screenForStatus routing function and the App component's
 * screen selection for key session states.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';

// Mock localStorage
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

// Mock the api-client module
vi.mock('@/lib/api-client', () => ({
  getStatus: vi.fn(),
  resumeSession: vi.fn().mockResolvedValue({ session: null, messages: [] }),
  startTentti: vi.fn(),
  startTenttiStreaming: vi.fn(),
  endSession: vi.fn(),
  sendMessage: vi.fn(),
  sendMessageStreaming: vi.fn(),
  ApiError: class ApiError extends Error {
    type: string;
    status?: number;
    constructor(message: string, type: string, status?: number) {
      super(message);
      this.name = 'ApiError';
      this.type = type;
      this.status = status;
    }
  },
}));

import { getStatus, resumeSession } from '@/lib/api-client';
import { App } from '@/App';
import { useAuthStore } from '@/store/auth-store';
import { useSessionStore, screenForStatus } from '@/store/session-store';
import { useChatStore } from '@/store/chat-store';

const mockGetStatus = vi.mocked(getStatus);
const mockResumeSession = vi.mocked(resumeSession);

// ─── screenForStatus unit tests ──────────────────────────────────────

describe('screenForStatus', () => {
  it('returns start for null status', () => {
    expect(screenForStatus(null)).toBe('start');
  });

  it('returns chat for active status', () => {
    expect(
      screenForStatus({
        state: 'active',
        language: 'en',
        createdAt: '',
        lastActivityAt: '',
        finalizedAt: null,
        finalizationReason: null,
        messageCount: 0,
      }),
    ).toBe('chat');
  });

  it('returns completed for finalized-by-candidate', () => {
    expect(
      screenForStatus({
        state: 'finalized-by-candidate',
        language: 'en',
        createdAt: '',
        lastActivityAt: '',
        finalizedAt: '',
        finalizationReason: 'candidate',
        messageCount: 0,
      }),
    ).toBe('completed');
  });

  it('returns completed for timed-out-response', () => {
    expect(
      screenForStatus({
        state: 'timed-out-response',
        language: 'en',
        createdAt: '',
        lastActivityAt: '',
        finalizedAt: '',
        finalizationReason: 'timeout-response',
        messageCount: 0,
      }),
    ).toBe('completed');
  });

  it('returns completed for timed-out-hard-limit', () => {
    expect(
      screenForStatus({
        state: 'timed-out-hard-limit',
        language: 'en',
        createdAt: '',
        lastActivityAt: '',
        finalizedAt: '',
        finalizationReason: 'timeout-hard-limit',
        messageCount: 0,
      }),
    ).toBe('completed');
  });

  it('returns start for unknown state', () => {
    expect(
      screenForStatus({
        state: 'unknown-state' as 'active',
        language: 'en',
        createdAt: '',
        lastActivityAt: '',
        finalizedAt: null,
        finalizationReason: null,
        messageCount: 0,
      }),
    ).toBe('start');
  });
});

// ─── App routing tests ───────────────────────────────────────────────

describe('App Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(mockLocalStorage).forEach((key) => delete mockLocalStorage[key]);

    // Reset Zustand stores to initial state before each test
    useAuthStore.setState({ candidateSlug: null, candidateName: null });
    useSessionStore.setState({
      screen: 'loading',
      status: null,
      session: null,
      messages: [],
      loading: false,
      error: null,
    });

    // Reset chat store
    useChatStore.getState().reset();

    // Default: resumeSession returns empty
    mockResumeSession.mockResolvedValue({ session: null, messages: [] });
  });

  afterEach(() => {
    cleanup();
  });

  it('shows dev auth selector when no candidate is set', async () => {
    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Development Mode');
    });
  });

  it('shows start screen when no session exists', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockResolvedValueOnce(null);

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Start Your Vaalitentti');
    });
  });

  it('shows chat screen for active session', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockResolvedValue({
      state: 'active',
      language: 'fi',
      createdAt: '2027-01-01T00:00:00Z',
      lastActivityAt: '2027-01-01T01:00:00Z',
      finalizedAt: null,
      finalizationReason: null,
      messageCount: 3,
    });
    // ChatScreen calls resumeSession on mount — provide a valid active session
    mockResumeSession.mockResolvedValue({
      session: {
        id: 'sess-1',
        candidateSlug: 'test-candidate',
        state: 'active',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-01T01:00:00Z',
        finalizedAt: null,
        finalizationReason: null,
        language: 'fi',
      },
      messages: [
        {
          id: 'msg-1',
          sessionId: 'sess-1',
          role: 'ai',
          content: 'Hello!',
          timestamp: '2027-01-01T00:00:00Z',
        },
      ],
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Interview Active');
    });
  });

  it('shows completed screen for finalized-by-candidate session', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });

    const status = {
      state: 'finalized-by-candidate' as const,
      language: 'en' as const,
      createdAt: '2027-01-01T00:00:00Z',
      lastActivityAt: '2027-01-01T02:00:00Z',
      finalizedAt: '2027-01-01T02:00:00Z',
      finalizationReason: 'candidate' as const,
      messageCount: 10,
    };
    mockGetStatus.mockResolvedValueOnce(status);
    mockResumeSession.mockResolvedValue({
      session: {
        id: 'sess-1',
        candidateSlug: 'test-candidate',
        state: 'finalized-by-candidate',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-01T02:00:00Z',
        finalizedAt: '2027-01-01T02:00:00Z',
        finalizationReason: 'candidate',
        language: 'en',
      },
      messages: [],
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Vaalitentti Complete');
    });

    await waitFor(() => {
      expect(container.textContent).toContain('You ended this interview');
    });
  });

  it('shows completed screen with timeout reason for timed-out-response', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockResolvedValueOnce({
      state: 'timed-out-response',
      language: 'fi',
      createdAt: '2027-01-01T00:00:00Z',
      lastActivityAt: '2027-01-01T02:00:00Z',
      finalizedAt: '2027-01-08T00:00:00Z',
      finalizationReason: 'timeout-response',
      messageCount: 5,
    });
    mockResumeSession.mockResolvedValue({
      session: {
        id: 'sess-1',
        candidateSlug: 'test-candidate',
        state: 'timed-out-response',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-01T02:00:00Z',
        finalizedAt: '2027-01-08T00:00:00Z',
        finalizationReason: 'timeout-response',
        language: 'fi',
      },
      messages: [],
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Vaalitentti Complete');
    });

    await waitFor(() => {
      expect(container.textContent).toContain('automatically ended due to inactivity');
    });
  });

  it('shows completed screen with hard limit reason for timed-out-hard-limit', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockResolvedValueOnce({
      state: 'timed-out-hard-limit',
      language: 'en',
      createdAt: '2027-01-01T00:00:00Z',
      lastActivityAt: '2027-01-30T00:00:00Z',
      finalizedAt: '2027-02-01T00:00:00Z',
      finalizationReason: 'timeout-hard-limit',
      messageCount: 20,
    });
    mockResumeSession.mockResolvedValue({
      session: {
        id: 'sess-1',
        candidateSlug: 'test-candidate',
        state: 'timed-out-hard-limit',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-30T00:00:00Z',
        finalizedAt: '2027-02-01T00:00:00Z',
        finalizationReason: 'timeout-hard-limit',
        language: 'en',
      },
      messages: [],
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Vaalitentti Complete');
    });

    await waitFor(() => {
      expect(container.textContent).toContain('maximum duration');
    });
  });

  it('shows error message on API failure', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockRejectedValueOnce(new Error('Server error'));

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Failed to check session status');
    });
  });

  it('displays the portal header with branding when authenticated', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    useAuthStore.setState({ candidateSlug: 'test-candidate' });
    mockGetStatus.mockResolvedValueOnce(null);

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('Vaalitentti.fi');
      expect(container.textContent).toContain('Candidate Portal');
    });
  });

  it('displays candidate slug in header when authenticated', async () => {
    mockLocalStorage['vaalitentti-candidate-slug'] = 'matti-virtanen';
    useAuthStore.setState({ candidateSlug: 'matti-virtanen' });
    mockGetStatus.mockResolvedValueOnce(null);

    const { container } = render(<App />);

    await waitFor(() => {
      expect(container.textContent).toContain('matti-virtanen');
    });
  });
});
