import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// Creating and editing a project, full stack (PP1.6-S09, PRJ-01–03, UI-05, UC-01 "create → fill",
// D-308). Each run creates its own draft, so the phone and desktop runs don't collide. S10 adds
// the other sections to this flow.

test('a member creates a draft from "Post a project" and edits its basics', async ({
  page,
  isMobile,
}) => {
  await openAs(page, 'member', '/home');
  const post = page.getByRole('link', { name: 'Post a project' });
  await (isMobile ? post.last() : post.first()).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Post a project' })).toBeVisible();

  // Nothing is sent until the five fields are filled; then the editor opens.
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Fill in this field.').first()).toBeVisible();
  const title = `Soil sensors ${isMobile ? 'phone' : 'desktop'} ${Date.now()}`;
  await page.getByLabel('Project name').fill(title);
  await page.getByLabel('One-line summary').fill('Cheap soil moisture sensors for smallholders.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('prototype');
  await expect(page.getByText('Stage as described by the team.', { exact: false })).toBeVisible();
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}\/edit$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Edit project' })).toBeVisible();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();

  // Basics: another sector and a new stage, saved and still there after a reload.
  const others = page.getByRole('group', { name: 'Other sectors (up to 2)' });
  await others.getByRole('button', { name: 'Climate and environment' }).click();
  await page.getByLabel('Stage').selectOption('pilot');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue(title);
  await expect(page.getByLabel('Stage')).toHaveValue('pilot');
  await expect(
    others.getByRole('button', { name: 'Climate and environment', pressed: true }),
  ).toBeVisible();
});
