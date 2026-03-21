/**
 * Tentti module — public API.
 *
 * Re-exports the route factory, service functions, and state machine utilities.
 */

// Route factory
export { createTenttiRoutes, type TenttiRoutesOptions } from './routes.js';

// Service functions
export {
  startTentti,
  startTenttiWithStreaming,
  resumeTentti,
  sendMessage,
  sendMessageWithStreaming,
  persistAIResponse,
  endTentti,
  getSessionStatus,
  SessionAlreadyExistsError,
  NoSessionError,
  SessionFinalizedError,
  CandidateNotFoundError,
  type StartTenttiResult,
  type StartTenttiStreamResult,
  type ResumeTenttiResult,
  type SendMessageResult,
  type SendMessageStreamResult,
  type SessionStatusResult,
} from './service.js';

// State machine
export {
  isValidTransition,
  validateTransition,
  isFinalized,
  getFinalizationReason,
  InvalidStateTransitionError,
} from './state-machine.js';

// Timeout enforcement
export { type TimeoutConfig, getTimeoutConfig } from './timeout-config.js';
export {
  detectTimedOutSessions,
  enforceTimeout,
  runTimeoutCheck,
  defaultPostFinalizationHook,
  type TimedOutSession,
  type TimeoutReason,
  type FinalizationResult,
  type PostFinalizationHook,
} from './timeout-service.js';
export {
  createTimeoutWorker,
  type TimeoutWorker,
  type TimeoutWorkerOptions,
} from './timeout-worker.js';
