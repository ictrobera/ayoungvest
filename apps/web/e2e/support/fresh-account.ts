import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

import { extractLink, latestEmailTo } from './mailpit';

// A brand-new account for browser tests that change it for good (deletion, exports, PP1.12): sign
// up, confirm the email from Mailpit, and skip the profile wizard (every step is optional).

export const FRESH_PASSWORD = 'a long enough passphrase';

export async function signUpFresh(page: Page, email: string, name: string): Promise<string> {
  const since = new Date();
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(FRESH_PASSWORD);
  for (const label of [/Terms of Service/, /Privacy Notice$/, /Code of Conduct/]) {
    await page.getByRole('checkbox', { name: label }).check();
  }
  await page.getByRole('checkbox', { name: /stored on servers outside Ethiopia/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email$/);
  await page.goto(extractLink(await latestEmailTo(email, { since }), '/verify-email'));
  await expect(page).toHaveURL(/\/onboarding$/);
  for (let step = 1; step <= 8; step += 1) {
    await expect(page.getByText(`Step ${step} of 8`)).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page).toHaveURL(/\/u\//);
  const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
    data: { user: { id: string } };
  };
  return session.data.user.id;
}
