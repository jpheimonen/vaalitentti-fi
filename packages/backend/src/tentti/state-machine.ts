/**
 * Session state transition logic.
 *
 * Encapsulates the rules for valid session state transitions.
 * Used by route handlers and timeout enforcement (step 010).
 *
 * Valid transitions:
 * - Active → Finalized by candidate
 * - Active → Timed out (response)
 * - Active → Timed out (hard limit)
 *
 * Finalized sessions (any reason) cannot change state.
 */

import type { SessionState, FinalizationReason } from '@vaalitentti/shared';
import { SESSION_STATES } from '@vaalitentti/shared';

/** Error thrown when an invalid state transition is attempted. */
export class InvalidStateTransitionError extends Error {
  readonly fromState: SessionState;
  readonly toState: SessionState;

  constructor(fromState: SessionState, toState: SessionState) {
    super(
      `Invalid state transition: cannot move from "${fromState}" to "${toState}". ` +
        `Finalized sessions cannot change state.`,
    );
    this.name = 'InvalidStateTransitionError';
    this.fromState = fromState;
    this.toState = toState;
  }
}

/**
 * Map of valid transitions: from state → set of valid target states.
 */
const VALID_TRANSITIONS: ReadonlyMap<SessionState, ReadonlySet<SessionState>> = new Map([
  [
    SESSION_STATES.ACTIVE,
    new Set<SessionState>([
      SESSION_STATES.FINALIZED_BY_CANDIDATE,
      SESSION_STATES.TIMED_OUT_RESPONSE,
      SESSION_STATES.TIMED_OUT_HARD_LIMIT,
    ]),
  ],
  // Finalized states have no valid transitions
  [SESSION_STATES.FINALIZED_BY_CANDIDATE, new Set<SessionState>()],
  [SESSION_STATES.TIMED_OUT_RESPONSE, new Set<SessionState>()],
  [SESSION_STATES.TIMED_OUT_HARD_LIMIT, new Set<SessionState>()],
]);

/**
 * Check whether a state transition is valid.
 */
export function isValidTransition(fromState: SessionState, toState: SessionState): boolean {
  const validTargets = VALID_TRANSITIONS.get(fromState);
  return validTargets ? validTargets.has(toState) : false;
}

/**
 * Validate a state transition, throwing if invalid.
 *
 * @throws {InvalidStateTransitionError} If the transition is not allowed.
 */
export function validateTransition(fromState: SessionState, toState: SessionState): void {
  if (!isValidTransition(fromState, toState)) {
    throw new InvalidStateTransitionError(fromState, toState);
  }
}

/**
 * Check whether a session is in a finalized state (any reason).
 */
export function isFinalized(state: SessionState): boolean {
  return (
    state === SESSION_STATES.FINALIZED_BY_CANDIDATE ||
    state === SESSION_STATES.TIMED_OUT_RESPONSE ||
    state === SESSION_STATES.TIMED_OUT_HARD_LIMIT
  );
}

/**
 * Derive the finalization reason from the target state.
 */
export function getFinalizationReason(targetState: SessionState): FinalizationReason | null {
  switch (targetState) {
    case SESSION_STATES.FINALIZED_BY_CANDIDATE:
      return 'candidate';
    case SESSION_STATES.TIMED_OUT_RESPONSE:
      return 'timeout-response';
    case SESSION_STATES.TIMED_OUT_HARD_LIMIT:
      return 'timeout-hard-limit';
    default:
      return null;
  }
}
