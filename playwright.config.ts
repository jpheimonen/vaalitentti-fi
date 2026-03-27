import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E test configuration.
 *
 * Three projects target different aspects of the application:
 *   - "frontend"     — the public static site served on port 3000
 *   - "portal"       — the candidate portal SPA served by the backend on port 3001
 *   - "cross-system" — integration tests spanning portal → backend → frontend rebuild
 *
 * The E2E environment is started by scripts/e2e-env.sh (both locally and in CI).
 * The cross-system project can be run separately: npx playwright test --project cross-system
 */
export default defineConfig({
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['html'], ['github']] : 'html',
  use: {
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'frontend',
      testDir: './packages/frontend/e2e',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3000',
      },
    },
    {
      name: 'portal',
      testDir: './packages/portal/e2e',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3001',
      },
    },
    {
      name: 'cross-system',
      testDir: './e2e',
      use: {
        ...devices['Desktop Chrome'],
      },
      // Cross-system tests are slower and should run after the others
      dependencies: ['frontend', 'portal'],
    },
  ],
});
