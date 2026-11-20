import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// The Marketplace, full stack (PP1.9-S10, PRJ-09, PRJ-06, UC-03 discovery; D-b, D-398). The admin
// account publishes the projects, so the member can ask to join. Projects reach the search index
// through the outbox, a moment after publishing, so the searches retry until they appear.

/** A published project owned by the admin; Members only, or Public summary when `isPublic`. */
async function publish(page: Page, title: string, opts: { isPublic?: boolean; skill?: string }) {
  await openAs(page, 'admin', '/projects/new');
  await page.getByLabel('Project name').fill(title);
  await page.getByLabel('One-line summary').fill('Drip lines that tell farmers when to water.');
  await page.getByLabel('Type of project').selectOption('startup');
  await page.getByLabel('Stage').selectOption('idea');
  await page.getByLabel('Main sector').selectOption('agritech');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/edit$/);
  if (opts.skill) {
    const skills = page.locator('section:has(> h2:text-is("Skills"))');
    await page.getByLabel('Skills needed').fill(opts.skill);
    await page.getByLabel('Skills needed').press('Enter');
    await skills.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Changes saved.').last()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Publish project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish project' });
  await dialog.getByRole('radio', { name: 'Members only' }).click();
  await dialog.getByRole('checkbox').click();
  await dialog.getByRole('button', { name: 'Publish project' }).click();
  await expect(page.getByText('Visible to: Members only')).toBeVisible();
  if (opts.isPublic) {
    await page.getByRole('button', { name: 'Change visibility' }).click();
    const change = page.getByRole('dialog', { name: 'Change who can see this project' });
    await change.getByRole('radio', { name: 'Public summary' }).click();
    await change.getByRole('button', { name: 'Change visibility' }).click();
    // The patent-rights question comes only when this project hasn't answered it yet.
    const done = page.getByText('Visible to: Public summary');
    const ask = change.getByRole('checkbox', {
      name: /public disclosure may affect patent rights/,
    });
    await expect(ask.or(done).first()).toBeVisible();
    if (await ask.isVisible()) {
      await ask.click();
      await change.getByRole('button', { name: 'Change visibility' }).click();
    }
    await expect(done).toBeVisible();
  }
}

/** Reloads until the card for `title` shows (the index catches up through the outbox). */
async function expectCard(page: Page, title: string) {
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
}

test.describe('UC-03 discovery', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the test sends a join request');

  test('[UC-03] a member filters by a skill needed, opens the project and asks to join', async ({
    page,
    browser,
  }) => {
    const stamp = Date.now();
    const title = `Marketplace join ${stamp}`;
    const skill = `Drip irrigation ${stamp}`;
    await publish(page, title, { skill });

    const context = await browser.newContext();
    const member = await context.newPage();
    await openAs(member, 'member', '/projects');
    await expect(member.getByRole('heading', { level: 1, name: 'Marketplace' })).toBeVisible();
    await member.getByRole('button', { name: /^Filters/ }).click();
    const panel = member.getByRole('dialog', { name: 'Filters' });
    await panel.getByLabel('Skills needed').fill(skill);
    await panel.getByLabel('Skills needed').press('Enter');
    await panel.getByRole('button', { name: 'Show results' }).click();
    await expect(member).toHaveURL(/skills=Drip/);
    await expectCard(member, title);
    await expect(member.getByText('1 project')).toBeVisible();

    await member.getByRole('link', { name: title, exact: true }).click();
    await member.getByRole('button', { name: 'Request to join' }).click();
    const dialog = member.getByRole('dialog', { name: /^Request to join / });
    await dialog.getByLabel('Your role').fill('Field tester');
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(member.getByText('Your request is waiting for an answer.')).toBeVisible();
    await context.close();
  });
});

test('[D-b, PRJ-06] visitors find only Public summary projects, by their summary', async ({
  page,
  browser,
}) => {
  const stamp = Date.now();
  await publish(page, `Open drip ${stamp}`, { isPublic: true });
  await publish(page, `Closed drip ${stamp}`, {});

  // A member finds both, with the owner's name.
  await page.goto(`/projects?q=${stamp}`);
  await expectCard(page, `Closed drip ${stamp}`);
  await expect(page.getByRole('link', { name: `Open drip ${stamp}`, exact: true })).toBeVisible();

  // A visitor finds only the public one: no owner, and the sign-up prompt.
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(`/projects?q=${stamp}`);
  await expectCard(visitor, `Open drip ${stamp}`);
  // The keyword also matches other runs' similar numbers, so the checks are by name.
  await expect(visitor.getByRole('link', { name: `Closed drip ${stamp}` })).toHaveCount(0);
  const card = visitor.getByRole('listitem').filter({ hasText: `Open drip ${stamp}` });
  await expect(card.getByRole('link', { name: 'Sign up to connect with this team' })).toBeVisible();
  await expect(card.getByText(/followers?$/)).toHaveCount(0);
  await context.close();
});
