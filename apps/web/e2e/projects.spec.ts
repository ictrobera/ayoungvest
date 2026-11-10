import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// Creating and editing a project, full stack (PP1.6-S09, PRJ-01–03, UI-05, UC-01 "create → fill",
// D-308). Each run creates its own draft, so the phone and desktop runs don't collide.

test('a member creates a draft from "Post a project" and fills every section', async ({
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
  await page.getByRole('button', { name: 'Save changes' }).first().click(); // Basics
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Project name')).toHaveValue(title);
  await expect(page.getByLabel('Stage')).toHaveValue('pilot');
  await expect(
    others.getByRole('button', { name: 'Climate and environment', pressed: true }),
  ).toBeVisible();

  // S10: every other section, each saved on its own, all still there after a reload.
  const section = (name: string) => page.locator(`section:has(> h2:text-is("${name}"))`); // the section, not the page around it
  const save = async (name: string) => {
    await section(name).getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Changes saved.').last()).toBeVisible();
  };
  await page.getByLabel('Problem').fill('Smallholders water by guesswork.');
  await page.getByLabel('Solution').fill('A sensor that says when to water.');
  await save('Details');
  await page.getByLabel('Country').selectOption('ET');
  await page.getByLabel('City or town').fill('Hawassa');
  await save('Location');
  await section('Support and impact').getByRole('button', { name: 'Co-founder' }).click();
  await save('Support and impact');
  await page.getByLabel('Skills needed').fill('Embedded systems');
  await page.getByLabel('Skills needed').press('Enter');
  await save('Skills');
  await page.getByRole('button', { name: 'Add link' }).click();
  await page.getByLabel('Link name').fill('Prototype');
  await page.getByLabel('Web address').fill('https://example.com/prototype');
  await save('Links');
  await page.reload();
  await expect(page.getByLabel('Problem')).toHaveValue('Smallholders water by guesswork.');
  await expect(page.getByLabel('City or town')).toHaveValue('Hawassa');
  await expect(
    section('Support and impact').getByRole('button', { name: 'Co-founder', pressed: true }),
  ).toBeVisible();
  await expect(section('Skills').getByText('Embedded systems')).toBeVisible();
  await expect(page.getByLabel('Web address')).toHaveValue('https://example.com/prototype');
});
