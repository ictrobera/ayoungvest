import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from '../support/accounts';
import { latestEmailTo } from '../support/mailpit';

// Sign-in and sign-out, full stack (PP1.1-S10, ACC-04, D-244): the real API and worker on the test
// database, emails through Mailpit. Every test ends with the axe scan (fixtures). Sign-out tests
// sign in fresh here, so the saved sessions other specs use stay valid.

const desktopOnly = () =>
  test.skip(({ isMobile }) => isMobile, 'one run is enough: shared account');
const phoneOnly = () => test.skip(({ isMobile }) => !isMobile, 'phone layout');
const deskLayout = () => test.skip(({ isMobile }) => isMobile, 'desktop layout');

async function signInThroughPage(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('a seeded member signs in and lands on /home', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
  await expect(page).toHaveTitle('Sign in — AyoungVest');
  await signInThroughPage(page, E2E_EMAIL.member, E2E_PASSWORD);
  await expect(page).toHaveURL(/\/home$/);
});

test('a wrong password shows the approved message and keeps the email', async ({ page }) => {
  await page.goto('/sign-in');
  // An email without an account: the same answer, and no member gets locked by this test.
  await signInThroughPage(page, 'nobody@example.com', 'wrong horse battery');
  await expect(
    page.getByText("That email or password isn't right. Check them and try again."),
  ).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('nobody@example.com');
});

test.describe('lockout and verification', () => {
  desktopOnly();

  test('5 wrong passwords, then even the right one: locked with a countdown', async ({ page }) => {
    await page.goto('/sign-in');
    for (let i = 0; i < 5; i += 1) {
      await signInThroughPage(page, E2E_EMAIL.lockout, 'wrong horse battery');
      await expect(page.getByText(/That email or password isn't right/)).toBeVisible();
    }
    await signInThroughPage(page, E2E_EMAIL.lockout, E2E_PASSWORD);
    await expect(
      page.getByText(/^Too many sign-in attempts\. You can try again in \d+:\d\d\.$/),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();
  });

  test('unverified: the approved message, and resend sends an email (Mailpit)', async ({
    page,
    baseURL,
  }) => {
    const since = new Date();
    await page.goto('/sign-in');
    await signInThroughPage(page, E2E_EMAIL.unverified, E2E_PASSWORD);
    await expect(page.getByText('Please confirm your email address to continue.')).toBeVisible();
    await page.getByRole('button', { name: 'Resend verification email' }).click();
    await expect(
      page.getByText('If an unverified account exists for this email, we sent a new link.'),
    ).toBeVisible();
    const email = await latestEmailTo(E2E_EMAIL.unverified, { since });
    expect(email.subject).toBe('Confirm your email for AyoungVest');
    // The link goes back to the test web server, http or https (browsers.yml, D-698).
    expect(email.text).toContain(`${baseURL}/verify-email?token=`);
  });
});

test.describe('sign-out, desktop', () => {
  deskLayout();

  test('from the account menu: back on the landing page, and /home asks to sign in', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await signInThroughPage(page, E2E_EMAIL.member, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/home');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fhome$/);
  });
});

test.describe('sign-out, phone', () => {
  phoneOnly();

  test('from the More sheet: back on the landing page', async ({ page }) => {
    await page.goto('/sign-in');
    await signInThroughPage(page, E2E_EMAIL.member, E2E_PASSWORD);
    await expect(page).toHaveURL(/\/home$/);
    await page.getByRole('button', { name: 'More' }).click();
    await page
      .getByRole('dialog', { name: 'More' })
      .getByRole('button', { name: 'Sign out' })
      .click();
    await expect(page).toHaveURL(/\/$/);
  });
});
