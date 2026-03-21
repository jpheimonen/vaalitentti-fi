/**
 * Rebuild trigger configuration.
 *
 * Reads environment variables that control the GitHub Actions rebuild trigger
 * and the build secret for the transcript export endpoint.
 */

export interface RebuildConfig {
  /** Whether the rebuild trigger is enabled. When false, the hook logs but doesn't call GitHub. */
  enabled: boolean;
  /** GitHub repository owner (e.g., "username" or "org"). */
  repoOwner: string;
  /** GitHub repository name. */
  repoName: string;
  /** GitHub token for API authentication. */
  githubToken: string;
  /** The event type to send via repository_dispatch. */
  eventType: string;
}

export interface BuildSecretConfig {
  /** Shared secret required in X-Build-Secret header for the transcript export endpoint. */
  buildSecret: string;
}

/**
 * Read rebuild trigger configuration from environment variables.
 *
 * When REBUILD_ENABLED is not set or is "false", the trigger is disabled and
 * GitHub-related variables are not required. When enabled, all GitHub variables
 * must be set.
 */
export function getRebuildConfig(): RebuildConfig {
  const enabled = process.env.REBUILD_ENABLED === 'true';

  if (!enabled) {
    return {
      enabled: false,
      repoOwner: '',
      repoName: '',
      githubToken: '',
      eventType: '',
    };
  }

  const repoOwner = process.env.GITHUB_REPO_OWNER;
  const repoName = process.env.GITHUB_REPO_NAME;
  const githubToken = process.env.GITHUB_TOKEN;
  const eventType = process.env.GITHUB_EVENT_TYPE || 'transcript-published';

  if (!repoOwner) {
    throw new Error('GITHUB_REPO_OWNER is required when REBUILD_ENABLED=true');
  }
  if (!repoName) {
    throw new Error('GITHUB_REPO_NAME is required when REBUILD_ENABLED=true');
  }
  if (!githubToken) {
    throw new Error('GITHUB_TOKEN is required when REBUILD_ENABLED=true');
  }

  return {
    enabled: true,
    repoOwner,
    repoName,
    githubToken,
    eventType,
  };
}

/**
 * Read build secret configuration from environment variables.
 *
 * The BUILD_SECRET must be set for the transcript export endpoint to function.
 * In development, a default is used if not set.
 */
export function getBuildSecretConfig(): BuildSecretConfig {
  const buildSecret = process.env.BUILD_SECRET || '';

  if (!buildSecret) {
    console.warn(
      '[rebuild] BUILD_SECRET not set. Transcript export endpoint will reject all requests.',
    );
  }

  return { buildSecret };
}
