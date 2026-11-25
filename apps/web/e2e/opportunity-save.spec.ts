import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// UC-04 up to saving, full stack (PP1.10-S07a; OPP-04, OPP-05, OPP-06; D-422). The seed publishes
// two listings (e2e-seed.ts): "E2E Seed Grant" (agritech, idea, verified) and "E2E Water
// Fellowship" (water, MVP, unverified). They reach the search index through the outbox, a moment
// after the seed, so the first search retries until they appear.

test('a member filters the Hub, opens a listing, checks it and saves it', async ({
  page,
  isMobile,
}) => {
  await openAs(page, 'member', '/opportunities');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });

  // Verified only leaves the unverified fellowship out; a sector filter keeps the grant.
  await page.getByRole('button', { name: 'Verified only' }).click();
  await expect(page.getByRole('link', { name: 'E2E Water Fellowship' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Filters/ }).click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('button', { name: 'Agriculture and food' }).click();
  await panel.getByRole('button', { name: 'Show results' }).click();
  await expect(page).toHaveURL(/sectors=agritech/);
  const card = page.getByRole('listitem').filter({ hasText: 'E2E Seed Grant' });
  await expect(card.getByText(/^Verified by curators on /)).toBeVisible();
  await expect(card.getByText(/days left$/)).toBeVisible();

  await card.getByRole('link', { name: 'E2E Seed Grant' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Seed Grant' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View source' })).toHaveAttribute(
    'href',
    'https://example.org/calls/e2e-seed-grant',
  );
  await expect(page.getByText(/^Deadline: .+ \(end of day, GMT\+3\)$/)).toBeVisible();
  await expect(page.getByText('Not stated by source').first()).toBeVisible();

  // Saving on one viewport only: both run at once with the same member account.
  if (isMobile) return;
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Leaves the seed as it was for other runs.
  await page.getByRole('button', { name: 'Remove from saved' }).click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
});

test('a visitor sees the listing and is asked to sign in to save it', async ({ page }) => {
  await page.goto('/opportunities?q=water');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name: 'E2E Water Fellowship' })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
  await page.getByRole('link', { name: 'E2E Water Fellowship' }).click();
  await expect(
    page.getByText('Not yet verified — check the official source before applying.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Save' })).toHaveAttribute(
    'href',
    /^\/sign-in\?next=/,
  );
});
