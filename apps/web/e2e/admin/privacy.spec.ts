import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures';
import { E2E_PASSWORD, openAs } from '../support/accounts';

// The admin side of privacy, full stack (PP1.12-S07b; SRS §5.2–5.3; D-545, D-547): a member sends a
// data request; an admin answers it from the queue; restricts and lifts the member's processing
// (password again) on the user page; and opens the retention review. One run (desktop): it changes
// the shared member account and puts it back.

/**
 * Runs `act`, then confirms the password in "Confirm it's you" only if the server asked (403). The
 * tests share one admin session, so after any of them re-authenticates the others aren't asked for
 * 10 minutes (the same pattern as roles.spec.ts).
 */
async function withPassword(page: Page, act: () => Promise<void>) {
  const answered = page.waitForResponse(
    (r) =>
      r.request().method() !== 'GET' &&
      /\/admin\/users\/[^/]+\/processing-restriction$/.test(r.url()),
  );
  await act();
  if ((await answered).status() !== 403) return;
  const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
  await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}

test.describe('admin privacy', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough: shared accounts');

  test('answer a data request, restrict and lift processing, see the retention review', async ({
    page,
    browser,
  }) => {
    const details = `Please correct my city (${Date.now()}).`;

    // The member sends a request and notes their account ID.
    const member = await browser.newPage();
    await openAs(member, 'member', '/settings/data-requests');
    await member.getByLabel('Correct my data').check();
    await member.getByLabel('Tell us more').fill(details);
    await member.getByRole('button', { name: 'Send request' }).click();
    await expect(member.getByText("Request sent. We'll email you when we answer.")).toBeVisible();
    const session = (await (await member.request.get('/api/v1/auth/session')).json()) as {
      data: { user: { id: string } };
    };
    await member.close();

    // The admin answers it from the queue.
    await openAs(page, 'admin', '/admin/data-requests');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Data requests');
    const row = page.getByRole('listitem').filter({ hasText: details });
    await row.getByRole('button', { name: 'Answer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Answer the request' });
    await dialog.getByLabel('Done').check();
    await dialog.getByLabel('Answer to the member').fill('We corrected your city.');
    await dialog.getByRole('button', { name: 'Save answer' }).click();
    await expect(page.getByText('Answer saved')).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: details })).toHaveCount(0);

    // Restrict, then lift, the member's processing (the password once).
    await page.goto(`/admin/users/${session.data.user.id}`);
    const notRestricted = page.getByText('Processing is not restricted.');
    const lift = page.getByRole('button', { name: 'Lift the restriction' });
    await expect(notRestricted.or(lift)).toBeVisible();
    // A failed earlier attempt (a retry) may have left the shared member restricted.
    if (await lift.isVisible()) await withPassword(page, () => lift.click());
    await expect(notRestricted).toBeVisible();
    await page.getByLabel('Reason (the member sees it)').fill('Objection received by email');
    await withPassword(page, () =>
      page.getByRole('button', { name: 'Restrict processing' }).click(),
    );
    await expect(
      page.getByText(/^Restricted since .*Reason: Objection received by email$/),
    ).toBeVisible();
    await withPassword(page, () => lift.click());
    await expect(notRestricted).toBeVisible();

    // The retention review.
    await page.goto('/admin/retention-review');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retention review');
    await expect(page.getByText(/^Oldest audit event: /)).toBeVisible();
  });
});
