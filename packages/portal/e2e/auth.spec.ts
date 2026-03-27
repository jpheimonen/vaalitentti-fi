import { test, expect } from '@playwright/test';

/**
 * Portal authentication E2E tests.
 *
 * Verifies the stub auth flow: DevAuthSelector loads,
 * selecting a candidate shows the portal with the candidate's name.
 */

test.describe('Portal authentication', () => {
  test.beforeEach(async ({ page }) => {
    // Clear any stored auth state before each test
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('shows DevAuthSelector when no candidate is selected', async ({ page }) => {
    // The dev auth selector should show with "Development Mode" warning
    await expect(page.getByText('Development Mode')).toBeVisible();

    // Quick select buttons should be visible
    await expect(page.getByText('Matti Virtanen (KOK)')).toBeVisible();
    await expect(page.getByText('Anna Korhonen (SDP)')).toBeVisible();
  });

  test('selecting a candidate loads portal with candidate name', async ({ page }) => {
    // Click on Matti Virtanen quick select button
    await page.getByText('Matti Virtanen (KOK)').click();

    // Portal should load — the header should show the candidate identifier
    // Wait for the portal to transition from auth to the main view
    await expect(page.getByText('Candidate Portal').first()).toBeVisible({
      timeout: 10000,
    });

    // The candidate slug should appear in the header
    await expect(page.getByText('matti-virtanen').first()).toBeVisible();
  });

  test('portal loads with pre-set auth from localStorage', async ({ page }) => {
    // Set auth via localStorage before navigation
    await page.evaluate(() => {
      localStorage.setItem('vaalitentti-candidate-slug', 'anna-korhonen');
    });
    await page.reload();

    // Portal should skip DevAuthSelector and load directly
    await expect(page.getByText('anna-korhonen').first()).toBeVisible({ timeout: 10000 });

    // DevAuthSelector should NOT be visible
    await expect(page.getByText('Development Mode')).not.toBeVisible();
  });

  test('portal loads with auth from URL parameter', async ({ page }) => {
    // Navigate with ?candidate= query param
    await page.goto('/?candidate=matti-virtanen');

    // Portal should load with that candidate
    await expect(page.getByText('matti-virtanen').first()).toBeVisible({ timeout: 10000 });
  });
});
