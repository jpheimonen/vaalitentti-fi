import { test, expect } from '@playwright/test';

/**
 * Candidate page E2E tests.
 *
 * Verifies candidate page navigation, roast display (present and absent),
 * transcript display (present and absent), and candidate metadata.
 */

test.describe('Candidate page', () => {
  test.describe('with roast (Matti Virtanen)', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/candidates/matti-virtanen');
    });

    test('displays candidate name and metadata', async ({ page }) => {
      // Candidate name is visible
      await expect(page.locator('main h1').first()).toContainText('Matti Virtanen');

      // Party and constituency info visible
      await expect(page.getByText('Kansallinen Kokoomus').first()).toBeVisible();
      await expect(page.getByText('Helsinki').first()).toBeVisible();
    });

    test('displays the roast content', async ({ page }) => {
      // The roast content container is present
      const roastContainer = page.getByTestId('content-container-roast');
      await expect(roastContainer).toBeVisible();

      // The roast title is visible
      await expect(roastContainer.locator('h2')).toContainText('The Roast');

      // The roast text content is present (checking for part of the actual roast)
      await expect(roastContainer).toContainText('Kokoomuksen kultapoika');

      // No "no roast" empty state should be visible
      await expect(page.getByTestId('empty-state-no-roast')).not.toBeVisible();
    });

    test('shows "no tentti" empty state when no transcript exists', async ({ page }) => {
      // No transcript container should be visible (no finalized session in test data)
      const tenttiEmptyState = page.getByTestId('empty-state-no-tentti');
      await expect(tenttiEmptyState).toBeVisible();
      await expect(tenttiEmptyState).toContainText('NO TENTTI YET');
    });
  });

  test.describe('without roast (Aki Nurmi)', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/candidates/aki-nurmi');
    });

    test('displays candidate name', async ({ page }) => {
      await expect(page.locator('main h1').first()).toContainText('Aki Nurmi');
    });

    test('shows "no roast" empty state', async ({ page }) => {
      const noRoastState = page.getByTestId('empty-state-no-roast');
      await expect(noRoastState).toBeVisible();
      await expect(noRoastState).toContainText('NOT YET ROASTED');
    });

    test('shows "no tentti" empty state', async ({ page }) => {
      const noTenttiState = page.getByTestId('empty-state-no-tentti');
      await expect(noTenttiState).toBeVisible();
    });
  });

  test('candidate page navigation from front page', async ({ page }) => {
    // Start on front page
    await page.goto('/');

    // Click a candidate card
    const featuredSection = page.getByTestId('featured-candidates');
    const firstLink = featuredSection.locator('a').first();
    const candidateName = await firstLink.locator('h3').textContent();
    await firstLink.click();

    // Verify we're on a candidate page
    await expect(page).toHaveURL(/\/candidates\//);

    // The h1 should match the candidate name from the card
    if (candidateName) {
      await expect(page.locator('main h1').first()).toContainText(candidateName.trim());
    }
  });
});
