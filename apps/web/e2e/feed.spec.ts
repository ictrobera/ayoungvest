import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// The plan's feed E2E (PP1.8-S17, NET-05, NET-06, NET-07, NOT-01): A follows B, B posts, A sees
// the post in the home feed and comments, and B is told. The member account is B; the admin
// account plays A. Each run posts its own text, so phone and desktop don't collide. Two windows
// and an outbox delivery: allow 90 s on a busy machine.
test.describe.configure({ timeout: 90_000 });

test('A follows B → B posts → A sees it and comments → B is told', async ({ page, browser }) => {
  const text = `Field test ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  await openAs(page, 'member', '/home');
  const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
    data: { user: { id: string } };
  };
  const memberId = session.data.user.id;

  // A follows B (the saved admin session may already follow from an earlier run).
  const context = await browser.newContext();
  const a = await context.newPage();
  await openAs(a, 'admin', `/u/${memberId}`);
  const follow = a.getByRole('button', { name: 'Follow', exact: true });
  await expect(follow.or(a.getByRole('button', { name: /^Unfollow / })).first()).toBeVisible();
  if (await follow.isVisible()) await follow.click();

  // B posts.
  await page.getByRole('combobox', { name: 'Your post' }).fill(text);
  await page.getByLabel('Category').selectOption('progress');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  const mine = page.getByRole('article').filter({ hasText: text });
  await expect(mine).toBeVisible();
  const postPath = await mine.locator('a[href^="/posts/"]').first().getAttribute('href');

  // A sees it at the top of the home feed and comments.
  await a.goto('/home');
  const post = a.getByRole('article').filter({ hasText: text });
  await expect(post).toBeVisible();
  await post.getByRole('button', { name: 'Comment', exact: true }).click();
  await post.getByRole('combobox', { name: 'Your comment' }).fill('Great progress.');
  await post.locator('form').getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(post.getByText('Great progress.')).toBeVisible();

  // B is told, and the notification opens the post with the comment.
  const notice = page.locator(`a[href="${postPath}"]`).filter({ hasText: 'commented on' });
  await expect(async () => {
    await page.goto('/notifications');
    await expect(notice).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 45_000 });
  await notice.click();
  await expect(page).toHaveURL(postPath!);
  await expect(page.getByText('Great progress.')).toBeVisible();

  // PP1.8-S21: B's profile lists the post under Activity for A.
  await a.goto(`/u/${memberId}`);
  await a.getByRole('tab', { name: 'Activity' }).click();
  await expect(a.getByRole('article').filter({ hasText: text })).toBeVisible();
  await context.close();
});

// The plan's progress-log E2E (PP1.8-S20, PRJ-08): the owner posts an update on a published
// project, a follower sees it in their feed, and the owner deletes it from the log.
test('an update on the progress log reaches a follower’s feed', async ({ page, browser }) => {
  const title = `Log ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  const text = `Week 1 for ${title}`;
  await openAs(page, 'member', '/projects/new');
  await page.getByLabel('Project name').fill(title);
  await page.getByLabel('One-line summary').fill('Cheap soil sensors.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const path = new URL(page.url()).pathname.replace(/\/edit$/, '');
  await page.getByRole('button', { name: 'Publish project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish project' });
  await dialog.getByRole('radio', { name: 'Members only' }).click();
  await dialog.getByRole('checkbox').click();
  await dialog.getByRole('button', { name: 'Publish project' }).click();
  await expect(page.getByText('Visible to: Members only')).toBeVisible();

  // A follower.
  const context = await browser.newContext();
  const a = await context.newPage();
  await openAs(a, 'admin', path);
  await a.getByRole('button', { name: 'Follow', exact: true }).click();
  await expect(a.getByRole('button', { name: /^Unfollow / })).toBeVisible();

  // The owner posts an update on the log.
  await page.goto(path);
  await page.getByRole('combobox', { name: 'New update' }).fill(text);
  await page.getByRole('button', { name: 'Post update' }).click();
  const logged = page.getByRole('article').filter({ hasText: text });
  await expect(logged).toBeVisible();

  // The follower sees it in their feed.
  await a.goto('/home');
  await expect(a.getByRole('article').filter({ hasText: text })).toBeVisible();

  // The owner deletes it; it leaves the log.
  await logged.getByRole('button', { name: 'Update options' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete update' }).click();
  await expect(logged).toBeHidden();
  // The confirmation shows; waiting for it also lets its fade-in finish before the accessibility
  // scan (a half-faded toast once measured as low contrast).
  await expect(page.getByText('Update deleted')).toBeVisible();
  await context.close();
});
