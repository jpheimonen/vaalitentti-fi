import { test, expect } from '@playwright/test';

/**
 * Translate button E2E tests.
 *
 * Verifies the joke translate button shows the humorous message
 * and can be dismissed.
 */

test.describe('Translate button', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('clicking translate button shows joke overlay', async ({ page }) => {
    // The translate button should be visible in the header
    const translateButton = page.getByTestId('translate-button');
    await expect(translateButton).toBeVisible();

    // Click it
    await translateButton.click();

    // The joke overlay should appear
    const overlay = page.getByTestId('translate-joke-overlay');
    await expect(overlay).toBeVisible();

    // The joke message should be visible
    const jokeMessage = page.getByTestId('translate-joke-message');
    await expect(jokeMessage).toBeVisible();
    // The joke text should not be empty
    const jokeText = await jokeMessage.textContent();
    expect(jokeText).toBeTruthy();
    expect(jokeText!.length).toBeGreaterThan(0);
  });

  test('joke overlay can be dismissed via dismiss button', async ({ page }) => {
    // Open the overlay
    await page.getByTestId('translate-button').click();
    await expect(page.getByTestId('translate-joke-overlay')).toBeVisible();

    // Click the dismiss button
    const dismissButton = page.getByTestId('translate-dismiss-button');
    await expect(dismissButton).toBeVisible();
    await dismissButton.click();

    // The overlay should disappear
    await expect(page.getByTestId('translate-joke-overlay')).not.toBeVisible();
  });

  test('joke overlay can be dismissed by clicking background', async ({ page }) => {
    // Open the overlay
    await page.getByTestId('translate-button').click();
    const overlay = page.getByTestId('translate-joke-overlay');
    await expect(overlay).toBeVisible();

    // Click the overlay background (not the content box)
    await overlay.click({ position: { x: 10, y: 10 } });

    // The overlay should disappear
    await expect(page.getByTestId('translate-joke-overlay')).not.toBeVisible();
  });
});
