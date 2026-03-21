/**
 * Rebuild module — public API.
 *
 * Re-exports rebuild trigger configuration, GitHub trigger, transcript export,
 * and the post-finalization hook.
 */

// Configuration
export {
  type RebuildConfig,
  type BuildSecretConfig,
  getRebuildConfig,
  getBuildSecretConfig,
} from './rebuild-config.js';

// GitHub trigger
export { triggerGitHubRebuild, type TriggerResult } from './github-trigger.js';

// Transcript export
export {
  exportAllTranscripts,
  exportTranscriptByCandidateSlug,
  SessionNotFinalizedError,
  type ExportedTranscript,
  type ExportedMessage,
  type ExportedSessionMetadata,
  type TranscriptExportResponse,
} from './transcript-export.js';

// Post-finalization hook
export { createPostFinalizationHook } from './post-finalization-hook.js';

// Export routes
export { createExportRoutes } from './export-routes.js';
