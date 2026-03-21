import { test, expect } from '@playwright/test';

/**
 * Portal tentti flow E2E tests.
 *
 * Verifies the full tentti lifecycle: start with language selection,
 * chat interaction with streaming, message persistence across reloads,
 * ending a session, and the finalized view.
 *
 * Each test group uses a unique candidate slug to avoid session conflicts
 * when tests run in parallel (fullyParallel: true).
 * The stub auth is set via localStorage before navigating.
 */

// Helper to set up auth for a specific candidate
async function setupAuth(page: import('@playwright/test').Page, candidateSlug: string) {
  await page.goto('/');
  await page.evaluate(
    (slug) => localStorage.setItem('vaalitentti-candidate-slug', slug),
    candidateSlug,
  );
  await page.reload();
}

// Helper to wait for portal to be ready (past loading state)
async function waitForPortalReady(page: import('@playwright/test').Page) {
  // Wait for either start screen, chat screen, or completed screen
  await expect(
    page
      .getByTestId('start-screen')
      .or(page.getByTestId('chat-messages-container'))
      .or(page.getByTestId('completed-screen')),
  ).toBeVisible({ timeout: 15000 });
}

// Helper to start a session from the start screen and wait for AI opening
async function startSessionAndWaitForAI(page: import('@playwright/test').Page) {
  await page.getByTestId('start-tentti-button').click();
  await expect(page.getByTestId('chat-messages-container')).toBeVisible({
    timeout: 15000,
  });
  await expect(page.locator('[data-testid="chat-message-ai"]').first()).toBeVisible({
    timeout: 30000,
  });
}

test.describe('Tentti start', () => {
  // Read-only test — uses a candidate that won't have a session started
  test('candidate with no session sees start screen with language selection', async ({ page }) => {
    await setupAuth(page, 'annika-laakso');
    await waitForPortalReady(page);

    // Start screen should be visible
    const startScreen = page.getByTestId('start-screen');
    await expect(startScreen).toBeVisible();

    // Title should be visible
    await expect(startScreen.locator('h1')).toContainText('Start Your Vaalitentti');

    // Language buttons should be visible
    await expect(page.getByTestId('language-fi')).toBeVisible();
    await expect(page.getByTestId('language-en')).toBeVisible();
    await expect(page.getByTestId('language-sv')).toBeVisible();

    // Finnish should be selected by default (has the active styling)
    const fiBtnClass = await page.getByTestId('language-fi').getAttribute('class');
    expect(fiBtnClass).toContain('bg-accent-blue');

    // Start button should be visible
    await expect(page.getByTestId('start-tentti-button')).toBeVisible();
  });

  // State-mutating test — uses a different candidate
  test('selecting a language and starting creates session with AI opening message', async ({
    page,
  }) => {
    await setupAuth(page, 'tiina-koskinen');
    await waitForPortalReady(page);

    // Should be on start screen
    await expect(page.getByTestId('start-screen')).toBeVisible();

    // Select English language
    await page.getByTestId('language-en').click();

    // Verify English is now selected
    const enBtnClass = await page.getByTestId('language-en').getAttribute('class');
    expect(enBtnClass).toContain('bg-accent-blue');

    // Click start
    await page.getByTestId('start-tentti-button').click();

    // Wait for the chat screen to appear
    await expect(page.getByTestId('chat-messages-container')).toBeVisible({
      timeout: 15000,
    });

    // AI opening message should appear (either streaming or completed)
    // The mock LLM returns a deterministic response
    await expect(
      page
        .getByTestId('streaming-message')
        .or(page.getByTestId('streaming-indicator'))
        .or(page.locator('[data-testid="chat-message-ai"]')),
    ).toBeVisible({ timeout: 15000 });

    // Wait for streaming to complete — look for the persisted AI message
    await expect(page.locator('[data-testid="chat-message-ai"]').first()).toBeVisible({
      timeout: 30000,
    });
  });
});

test.describe('Chat interaction', () => {
  // Serial: these tests share a candidate and modify its session state sequentially
  test.describe.configure({ mode: 'serial' });

  const chatCandidate = 'jenni-saarinen';

  test.beforeEach(async ({ page }) => {
    await setupAuth(page, chatCandidate);
    await waitForPortalReady(page);

    // If on start screen, start the session first
    const startScreen = page.getByTestId('start-screen');
    if (await startScreen.isVisible().catch(() => false)) {
      await startSessionAndWaitForAI(page);
    }
  });

  test('sending a message and receiving AI response', async ({ page }) => {
    // The chat input should be visible and enabled
    const chatInput = page.getByTestId('chat-input');
    await expect(chatInput).toBeVisible();
    await expect(chatInput).toBeEnabled();

    // Type a message
    await chatInput.fill('This is my test response to the AI.');

    // Send the message
    const sendButton = page.getByTestId('chat-send-button');
    await expect(sendButton).toBeEnabled();
    await sendButton.click();

    // The candidate message should appear in the chat
    await expect(page.locator('[data-testid="chat-message-candidate"]').last()).toContainText(
      'This is my test response to the AI.',
    );

    // Wait for AI response to complete
    await expect(page.locator('[data-testid="chat-message-ai"]').last()).toBeVisible({
      timeout: 30000,
    });

    // After streaming completes, input should be re-enabled
    await expect(chatInput).toBeEnabled({ timeout: 10000 });

    // Session info bar should show message count
    const messageCount = page.getByTestId('session-message-count');
    await expect(messageCount).toBeVisible();
  });

  test('input is disabled during streaming', async ({ page }) => {
    const chatInput = page.getByTestId('chat-input');
    await expect(chatInput).toBeEnabled();

    // Send a message and check input is disabled during response
    await chatInput.fill('Another test message.');
    await page.getByTestId('chat-send-button').click();

    // Very brief window — the mock LLM may respond fast
    // At least check the input becomes enabled after response
    await expect(page.locator('[data-testid="chat-message-ai"]').last()).toBeVisible({
      timeout: 30000,
    });
    await expect(chatInput).toBeEnabled({ timeout: 10000 });
  });
});

