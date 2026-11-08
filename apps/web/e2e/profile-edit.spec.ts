import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// Profile editing, full stack (PP1.3-S13, PRF-01, PRF-06, D-269). The edit-profile account is used
// only here; the seed resets it before every run. One run (desktop): the test changes it.

test.describe('profile editing', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test changes the edit-profile account');

  test('basics, about and visibility are saved and shown on the profile', async ({
    page,
    browser,
  }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.editProfile);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto('/profile');
    await page.getByRole('link', { name: 'Edit profile' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit profile' })).toBeVisible();
    const profileUrl = await page.getByRole('link', { name: 'View profile' }).getAttribute('href');

    await page.getByLabel('Name').fill('Hanna Girma');
    await page.getByLabel('Headline').fill('Builds irrigation sensors');
    await page.getByLabel('Bio').fill('Engineer from Hawassa.');
    await expect(page.getByText('22 of 2000 characters')).toBeVisible();
    await page.getByLabel('City or town').fill('Hawassa');
    await page.getByRole('button', { name: 'Save changes' }).first().click();
    await expect(page.getByText('Changes saved.')).toBeVisible();

    await page.getByRole('button', { name: 'Founder', exact: true }).click();
    await page.getByRole('button', { name: 'Add link' }).click();
    await page.getByLabel('Link name').fill('Website');
    await page.getByLabel('Web address').fill('example.com');
    await page.getByRole('button', { name: 'Save changes' }).nth(1).click();
    await expect(
      page.getByText('Enter a web address that starts with http:// or https://.').first(),
    ).toBeVisible();
    await page.getByLabel('Web address').fill('https://example.com');
    await page.getByRole('button', { name: 'Save changes' }).nth(1).click();
    await expect(page.getByText('Changes saved.').last()).toBeVisible();

    await page.getByRole('radio', { name: 'Public' }).click();
    await expect(page.getByText('Profile visibility saved.')).toBeVisible();

    // A visitor (no session) now sees the public profile with the new details.
    const visitor = await browser.newContext();
    const view = await visitor.newPage();
    await view.goto(profileUrl!);
    await expect(view.getByRole('heading', { level: 1, name: 'Hanna Girma' })).toBeVisible();
    await expect(view.getByText('Builds irrigation sensors')).toBeVisible();
    await expect(view.getByText('Founder', { exact: true })).toBeVisible();
    await expect(view.getByRole('link', { name: 'Website' })).toBeVisible();
    await visitor.close();
  });
});
