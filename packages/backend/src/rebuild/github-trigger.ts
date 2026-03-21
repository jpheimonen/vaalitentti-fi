/**
 * GitHub Actions rebuild trigger.
 *
 * Fires a repository_dispatch event to the configured GitHub repository,
 * triggering a static site rebuild. Failures are logged but never thrown —
 * the caller (post-finalization hook) handles this gracefully.
 */

import type { RebuildConfig } from './rebuild-config.js';

export interface TriggerResult {
  /** Whether the trigger was successfully sent. */
  success: boolean;
  /** If the trigger was skipped (disabled), this is true. */
  skipped: boolean;
  /** Error message if the trigger failed. */
  error?: string;
}

/**
 * Trigger a GitHub Actions rebuild via repository_dispatch.
 *
 * Sends a POST to the GitHub API to create a repository_dispatch event.
 * The target workflow listens for this event type and runs the static site build.
 *
 * @param config - Rebuild configuration with GitHub credentials and repo info.
 * @param candidateSlug - The candidate whose transcript was published (for logging metadata).
 * @returns Result indicating success, skip, or failure.
 */
export async function triggerGitHubRebuild(
  config: RebuildConfig,
  candidateSlug: string,
): Promise<TriggerResult> {
  if (!config.enabled) {
    console.log(
      `[rebuild] Rebuild trigger disabled. Would have triggered rebuild for candidate "${candidateSlug}".`,
    );
    return { success: true, skipped: true };
  }

  const url = `https://api.github.com/repos/${config.repoOwner}/${config.repoName}/dispatches`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github.v3+json',
        Authorization: `Bearer ${config.githubToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'vaalitentti-backend',
      },
      body: JSON.stringify({
        event_type: config.eventType,
        client_payload: {
          candidate_slug: candidateSlug,
          triggered_at: new Date().toISOString(),
        },
      }),
    });

    if (response.status === 204 || response.status === 200) {
      console.log(
        `[rebuild] Successfully triggered rebuild for candidate "${candidateSlug}" ` +
          `(repo: ${config.repoOwner}/${config.repoName}, event: ${config.eventType}).`,
      );
      return { success: true, skipped: false };
    }

    // GitHub API error
    let errorBody = '';
    try {
      errorBody = await response.text();
    } catch {
      // Ignore body read errors
    }

    const errorMessage =
      `GitHub API returned ${response.status}: ${errorBody}`.trim();
    console.error(
      `[rebuild] Failed to trigger rebuild for candidate "${candidateSlug}": ${errorMessage}`,
    );
    return { success: false, skipped: false, error: errorMessage };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(
      `[rebuild] Network error triggering rebuild for candidate "${candidateSlug}": ${errorMessage}`,
    );
    return { success: false, skipped: false, error: errorMessage };
  }
}
