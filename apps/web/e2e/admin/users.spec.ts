import { expect, test } from '../fixtures';
import { E2E_EMAIL, openAs } from '../support/accounts';

// Users search and detail, full stack (PP1.2-S04, ADM-01; read-only until S05, D-255).

test('admin: finds the member by email prefix and opens the detail', async ({ page }) => {
  await openAs(page, 'admin', '/admin/users');
  await page.getByLabel('Search').fill('e2e-member@');
  await expect(page).toHaveURL(/q=e2e-member%40/);
  const result = page.getByRole('link', { name: /E2E member/ });
  await expect(result).toHaveCount(1);
  await expect(result).toContainText(E2E_EMAIL.member);
  await result.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E member');
  await expect(page.getByText(E2E_EMAIL.member)).toBeVisible();
  await expect(page.getByText('Entries about this user', { exact: true })).toBeVisible();
});

test('admin: the detail links to the audit entries about the user', async ({ page }) => {
  await openAs(page, 'admin', '/admin/users');
  await page.getByLabel('Search').fill('e2e-admin@');
  await page.getByRole('link', { name: /E2E admin/ }).click();
  await page.getByRole('link', { name: 'View entries about this user' }).click();
  await expect(page).toHaveURL(/\/admin\/audit\?targetType=user&targetId=/);
  await expect(page.getByRole('row').filter({ hasText: 'bootstrap first admin' })).toHaveCount(1);
});

test('admin: filters by role', async ({ page }) => {
  await openAs(page, 'admin', '/admin/users');
  await page.getByLabel('Role').selectOption('admin');
  await expect(page).toHaveURL(/role=admin/);
  await expect(page.getByRole('link', { name: /E2E admin/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /E2E member/ })).toHaveCount(0);
});

test('member: /admin/users is "Page not found"', async ({ page }) => {
  await openAs(page, 'member', '/admin/users');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});
