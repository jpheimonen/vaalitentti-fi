/**
 * Tests for timeout configuration.
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { getTimeoutConfig } from '../timeout-config.js';

describe('getTimeoutConfig', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    // Restore environment
    process.env = { ...originalEnv };
  });

  it('returns default values when no environment variables are set', () => {
    delete process.env.TIMEOUT_RESPONSE_DAYS;
    delete process.env.TIMEOUT_HARD_LIMIT_DAYS;
    delete process.env.TIMEOUT_CHECK_INTERVAL_MS;

    const config = getTimeoutConfig();

    expect(config.responseTimeoutMs).toBe(7 * 24 * 60 * 60 * 1000); // 7 days
    expect(config.hardLimitMs).toBe(30 * 24 * 60 * 60 * 1000);      // 30 days
    expect(config.checkIntervalMs).toBe(5 * 60 * 1000);              // 5 minutes
  });

  it('reads response timeout from environment variable', () => {
    process.env.TIMEOUT_RESPONSE_DAYS = '14';

    const config = getTimeoutConfig();

    expect(config.responseTimeoutMs).toBe(14 * 24 * 60 * 60 * 1000); // 14 days
  });

  it('reads hard limit from environment variable', () => {
    process.env.TIMEOUT_HARD_LIMIT_DAYS = '60';

    const config = getTimeoutConfig();

    expect(config.hardLimitMs).toBe(60 * 24 * 60 * 60 * 1000); // 60 days
  });

  it('reads check interval from environment variable', () => {
    process.env.TIMEOUT_CHECK_INTERVAL_MS = '1000';

    const config = getTimeoutConfig();

    expect(config.checkIntervalMs).toBe(1000);
  });

  it('supports fractional days for testing (e.g., 0.001 days)', () => {
    process.env.TIMEOUT_RESPONSE_DAYS = '0.001';

    const config = getTimeoutConfig();

    // 0.001 days = ~86.4 seconds
    expect(config.responseTimeoutMs).toBeCloseTo(86400, 0);
  });
});
