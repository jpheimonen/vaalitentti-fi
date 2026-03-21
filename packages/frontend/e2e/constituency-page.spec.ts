import { test, expect } from '@playwright/test';

/**
 * Constituency page E2E tests.
 *
 * Verifies constituency pages list all candidates in the constituency
 * and display relevant information.
 */

test.describe('Constituency page', () => {
  test('displays constituency name and candidate listing', async ({ page }) => {
    await page.goto('/constituencies/helsinki');

    // Constituency name is visible (Finnish name: "Helsingin vaalipiiri")
    await expect(page.locator('main h1').first()).toContainText('Helsingin vaalipiiri');

    // At least one candidate card is visible
    const candidateCards = page.locator('[data-testid^="candidate-card-"]');
    await expect(candidateCards.first()).toBeVisible();
    const count = await candidateCards.count();
    expect(count).toBeGreaterThan(0);

    // Matti Virtanen is in Helsinki constituency
    await expect(page.getByText('Matti Virtanen')).toBeVisible();
  });

  test('constituency listing page shows all constituencies', async ({ page }) => {
    await page.goto('/constituencies');

    // The page title is visible
    await expect(page.locator('main h1').first()).toBeVisible();

    // At least Helsinki should be listed as a link
    const helsinkiLink = page.locator('a[href="/constituencies/helsinki"]');
    await expect(helsinkiLink).toBeVisible();
  });

  test('navigating from constituency listing to constituency page', async ({ page }) => {
    await page.goto('/constituencies');

    // Click on Helsinki
    const helsinkiLink = page.locator('a[href="/constituencies/helsinki"]');
    await helsinkiLink.click();

    // Should be on the Helsinki constituency page
    await expect(page).toHaveURL(/\/constituencies\/helsinki/);
    await expect(page.locator('main h1').first()).toContainText('Helsingin vaalipiiri');
  });
});
