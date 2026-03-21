/**
 * Post-finalization hook implementation.
 *
 * Called whenever a session is finalized (by any means — candidate-initiated,
 * response timeout, or hard limit timeout). Performs two actions in sequence:
 *
 * 1. Logs the transcript availability (the transcript is already in the DB
 *    and will be served by the export endpoint on the next request).
 * 2. Triggers a static site rebuild via the GitHub Actions webhook.
 *
 * If the rebuild trigger fails, the failure is logged but finalization is NOT
 * rolled back. The transcript is still available via the export endpoint.
 */

import type { TenttiSession } from '@vaalitentti/shared';
import type { PostFinalizationHook } from '../tentti/timeout-service.js';
import type { RebuildConfig } from './rebuild-config.js';
import { triggerGitHubRebuild } from './github-trigger.js';

/**
 * Create a post-finalization hook with the given rebuild configuration.
 *
 * The hook:
 * 1. Logs that the transcript is available for export.
 * 2. Triggers a GitHub Actions rebuild (if enabled).
 *
 * Errors from the rebuild trigger are caught and logged — they never
 * propagate to the caller. This ensures finalization is never rolled back
 * due to a rebuild failure.
 */
export function createPostFinalizationHook(
  rebuildConfig: RebuildConfig,
): PostFinalizationHook {
  return async (session: TenttiSession): Promise<void> => {
    // Step 1: Log transcript availability
    console.log(
      `[post-finalization] Transcript for candidate "${session.candidateSlug}" ` +
        `(session: ${session.id}) is now available for export. ` +
        `State: ${session.state}, reason: ${session.finalizationReason}.`,
    );

    // Step 2: Trigger rebuild
    try {
      const result = await triggerGitHubRebuild(rebuildConfig, session.candidateSlug);

      if (!result.success) {
        console.error(
          `[post-finalization] Rebuild trigger failed for candidate "${session.candidateSlug}": ` +
            `${result.error}. The transcript is still available via the export endpoint.`,
        );
      }
    } catch (error) {
      // Belt-and-suspenders: catch any unexpected errors from the trigger
      console.error(
        `[post-finalization] Unexpected error in rebuild trigger for candidate "${session.candidateSlug}": ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
}
