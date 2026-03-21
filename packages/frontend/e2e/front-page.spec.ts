import { test, expect } from '@playwright/test';

/**
 * Front page E2E tests.
 *
 * Verifies the landing page loads correctly with hero section, navigation,
 * featured candidate roasts, and site structure.
 */

test.describe('Front page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('loads with hero section, navigation, and site title', async ({ page }) => {
    // Site title is visible in header
    await expect(page.locator('header').first()).toBeVisible();
    await expect(page.locator('header h1')).toContainText('VAALITENTTI.FI');

    // Hero section is present
    const hero = page.getByTestId('hero-section');
    await expect(hero).toBeVisible();

    // Hero contains the main headline text
    await expect(hero.locator('h1')).toBeVisible();

    // Navigation is present with links
    const nav = page.getByTestId('main-navigation');
    await expect(nav).toBeVisible();
    await expect(nav.getByText('Home')).toBeVisible();
    await expect(nav.getByText('Constituencies')).toBeVisible();
    await expect(nav.getByText('Search')).toBeVisible();

    // Search shortcut link is in the header
    await expect(page.getByRole('link', { name: 'Search' }).first()).toBeVisible();
  });

  test('displays featured candidate roasts', async ({ page }) => {
    // The featured candidates section exists
    const featuredSection = page.getByTestId('featured-candidates');
    await expect(featuredSection).toBeVisible();

    // At least one candidate card is visible
    const cards = featuredSection.locator('article');
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
  });

  test('clicking a featured candidate navigates to their page', async ({ page }) => {
    // Find the first candidate card link
    const featuredSection = page.getByTestId('featured-candidates');
    const firstCard = featuredSection.locator('a').first();
    await expect(firstCard).toBeVisible();

    // Get the href to verify navigation
    const href = await firstCard.getAttribute('href');
    expect(href).toMatch(/^\/candidates\//);

    // Click and verify navigation
    await firstCard.click();
    await expect(page).toHaveURL(new RegExp('/candidates/'));

    // Verify we're on a candidate page with an h1
    await expect(page.locator('h1').first()).toBeVisible();
  });
});
