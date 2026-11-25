import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// The P1.8 commitment, full stack (PP1.10-S07b; NET-06; D-422): a new member whose sector is
// agritech sees the Hub's open, verified agritech listings in their empty feed; turning on
// "Include unverified" in Preferences adds the unverified one. The account is used only here,
// one run (desktop): the test changes its preference. Listings reach the picks through the
// outbox, a moment after the seed, so the first check retries.

test.describe('opportunity picks in the empty feed', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test changes the preference');

  test('verified picks first; "Include unverified" adds the others', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.picks);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    const picks = page.getByRole('region', { name: 'Find people and projects' });
    await expect(async () => {
      await page.reload();
      await expect(picks.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible({
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    // Unverified (training) and another sector (water) aren't picked.
    await expect(picks.getByRole('link', { name: 'E2E Farm Training' })).toHaveCount(0);
    await expect(picks.getByRole('link', { name: 'E2E Water Fellowship' })).toHaveCount(0);

    await page.goto('/settings/preferences');
    const toggle = page.getByRole('switch', {
      name: 'Include unverified opportunities in my suggestions',
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await page.goto('/home');
    await expect(picks.getByRole('link', { name: 'E2E Farm Training' })).toBeVisible();
    await expect(picks.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible();
  });
});
