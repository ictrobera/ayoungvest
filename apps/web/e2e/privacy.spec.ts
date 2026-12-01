import { expect, test } from './fixtures';
import { openAs } from './support/accounts';
import { FRESH_PASSWORD, signUpFresh } from './support/fresh-account';
import { latestEmailTo } from './support/mailpit';

// Privacy self-service in the browser, full stack (PP1.12-S07a; PRF-09, SRS §5.3, A-7; D-556): the
// "people search" switch takes a member out of search, a data request is sent and listed, and a
// data export is prepared, emailed and downloaded while signed in. One run (desktop): it signs up.

test.describe('privacy settings', () => {
  test.skip(({ isMobile }) => isMobile, 'one run is enough: it signs up an account');

  test('search switch, a data request and a data export', async ({ page, browser }, testInfo) => {
    const name = `Privacy Tester ${Date.now()}`;
    const email = `e2e-privacy-${Date.now()}-${testInfo.project.name}@example.com`;
    await signUpFresh(page, email, name);

    // Settings → Privacy: both switches on, the consents with their dates.
    await page.goto('/settings');
    await page.getByRole('link', { name: /Privacy/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy');
    const searchSwitch = page.getByRole('switch', { name: 'Show me in people search' });
    await expect(searchSwitch).toBeChecked();
    await expect(page.getByText('Data hosting', { exact: true })).toBeVisible();
    await searchSwitch.click();
    await expect(searchSwitch).not.toBeChecked();

    // Another member no longer finds this person.
    const other = await browser.newPage();
    await openAs(other, 'member', '/home');
    // The search index is updated by a background job, so wait for it to catch up.
    await expect
      .poll(async () => {
        const found = (await (
          await other.request.get(`/api/v1/search/people?q=${encodeURIComponent(name)}`)
        ).json()) as { data: { data: { displayName: string }[] } };
        return found.data.data.map((p) => p.displayName);
      })
      .not.toContain(name);
    await other.close();

    // Data requests: send one, see it listed with its due date.
    await page.goto('/settings/data-requests');
    await page.getByLabel('Correct my data').check();
    await page.getByLabel('Tell us more').fill('My city on my profile is wrong.');
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText("Request sent. We'll email you when we answer.")).toBeVisible();
    await expect(page.getByText('Received')).toBeVisible();
    await expect(page.getByText(/^Answer due by /)).toBeVisible();

    // Data export: ask (password again), wait while it is prepared, then download.
    await page.goto('/settings/data-export');
    const since = new Date();
    await page.getByRole('button', { name: 'Prepare a copy of my data' }).click();
    const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
    await dialog.getByLabel('Current password').fill(FRESH_PASSWORD);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    const download = page.getByRole('link', { name: 'Download my data' });
    await expect(download).toBeVisible({ timeout: 30_000 });
    const ready = await latestEmailTo(email, {
      since,
      subject: 'Your AyoungVest data export is ready',
    });
    expect(ready.text).toContain('/settings/data-export');
    const href = await download.getAttribute('href');
    const res = await page.request.get(href!, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
  });
});
