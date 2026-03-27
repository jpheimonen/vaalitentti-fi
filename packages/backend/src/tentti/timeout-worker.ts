/**
 * Timeout worker — periodic scheduling mechanism.
 *
 * Runs timeout detection and enforcement on a configurable interval.
 * Starts when the server starts and stops when the server shuts down.
 * Resilient to individual check failures: logs errors and continues.
 */

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TimeoutConfig } from './timeout-config.js';
import {
  runTimeoutCheck,
  type PostFinalizationHook,
  defaultPostFinalizationHook,
} from './timeout-service.js';

export interface TimeoutWorkerOptions {
  db: NodePgDatabase;
  config: TimeoutConfig;
  postFinalizationHook?: PostFinalizationHook;
}

export interface TimeoutWorker {
  /** Start the periodic timeout check. */
  start(): void;
  /** Stop the periodic timeout check. */
  stop(): void;
  /** Whether the worker is currently running. */
  isRunning(): boolean;
  /**
   * Run a single timeout check cycle manually.
   * Useful for testing without waiting for the interval.
   */
  runOnce(): Promise<void>;
}

/**
 * Create a timeout worker that runs periodic timeout checks.
 *
 * The worker uses setInterval to run checks at the configured interval.
 * Each check cycle is wrapped in a try/catch to prevent crashes:
 * if a check fails, the error is logged and the next check runs as scheduled.
 */
export function createTimeoutWorker(options: TimeoutWorkerOptions): TimeoutWorker {
  const { db, config, postFinalizationHook = defaultPostFinalizationHook } = options;
  let intervalId: ReturnType<typeof setInterval> | null = null;

  async function runOnce(): Promise<void> {
    try {
      const results = await runTimeoutCheck(db, config, postFinalizationHook);
      const finalized = results.filter((r) => r.success);
      if (finalized.length > 0) {
        console.log(`[timeout-worker] Finalized ${finalized.length} timed-out session(s).`);
      }
    } catch (error) {
      // Log the error but don't crash — the next check will try again
      console.error(
        `[timeout-worker] Timeout check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return {
    start() {
      if (intervalId !== null) {
        console.warn('[timeout-worker] Worker is already running.');
        return;
      }

      console.log(
        `[timeout-worker] Starting timeout worker (interval: ${config.checkIntervalMs}ms, ` +
          `response timeout: ${config.responseTimeoutMs}ms, ` +
          `hard limit: ${config.hardLimitMs}ms).`,
      );

      // Run immediately on start, then on interval
      void runOnce();
      intervalId = setInterval(() => void runOnce(), config.checkIntervalMs);
    },

    stop() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
        console.log('[timeout-worker] Timeout worker stopped.');
      }
    },

    isRunning() {
      return intervalId !== null;
    },

    runOnce,
  };
}
