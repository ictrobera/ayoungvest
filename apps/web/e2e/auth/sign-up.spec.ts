import { expect, test } from '../fixtures';
import { latestEmailTo, extractLink } from '../support/mailpit';

// Sign-up and email verification, full stack (PP1.1-S11, ACC-01, ACC-02, TRS-08; copy D-245).
// The plan's E2E: sign up → read the email from Mailpit → verify → land on onboarding. The data-
// hosting box text is a dev/test placeholder (the test build shows the form; production doesn't).

const PASSWORD = 'a long enough passphrase';

test('sign up, confirm the email from Mailpit, and land on onboarding signed in', async ({
  page,
}, testInfo) => {
  const email = `e2e-signup-${Date.now()}-${testInfo.project.name}@example.com`;
  const since = new Date();
  await page.goto('/sign-up');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create account');
  await page.getByLabel('Name').fill('Abebe Kebede');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await expect(page.getByText(`${[...PASSWORD].length} characters`)).toBeVisible();
  for (const name of [/Terms of Service/, /Privacy Notice$/, /Code of Conduct/]) {
    await page.getByRole('checkbox', { name }).check();
  }
  await page.getByRole('checkbox', { name: /stored on servers outside Ethiopia/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/check-email$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Check your email');
  await expect(page.getByText(`We sent an email to ${email}. Open it to continue.`)).toBeVisible();

  const message = await latestEmailTo(email, { since });
  expect(message.subject).toBe('Confirm your email for AyoungVest');
  const link = extractLink(message, '/verify-email');
  await page.goto(link);
  await expect(page).toHaveURL(/\/onboarding$/); // the token is gone from the address bar
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set up your profile');
});

test('an invalid link shows the approved message and offers a resend', async ({ page }) => {
  await page.goto(`/verify-email?token=${'A'.repeat(43)}`);
  await expect(
    page.getByRole('heading', {
      name: "This link isn't valid or has already been used. If you've already confirmed your email, you can sign in.",
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/verify-email$/);
  await expect(page.getByRole('button', { name: 'Resend verification email' })).toBeVisible();
});

test('the boxes are required, and typed values stay', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Abebe Kebede');
  await page.getByLabel('Email').fill('abebe@example.com');
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Use 10 to 128 characters.').last()).toBeVisible();
  await expect(page.getByText('Please accept this to continue.')).toHaveCount(4);
  await expect(page.getByLabel('Email')).toHaveValue('abebe@example.com');
});
