import { describe, it, expect } from 'vitest';
import { SESSION_STATES, SESSION_STATE_VALUES } from './session-states.js';

describe('SESSION_STATES', () => {
  it('defines all four required states', () => {
    expect(SESSION_STATES.ACTIVE).toBe('active');
    expect(SESSION_STATES.FINALIZED_BY_CANDIDATE).toBe('finalized-by-candidate');
    expect(SESSION_STATES.TIMED_OUT_RESPONSE).toBe('timed-out-response');
    expect(SESSION_STATES.TIMED_OUT_HARD_LIMIT).toBe('timed-out-hard-limit');
  });

  it('has exactly four states', () => {
    expect(Object.keys(SESSION_STATES)).toHaveLength(4);
  });
});

describe('SESSION_STATE_VALUES', () => {
  it('contains all session states', () => {
    expect(SESSION_STATE_VALUES).toEqual([
      'active',
      'finalized-by-candidate',
      'timed-out-response',
      'timed-out-hard-limit',
    ]);
  });
});
