import type { Browser, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Preferences and theme sync, full stack (PP1.3-S12, L10N-01, UI-04, D-h). The preferences account
// is used only here; the seed resets it before every run. One run (desktop): the tests change it.

async function signIn(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(E2E_EMAIL.preferences);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** A second device: its own browser context, signed in from scratch. */
async function otherDevice(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  return { context, page };
}

const isDark = (page: Page) =>
  page.evaluate(() => document.documentElement.classList.contains('dark'));

test.describe('preferences', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the tests change the preferences account');
  test.describe.configure({ mode: 'serial' });

  test('the Ethiopian calendar shows experience months in Ethiopian on the profile', async ({
    page,
  }) => {
    await signIn(page);
    const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
      data: { csrfToken: string };
    };
    const added = await page.request.post('/api/v1/me/experiences', {
      data: {
        title: 'Field engineer',
        organization: 'Sensa',
        startDate: '2024-03',
        isCurrent: true,
      },
      headers: { 'X-CSRF-Token': session.data.csrfToken },
    });
    expect(added.status()).toBe(201);

    await page.goto('/settings/preferences');
    await page.getByRole('radio', { name: 'Ethiopian' }).click();
    await expect(page.getByRole('radio', { name: 'Ethiopian' })).toBeChecked();
    await page.goto('/profile');
    await expect(page.getByText('Megabit 2016 E.C. – Present')).toBeVisible();

    await page.goto('/settings/preferences');
    await page.getByRole('radio', { name: 'Gregorian' }).click();
    await expect(page.getByRole('radio', { name: 'Gregorian' })).toBeChecked();
  });

  test('dark on one device is dark on the next, with no flash on the next load', async ({
    page,
    browser,
  }) => {
    await signIn(page);
    await page.goto('/settings/preferences');
    const saved = page.waitForResponse((r) => r.url().endsWith('/me/settings'));
    await page.getByRole('radio', { name: 'Dark' }).click();
    expect((await saved).status()).toBe(200);
    expect(await isDark(page)).toBe(true);

    const other = await otherDevice(browser);
    await expect.poll(() => isDark(other.page)).toBe(true);
    // The theme is stored on that device now, so the inline script applies it before React loads.
    await other.page.reload({ waitUntil: 'commit' });
    await other.page.waitForSelector('html.dark', { state: 'attached' });
    await other.context.close();

    // Back to System for the next test.
    await page.getByRole('radio', { name: 'System' }).click();
    await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
  });

  test('a failed theme save puts the previous theme back', async ({ page }) => {
    await signIn(page);
    await page.goto('/settings/preferences');
    await page.route('**/api/v1/me/settings', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } }),
      }),
    );
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(
      page.getByText('Something went wrong on our side. Please try again.'),
    ).toBeVisible();
    await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
    expect(await isDark(page)).toBe(false);
  });
});
