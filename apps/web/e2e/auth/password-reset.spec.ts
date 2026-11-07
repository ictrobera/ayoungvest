import { expect, test } from '../fixtures';
import { E2E_EMAIL } from '../support/accounts';
import { extractLink, latestEmailTo } from '../support/mailpit';

// Password reset, full stack (PP1.1-S12, ACC-05; copy D-246). The reset account is used only here:
// a reset ends all its sessions. One run (desktop) is enough for the shared account.

const NEW_PASSWORD = 'a brand new passphrase';
const SENT = 'If an account exists for this email, we sent a link. It works for 1 hour.';

test.describe('forgot and reset', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough: shared account');

  test('ask for a link, set a new password from the email, sign in with it', async ({ page }) => {
    const since = new Date();
    await page.goto('/sign-in');
    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reset your password');
    await page.getByLabel('Email').fill(E2E_EMAIL.reset);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText(SENT)).toBeVisible();

    const email = await latestEmailTo(E2E_EMAIL.reset, { since });
    expect(email.subject).toBe('Reset your AyoungVest password');
    await page.goto(extractLink(email, '/reset-password'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose a new password');
    await expect(page).toHaveURL(/\/reset-password$/); // the token is gone from the address bar

    // A short password is an inline error, and the link still works afterwards.
    await page.getByLabel('New password').fill('short');
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByText('Use 10 to 128 characters.')).toHaveCount(1); // hint hidden
    await page.getByLabel('New password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Save new password' }).click();

    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(
      page.getByText('Your password was changed. Sign in with your new password.'),
    ).toBeVisible();
    await page.getByLabel('Email').fill(E2E_EMAIL.reset);
    await page.getByLabel('Password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    const changed = await latestEmailTo(E2E_EMAIL.reset, {
      since,
      subject: 'Your AyoungVest password was changed',
    });
    expect(changed.subject).toBe('Your AyoungVest password was changed');
  });

  test('an unknown email gets exactly the same answer', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill('nobody@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByText(SENT)).toBeVisible();
  });
});

test('an invalid link shows the approved message and a way to ask again', async ({ page }) => {
  await page.goto(`/reset-password?token=${'A'.repeat(43)}`);
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save new password' }).click();
  await expect(
    page.getByText(
      "This link isn't valid or has already been used. You can ask for a new one from the sign-in page.",
    ),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Request a new link' }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
});
