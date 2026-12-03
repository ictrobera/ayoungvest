import { expect, test } from '../fixtures';
import { openAs } from '../support/accounts';

// The admin console shell and audit log viewer, full stack (PP1.2-S03, S04; ADM-01, TRS-06; D-253,
// D-254). The seed promotes the e2e admin through the audited admin:create path, so the log has an
// entry.

test('admin: /admin opens Users; the nav has Users, Audit log, Featured projects, Search abuse, Moderation, Opportunities, Verifications, Sources, Data requests, Retention review, Metrics and Settings', async ({
  page,
}) => {
  await openAs(page, 'admin', '/admin');
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Users');
  const nav = page.getByRole('navigation', { name: 'Admin sections' });
  // Featured projects joined the console in PP1.8-S18, Search abuse in PP1.9-S11, Opportunities
  // in PP1.10-S08, Moderation in PP1.11-S08a, Data requests and Retention review in PP1.12-S07b, Metrics in PP1.13-S04a, Settings in PP1.13-S05a.
  await expect(nav.getByRole('link')).toHaveText([
    'Users',
    'Audit log',
    'Featured projects',
    'Search abuse',
    'Moderation',
    'Opportunities',
    'Verifications',
    'Sources',
    'Data requests',
    'Retention review',
    'Metrics',
    'Settings',
  ]);
});

test('admin: the audit log shows the bootstrap entry', async ({ page }) => {
  // Filtered to role changes: the seed's Hub entries (PP1.10) would push it off the first page.
  await openAs(page, 'admin', '/admin/audit?action=user.roles.set');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Audit log');
  const row = page.getByRole('row').filter({ hasText: 'bootstrap first admin' }).first();
  await expect(row).toContainText('System');
  await expect(row).toContainText('Roles changed');
  await expect(row).toContainText('E2E admin');
});

test('admin: "Verify chain" reports a valid chain', async ({ page }) => {
  await openAs(page, 'admin', '/admin/audit');
  await page.getByRole('button', { name: 'Verify chain' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /^Chain valid: \d+ entr/ }),
  ).toBeVisible();
});

test('admin: filters go into the URL and narrow the list', async ({ page }) => {
  await openAs(page, 'admin', '/admin/audit');
  await page.getByLabel('Action').fill('no.such.action');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/action=no\.such\.action/);
  await expect(page.getByText('No audit entries match these filters.')).toBeVisible();
});

test.describe('account menu', () => {
  // Declared up front, so the skipped phone run never opens a page (or gets an axe scan).
  test.skip(({ isMobile }) => isMobile, 'the account menu is in the desktop top bar');

  test('shows "Admin console" to staff only', async ({ page }) => {
    await openAs(page, 'admin', '/home');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Admin console' }).click();
    await expect(page).toHaveURL(/\/admin\/users$/);
  });

  test('member: no "Admin console", and /admin/audit is "Page not found"', async ({ page }) => {
    await openAs(page, 'member', '/home');
    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Admin console' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.goto('/admin/audit');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  });
});

// PP1.14-S00b (D-172, D-592): the error-tracking check. The test stack has no SENTRY_DSN, so the
// page says nothing was sent; the API still audits it.
test.describe('error tracking', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: one test error a minute per admin');

  test('admin: Send a test error reports that error tracking is off and is audited', async ({
    page,
  }) => {
    await openAs(page, 'admin', '/admin/audit');
    await page.getByRole('button', { name: 'Send a test error' }).click();
    await expect(page.getByText('Error tracking is off here, so nothing was sent.')).toBeVisible();
    await page.goto('/admin/audit?action=system.test_error.sent');
    const row = page.getByRole('row').filter({ hasText: 'system.test_error.sent' }).first();
    await expect(row).toContainText('E2E admin');
  });
});
