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

// Autosave, conflicts and the device copy, full stack (PP1.6-S11, UI-05, D-311).
test.describe('autosave', () => {
  async function draft(page: import('@playwright/test').Page, title: string) {
    await openAs(page, 'member', '/projects/new');
    await page.getByLabel('Project name').fill(title);
    await page.getByLabel('One-line summary').fill('Sensors.');
    await page.getByLabel('Type of project').selectOption('startup');
    await page.getByLabel('Stage').selectOption('idea');
    await page.getByLabel('Main sector').selectOption('agritech');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page).toHaveURL(/\/edit$/);
    return page.url();
  }

  test('leaving a field saves it and shows the time', async ({ page }) => {
    await draft(page, `Autosave ${Date.now()}`);
    await page.getByLabel('Problem').fill('Farmers water by guesswork.');
    await page.getByLabel('Solution').focus(); // still inside Details: no save yet
    await page.getByLabel('Country').focus(); // left the section
    await expect(page.getByText(/^Saved at /)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Problem')).toHaveValue('Farmers water by guesswork.');
  });

  test('two tabs: the second sees the review and keeps its own version', async ({
    page,
    browser,
  }) => {
    const url = await draft(page, `Conflict ${Date.now()}`);
    const other = await browser.newContext();
    const second = await other.newPage();
    await openAs(second, 'member', new URL(url).pathname);
    await expect(second.getByLabel('Project name')).not.toHaveValue(''); // loaded before the first saves
    await page.getByLabel('Project name').fill('Saved first');
    await page.getByRole('button', { name: 'Save changes' }).first().click();
    await expect(page.getByText('Changes saved.')).toBeVisible();
    await second.getByLabel('Project name').fill('Saved second');
    await second.getByRole('button', { name: 'Save changes' }).first().click();
    const dialog = second.getByRole('dialog', { name: 'Someone else saved this section' });
    await expect(dialog.getByText('Saved first')).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep mine' }).click();
    await expect(second.getByText('Changes saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Project name')).toHaveValue('Saved second');
    await other.close();
  });

  test('offline: the change is kept on this device and offered back', async ({ page, context }) => {
    const url = await draft(page, `Offline ${Date.now()}`);
    await page.goto('/home');
    // A second tab types offline and is closed before the connection returns.
    const tab = await context.newPage();
    // The tab dies as in a crash, with no last save: WebKit reports a closing tab as hidden, and the
    // save the app sends then outlives the tab and the time offline, so nothing is left to restore
    // (D-698).
    await tab.addInitScript(() => {
      window.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
    });
    await tab.goto(url);
    await expect(tab.getByLabel('Problem')).toBeVisible(); // loaded before going offline
    await context.setOffline(true);
    await tab.getByLabel('Problem').fill('Typed while offline.');
    await tab.getByLabel('Country').focus();
    await expect(
      tab.getByText(/You’re offline\. Your changes are kept on this device/),
    ).toBeVisible();
    await tab.waitForTimeout(1_000); // the copy is written half a second after typing
    await tab.close({ runBeforeUnload: false });
    await context.setOffline(false);
    await page.goto(url);
    await page.getByRole('button', { name: 'Restore changes' }).click();
    await expect(page.getByLabel('Problem')).toHaveValue('Typed while offline.');
  });
});

