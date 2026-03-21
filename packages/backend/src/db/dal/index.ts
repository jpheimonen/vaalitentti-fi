/**
 * Data access layer — public API.
 *
 * Re-exports all DAL functions and types.
 */

// Candidate operations
export {
  getCandidateBySlug,
  getCandidateById,
  getAllCandidates,
  upsertCandidate,
  type CandidateInput,
} from './candidates.js';

// Session operations
export {
  createSession,
  getSessionByCandidateSlug,
  getSessionById,
  updateSessionState,
  updateSessionActivity,
  getSessionsByState,
  getFinalizedSessions,
  DuplicateSessionError,
} from './sessions.js';

// Message operations
export {
  createMessage,
  getMessagesBySessionId,
  countMessagesBySessionId,
} from './messages.js';
