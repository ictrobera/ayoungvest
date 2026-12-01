import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// The moderation queue (PP1.11-S08a; TRS-03, UC-08; D-499): a member posts, the admin reports it
// as a scam, and the case is in the Moderation queue, urgent, with the post's text and the reason;
// its case page shows the reported version and earlier versions (S08b); the admin hides it (S08c)
// and the member sees the notice on the post (S10b) and appeals from the notification (S10a).
test.describe.configure({ timeout: 90_000 });

test('a reported post shows up in the queue, opens as a case and is hidden from it', async ({
  page,
  browser,
}) => {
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
  // Due 24 hours after opening: "in 23 hours", or "tomorrow" when the page renders right away.
  await expect(row).toContainText(/Review due (in \d+ hours?|tomorrow)/);
  await page.screenshot({ path: test.info().outputPath('moderation-queue.png'), fullPage: true });

  // The case page (S08b): the reported version, the reason and the owner.
  await row.getByRole('link', { name: 'Post' }).click();
  await expect(page.getByRole('heading', { name: 'Case: Post', level: 1 })).toBeVisible();
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByText('Scam or fraud').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /By E2E member/ })).toBeVisible();
  await page.getByRole('button', { name: 'View earlier versions' }).click();
  await expect(
    page.getByRole('dialog', { name: 'View earlier versions' }).getByText(text),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.screenshot({ path: test.info().outputPath('case-page.png'), fullPage: true });

  // The action form (S08c): hide it, then back to the queue, where the case is closed.
  await page.getByRole('radio', { name: 'Hide it' }).check();
  await page.getByLabel('Reason for the record').fill('Asks for a fee before the grant.');
  await page.screenshot({ path: test.info().outputPath('action-form.png'), fullPage: true });
  await page.getByRole('button', { name: 'Hide the item' }).click();
  await expect(page.getByText('Done — the case is closed.')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/moderation$/);
  await expect(page.getByRole('listitem').filter({ hasText: text })).toHaveCount(0);
  await page.getByRole('button', { name: 'Closed' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: text })).toBeVisible();

  // The member is told and appeals from the notice (S04c, S10a). This run's action, found with the
  // admin's session (both browser projects share the member account).
  const closed = (await (
    await page.request.get('/api/v1/moderation/cases?status=resolved&limit=50')
  ).json()) as { data: { id: string; snapshot: { text: string } | null }[] };
  const caseId = closed.data.find((c) => c.snapshot?.text === text)!.id;
  const detail = (await (await page.request.get(`/api/v1/moderation/cases/${caseId}`)).json()) as {
    data: { actions: { id: string; action: string }[] };
  };
  const actionId = detail.data.actions.find((x) => x.action === 'hide_content')!.id;
  const appealContext = await browser.newContext();
  const owner = await appealContext.newPage();
  const notice = owner.locator(`a[href="/appeals/${actionId}"]`);
  await expect(async () => {
    await openAs(owner, 'member', '/notifications');
    await expect(notice).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 45_000 });
  // The owner's own post carries the notice (S10b).
  await owner.goto(postPath!);
  await expect(owner.getByText('Hidden by moderators — only you can see this.')).toBeVisible();
  await expect(owner.getByText('Reason: Scam or fraud.')).toBeVisible();
  await owner.goto('/notifications');
  await notice.click();
  await expect(owner.getByRole('heading', { name: 'Appeal a decision' })).toBeVisible();
  await expect(owner.getByText('Moderators hid your content')).toBeVisible();
  await expect(owner.getByText(text)).toBeVisible();
  await owner
    .getByLabel('Why should we look at this again?')
    .fill('The grant is real; the fee is a refundable deposit.');
  await owner.screenshot({ path: test.info().outputPath('appeal-page.png'), fullPage: true });
  await owner.getByRole('button', { name: 'Send appeal' }).click();
  await expect(owner.getByText(/we’ll review your appeal within 7 days/)).toBeVisible();
  await appealContext.close();
});
