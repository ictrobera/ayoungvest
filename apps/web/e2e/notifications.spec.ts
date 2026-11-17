import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD } from './support/accounts';

// The bell and the notifications page, full stack (PP1.4-S03, NOT-01, D-c, A-4). The seed gives
// the notifications account three notifications (D-278 A-7). One run (desktop): it reads them.

test.describe('notifications', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test reads the seeded notifications');

  test('the bell counts, the page clears it, and reading and undo work', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.notifications);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    const bell = page.getByRole('banner').getByRole('link', { name: /^Notifications/ });
    await expect(bell).toHaveAccessibleName('Notifications, 3 new');
    await bell.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
    // Opening the list clears the badge; the items stay unread.
    await expect(bell).toHaveAccessibleName('Notifications');
    await expect(page.getByText('Unread', { exact: true })).toHaveCount(3);
    await expect(page.getByText('E2E member and E2E profile liked this item.')).toBeVisible();
    await expect(page.getByText('Important')).toBeVisible();

    // Since P1.8 the seeded comment is about a real post: opening it shows the post (PR #73).
    await page.getByText('E2E profile commented on this item.').click();
    await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/);
    await page.goBack();
    await expect(page.getByText('Unread', { exact: true })).toHaveCount(2);

    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(page.getByText('2 notifications marked as read.')).toBeVisible();
    await expect(page.getByText('Unread', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Unread', { exact: true })).toHaveCount(2);

    await page.getByText('Unread only').click();
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2);
  });
});
