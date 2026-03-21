/**
 * Timeout configuration for session enforcement.
 *
 * All durations are configurable via environment variables to allow
 * fast timeouts in test environments without waiting real-time.
 *
 * Defaults match the requirements:
 * - Response timeout: 7 days (candidate must respond within a week)
 * - Hard limit: 30 days (session cannot last more than a month)
 * - Check interval: 5 minutes (how often the timeout worker runs)
 */

/** Timeout configuration values. */
export interface TimeoutConfig {
  /** Response timeout in milliseconds (default: 7 days). */
  responseTimeoutMs: number;
  /** Hard limit in milliseconds (default: 30 days). */
  hardLimitMs: number;
  /** How often the timeout check runs, in milliseconds (default: 5 minutes). */
  checkIntervalMs: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;

const DEFAULT_RESPONSE_TIMEOUT_DAYS = 7;
const DEFAULT_HARD_LIMIT_DAYS = 30;
const DEFAULT_CHECK_INTERVAL_MINUTES = 5;

/**
 * Read timeout configuration from environment variables.
 *
 * Environment variables:
 * - TIMEOUT_RESPONSE_DAYS: Per-response timeout in days (default: 7)
 * - TIMEOUT_HARD_LIMIT_DAYS: Hard limit in days (default: 30)
 * - TIMEOUT_CHECK_INTERVAL_MS: Check interval in milliseconds (default: 300000 = 5 minutes)
 */
export function getTimeoutConfig(): TimeoutConfig {
  const responseTimeoutDays = parseFloat(
    process.env.TIMEOUT_RESPONSE_DAYS ?? String(DEFAULT_RESPONSE_TIMEOUT_DAYS),
  );
  const hardLimitDays = parseFloat(
    process.env.TIMEOUT_HARD_LIMIT_DAYS ?? String(DEFAULT_HARD_LIMIT_DAYS),
  );
  const checkIntervalMs = parseInt(
    process.env.TIMEOUT_CHECK_INTERVAL_MS ??
      String(DEFAULT_CHECK_INTERVAL_MINUTES * MS_PER_MINUTE),
    10,
  );

  return {
    responseTimeoutMs: responseTimeoutDays * MS_PER_DAY,
    hardLimitMs: hardLimitDays * MS_PER_DAY,
    checkIntervalMs,
  };
}
