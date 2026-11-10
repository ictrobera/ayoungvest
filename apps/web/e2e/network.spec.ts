import type { Browser } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// The plan's network E2E (PP1.5-S07, NET-01, NET-02, NOT-01): A asks B to connect, B sees the bell
// count, opens the Requests tab from the notification, accepts, and both are connected. The two
// network accounts are used only here. One run (desktop): the test changes them.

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

test.describe('network page', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test changes the network accounts');

  test('request → bell → accept → connected on both sides', async ({ browser }) => {
    const a = await member(browser, E2E_EMAIL.networkA);
    const b = await member(browser, E2E_EMAIL.networkB);

    await a.page.goto(`/u/${b.id}`);
    await a.page.getByRole('button', { name: 'Connect', exact: true }).click();
    await a.page.getByRole('button', { name: 'Send request' }).click();
    await a.page.goto('/network?tab=requests');
    await expect(a.page.getByText(/Pending · expires/)).toBeVisible();

    // The notification arrives through the outbox; the bell checks on load.
    const bell = b.page.getByRole('banner').getByRole('link', { name: /^Notifications/ });
    await expect(async () => {
      await b.page.reload();
      await expect(bell).toHaveAccessibleName('Notifications, 1 new', { timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await bell.click();
    await b.page.getByText('E2E networkA wants to connect with you.').click();
    await expect(b.page).toHaveURL(/\/network\?tab=requests$/);
    await b.page.getByRole('button', { name: 'Accept' }).click();

    await b.page.getByRole('tab', { name: 'Connections' }).click();
    await expect(b.page.getByRole('link', { name: 'E2E networkA' })).toBeVisible();
    await a.page.goto('/network');
    await expect(a.page.getByRole('link', { name: 'E2E networkB' })).toBeVisible();

    await a.page.getByRole('button', { name: 'Remove connection' }).click();
    await a.page.getByRole('dialog').getByRole('button', { name: 'Remove connection' }).click();
    await expect(a.page.getByText('No connections yet')).toBeVisible();

    // PP1.5-S08: A follows B; B follows back from Followers, then blocks A and unblocks in Settings.
    await a.page.goto(`/u/${b.id}`);
    await a.page.getByRole('button', { name: 'Follow', exact: true }).click();
    await a.page.goto('/network?tab=following');
    await expect(a.page.getByRole('link', { name: 'E2E networkB' })).toBeVisible();
    await b.page.goto('/network?tab=followers');
    await b.page.getByRole('button', { name: 'Follow back' }).click();
    await expect(b.page.getByRole('button', { name: 'Follow back' })).toBeHidden();
    await b.page.getByRole('button', { name: 'More actions for E2E networkA' }).click();
    await b.page.getByRole('menuitem', { name: 'Block' }).click();
    await b.page.getByRole('dialog').getByRole('button', { name: 'Block E2E networkA' }).click();
    await expect(b.page.getByText('No followers yet')).toBeVisible();
    await b.page.goto('/settings/blocked');
    await b.page.getByRole('button', { name: 'Unblock' }).click();
    await b.page.getByRole('dialog').getByRole('button', { name: 'Unblock E2E networkA' }).click();
    await expect(b.page.getByText('No blocked members')).toBeVisible();
    await a.context.close();
    await b.context.close();
  });
});
