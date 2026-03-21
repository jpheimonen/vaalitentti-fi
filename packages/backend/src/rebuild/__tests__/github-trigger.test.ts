/**
 * Tests for the GitHub Actions rebuild trigger.
 *
 * Unit tests only — no real GitHub API calls. Uses vi.fn() to mock fetch.
 *
 * Covers:
 * - Successful trigger (204 response)
 * - Disabled trigger (logs but doesn't call API)
 * - GitHub API error responses
 * - Network errors
 * - Correct API call parameters
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { triggerGitHubRebuild } from '../github-trigger.js';
import type { RebuildConfig } from '../rebuild-config.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────────

function makeConfig(overrides: Partial<RebuildConfig> = {}): RebuildConfig {
  return {
    enabled: true,
    repoOwner: 'test-owner',
    repoName: 'test-repo',
    githubToken: 'test-token-123',
    eventType: 'transcript-published',
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────────

describe('triggerGitHubRebuild', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends a repository_dispatch to the correct GitHub API URL', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 204,
      text: () => Promise.resolve(''),
    });
    globalThis.fetch = mockFetch;

    const config = makeConfig();
    await triggerGitHubRebuild(config, 'test-candidate');

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/test-owner/test-repo/dispatches');
    expect(options.method).toBe('POST');
  });

  it('includes the correct headers with the GitHub token', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 204,
      text: () => Promise.resolve(''),
    });
    globalThis.fetch = mockFetch;

    const config = makeConfig({ githubToken: 'my-secret-token' });
    await triggerGitHubRebuild(config, 'test-candidate');

    const [, options] = mockFetch.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer my-secret-token');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.headers.Accept).toBe('application/vnd.github.v3+json');
  });

  it('includes the event type and candidate slug in the payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      status: 204,
      text: () => Promise.resolve(''),
    });
    globalThis.fetch = mockFetch;

    const config = makeConfig({ eventType: 'my-event' });
    await triggerGitHubRebuild(config, 'candidate-slug');

    const [, options] = mockFetch.mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.event_type).toBe('my-event');
    expect(body.client_payload.candidate_slug).toBe('candidate-slug');
    expect(body.client_payload.triggered_at).toBeDefined();
  });

  it('returns success when GitHub API responds with 204', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 204,
      text: () => Promise.resolve(''),
    });

    const result = await triggerGitHubRebuild(makeConfig(), 'test-candidate');

    expect(result.success).toBe(true);
    expect(result.skipped).toBe(false);
    expect(result.error).toBeUndefined();
  });

  it('returns success when GitHub API responds with 200', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 200,
      text: () => Promise.resolve(''),
    });

    const result = await triggerGitHubRebuild(makeConfig(), 'test-candidate');

    expect(result.success).toBe(true);
    expect(result.skipped).toBe(false);
  });

  it('returns failure when GitHub API responds with 401', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 401,
      text: () => Promise.resolve('Bad credentials'),
    });

    const result = await triggerGitHubRebuild(makeConfig(), 'test-candidate');

    expect(result.success).toBe(false);
    expect(result.skipped).toBe(false);
    expect(result.error).toContain('401');
    expect(result.error).toContain('Bad credentials');
  });

  it('returns failure when GitHub API responds with 404', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 404,
      text: () => Promise.resolve('Not Found'),
    });

    const result = await triggerGitHubRebuild(makeConfig(), 'test-candidate');

    expect(result.success).toBe(false);
    expect(result.error).toContain('404');
  });

  it('returns failure on network errors', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network unreachable'));

    const result = await triggerGitHubRebuild(makeConfig(), 'test-candidate');

    expect(result.success).toBe(false);
    expect(result.skipped).toBe(false);
    expect(result.error).toBe('Network unreachable');
  });

  it('logs the error on failure but does not throw', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Connection refused'));

    const consoleSpy = vi.spyOn(console, 'error');

    // Should not throw
    const result = await triggerGitHubRebuild(makeConfig(), 'fail-candidate');

    expect(result.success).toBe(false);
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('fail-candidate'),
    );
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('Connection refused'),
    );
  });

  // ─── Disabled trigger ────────────────────────────────────────────────────────

  it('does not call fetch when the trigger is disabled', async () => {
    const mockFetch = vi.fn();
    globalThis.fetch = mockFetch;

    const config = makeConfig({ enabled: false });
    const result = await triggerGitHubRebuild(config, 'test-candidate');

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.skipped).toBe(true);
  });

  it('logs what it would have triggered when disabled', async () => {
    globalThis.fetch = vi.fn();
    const consoleSpy = vi.spyOn(console, 'log');

    const config = makeConfig({ enabled: false });
    await triggerGitHubRebuild(config, 'some-candidate');

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('disabled'),
    );
    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('some-candidate'),
    );
  });
});
