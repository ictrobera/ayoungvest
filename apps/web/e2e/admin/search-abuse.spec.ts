import { expect, test } from '../fixtures';
import { openAs } from '../support/accounts';

// Admin "Search abuse", full stack (PP1.9-S11, D-e, D-i): the seed writes one visitor who reached
// the search limit this hour (e2e-seed.ts); the admin finds it from the console's navigation.
// Members never see the page.

test('the admin opens Search abuse from the console and sees the visitor by hash code', async ({
  page,
  isMobile,
}) => {
  await openAs(page, 'admin', '/admin');
  if (!isMobile) {
    await page.getByRole('link', { name: 'Search abuse' }).click();
  } else {
    await page.goto('/admin/search-abuse');
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Search abuse' })).toBeVisible();
  // The newest row: a reseeded local database keeps the rows of earlier hours.
  const visitor = page.getByRole('listitem').filter({ hasText: 'Visitor e2eabuse' }).first();
  await expect(visitor).toBeVisible();
  await expect(visitor.getByText('Visitor limit')).toBeVisible();
  await expect(visitor.getByText(/^\d+ times?$/)).toBeVisible();
});

test('a member gets no Search abuse page', async ({ page }) => {
  await openAs(page, 'member', '/admin/search-abuse');
  await expect(page.getByRole('heading', { level: 1, name: 'Search abuse' })).toHaveCount(0);
});
