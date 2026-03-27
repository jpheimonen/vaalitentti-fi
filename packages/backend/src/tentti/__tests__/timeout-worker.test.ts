/**
 * Tests for the timeout worker scheduling mechanism.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { createTimeoutWorker, type TimeoutWorker } from '../timeout-worker.js';
import type { TimeoutConfig } from '../timeout-config.js';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

// We mock runTimeoutCheck to avoid needing a real DB for worker scheduling tests
vi.mock('../timeout-service.js', () => ({
  runTimeoutCheck: vi.fn().mockResolvedValue([]),
  defaultPostFinalizationHook: vi.fn().mockResolvedValue(undefined),
}));

const { runTimeoutCheck } = await import('../timeout-service.js');

function makeConfig(overrides: Partial<TimeoutConfig> = {}): TimeoutConfig {
  return {
    responseTimeoutMs: 7 * 24 * 60 * 60 * 1000,
    hardLimitMs: 30 * 24 * 60 * 60 * 1000,
    checkIntervalMs: 100, // Fast for tests
    ...overrides,
  };
}

describe('createTimeoutWorker', () => {
  let worker: TimeoutWorker;

  afterEach(() => {
    worker?.stop();
    vi.restoreAllMocks();
  });

  it('starts and reports isRunning correctly', () => {
    const config = makeConfig();
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    expect(worker.isRunning()).toBe(false);
    worker.start();
    expect(worker.isRunning()).toBe(true);
    worker.stop();
    expect(worker.isRunning()).toBe(false);
  });

  it('runs timeout check immediately on start', async () => {
    const config = makeConfig({ checkIntervalMs: 10000 }); // Long interval
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    worker.start();

    // Give it a tick to run the immediate check
    await new Promise((r) => setTimeout(r, 50));

    expect(runTimeoutCheck).toHaveBeenCalled();
    worker.stop();
  });

  it('runs timeout check periodically', async () => {
    const config = makeConfig({ checkIntervalMs: 50 }); // 50ms interval
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    worker.start();

    // Wait for multiple intervals
    await new Promise((r) => setTimeout(r, 200));

    // Should have been called multiple times (immediate + interval)
    expect(vi.mocked(runTimeoutCheck).mock.calls.length).toBeGreaterThanOrEqual(2);
    worker.stop();
  });

  it('stops running checks after stop is called', async () => {
    const config = makeConfig({ checkIntervalMs: 50 });
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    worker.start();
    await new Promise((r) => setTimeout(r, 100));
    worker.stop();

    const callCountAfterStop = vi.mocked(runTimeoutCheck).mock.calls.length;
    await new Promise((r) => setTimeout(r, 100));

    // No new calls after stop
    expect(vi.mocked(runTimeoutCheck).mock.calls.length).toBe(callCountAfterStop);
  });

  it('logs error but does not crash when timeout check fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(runTimeoutCheck).mockRejectedValueOnce(new Error('DB connection lost'));

    const config = makeConfig({ checkIntervalMs: 10000 });
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    // runOnce directly to test error handling
    await worker.runOnce();

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('[timeout-worker] Timeout check failed: DB connection lost'),
    );

    errorSpy.mockRestore();
  });

  it('continues running after a failed check', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(runTimeoutCheck)
      .mockRejectedValueOnce(new Error('Temporary failure'))
      .mockResolvedValue([]); // Subsequent calls succeed

    const config = makeConfig({ checkIntervalMs: 50 });
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    worker.start();
    await new Promise((r) => setTimeout(r, 200));
    worker.stop();

    // Multiple calls made despite the first one failing
    expect(vi.mocked(runTimeoutCheck).mock.calls.length).toBeGreaterThanOrEqual(2);
    errorSpy.mockRestore();
  });

  it('warns when start is called while already running', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const config = makeConfig({ checkIntervalMs: 10000 });
    worker = createTimeoutWorker({
      db: {} as NodePgDatabase,
      config,
    });

    worker.start();
    worker.start(); // Second call

    expect(warnSpy).toHaveBeenCalledWith('[timeout-worker] Worker is already running.');
    warnSpy.mockRestore();
    worker.stop();
  });
});