// Images and documents, full stack (PP1.6-S12, PRJ-04, D-311).
test('files: upload, cover, order, delete and the image limit', async ({ page }) => {
  test.setTimeout(90_000);
  await openAs(page, 'member', '/projects/new');
  await page.getByLabel('Project name').fill(`Files ${Date.now()}`);
  await page.getByLabel('One-line summary').fill('Sensors.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const files = page.locator('section:has(> h2:text-is("Images and documents"))');
  const input = files.locator('input[type=file]');
  // A 1×1 PNG and a minimal PDF.
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const image = (name: string) => ({ name, mimeType: 'image/png', buffer: png });
  await input.setInputFiles([
    image('field.png'),
    image('sensor.png'),
    { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n%%EOF\n') },
  ]);
  // Uploads are re-encoded on the server; allow for a busy test machine.
  await expect(page.getByText('3 files added.')).toBeVisible({ timeout: 20_000 });
  await expect(files.getByText('Images (2 of 10)')).toBeVisible();
  await expect(files.getByText('Documents (1 of 3)')).toBeVisible();

  await files.getByRole('button', { name: 'Set as cover' }).first().click();
  await expect(files.getByText('Cover', { exact: true })).toBeVisible();
  await files.getByRole('button', { name: 'Move sensor.png up' }).click();
  await expect(files.locator('li').first()).toContainText('sensor.png');
  await files.getByRole('button', { name: 'Delete plan.pdf' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete file' }).click();
  await expect(files.getByText('Documents (0 of 3)')).toBeVisible();

  // Eight more images reach the limit; the next one is stopped before uploading.
  await input.setInputFiles(Array.from({ length: 8 }, (_, i) => image(`more-${i}.png`)));
  await expect(files.getByText('Images (10 of 10)')).toBeVisible({ timeout: 30_000 });
  await input.setInputFiles([image('eleventh.png')]);
  await expect(
    page.getByText('This project already has the most files allowed: 10 images and 3 documents.'),
  ).toBeVisible();
  await page.reload();
  await expect(files.getByText('Images (10 of 10)')).toBeVisible();
});

// Publishing, full stack (PP1.6-S13, PRJ-06, PRJ-07, UC-01 publish step, D-314). The project page
// arrives in S15, so what a visitor gets is checked through the API.
test('publish as Invited, change to Public summary with the IP notice, then unpublish', async ({
  page,
  playwright,
}) => {
  await openAs(page, 'member', '/projects/new');
  await page.getByLabel('Project name').fill(`Publish ${Date.now()}`);
  await page.getByLabel('One-line summary').fill('Sensors.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const id = new URL(page.url()).pathname.split('/')[2]!;
  const visitor = await playwright.request.newContext({ baseURL: new URL(page.url()).origin });
  const asVisitor = () => visitor.get(`/api/v1/projects/${id}`);
  expect((await asVisitor()).status()).toBe(404);

  await page.getByRole('button', { name: 'Publish project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish project' });
  await dialog.getByRole('radio', { name: 'Invited people' }).click();
  await expect(dialog.getByRole('link', { name: 'Read the IP notice' })).toBeVisible();
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Publish project' }).click();
  await expect(page.getByText('Visible to: Invited people')).toBeVisible();
  expect((await asVisitor()).status()).toBe(404);

  await page.getByRole('button', { name: 'Change visibility' }).click();
  const change = page.getByRole('dialog', { name: 'Change who can see this project' });
  await change.getByRole('radio', { name: 'Public summary' }).click();
  await change.getByRole('button', { name: 'Change visibility' }).click();
  // Never accepted at this level: the server asks, and the checkbox appears.
  await change
    .getByRole('checkbox', { name: /public disclosure may affect patent rights/ })
    .click();
  await change.getByRole('button', { name: 'Change visibility' }).click();
  await expect(page.getByText('Visible to: Public summary')).toBeVisible();
  const summary = await asVisitor();
  expect(summary.status()).toBe(200);
  expect((await summary.json()).data).toMatchObject({ access: 'summary', id });

  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByRole('button', { name: 'Publish project' })).toBeVisible();
  expect((await asVisitor()).status()).toBe(404);
  await visitor.dispose();
});

// Archive, delete and restore, full stack (PP1.6-S14, PRJ-01, D-i, D-314).
test('archive is read-only; delete needs the name; restore from My projects', async ({ page }) => {
  const title = `Lifecycle ${Date.now()}`;
  await openAs(page, 'member', '/projects/new');
  await page.getByLabel('Project name').fill(title);
  await page.getByLabel('One-line summary').fill('Sensors.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByRole('button', { name: 'Publish project' }).click();
  const publish = page.getByRole('dialog', { name: 'Publish project' });
  await publish.getByRole('radio', { name: 'Private' }).click();
  await publish.getByRole('button', { name: 'Publish project' }).click();

  await page.getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Archived', { exact: true })).toBeVisible();
  await expect(page.getByText('This project is archived, so it can’t be changed.')).toBeVisible();
  await expect(page.getByLabel('Project name')).toBeDisabled();
  await page.getByRole('button', { name: 'Unarchive' }).click();
  await expect(page.getByLabel('Project name')).toBeEnabled();

  await page.getByRole('button', { name: 'Delete project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this project?' });
  await dialog.getByLabel(/Type the project name to confirm/).fill('wrong name');
  await expect(dialog.getByRole('button', { name: 'Delete project' })).toBeDisabled();
  await dialog.getByLabel(/Type the project name to confirm/).fill(title);
  await dialog.getByRole('button', { name: 'Delete project' }).click();
  await expect(page).toHaveURL(/\/projects\/mine\?tab=deleted$/);
  const row = page.getByRole('listitem').filter({ hasText: title });
  await expect(row.getByText('30 days left to restore')).toBeVisible();
  await row.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Project restored.')).toBeVisible();
  await page.getByRole('tab', { name: 'Published' }).click();
  await expect(page.getByRole('link', { name: title })).toBeVisible();
});

// The project page, full stack (PP1.6-S15, PRJ-06, SRS scenario, UC-01 "public page visible
// logged out"). The admin account plays a second member who isn't on the team.
test('the project page: private to others, sign-in for visitors, summary when public', async ({
  page,
  browser,
}) => {
  const title = `Page ${Date.now()}`;
  await openAs(page, 'member', '/projects/new');
  await page.getByLabel('Project name').fill(title);
  await page.getByLabel('One-line summary').fill('Cheap soil sensors.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByLabel('Problem').fill('Farmers water by guesswork.');
  await page.getByLabel('Country').focus();
  await expect(page.getByText(/^Saved at /)).toBeVisible();
  const path = new URL(page.url()).pathname.replace(/\/edit$/, '');
  await page.getByRole('button', { name: 'Publish project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish project' });
  await dialog.getByRole('radio', { name: 'Invited people' }).click();
  await dialog.getByRole('button', { name: 'Publish project' }).click();
  await expect(page.getByText('Visible to: Invited people')).toBeVisible();

  // Another member: the private notice, and the answer carries nothing about the project.
  const other = await browser.newContext();
  const member = await other.newPage();
  const answer = member.waitForResponse((r) => r.url().endsWith(`/api/v1${path}`));
  await openAs(member, 'admin', path);
  expect(await (await answer).text()).not.toContain(title);
  await expect(member.getByRole('heading', { name: 'This project is private' })).toBeVisible();

  // A visitor: the same sign-in prompt as for a link that doesn't exist.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(path);
  await expect(
    visitor.getByRole('heading', { name: 'Sign in to view this project' }),
  ).toBeVisible();

  // Public summary: the visitor sees the summary, the other member the full page and Follow.
  await page.getByRole('button', { name: 'Change visibility' }).click();
  const change = page.getByRole('dialog', { name: 'Change who can see this project' });
  await change.getByRole('radio', { name: 'Public summary' }).click();
  await change.getByRole('button', { name: 'Change visibility' }).click();
  await change.getByRole('checkbox').click();
  await change.getByRole('button', { name: 'Change visibility' }).click();
  await expect(page.getByText('Visible to: Public summary')).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(visitor.getByText('Farmers water by guesswork.')).toHaveCount(0);
  await member.reload();
  await expect(member.getByText('Farmers water by guesswork.')).toBeVisible();
  await member.getByRole('button', { name: 'Follow' }).click();
  await expect(member.getByRole('button', { name: `Unfollow ${title}` })).toBeVisible();
  await other.close();
  await visitorContext.close();
  // The owner's view of the page, so the accessibility scan covers it.
  await page.goto(path);
  await expect(page.getByRole('link', { name: 'Edit project' })).toBeVisible();
});
