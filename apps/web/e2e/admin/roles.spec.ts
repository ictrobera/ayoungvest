import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures';
import { E2E_EMAIL, E2E_PASSWORD, openAs } from '../support/accounts';

// Role editing, full stack (PP1.2-S05, ADM-01, TRS-06, SEC-03; plan E2E "admin finds a user and
// grants curator"). One run (desktop): the specs change shared accounts' roles.

async function signInThroughPage(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/**
 * Save, confirming the password in "Confirm it's you" when asked. The tests share one admin
 * session, so after one of them re-authenticates, the others aren't asked for 10 minutes
 * (PP1.3-S08 fix: the tests' order decided whether the dialog appeared).
 */
async function saveWithPassword(page: Page) {
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && /\/admin\/users\/[^/]+\/roles$/.test(r.url()),
  );
  await page.getByRole('button', { name: 'Save roles' }).click();
  const first = await saved;
  if (first.status() !== 403) return; // no re-authentication needed (a recent one is shared)
  const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
  await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}

test.describe('role editor', () => {
  // Declared up front, so the skipped phone run never opens a page (or gets an axe scan).
  test.skip(({ isMobile }) => isMobile, 'one run: the tests change shared accounts');

  test('admin finds a user, grants curator with a reason, and the log shows it', async ({
    page,
    browser,
  }) => {
    await openAs(page, 'admin', '/admin/users');
    await page.getByLabel('Search').fill('e2e-roles@');
    await page.getByRole('link', { name: /E2E roles/ }).click();
    await page.getByRole('checkbox', { name: 'Curator' }).click();
    await page.getByLabel('Reason', { exact: true }).fill('runs the opportunity desk');
    await saveWithPassword(page);
    await expect(page.getByRole('status').filter({ hasText: 'Roles saved.' })).toBeVisible();
    await expect(page.getByText('Curator', { exact: true }).first()).toBeVisible();

    await page.goto('/admin/audit?action=user.roles.set');
    await expect(
      // Newest first; the log keeps entries from earlier runs (append-only).
      page.getByRole('row').filter({ hasText: 'runs the opportunity desk' }).first(),
    ).toContainText('E2E admin');

    // The new curator: the console opens on Opportunities, their section since PP1.10-S08;
    // Users stays "Page not found".
    const context = await browser.newContext();
    const curator = await context.newPage();
    await signInThroughPage(curator, E2E_EMAIL.roles);
    await curator.goto('/admin');
    await expect(curator).toHaveURL(/\/admin\/opportunities$/);
    await expect(curator.getByRole('heading', { level: 1 })).toHaveText('Opportunities');
    await curator.goto('/admin/users');
    await expect(curator.getByRole('heading', { level: 1 })).toHaveText('Page not found');
    await context.close();
  });

  test('the only admin cannot remove their own admin role', async ({ page }) => {
    await openAs(page, 'admin', '/admin/users');
    await page.getByLabel('Search').fill('e2e-admin@');
    await page.getByRole('link', { name: /E2E admin/ }).click();
    await page.getByRole('checkbox', { name: 'Admin' }).click();
    await expect(page.getByText(/lose access to the admin console/)).toBeVisible();
    await page.getByLabel('Reason', { exact: true }).fill('stepping down');
    await saveWithPassword(page);
    await expect(
      page.getByText('There must always be at least one admin. Make someone else an admin first.'),
    ).toBeVisible();
  });

  test('a moderator sees the user detail without the role editor or emails', async ({ page }) => {
    await signInThroughPage(page, E2E_EMAIL.moderator);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/users$/);
    await page.getByLabel('Search').fill('E2E member');
    await page.getByRole('link', { name: /E2E member/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E member');
    await expect(page.getByText(E2E_EMAIL.member)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save roles' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'View entries about this user' })).toHaveCount(0);
  });
});
