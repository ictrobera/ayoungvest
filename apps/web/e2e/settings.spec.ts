import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD, openAs } from './support/accounts';

// Settings and password change with re-authentication, full stack (PP1.1-S13, SEC-03; D-247).
// The settings account is used only here: a change ends its other sessions. One run (desktop).

const NEW_PASSWORD = 'a brand new passphrase';

async function signInThroughPage(page: Page, email: string, password: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

test('the settings hub lists Account and opens it', async ({ page }) => {
  await openAs(page, 'member', '/settings');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  await page.getByRole('link', { name: /Account/ }).click();
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account');
  await expect(page.getByText(E2E_EMAIL.member)).toBeVisible();
});

test.describe('password change', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough: shared account');

  test('asks to confirm the current password, then changes it', async ({ page }) => {
    await signInThroughPage(page, E2E_EMAIL.settings, E2E_PASSWORD);
    await page.goto('/settings/account');
    await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel('Confirm new password').fill(NEW_PASSWORD);
    await page.getByRole('button', { name: 'Change password' }).click();

    const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Current password').fill('wrong horse battery');
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await expect(dialog.getByText(/That email or password isn't right/)).toBeVisible();
    await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await expect(
      page.getByText('Password changed. Your other devices were signed out.'),
    ).toBeVisible();

    // This device stays signed in; the new password works on the next sign-in.
    await page.goto('/home');
    await expect(page).toHaveURL(/\/home$/);
    await page.context().clearCookies();
    await signInThroughPage(page, E2E_EMAIL.settings, NEW_PASSWORD);
  });
});
