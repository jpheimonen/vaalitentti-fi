/**
 * Tests for the session state machine.
 *
 * Covers:
 * - Valid transitions from active state
 * - Invalid transitions from finalized states
 * - isFinalized helper
 * - getFinalizationReason helper
 * - Error messages for invalid transitions
 */

import { describe, it, expect } from 'vitest';
import { SESSION_STATES } from '@vaalitentti/shared';
import {
  isValidTransition,
  validateTransition,
  isFinalized,
  getFinalizationReason,
  InvalidStateTransitionError,
} from '../state-machine.js';

describe('isValidTransition', () => {
  it('allows active → finalized-by-candidate', () => {
    expect(
      isValidTransition(SESSION_STATES.ACTIVE, SESSION_STATES.FINALIZED_BY_CANDIDATE),
    ).toBe(true);
  });

  it('allows active → timed-out-response', () => {
    expect(
      isValidTransition(SESSION_STATES.ACTIVE, SESSION_STATES.TIMED_OUT_RESPONSE),
    ).toBe(true);
  });

  it('allows active → timed-out-hard-limit', () => {
    expect(
      isValidTransition(SESSION_STATES.ACTIVE, SESSION_STATES.TIMED_OUT_HARD_LIMIT),
    ).toBe(true);
  });

  it('rejects active → active (no self-transition)', () => {
    expect(isValidTransition(SESSION_STATES.ACTIVE, SESSION_STATES.ACTIVE)).toBe(false);
  });

  it('rejects finalized-by-candidate → active', () => {
    expect(
      isValidTransition(SESSION_STATES.FINALIZED_BY_CANDIDATE, SESSION_STATES.ACTIVE),
    ).toBe(false);
  });

  it('rejects finalized-by-candidate → finalized-by-candidate', () => {
    expect(
      isValidTransition(
        SESSION_STATES.FINALIZED_BY_CANDIDATE,
        SESSION_STATES.FINALIZED_BY_CANDIDATE,
      ),
    ).toBe(false);
  });

  it('rejects finalized-by-candidate → timed-out-response', () => {
    expect(
      isValidTransition(
        SESSION_STATES.FINALIZED_BY_CANDIDATE,
        SESSION_STATES.TIMED_OUT_RESPONSE,
      ),
    ).toBe(false);
  });

  it('rejects timed-out-response → active', () => {
    expect(
      isValidTransition(SESSION_STATES.TIMED_OUT_RESPONSE, SESSION_STATES.ACTIVE),
    ).toBe(false);
  });

  it('rejects timed-out-response → finalized-by-candidate', () => {
    expect(
      isValidTransition(
        SESSION_STATES.TIMED_OUT_RESPONSE,
        SESSION_STATES.FINALIZED_BY_CANDIDATE,
      ),
    ).toBe(false);
  });

  it('rejects timed-out-hard-limit → active', () => {
    expect(
      isValidTransition(SESSION_STATES.TIMED_OUT_HARD_LIMIT, SESSION_STATES.ACTIVE),
    ).toBe(false);
  });

  it('rejects timed-out-hard-limit → timed-out-response', () => {
    expect(
      isValidTransition(
        SESSION_STATES.TIMED_OUT_HARD_LIMIT,
        SESSION_STATES.TIMED_OUT_RESPONSE,
      ),
    ).toBe(false);
  });
});

describe('validateTransition', () => {
  it('does not throw for valid transitions', () => {
    expect(() =>
      validateTransition(SESSION_STATES.ACTIVE, SESSION_STATES.FINALIZED_BY_CANDIDATE),
    ).not.toThrow();
  });

  it('throws InvalidStateTransitionError for invalid transitions', () => {
    expect(() =>
      validateTransition(SESSION_STATES.FINALIZED_BY_CANDIDATE, SESSION_STATES.ACTIVE),
    ).toThrow(InvalidStateTransitionError);
  });

  it('includes from and to states in the error', () => {
    try {
      validateTransition(SESSION_STATES.FINALIZED_BY_CANDIDATE, SESSION_STATES.ACTIVE);
      expect.fail('Should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidStateTransitionError);
      const transitionError = error as InvalidStateTransitionError;
      expect(transitionError.fromState).toBe(SESSION_STATES.FINALIZED_BY_CANDIDATE);
      expect(transitionError.toState).toBe(SESSION_STATES.ACTIVE);
      expect(transitionError.message).toContain('finalized-by-candidate');
      expect(transitionError.message).toContain('active');
    }
  });
});

describe('isFinalized', () => {
  it('returns false for active state', () => {
    expect(isFinalized(SESSION_STATES.ACTIVE)).toBe(false);
  });

  it('returns true for finalized-by-candidate', () => {
    expect(isFinalized(SESSION_STATES.FINALIZED_BY_CANDIDATE)).toBe(true);
  });

  it('returns true for timed-out-response', () => {
    expect(isFinalized(SESSION_STATES.TIMED_OUT_RESPONSE)).toBe(true);
  });

  it('returns true for timed-out-hard-limit', () => {
    expect(isFinalized(SESSION_STATES.TIMED_OUT_HARD_LIMIT)).toBe(true);
  });
});

describe('getFinalizationReason', () => {
  it('returns "candidate" for finalized-by-candidate', () => {
    expect(getFinalizationReason(SESSION_STATES.FINALIZED_BY_CANDIDATE)).toBe('candidate');
  });

  it('returns "timeout-response" for timed-out-response', () => {
    expect(getFinalizationReason(SESSION_STATES.TIMED_OUT_RESPONSE)).toBe('timeout-response');
  });

  it('returns "timeout-hard-limit" for timed-out-hard-limit', () => {
    expect(getFinalizationReason(SESSION_STATES.TIMED_OUT_HARD_LIMIT)).toBe(
      'timeout-hard-limit',
    );
  });

  it('returns null for active state', () => {
    expect(getFinalizationReason(SESSION_STATES.ACTIVE)).toBeNull();
  });
});
