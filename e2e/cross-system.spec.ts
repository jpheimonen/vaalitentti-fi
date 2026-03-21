import { test, expect } from '@playwright/test';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

/**
 * Cross-system E2E test — verifies the full pipeline:
 *   portal chat → database → transcript export → static build → public page
 *
 * This test is tagged for separate execution because it's inherently slower
 * (involves a full Next.js static build mid-test).
 *
 * Run separately with: npx playwright test --project cross-system
 */

// Use a candidate that has no session initially
const CROSS_SYSTEM_CANDIDATE = 'olli-niskanen';
const PORTAL_URL = 'http://localhost:3001';
const FRONTEND_URL = 'http://localhost:3000';

// Helper to set up auth for a specific candidate
async function setupPortalAuth(page: import('@playwright/test').Page, candidateSlug: string) {
  await page.goto(PORTAL_URL);
  await page.evaluate(
    (slug) => localStorage.setItem('vaalitentti-candidate-slug', slug),
    candidateSlug,
  );
  await page.reload();
}

// Helper to wait for portal to be ready
async function waitForPortalReady(page: import('@playwright/test').Page) {
  await expect(
    page
      .getByTestId('start-screen')
      .or(page.getByTestId('chat-messages-container'))
      .or(page.getByTestId('completed-screen')),
  ).toBeVisible({ timeout: 15000 });
}

test.describe('Cross-system flow @cross-system', () => {
  // Increase timeout for this test since it involves a full build
  test.setTimeout(180_000);

  test('completed tentti appears on public site after frontend rebuild', async ({ page }) => {
    // ─── Step 1: Verify the candidate has no transcript on the public site ────
    await page.goto(`${FRONTEND_URL}/candidates/${CROSS_SYSTEM_CANDIDATE}`);

    // The candidate page should show the "no tentti" empty state initially
    // (built with SKIP_TRANSCRIPT_FETCH=true, so no transcripts)
    const noTenttiState = page.getByTestId('empty-state-no-tentti');
    await expect(noTenttiState).toBeVisible();

    // ─── Step 2: Complete a tentti session in the portal ──────────────────────
    await setupPortalAuth(page, CROSS_SYSTEM_CANDIDATE);
    await waitForPortalReady(page);

    // Start the session
    const startScreen = page.getByTestId('start-screen');
    await expect(startScreen).toBeVisible();
    await page.getByTestId('start-tentti-button').click();

    // Wait for chat screen and initial AI message
    await expect(page.getByTestId('chat-messages-container')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('[data-testid="chat-message-ai"]').first()).toBeVisible({
      timeout: 30000,
    });

    // Send a candidate message
    const chatInput = page.getByTestId('chat-input');
    await chatInput.fill('My cross-system test response.');
    await page.getByTestId('chat-send-button').click();

    // Wait for AI response
    await expect(
      page
        .locator('[data-testid="chat-message-candidate"]')
        .filter({ hasText: 'My cross-system test response.' }),
    ).toBeVisible({ timeout: 10000 });
    // Wait for AI reply to complete streaming
    await expect(chatInput).toBeEnabled({ timeout: 30000 });

    // End the session
    await page.getByTestId('end-session-button').click();
    await page.getByTestId('end-session-confirm').click();

    // Verify we're on the completed screen
    await expect(page.getByTestId('completed-screen')).toBeVisible({
      timeout: 15000,
    });

    // ─── Step 3: Rebuild the frontend (with transcript fetch enabled) ─────────
    // The backend is running on port 3001, so the frontend build can fetch
    // transcripts from /build/transcripts.
    // BUILD_SECRET must match the one set in e2e-env.sh (default: e2e-test-secret).
    const rootDir = process.cwd();
    const buildSecret = process.env.BUILD_SECRET || 'e2e-test-secret';
    const buildResult = await execAsync('npx next build', {
      cwd: `${rootDir}/packages/frontend`,
      env: {
        ...process.env,
        SKIP_TRANSCRIPT_FETCH: 'false',
        TRANSCRIPT_EXPORT_URL: 'http://localhost:3001/build/transcripts',
        BUILD_SECRET: buildSecret,
      },
      timeout: 120_000,
    });
    // Log build output for debugging
    if (buildResult.stderr) {
      console.log('Build stderr:', buildResult.stderr);
    }

    // ─── Step 4: Re-serve the rebuilt frontend ────────────────────────────────
    // Kill the old frontend server and start a new one with the rebuilt output
    // Since the static files were rebuilt in-place (packages/frontend/out/),
    // the existing serve process is already serving from that directory.
    // We just need to give it a moment to pick up the new files.
    // Actually, `serve` serves from disk on each request, so the new build
    // is immediately available.

    // ─── Step 5: Verify the transcript appears on the public site ─────────────
    await page.goto(`${FRONTEND_URL}/candidates/${CROSS_SYSTEM_CANDIDATE}`, {
      waitUntil: 'networkidle',
    });

    // The "no tentti" empty state should be GONE
    await expect(page.getByTestId('empty-state-no-tentti')).not.toBeVisible();

    // The transcript content container should now be visible
    const transcriptContainer = page.getByTestId('content-container-transcript');
    await expect(transcriptContainer).toBeVisible();

    // The transcript should contain the candidate's message
    await expect(transcriptContainer).toContainText('My cross-system test response.');
  });
});
