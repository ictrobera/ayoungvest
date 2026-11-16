import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// The profile page, full stack (PP1.3-S11, PRF-01, PRF-06, D-g, D-264; plan E2E "members-only
// profile not visible when logged out"). The profile account is used only here; the seed resets
// it before every run. One run (desktop): the tests change its visibility.

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** Saves profile fields through the API as the signed-in page; answers the user's ID. */
async function saveProfile(request: APIRequestContext, patch: Record<string, unknown>) {
  const session = (await (await request.get('/api/v1/auth/session')).json()) as {
    data: { user: { id: string }; csrfToken: string };
  };
  const res = await request.patch('/api/v1/me/profile', {
    data: patch,
    headers: { 'X-CSRF-Token': session.data.csrfToken },
  });
  expect(res.status()).toBe(200);
  return session.data.user.id;
}

const noindex = (page: Page) => page.locator('meta[name="robots"][content="noindex"]');

test.describe('profile page', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the tests change the profile account');
  test.describe.configure({ mode: 'serial' });

  test('public: visitors see it; members-only: visitors get the sign-in prompt and no data', async ({
    page,
    browser,
  }) => {
    await signIn(page, E2E_EMAIL.profile);
    const id = await saveProfile(page.request, {
      headline: 'Builds irrigation sensors',
      city: 'Hawassa',
      countryCode: 'ET',
      tags: { role: ['founder'] },
      skills: ['Embedded systems'],
      visibility: 'public',
    });

    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/u/${id}`);
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('E2E profile');
    await expect(visitor.getByText('Builds irrigation sensors')).toBeVisible();
    await expect(visitor.getByText('Hawassa, Ethiopia')).toBeVisible();
    await expect(visitor.getByText('Embedded systems')).toBeVisible();
    await expect(noindex(visitor)).toHaveCount(0);

    await saveProfile(page.request, { visibility: 'members' });
    await visitor.reload();
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(
      'Sign in to see this profile',
    );
    await expect(visitor.getByText('E2E profile')).toHaveCount(0);
    await expect(visitor.getByText('Builds irrigation sensors')).toHaveCount(0);
    await expect(noindex(visitor)).toHaveCount(1);

    // An unknown ID looks the same.
    await visitor.goto('/u/0190a000-0000-7000-8000-00000000dead');
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(
      'Sign in to see this profile',
    );
    await visitorContext.close();
  });

  test('the owner opens /profile, sees the empty Activity tab, and copies the link', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, E2E_EMAIL.profile);
    await page.goto('/profile');
    await expect(page).toHaveURL(/\/u\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E profile');
    await expect(page.getByRole('heading', { level: 2, name: 'Projects' })).toBeVisible();
    await page.getByRole('tab', { name: 'Activity' }).click();
    // PP1.8-S21: the Activity tab is live; this account has none yet.
    await expect(
      page.getByText('Your posts, project updates and comments will appear here.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit profile' })).toHaveAttribute(
      'href',
      '/profile/edit',
    );

    await page.getByRole('button', { name: 'Copy profile link' }).click();
    await expect(page.getByText('Profile link copied.')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(page.url());
  });
});
