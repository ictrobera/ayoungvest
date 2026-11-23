import { expect, test } from '../fixtures';
import { openAs } from '../support/accounts';

// The curator console, full stack (PP1.10-S08c; OPP-01, OPP-02, OPP-04, OPP-07 hooks, C-6): the
// admin registers a source from the form, writes a listing whose link another listing already
// uses (the seed's "E2E Seed Grant"), saves it with a reason, marks eligibility unconfirmed,
// publishes, marks it checked, hides and shows it again, then archives it so other specs keep the
// seed as it was. One run (desktop): the test changes shared data.

test.describe('curator console', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test changes the Hub');

  test('register a source, save a duplicate with a reason, publish, check, hide, show, archive', async ({
    page,
  }) => {
    const domain = `e2e-${Date.now()}.org`;
    await openAs(page, 'admin', '/admin/opportunities');
    await page.getByRole('link', { name: 'New listing' }).click();

    // A source registered from the form is chosen at once.
    await page.getByRole('button', { name: 'Register a new source' }).click();
    const dialog = page.getByRole('dialog', { name: 'Register a source' });
    await dialog.getByLabel('Name', { exact: true }).fill(`E2E Trust ${domain}`);
    await dialog.getByLabel(/^Domains/).fill(domain);
    await dialog.getByLabel('What the terms allow').selectOption('link_and_summary');
    await dialog.getByRole('button', { name: 'Register source' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel('Source', { exact: true })).toHaveValue(/.+/);

    // The listing reuses the seed grant's link, under the seed's own source so it can publish.
    await page
      .getByLabel('Source', { exact: true })
      .selectOption({ label: 'E2E Foundation (example.org)' });
    await page.getByLabel('Title', { exact: true }).fill('E2E Curated Grant');
    await page.getByLabel('Organization', { exact: true }).fill('E2E Foundation');
    await page.getByLabel('Type', { exact: true }).selectOption('grant');
    await page
      .getByLabel('Link to this opportunity on the source’s website')
      .fill('https://example.org/calls/e2e-seed-grant');
    await page.getByRole('button', { name: 'Global' }).click();
    await page.getByRole('button', { name: 'Agriculture and food' }).click();
    await page.getByRole('button', { name: 'Idea' }).click();
    await page.getByLabel('Date', { exact: true }).fill(`${new Date().getUTCFullYear() + 1}-03-31`);
    await page.getByLabel('Eligibility', { exact: true }).fill('Early teams anywhere.');
    // The innermost block holding the field: its own "Unconfirmed" box.
    const eligibility = page
      .locator('div', { has: page.getByLabel('Eligibility', { exact: true }) })
      .last();
    await eligibility.getByRole('checkbox', { name: 'Unconfirmed' }).check();

    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(
      page.getByText('Another open or draft listing already uses this source link:'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible();
    await page
      .getByLabel('Reason to save anyway (at least 5 characters)')
      .fill('Second round of the call');
    await page.getByRole('button', { name: 'Save anyway' }).click();
    await expect(page).toHaveURL(/\/admin\/opportunities\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: 'E2E Curated Grant' })).toBeVisible();

    await page.getByRole('button', { name: 'Publish' }).click();
    await expect(page.getByText('Listing published.')).toBeVisible();

    // S09b: verify with how it was checked and a note.
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    const verify = page.getByRole('dialog', { name: 'Verify this listing' });
    await verify.getByRole('radio', { name: 'Official source page' }).click();
    await verify
      .getByLabel('What you checked (at least 5 characters)')
      .fill('Checked the call page.');
    await verify.getByRole('button', { name: 'Verify', exact: true }).click();
    await expect(page.getByText('Listing verified.')).toBeVisible();
    await expect(page.getByText(/^Verified by curators on /).first()).toBeVisible();
    await page.getByRole('button', { name: 'Mark as checked' }).click();
    await expect(page.getByText('Marked as checked today.')).toBeVisible();

    await page.getByRole('button', { name: 'Hide' }).click();
    const hide = page.getByRole('dialog', { name: 'Hide this listing' });
    await hide.getByLabel('Reason (at least 5 characters)').fill('Checking a report');
    await hide.getByRole('button', { name: 'Hide' }).click();
    await page.getByRole('button', { name: 'Show again' }).click();
    const show = page.getByRole('dialog', { name: 'Show this listing again' });
    await show.getByLabel('Reason (at least 5 characters)').fill('Report checked, all fine');
    await show.getByRole('button', { name: 'Show again' }).click();
    await expect(page.getByRole('button', { name: 'Hide' })).toBeVisible();

    // S09c: the admin spot-checks the verification on the Verifications page.
    const editPage = page.url();
    await page
      .getByRole('navigation', { name: 'Admin sections' })
      .getByRole('link', { name: 'Verifications' })
      .click();
    const item = page.getByRole('listitem').filter({ hasText: 'E2E Curated Grant' }).first();
    await item.getByRole('button', { name: 'Spot-check' }).click();
    await page
      .getByRole('dialog', { name: 'Spot-check this verification' })
      .getByRole('button', { name: 'Checks out' })
      .click();
    await expect(page.getByText('Spot check recorded.')).toBeVisible();
    await expect(item.getByText(/^Spot check passed on /)).toBeVisible();

    await page.goto(editPage);
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('Listing archived.')).toBeVisible();
  });

  test('a member gets no curator console', async ({ page }) => {
    await openAs(page, 'member', '/admin/opportunities');
    await expect(page.getByRole('heading', { level: 1, name: 'Opportunities' })).toHaveCount(0);
  });
});
