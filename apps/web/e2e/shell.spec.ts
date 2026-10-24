import { expect, test } from './fixtures';

// The app shell (PM0.3-S02). Later slices add their specs here or beside it.
test('the placeholder page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
