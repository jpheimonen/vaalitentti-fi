/**
 * Unit tests for the portal API client.
 *
 * Verifies that the API client handles success and error responses
 * correctly for all backend endpoints.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock localStorage before importing modules that use it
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

import {
  getStatus,
  resumeSession,
  startTentti,
  endSession,
  sendMessage,
  ApiError,
} from '../lib/api-client';

describe('API Client', () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    mockLocalStorage['vaalitentti-candidate-slug'] = 'test-candidate';
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.keys(mockLocalStorage).forEach((key) => delete mockLocalStorage[key]);
  });

  // ─── Auth Header ──────────────────────────────────────────────────

  describe('auth headers', () => {
    it('includes x-candidate-slug header from localStorage', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: null }),
      });

      await getStatus();

      expect(mockFetch).toHaveBeenCalledWith(
        '/portal/tentti/status',
        expect.objectContaining({
          headers: expect.objectContaining({
            'x-candidate-slug': 'test-candidate',
          }),
        }),
      );
    });

    it('sends requests without x-candidate-slug when none is set', async () => {
      delete mockLocalStorage['vaalitentti-candidate-slug'];

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: null }),
      });

      await getStatus();

      const headers = mockFetch.mock.calls[0]![1]?.headers as Record<string, string>;
      expect(headers['x-candidate-slug']).toBeUndefined();
    });
  });

  // ─── getStatus ────────────────────────────────────────────────────

  describe('getStatus', () => {
    it('returns null when no session exists', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status: null }),
      });

      const result = await getStatus();
      expect(result).toBeNull();
    });

    it('returns session status when session exists', async () => {
      const status = {
        state: 'active',
        language: 'fi',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-01T01:00:00Z',
        finalizedAt: null,
        finalizationReason: null,
        messageCount: 5,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ status }),
      });

      const result = await getStatus();
      expect(result).toEqual(status);
    });

    it('throws ApiError on 401 with auth type', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Missing candidate identifier.' }),
      });

      try {
        await getStatus();
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('auth');
        expect(apiErr.status).toBe(401);
        expect(apiErr.message).toBe('Missing candidate identifier.');
      }
    });

    it('throws ApiError on network failure', async () => {
      mockFetch.mockRejectedValueOnce(new Error('fetch failed'));

      try {
        await getStatus();
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('network');
        expect(apiErr.message).toBe('fetch failed');
      }
    });
  });

  // ─── resumeSession ────────────────────────────────────────────────

  describe('resumeSession', () => {
    it('returns session and messages on success', async () => {
      const resumeData = {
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
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => resumeData,
      });

      const result = await resumeSession();
      expect(result.session).toEqual(resumeData.session);
      expect(result.messages).toHaveLength(1);
    });

    it('returns null session when no session exists', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ session: null, messages: [] }),
      });

      const result = await resumeSession();
      expect(result.session).toBeNull();
      expect(result.messages).toEqual([]);
    });
  });

  // ─── startTentti ──────────────────────────────────────────────────

  describe('startTentti', () => {
    it('sends language in request body and returns session (JSON fallback)', async () => {
      const startData = {
        session: {
          id: 'sess-1',
          candidateSlug: 'test-candidate',
          state: 'active',
          createdAt: '2027-01-01T00:00:00Z',
          lastActivityAt: '2027-01-01T00:00:00Z',
          finalizedAt: null,
          finalizationReason: null,
          language: 'fi',
        },
        messages: [
          {
            id: 'msg-1',
            sessionId: 'sess-1',
            role: 'ai',
            content: 'Welcome!',
            timestamp: '2027-01-01T00:00:00Z',
          },
        ],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => startData,
      });

      const result = await startTentti('fi');

      // Check the request
      expect(mockFetch).toHaveBeenCalledWith(
        '/portal/tentti/start',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ language: 'fi' }),
        }),
      );

      expect(result.session.language).toBe('fi');
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0]!.role).toBe('ai');
    });

    it('throws ApiError on 409 conflict (session already exists)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          error: 'Candidate already has an active session.',
        }),
      });

      try {
        await startTentti('en');
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('conflict');
        expect(apiErr.status).toBe(409);
      }
    });

    it('throws ApiError on 400 validation error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ error: 'Invalid or missing language.' }),
      });

      try {
        await startTentti('xx' as 'en');
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('validation');
      }
    });
  });

  // ─── endSession ───────────────────────────────────────────────────

  describe('endSession', () => {
    it('returns the finalized session', async () => {
      const session = {
        id: 'sess-1',
        candidateSlug: 'test-candidate',
        state: 'finalized-by-candidate',
        createdAt: '2027-01-01T00:00:00Z',
        lastActivityAt: '2027-01-01T01:00:00Z',
        finalizedAt: '2027-01-01T01:00:00Z',
        finalizationReason: 'candidate',
        language: 'en',
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ session }),
      });

      const result = await endSession();
      expect(result.session.state).toBe('finalized-by-candidate');
    });

    it('throws ApiError on 404 (no session)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'No session found.' }),
      });

      try {
        await endSession();
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('not_found');
      }
    });

    it('throws ApiError on 409 (already finalized)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ error: 'Session is already finalized.' }),
      });

      try {
        await endSession();
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('conflict');
      }
    });
  });

  // ─── sendMessage ──────────────────────────────────────────────────

  describe('sendMessage', () => {
    it('sends message content and returns messages', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          candidateMessage: {
            id: 'msg-1',
            sessionId: 'sess-1',
            role: 'candidate',
            content: 'My answer',
            timestamp: '2027-01-01T00:00:00Z',
          },
          aiMessage: {
            id: 'msg-2',
            sessionId: 'sess-1',
            role: 'ai',
            content: 'Follow up question',
            timestamp: '2027-01-01T00:00:01Z',
          },
        }),
      });

      const result = await sendMessage('My answer');

      expect(mockFetch).toHaveBeenCalledWith(
        '/portal/tentti/message',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ content: 'My answer' }),
        }),
      );

      expect(result.candidateMessage.role).toBe('candidate');
      expect(result.aiMessage.role).toBe('ai');
    });

    it('throws ApiError on 500 server error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: 'Internal server error' }),
      });

      try {
        await sendMessage('test');
        expect.fail('Expected ApiError to be thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.type).toBe('server');
        expect(apiErr.status).toBe(500);
      }
    });
  });

  // ─── Error classification ─────────────────────────────────────────

  describe('error classification', () => {
    it('classifies 401 as auth error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Unauthorized' }),
      });

      try {
        await getStatus();
      } catch (err) {
        expect((err as ApiError).type).toBe('auth');
      }
    });

    it('classifies 403 as auth error', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: 'Forbidden' }),
      });

      try {
        await getStatus();
      } catch (err) {
        expect((err as ApiError).type).toBe('auth');
      }
    });

    it('classifies 404 as not_found', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'Not found' }),
      });

      try {
        await getStatus();
      } catch (err) {
        expect((err as ApiError).type).toBe('not_found');
      }
    });

    it('classifies 409 as conflict', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({ error: 'Conflict' }),
      });

      try {
        await getStatus();
      } catch (err) {
        expect((err as ApiError).type).toBe('conflict');
      }
    });

    it('classifies 400 as validation', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: 'Bad request' }),
      });

      try {
        await getStatus();
      } catch (err) {
        expect((err as ApiError).type).toBe('validation');
      }
    });

    it('handles error responses with no JSON body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('Not JSON');
        },
      });

      try {
        await getStatus();
      } catch (err) {
        expect(err).toBeInstanceOf(ApiError);
        expect((err as ApiError).type).toBe('server');
        expect((err as ApiError).message).toContain('500');
      }
    });
  });
});
