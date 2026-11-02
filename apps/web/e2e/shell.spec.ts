import { expect, test } from './fixtures';

// The app shell (PM0.3-S02). Later slices add their specs here or beside it.
// PM0.3-S10 (D-207): the interim landing, approved text only and no links; one description tag
// (static in index.html, updated by the app) and the Open Graph title and description.
test('the interim landing renders with its metadata', async ({ page }) => {
  const description =
    'AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia.';
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AyoungVest');
  await expect(page.getByRole('main')).toContainText(description);
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle('AyoungVest');
  await expect(page.locator('meta[name="description"]')).toHaveCount(1);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', description);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'AyoungVest');
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    'content',
    description,
  );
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

// The accessibility scan (fixtures.ts) also covers the landing in dark mode, e.g. heading contrast.
test('the interim landing in dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AyoungVest');
});
