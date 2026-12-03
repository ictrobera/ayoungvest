import type { Page } from '@playwright/test';

import { expect, test } from '../fixtures';
import { E2E_EMAIL, E2E_PASSWORD, openAs } from '../support/accounts';

// Admin metrics, full stack (PP1.13-S04a, S04b; ADM-02; D-559, D-572, D-578): the admin Metrics
// page (zone line, every metric, weeks, a sector breakdown, the CSV), the moderators' Metrics tab,
// members and moderators kept out of Admin → Metrics, and the overdue data-requests notice. The
// fixture scans every page with axe.

const METRIC_NAMES = [
  'Sign-ups',
  'Verified sign-ups',
  'Activated members',
  'Weekly active members',
  'Monthly active members',
  'Projects published',
  'Connections made',
  'Opportunities saved',
  'Reports opened',
  'Reports closed',
  'Moderation actions',
  'Account deletions',
  'Data requests received',
  'Data requests closed',
];

async function signInAsModerator(page: Page) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(E2E_EMAIL.moderator);
  await page.getByLabel('Password').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
}

test('admin: every metric with the zone line, weeks, a sector breakdown and the CSV', async ({
  page,
  isMobile,
}) => {
  await openAs(page, 'admin', '/admin/metrics');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Metrics');
  await expect(page.getByText(/^All dates are in .+ \(UTC[+-]?[\d:]*\)\.$/)).toBeVisible();
  for (const name of METRIC_NAMES) {
    await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  await expect(page.getByRole('img', { name: /^Sign-ups from/ })).toBeVisible();

  await page.getByRole('button', { name: 'By week' }).click();
  await expect(page).toHaveURL(/by=week/);
  await expect(page.getByRole('button', { name: 'By week' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('button', { name: 'Sector' }).click();
  await expect(page).toHaveURL(/breakdown=sector/);
  await expect(
    page.getByRole('table').or(page.getByText('Nothing to break down for these dates.')),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.getByRole('columnheader', { name: 'Week of' })).toBeVisible();

  if (!isMobile) {
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download CSV' }).click();
    expect((await download).suggestedFilename()).toMatch(/^ayoungvest-metrics-.+\.csv$/);
  }
});

test('moderator: Moderation → Metrics counts their queue; Admin → Metrics is not theirs', async ({
  page,
}) => {
  await signInAsModerator(page);
  await page.goto('/admin/moderation');
  await page.getByRole('link', { name: 'Metrics' }).click();
  await expect(page).toHaveURL(/\/admin\/moderation\/metrics/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Moderation metrics');
  await expect(page.getByText('These count the cases in the moderation queue.')).toBeVisible();
  await expect(page.getByText('Median time to resolution')).toBeVisible();
  await expect(page.getByText('Overdue urgent cases')).toBeVisible();

  await page.goto('/admin/metrics');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('member: /admin/metrics is "Page not found"', async ({ page }) => {
  await openAs(page, 'member', '/admin/metrics');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('admin: the overdue notice links to the overdue data requests', async ({ page }) => {
  // A request is overdue only 30 days after it arrives, so the count is stubbed here; the API
  // test (admin.system.test.ts) checks how it is counted.
  await page.route('**/api/v1/admin/system/status', (route) =>
    route.fulfill({ json: { data: { deadLetteredEvents: 0, overdueDataRequests: 3 } } }),
  );
  await openAs(page, 'admin', '/admin/users');
  await expect(page.getByText('3 data requests are past their due date.')).toBeVisible();
  await page.getByRole('link', { name: 'Review data requests' }).click();
  await expect(page).toHaveURL(/\/admin\/data-requests\?overdue=1$/);
  await expect(page.getByRole('button', { name: 'Overdue only' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
