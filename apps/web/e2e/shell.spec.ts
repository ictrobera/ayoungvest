import { expect, test } from './fixtures';

// The app shell (PM0.3-S02). Later slices add their specs here or beside it.
test('the placeholder page renders', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AyoungVest');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

// PM0.3-S03: the en-XA pseudo-locale (~40% longer strings) shows padded text and nothing
// overflows horizontally, on the phone project too.
test('the en-XA pseudo-locale renders without horizontal overflow', async ({ page }) => {
  await page.goto('/?lng=en-XA');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('[!!');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
