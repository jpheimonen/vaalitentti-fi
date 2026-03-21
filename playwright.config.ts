import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E test configuration.
 *
 * Two projects target the two faces of the application:
 *   - "frontend" — the public static site served on port 3000
 *   - "portal"   — the candidate portal SPA served by the backend on port 3001
 *
 * The E2E environment is started by scripts/e2e-env.sh (both locally and in CI).
 * Test files are added in step 019.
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
  ],
});
