import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// UC-02 up to the connection request (PP1.9-S08, NET-09, NET-01; FD-5c): a member finds someone
// open to co-found with a skill they need, opens the profile and asks to connect with a note.
// The two accounts are used only here. One run (desktop): the test changes them.

test.describe('find a co-founder', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test sends a connection request');

  test('Open to co-found + a skill → profile → connection request with a note', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.cofoundSeeker);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto('/network');
    await page.getByRole('tab', { name: 'Find people' }).click();
    await page.getByRole('button', { name: 'Open to co-found' }).click();
    await page.getByRole('button', { name: /^Filters/ }).click();
    const panel = page.getByRole('dialog', { name: 'Filters' });
    await panel.getByLabel('Skills').fill('Soil science');
    await panel.getByLabel('Skills').press('Enter');
    await panel.getByRole('button', { name: 'Show results' }).click();

    await expect(page).toHaveURL(/openToCofound=true/);
    await expect(page).toHaveURL(/skills=Soil(\+|%20)science/);
    await expect(page.getByText('Matching skills: Soil science')).toBeVisible();
    await page.getByRole('link', { name: 'E2E cofounder' }).click();

    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await page.getByLabel('Add a note (optional)').fill('I work on soil sensors. Shall we talk?');
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('button', { name: /Pending/ })).toBeVisible();
  });
});
