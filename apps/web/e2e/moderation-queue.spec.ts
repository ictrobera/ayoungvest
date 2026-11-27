import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// The moderation queue (PP1.11-S08a; TRS-03, UC-08; D-499): a member posts, the admin reports it
// as a scam, and the case is in the Moderation queue, urgent, with the post's text and the reason.
test.describe.configure({ timeout: 90_000 });

test('a reported post shows up in the Moderation queue, urgent', async ({ page, browser }) => {
  const text = `Pay the fee ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  // The member posts.
  const context = await browser.newContext();
  const member = await context.newPage();
  await openAs(member, 'member', '/home');
  await member.getByRole('combobox', { name: 'Your post' }).fill(text);
  await member.getByLabel('Category').selectOption('progress');
  await member.getByRole('button', { name: 'Post', exact: true }).click();
  const posted = member.getByRole('article').filter({ hasText: text });
  await expect(posted).toBeVisible();
  const postPath = await posted.locator('a[href^="/posts/"]').first().getAttribute('href');
  await context.close();

  // The admin reports it as a scam.
  await openAs(page, 'admin', postPath!);
  const post = page.getByRole('article').filter({ hasText: text });
  await post.getByRole('button', { name: 'Post options' }).click();
  await page.getByRole('menuitem', { name: 'Report' }).click();
  const dialog = page.getByRole('dialog', { name: 'Report post' });
  await dialog.getByRole('radio', { name: 'Scam or fraud' }).check();
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(dialog).toBeHidden();

  // The case is in the Moderation queue.
  await page.goto('/admin/moderation');
  await expect(page.getByRole('heading', { name: 'Moderation', level: 1 })).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: text });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Urgent');
  await expect(row).toContainText('Scam or fraud');
  await expect(row).toContainText('Review due in');
  await page.screenshot({ path: test.info().outputPath('moderation-queue.png'), fullPage: true });
});
