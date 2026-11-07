import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Onboarding, full stack (PP1.3-S09–S11, ACC-07, PRF-06, LEG-01; D-261, D-263, D-264; plan E2E
// "skip all → profile; fill all → the profile shows the values"). Finishing opens the profile.
// Each test has its own account, which the seed resets before every run. One run (desktop): the tests complete onboarding.

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

const PROFILE_URL = /\/u\/[0-9a-f-]{36}$/;
const stepTitle = (page: Page) => page.getByRole('heading', { level: 2 });

/** Presses Continue (or the given button) and waits for that step's save. */
async function next(page: Page, label = 'Continue') {
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url().endsWith('/me/profile'),
  );
  await page.getByRole('button', { name: label }).click();
  expect((await saved).status()).toBe(200);
}

test.describe('onboarding wizard', () => {
  test.skip(
    ({ isMobile }) => isMobile,
    'one run: the tests complete onboarding for their accounts',
  );

  test('fill every step, choose Public, Finish → the profile shows every value', async ({
    page,
  }) => {
    await signIn(page, E2E_EMAIL.onboarding);
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up your profile');
    await expect(page.getByText('Step 1 of 8')).toBeVisible();

    await page.getByRole('button', { name: 'Founder' }).click();
    await next(page);
    await expect(page).toHaveURL(/\/onboarding\?step=2$/);

    // A refresh keeps the place, and Back shows the saved role.
    await page.reload();
    await expect(stepTitle(page)).toHaveText('Where are you based?');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('button', { name: 'Founder' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: 'Skip for now' }).click();

    await page.getByLabel('Country').selectOption('ET');
    await page.getByLabel('City or town').fill('Addis Ababa');
    await next(page);
    await page.getByRole('button', { name: 'Amharic' }).click();
    await next(page);
    await page.getByLabel('Skills').fill('Product design');
    await page.getByLabel('Skills').press('Enter');
    await next(page);
    await expect(stepTitle(page)).toHaveText('What are you interested in?');
    await page.getByRole('button', { name: 'Health' }).click();
    await next(page);
    await page.getByRole('button', { name: 'Agriculture and food' }).click();
    await next(page);
    await page.getByRole('button', { name: 'Co-founder' }).click();
    await page.getByRole('button', { name: 'Mentoring' }).click();
    await next(page);

    await expect(page.getByText('Step 8 of 8')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Members only' })).toBeChecked();
    await page.getByRole('radio', { name: 'Public' }).click();
    await next(page, 'Finish setup');
    await expect(page).toHaveURL(PROFILE_URL);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E onboarding');
    for (const text of ['Addis Ababa, Ethiopia', 'Founder', 'Amharic', 'Product design']) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    for (const text of ['Health', 'Agriculture and food', 'Co-founder', 'Mentoring']) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }

    const me = await page.request.get('/api/v1/me/profile');
    const { data } = (await me.json()) as { data: Record<string, unknown> };
    expect(data).toMatchObject({
      countryCode: 'ET',
      city: 'Addis Ababa',
      languages: [{ code: 'am', proficiency: null }],
      skills: ['Product design'],
      tags: {
        role: ['founder'],
        interest: ['healthtech'],
        sector: ['agritech'],
        lookingFor: ['co_founder'],
        canHelpWith: ['mentoring'],
      },
      visibility: 'public',
      onboardingCompleted: true,
    });
    // The consent rows themselves are checked in the API tests (profiles.update.test.ts).

    // Done: a new app load no longer sends the member to the wizard.
    await page.goto('/home');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home');
  });

  test('leave at step 3 and sign in again → back to the wizard; skip all → the profile, members only', async ({
    page,
  }) => {
    await signIn(page, E2E_EMAIL.onboardingSkip);
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page.getByText('Step 3 of 8')).toBeVisible();
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);

    await signIn(page, E2E_EMAIL.onboardingSkip);
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText('Step 1 of 8')).toBeVisible();
    for (let step = 1; step <= 8; step += 1) {
      await expect(page.getByText(`Step ${step} of 8`)).toBeVisible();
      await page.getByRole('button', { name: 'Skip for now' }).click();
    }
    await expect(page).toHaveURL(PROFILE_URL);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E onboardingSkip');

    const me = await page.request.get('/api/v1/me/profile');
    const { data } = (await me.json()) as { data: Record<string, unknown> };
    expect(data).toMatchObject({ visibility: 'members', onboardingCompleted: true });

    // Settings links back to the wizard, with completion kept.
    await page.goto('/settings');
    await page.getByRole('link', { name: /Set up your profile/ }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText('Step 1 of 8')).toBeVisible();
  });
});