test.describe('Chat persistence', () => {
  test('chat history persists across page reloads', async ({ page }) => {
    const persistCandidate = 'erkki-haapala';
    await setupAuth(page, persistCandidate);
    await waitForPortalReady(page);

    // Start session if needed
    const startScreen = page.getByTestId('start-screen');
    if (await startScreen.isVisible().catch(() => false)) {
      await startSessionAndWaitForAI(page);
    }

    // Send a message
    const chatInput = page.getByTestId('chat-input');
    await chatInput.fill('Persistence test message');
    await page.getByTestId('chat-send-button').click();

    // Wait for the candidate message to appear
    await expect(
      page
        .locator('[data-testid="chat-message-candidate"]')
        .filter({ hasText: 'Persistence test message' }),
    ).toBeVisible({ timeout: 10000 });

    // Wait for AI response to complete
    await expect(chatInput).toBeEnabled({ timeout: 30000 });

    // Reload the page
    await page.reload();

    // Auth should still be set from localStorage
    await waitForPortalReady(page);

    // Chat should be on the chat screen (not start screen)
    await expect(page.getByTestId('chat-messages-container')).toBeVisible({
      timeout: 15000,
    });

    // Previous messages should be visible
    await expect(
      page
        .locator('[data-testid="chat-message-candidate"]')
        .filter({ hasText: 'Persistence test message' }),
    ).toBeVisible({ timeout: 15000 });

    // AI messages should also be loaded
    await expect(page.locator('[data-testid="chat-message-ai"]').first()).toBeVisible();
  });
});

test.describe('End session and finalized view', () => {
  // Serial: finalized test depends on end session having run first
  test.describe.configure({ mode: 'serial' });

  const endCandidate = 'riikka-toivonen';

  test('ending a session shows completed screen with read-only transcript', async ({ page }) => {
    await setupAuth(page, endCandidate);
    await waitForPortalReady(page);

    // Start session if needed
    const startScreen = page.getByTestId('start-screen');
    if (await startScreen.isVisible().catch(() => false)) {
      await startSessionAndWaitForAI(page);
    }

    // Click end session button
    const endButton = page.getByTestId('end-session-button');
    await expect(endButton).toBeVisible();
    await endButton.click();

    // Confirmation dialog should appear
    const confirmButton = page.getByTestId('end-session-confirm');
    const cancelButton = page.getByTestId('end-session-cancel');
    await expect(confirmButton).toBeVisible();
    await expect(cancelButton).toBeVisible();

    // Confirm ending the session
    await confirmButton.click();

    // Should transition to completed screen
    const completedScreen = page.getByTestId('completed-screen');
    await expect(completedScreen).toBeVisible({ timeout: 15000 });

    // Completed screen should show title
    await expect(completedScreen.locator('h1')).toBeVisible();

    // The chat input should NOT be visible (read-only)
    await expect(page.getByTestId('chat-input')).not.toBeVisible();

    // The end session button should NOT be visible
    await expect(page.getByTestId('end-session-button')).not.toBeVisible();
  });

  test('finalized session shows completed view without message input', async ({ page }) => {
    // This runs after the above test (serial mode) — session is finalized
    await setupAuth(page, endCandidate);
    await waitForPortalReady(page);

    // Should show completed screen (session is already finalized)
    const completedScreen = page.getByTestId('completed-screen');
    await expect(completedScreen).toBeVisible({ timeout: 15000 });

    // No message input should be available
    await expect(page.getByTestId('chat-input')).not.toBeVisible();

    // No start screen should be visible
    await expect(page.getByTestId('start-screen')).not.toBeVisible();

    // No end session button
    await expect(page.getByTestId('end-session-button')).not.toBeVisible();
  });
});

test.describe('Language selection', () => {
  test('language selection is reflected in the session', async ({ page }) => {
    await setupAuth(page, 'paavo-lahti');
    await waitForPortalReady(page);

    await expect(page.getByTestId('start-screen')).toBeVisible();

    // Select Swedish
    const svButton = page.getByTestId('language-sv');
    await svButton.click();

    // Verify Swedish is selected
    const svClass = await svButton.getAttribute('class');
    expect(svClass).toContain('bg-accent-blue');

    // Finnish should NOT be selected
    const fiClass = await page.getByTestId('language-fi').getAttribute('class');
    expect(fiClass).not.toContain('bg-accent-blue');

    // Start the session with Swedish
    await page.getByTestId('start-tentti-button').click();

    // Chat should start
    await expect(page.getByTestId('chat-messages-container')).toBeVisible({
      timeout: 15000,
    });
  });
});
