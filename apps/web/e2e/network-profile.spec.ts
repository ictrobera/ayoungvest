import type { Browser } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Connecting from profiles, full stack (PP1.5-S05, NET-01, NET-02, NET-04). The two connect
// accounts are used only here; the seed resets them. One run (desktop): the test changes them.

async function member(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
  const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
    data: { user: { id: string } };
  };
  return { context, page, id: session.data.user.id };
}

test.describe('network actions on profiles', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test changes the connect accounts');

  test('connect, accept, unfollow and remove', async ({ browser }) => {
    const a = await member(browser, E2E_EMAIL.connectA);
    const b = await member(browser, E2E_EMAIL.connectB);

    await a.page.goto(`/u/${b.id}`);
    await a.page.getByRole('button', { name: 'Connect', exact: true }).click();
    await a.page.getByLabel('Add a note (optional)').fill('We met at the agritech meetup.');
    await a.page.getByRole('button', { name: 'Send request' }).click();
    await expect(a.page.getByRole('button', { name: /Pending/ })).toBeVisible();

    await b.page.goto(`/u/${a.id}`);
    await b.page.getByRole('button', { name: 'Accept' }).click();
    await expect(b.page.getByRole('button', { name: /Connected/ })).toBeVisible();

    await a.page.reload();
    await expect(a.page.getByRole('button', { name: /Connected/ })).toBeVisible();
    const unfollow = a.page.getByRole('button', { name: 'Unfollow E2E connectB' });
    await unfollow.click();
    await expect(a.page.getByRole('button', { name: 'Follow', exact: true })).toBeVisible();

    await a.page.getByRole('button', { name: /Connected/ }).click();
    await a.page.getByRole('menuitem', { name: 'Remove connection' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Remove connection' }).click();
    await expect(a.page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();

    // [TRS-02] A blocks B: A leaves the profile, and B can no longer open A's.
    await a.page.getByRole('button', { name: 'More actions for E2E connectB' }).click();
    await a.page.getByRole('menuitem', { name: 'Block' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Block E2E connectB' }).click();
    await expect(a.page).toHaveURL(/\/home$/);
    await b.page.goto(`/u/${a.id}`);
    await expect(b.page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await a.context.close();
    await b.context.close();
  });
});
