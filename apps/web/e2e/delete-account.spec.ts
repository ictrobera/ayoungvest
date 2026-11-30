import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { openAs } from './support/accounts';
import { extractLink, latestEmailTo } from './support/mailpit';

// Account deletion in the browser, full stack (PP1.12-S06; PRF-08; D-552, D-554): a fresh account
// asks to delete itself from Settings (typed DELETE + password), confirms from the Mailpit email
// with a click, is hidden from another member, sees the date when signing in, cancels and is back.
// The purge itself is covered by the API tests (S03c). One run (desktop): it signs up an account.

const PASSWORD = 'a long enough passphrase';

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id),
  ).toEqual([]);
}

async function signUp(page: Page, email: string) {
  const since = new Date();
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Deleting Member');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  for (const name of [/Terms of Service/, /Privacy Notice$/, /Code of Conduct/]) {
    await page.getByRole('checkbox', { name }).check();
  }
  await page.getByRole('checkbox', { name: /stored on servers outside Ethiopia/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email$/);
  await page.goto(extractLink(await latestEmailTo(email, { since }), '/verify-email'));
  await expect(page).toHaveURL(/\/onboarding$/);
  // Skip the profile wizard: every step is optional, and Settings needs it finished.
  for (let step = 1; step <= 8; step += 1) {
    await expect(page.getByText(`Step ${step} of 8`)).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page).toHaveURL(/\/u\//);
}

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('account deletion', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough: it signs up an account');

  test('ask, confirm by email, hidden from others, sign-in prompt, cancel, back', async ({
    page,
    browser,
  }, testInfo) => {
    const email = `e2e-delete-${Date.now()}-${testInfo.project.name}@example.com`;
    await signUp(page, email);
    const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
      data: { user: { id: string } };
    };
    const userId = session.data.user.id;

    // Settings → Delete account: the explanation, typed DELETE, the password.
    await page.goto('/settings');
    await page.getByRole('link', { name: /Delete account/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Delete your account');
    await expect(
      page.getByRole('heading', { name: 'You have 7 days to change your mind' }),
    ).toBeVisible();
    await axe(page);
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    const since = new Date();
    await page.getByRole('button', { name: 'Delete my account' }).click();
    const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
    await dialog.getByLabel('Current password').fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    // The email link waits for a click (D-554).
    const confirmMail = await latestEmailTo(email, {
      since,
      subject: 'Confirm deleting your AyoungVest account',
    });
    await page.goto(extractLink(confirmMail, '/account/delete-confirm'));
    await expect(page).toHaveURL(/\/account\/delete-confirm$/); // the token left the address bar
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(
      page.getByRole('heading', { name: /^Your account will be deleted on / }),
    ).toBeVisible();

    // Another member can't see the profile any more.
    const other = await browser.newPage();
    await openAs(other, 'member', `/u/${userId}`);
    await expect(other.getByRole('heading', { name: 'Deleting Member' })).toHaveCount(0);
    await other.close();

    // Signing in shows the date and "Cancel deletion"; cancelling brings the account back.
    await page.context().clearCookies();
    await signIn(page, email);
    await expect(page).toHaveURL(/\/account-deletion-scheduled$/);
    await axe(page);
    await page.getByRole('button', { name: 'Cancel deletion' }).click();
    await expect(
      page.getByRole('heading', { name: 'Your account will not be deleted' }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Sign in' }).click();
    await signIn(page, email);
    await expect(page).not.toHaveURL(/\/sign-in|\/account-deletion-scheduled/);
  });
});
