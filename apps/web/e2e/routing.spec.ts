import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { signInAs } from './support/accounts';

// Routing and guards (PM0.3-S06) on the test build, with real seeded sessions since PP1.1-S10
// (D-244). Guards are UX only; the API enforces access (C-1).

const asRole = (page: Page, as: 'visitor' | 'member' | 'admin') => signInAs(page, as);
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

test('visitor: /home redirects to the sign-in page with next=%2Fhome (PP1.1-S10)', async ({
  page,
}) => {
  await asRole(page, 'visitor');
  await page.goto('/home');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fhome$/);
  await expect(heading(page)).toHaveText('Sign in');
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page).toHaveTitle('Sign in — AyoungVest');
});

test('visitor: unknown legal pages and unknown paths are "Page not found"', async ({ page }) => {
  await asRole(page, 'visitor');
  for (const path of ['/legal/cookies', '/nope']) {
    await page.goto(path);
    await expect(heading(page)).toHaveText('Page not found');
  }
  await expect(page).toHaveTitle('Page not found — AyoungVest');
});

test('member: / goes to /home in the member frame', async ({ page }) => {
  await asRole(page, 'member');
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await expect(heading(page)).toHaveText('Home');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Notifications' })).toBeVisible();
});

test('member: /admin is "Page not found" (A-7)', async ({ page }) => {
  await asRole(page, 'member');
  await page.goto('/admin');
  await expect(heading(page)).toHaveText('Page not found');
  await expect(page.getByRole('link', { name: 'Back to app' })).toHaveCount(0);
});

test('admin: /admin loads the admin frame', async ({ page }) => {
  await asRole(page, 'admin');
  await page.goto('/admin');
  // The first section an admin may open (PP1.2-S03): the audit log.
  await expect(heading(page)).toHaveText('Audit log');
  await expect(page.getByRole('link', { name: 'Back to app' })).toBeVisible();
});

test.describe('desktop side nav', () => {
  // Declared up front, so the skipped phone run never opens a page (or gets an axe scan).
  test.skip(({ isMobile }) => isMobile, 'the desktop side nav lists every R1 item');

  test('every nav item leads to a page, never to "Page not found"', async ({ page }) => {
    await asRole(page, 'member');
    await page.goto('/home');
    const links = page.getByRole('navigation', { name: 'Main' }).getByRole('link');
    for (const name of await links.allInnerTexts()) {
      await links.filter({ hasText: name }).first().click();
      await expect(heading(page)).not.toHaveText('Page not found');
    }
  });
});

test('a deep link survives a reload', async ({ page }) => {
  await asRole(page, 'member');
  await page.goto('/projects/new');
  await page.reload();
  await expect(heading(page)).toHaveText('Post a project');
});
