import { test, expect } from '@playwright/test';

/**
 * Search page E2E tests.
 *
 * Verifies search by name, party filter, and constituency filter
 * all work correctly with the client-side search implementation.
 */

test.describe('Search', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/search');
    // Wait for the search index to initialize
    await expect(page.getByTestId('search-results')).toBeVisible();
  });

  test('search by candidate name shows matching results', async ({ page }) => {
    const searchInput = page.getByTestId('search-input');
    await expect(searchInput).toBeVisible();

    // Type a candidate name
    await searchInput.fill('Matti');

    // Should show Matti Virtanen in results
    await expect(page.getByText('Matti Virtanen')).toBeVisible();

    // Results count should be filtered
    const resultsArea = page.getByTestId('search-results');
    const cards = resultsArea.locator('article');
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);
    // Shouldn't show all 28 candidates
    expect(count).toBeLessThan(28);
  });

  test('party filter narrows results', async ({ page }) => {
    const partyFilter = page.getByTestId('party-filter');
    await expect(partyFilter).toBeVisible();

    // Select KOK party
    await partyFilter.selectOption({ label: /Kokoomus/i });

    // Results should only show KOK candidates
    const resultsArea = page.getByTestId('search-results');
    const cards = resultsArea.locator('article');
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    // Matti Virtanen (KOK) should be visible
    await expect(page.getByText('Matti Virtanen')).toBeVisible();

    // Aki Nurmi (VAS) should NOT be visible
    await expect(page.getByText('Aki Nurmi')).not.toBeVisible();
  });

  test('constituency filter narrows results', async ({ page }) => {
    const constituencyFilter = page.getByTestId('constituency-filter');
    await expect(constituencyFilter).toBeVisible();

    // Select Helsinki constituency
    await constituencyFilter.selectOption({ label: /Helsinki/i });

    // Results should only show Helsinki candidates
    const resultsArea = page.getByTestId('search-results');
    const cards = resultsArea.locator('article');
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBeGreaterThan(0);

    // Matti Virtanen is in Helsinki
    await expect(page.getByText('Matti Virtanen')).toBeVisible();

    // Aki Nurmi is in Oulu, should NOT be visible
    await expect(page.getByText('Aki Nurmi')).not.toBeVisible();
  });

  test('combining search and filters', async ({ page }) => {
    // Type a name
    const searchInput = page.getByTestId('search-input');
    await searchInput.fill('Anna');

    // Also filter by party
    const partyFilter = page.getByTestId('party-filter');
    await partyFilter.selectOption({ label: /Sosialidemokraattinen/i });

    // Anna Korhonen (SDP) should be visible
    await expect(page.getByText('Anna Korhonen')).toBeVisible();
  });
});
