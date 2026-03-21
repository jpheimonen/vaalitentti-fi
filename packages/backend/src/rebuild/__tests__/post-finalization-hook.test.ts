/**
 * Tests for the post-finalization hook.
 *
 * Unit tests using mocked dependencies (no real DB, no real GitHub API).
 *
 * Covers:
 * - Hook calls both transcript logging and rebuild trigger in sequence
 * - Hook gracefully handles rebuild trigger failures
 * - Hook logs but does not throw on errors
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { TenttiSession } from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';
import { createPostFinalizationHook } from '../post-finalization-hook.js';
import type { RebuildConfig } from '../rebuild-config.js';

// Mock the GitHub trigger module
vi.mock('../github-trigger.js', () => ({
  triggerGitHubRebuild: vi.fn(),
}));

import { triggerGitHubRebuild } from '../github-trigger.js';

const mockedTrigger = vi.mocked(triggerGitHubRebuild);

// ─── Helpers ─────────────────────────────────────────────────────────────────────

function makeSession(overrides: Partial<TenttiSession> = {}): TenttiSession {
  return {
    id: 'session-123',
    candidateSlug: 'test-candidate',
    state: SESSION_STATES.FINALIZED_BY_CANDIDATE,
    language: 'fi',
    createdAt: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    finalizedAt: new Date().toISOString(),
    finalizationReason: 'candidate',
    ...overrides,
  };
}

function makeConfig(overrides: Partial<RebuildConfig> = {}): RebuildConfig {
  return {
    enabled: true,
    repoOwner: 'test-owner',
    repoName: 'test-repo',
    githubToken: 'test-token',
    eventType: 'transcript-published',
    ...overrides,
  };
}

// ─── Tests ───────────────────────────────────────────────────────────────────────

describe('createPostFinalizationHook', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockedTrigger.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs that the transcript is available for export', async () => {
    mockedTrigger.mockResolvedValue({ success: true, skipped: false });

    const hook = createPostFinalizationHook(makeConfig());
    const session = makeSession({ candidateSlug: 'candidate-abc' });
    await hook(session);

    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('candidate-abc'),
    );
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('available for export'),
    );
  });

  it('calls the GitHub rebuild trigger with the candidate slug', async () => {
    const config = makeConfig();
    mockedTrigger.mockResolvedValue({ success: true, skipped: false });

    const hook = createPostFinalizationHook(config);
    await hook(makeSession({ candidateSlug: 'my-candidate' }));

    expect(mockedTrigger).toHaveBeenCalledOnce();
    expect(mockedTrigger).toHaveBeenCalledWith(config, 'my-candidate');
  });

  it('calls transcript logging before rebuild trigger', async () => {
    const callOrder: string[] = [];

    vi.spyOn(console, 'log').mockImplementation(() => {
      callOrder.push('log');
    });

    mockedTrigger.mockImplementation(async () => {
      callOrder.push('trigger');
      return { success: true, skipped: false };
    });

    const hook = createPostFinalizationHook(makeConfig());
    await hook(makeSession());

    // Log (transcript available) must come before trigger
    const logIndex = callOrder.indexOf('log');
    const triggerIndex = callOrder.indexOf('trigger');
    expect(logIndex).toBeLessThan(triggerIndex);
  });

  it('logs an error when rebuild trigger fails but does not throw', async () => {
    mockedTrigger.mockResolvedValue({
      success: false,
      skipped: false,
      error: 'GitHub API error',
    });

    const hook = createPostFinalizationHook(makeConfig());

    // Should not throw
    await expect(hook(makeSession())).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Rebuild trigger failed'),
    );
  });

  it('logs an error when rebuild trigger throws but does not propagate', async () => {
    mockedTrigger.mockRejectedValue(new Error('Unexpected crash'));

    const hook = createPostFinalizationHook(makeConfig());

    // Should not throw
    await expect(hook(makeSession())).resolves.toBeUndefined();

    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Unexpected error'),
    );
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Unexpected crash'),
    );
  });

  it('still logs transcript availability even when trigger is disabled', async () => {
    const config = makeConfig({ enabled: false });
    mockedTrigger.mockResolvedValue({ success: true, skipped: true });

    const hook = createPostFinalizationHook(config);
    await hook(makeSession({ candidateSlug: 'disabled-test' }));

    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('disabled-test'),
    );
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('available for export'),
    );
  });
});
