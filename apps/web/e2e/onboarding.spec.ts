import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Onboarding, full stack (PP1.3-S09, ACC-07, D-261): a member who hasn't onboarded is sent to the
// wizard after sign-in, saves a step, skips the rest and finishes on Home. One run (desktop): it
// completes onboarding for its account, which the seed resets before each run.

test.describe('onboarding wizard', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test completes onboarding for its account');

  test('sign in → wizard; save roles, skip the rest, Finish → Home, no more redirects', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.onboarding);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up your profile');
    await expect(page.getByText('Step 1 of 4')).toBeVisible();

    await page.getByRole('button', { name: 'Founder' }).click();
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().endsWith('/me/profile'),
    );
    await page.getByRole('button', { name: 'Next' }).click();
    expect((await saved).status()).toBe(200);
    await expect(page).toHaveURL(/\/onboarding\?step=2$/);

    // A refresh keeps the place, and the saved role is still chosen after Back.
    await page.reload();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Where are you based?');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('button', { name: 'Founder' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    for (const title of ['Where are you based?', 'Which languages do you speak?']) {
      await page.getByRole('button', { name: 'Skip' }).click();
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(title);
    }
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByText('Step 4 of 4')).toBeVisible();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page).toHaveURL(/\/home$/);

    // Done: a new app load no longer sends the member to the wizard.
    await page.reload();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home');
  });
});
