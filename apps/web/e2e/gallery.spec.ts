import { expect, test } from './fixtures';

// The dev-only component gallery (PM0.3-S11, D-209), present in the test build. The accessibility
// scan (fixtures.ts) runs on it, so primitive or state regressions surface here. Its absence from
// production builds is checked by tools/ci/check-web-prod-bundle.mjs (markers `__AV_DEV_ONLY__`
// and `dev/components`).

test.describe('component gallery', () => {
  test('shows every section, with Ethiopic text marked as Amharic', async ({ page }) => {
    await page.goto('/dev/components');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Component gallery');
    for (const name of ['Primitives', 'States', 'Navigation', 'Ethiopic', 'Profile pickers']) {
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

// Profile pickers (PP1.3-S08, D-260): by keyboard, and without horizontal overflow in en-XA.
test.describe('profile pickers in the gallery', () => {
  test('chips toggle with the keyboard and show the cap', async ({ page }) => {
    await page.goto('/dev/components#pickers');
    const founder = page
      .getByRole('group', { name: 'Roles' })
      .getByRole('button', { name: 'Founder' });
    await expect(founder).toHaveAttribute('aria-pressed', 'true');
    await founder.focus();
    await page.keyboard.press('Space');
    await expect(founder).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('group', { name: 'Sectors' }).getByRole('status')).toHaveText(
      'You can choose up to 2.',
    );
    await page.getByLabel('Add another language').fill('Swahili');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Level for Swahili')).toBeVisible();
  });

  test('en-XA: no horizontal overflow', async ({ page }) => {
    await page.goto('/dev/components#pickers');
    await page.getByRole('button', { name: 'en-XA' }).click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
