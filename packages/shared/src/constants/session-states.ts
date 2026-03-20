/**
 * Tentti session state constants.
 *
 * A session progresses through these states during its lifecycle.
 * Sessions remain active until finalized — there is no "paused" state.
 */

/** All possible tentti session states. */
export const SESSION_STATES = {
  /** Session is in progress; candidate can send messages. */
  ACTIVE: 'active',

  /** Candidate explicitly ended the session. */
  FINALIZED_BY_CANDIDATE: 'finalized-by-candidate',

  /** Auto-finalized: candidate didn't respond within the per-response timeout (1 week). */
  TIMED_OUT_RESPONSE: 'timed-out-response',

  /** Auto-finalized: session exceeded the total time limit (1 month). */
  TIMED_OUT_HARD_LIMIT: 'timed-out-hard-limit',
} as const;

/** Union type of all session state values. */
export type SessionState = (typeof SESSION_STATES)[keyof typeof SESSION_STATES];

/** Ordered list of all session state values. */
export const SESSION_STATE_VALUES: readonly SessionState[] = [
  SESSION_STATES.ACTIVE,
  SESSION_STATES.FINALIZED_BY_CANDIDATE,
  SESSION_STATES.TIMED_OUT_RESPONSE,
  SESSION_STATES.TIMED_OUT_HARD_LIMIT,
] as const;
