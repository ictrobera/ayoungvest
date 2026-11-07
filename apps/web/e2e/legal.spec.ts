import { expect, test } from './fixtures';

// Legal pages (PP1.1-S01): the test build shows the v0 drafts with their banner (D-229); the
// accessibility scan (fixtures.ts) runs on each page, on phone and desktop.
for (const [slug, title] of [
  ['terms', 'Terms of Service'],
  ['privacy', 'Privacy Notice'],
  ['conduct', 'Code of Conduct'],
  ['ip', 'IP Notice'],
] as const) {
  test(`/legal/${slug} renders "${title}" with the draft banner`, async ({ page }) => {
    await page.goto(`/legal/${slug}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByText('Draft placeholder — not legally binding.')).toBeVisible();
    await expect(page).toHaveTitle(`${title} — AyoungVest`);
  });
}

test('an unknown version is "Page not found"', async ({ page }) => {
  await page.goto('/legal/terms/9');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});
