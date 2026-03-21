/**
 * Tentti module — public API.
 *
 * Re-exports the route factory, service functions, and state machine utilities.
 */

// Route factory
export { createTenttiRoutes } from './routes.js';

// Service functions
export {
  startTentti,
  resumeTentti,
  sendMessage,
  endTentti,
  getSessionStatus,
  SessionAlreadyExistsError,
  NoSessionError,
  SessionFinalizedError,
  type StartTenttiResult,
  type ResumeTenttiResult,
  type SendMessageResult,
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
