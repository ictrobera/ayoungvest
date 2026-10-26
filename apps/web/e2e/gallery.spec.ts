import { expect, test } from './fixtures';

// The dev-only component gallery (PM0.3-S11, D-209), present in the test build. The accessibility
// scan (fixtures.ts) runs on it, so primitive or state regressions surface here. Its absence from
// production builds is checked by tools/ci/check-web-prod-bundle.mjs (markers `__AV_DEV_ONLY__`
// and `dev/components`).

test.describe('component gallery', () => {
  test('shows every section, with Ethiopic text marked as Amharic', async ({ page }) => {
    await page.goto('/dev/components');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Component gallery');
    for (const name of ['Primitives', 'States', 'Navigation', 'Ethiopic']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page.locator('[lang="am"]')).toContainText('ሰላም ዓለም');
  });

  test('in dark mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/dev/components');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Component gallery');
  });
});
