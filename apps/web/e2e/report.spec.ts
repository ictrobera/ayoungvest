import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// The plan's reporting E2E (PP1.11-S07a; TRS-01, UC-08 start; D-495): B posts, A reports the post
// as a scam from its ⋯ menu, and A's My reports lists it as Open. Each run posts its own text.
test.describe.configure({ timeout: 90_000 });

test('a member reports a post as a scam and sees it in My reports', async ({ page, browser }) => {
  const text = `Grant fee ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  // B (the admin account) posts.
  const context = await browser.newContext();
  const b = await context.newPage();
  await openAs(b, 'admin', '/home');
  await b.getByRole('combobox', { name: 'Your post' }).fill(text);
  await b.getByLabel('Category').selectOption('progress');
  await b.getByRole('button', { name: 'Post', exact: true }).click();
  const posted = b.getByRole('article').filter({ hasText: text });
  await expect(posted).toBeVisible();
  const postPath = await posted.locator('a[href^="/posts/"]').first().getAttribute('href');
  await context.close();

  // A (the member) reports it from the post's ⋯ menu.
  await openAs(page, 'member', postPath!);
  const post = page.getByRole('article').filter({ hasText: text });
  await post.getByRole('button', { name: 'Post options' }).click();
  await page.getByRole('menuitem', { name: 'Report' }).click();
  const dialog = page.getByRole('dialog', { name: 'Report post' });
  await dialog.getByRole('radio', { name: 'Scam or fraud' }).check();
  await dialog.getByLabel('Details (optional)').fill('Asks for a fee before the grant.');
  await dialog.screenshot({ path: test.info().outputPath('report-dialog.png') });
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText('Thanks — we’ll review your report.')).toBeVisible();

  // My reports lists it as Open, with a link back.
  await page.goto('/settings/reports');
  const entry = page.getByRole('listitem').filter({ hasText: 'Scam or fraud' }).first();
  await expect(entry).toContainText('Post');
  await expect(entry).toContainText('Open');
  await expect(entry.getByRole('link', { name: 'View' })).toHaveAttribute('href', postPath!);
});
