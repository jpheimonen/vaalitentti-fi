import { test, expect } from '@playwright/test';

/**
 * Party page E2E tests.
 *
 * Verifies party pages display party roasts (when present),
 * candidate listings, and party metadata.
 */

test.describe('Party page', () => {
  test.describe('with party roast (KOK)', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/parties/kok');
    });

    test('displays party name and abbreviation', async ({ page }) => {
      await expect(page.locator('main h1').first()).toContainText('Kansallinen Kokoomus');
      await expect(page.getByText('KOK', { exact: true })).toBeVisible();
    });

    test('displays party roast content', async ({ page }) => {
      const roastContainer = page.getByTestId('content-container-roast');
      await expect(roastContainer).toBeVisible();
    });

    test('lists party candidates', async ({ page }) => {
      // There should be at least one candidate card for KOK
      const candidateCards = page.locator('[data-testid^="candidate-card-"]');
      await expect(candidateCards.first()).toBeVisible();
      const count = await candidateCards.count();
      expect(count).toBeGreaterThan(0);

      // Matti Virtanen is a KOK candidate, should be listed
      await expect(page.getByText('Matti Virtanen')).toBeVisible();
    });
  });

  test.describe('without party roast (KESK)', () => {
    test('shows empty state for party roast', async ({ page }) => {
      await page.goto('/parties/kesk');

      await expect(page.locator('main h1').first()).toContainText('Suomen Keskusta');

      // No roast content container
      await expect(page.getByTestId('content-container-roast')).not.toBeVisible();
    });
  });
});
