import type { Browser, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD, openAs } from './support/accounts';

// Joining a project, full stack (PP1.7-S08, PRJ-10, PRJ-11, UC-03 "request to join with a role,
// owner accepts"; D-b, D-g). The member account owns the project; the admin account plays the
// member who asks to join. Each run creates its own project, so phone and desktop don't collide.
// Two browser windows and many steps: allow 90 s on a busy machine (30 s was hit under load).
test.describe.configure({ timeout: 90_000 });

const titles = new Map<string, string>();

async function publishedProject(page: Page, label: string) {
  const title = `${label} ${Date.now()}`;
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
  titles.set(path, title);
  return path;
}

/**
 * The password prompt appears only when the session hasn't confirmed it in the last minutes; the
 * saved test sessions are shared, so a test may or may not be asked (SEC-03).
 */
async function confirmIfAsked(page: Page, done: ReturnType<Page['getByText']>) {
  const check = page.getByRole('dialog', { name: "Confirm it's you" });
  await expect(check.or(done).first()).toBeVisible();
  if (await check.isVisible()) {
    await check.getByLabel('Current password').fill(E2E_PASSWORD);
    await check.getByRole('button', { name: 'Continue' }).click();
  }
  await expect(done).toBeVisible();
}

async function asker(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openAs(page, 'admin', path);
  return page;
}

async function ask(page: Page, role: string) {
  await page.getByRole('button', { name: 'Request to join' }).click();
  const dialog = page.getByRole('dialog', { name: /^Request to join / });
  await dialog.getByLabel('Your role').fill(role);
  await dialog.getByLabel('Message (optional)').fill('I build sensors.');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Your request is waiting for an answer.')).toBeVisible();
}

test('a member asks to join with a role; the owner accepts from the team page', async ({
  page,
  browser,
}) => {
  const path = await publishedProject(page, 'Join');
  const member = await asker(browser, path);
  await ask(member, 'Hardware engineer');

  await page.goto(`${path}/team?tab=requests`);
  const request = page.getByRole('listitem').filter({ hasText: 'Hardware engineer' });
  await expect(request.getByText('I build sensors.')).toBeVisible();
  await request.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('No requests are waiting for an answer.')).toBeVisible();
  await expect(page.getByText('Accepted')).toBeVisible();

  await member.reload();
  await expect(member.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(member.getByRole('button', { name: 'Request to join' })).toHaveCount(0);
  await expect(member.getByText('Your request is waiting for an answer.')).toHaveCount(0);
  await member.context().close();
});

test('switched off, then a neutral decline with a note', async ({ page, browser }) => {
  const path = await publishedProject(page, 'Decline');
  await page.goto(`${path}/team?tab=requests`);
  await page.getByRole('switch', { name: 'Accepting join requests' }).click();
  const off = page.getByRole('dialog', { name: 'Stop accepting join requests?' });
  await off.getByRole('button', { name: 'Stop accepting' }).click();
  await expect(page.getByText('Not accepting requests right now')).toBeVisible();

  const member = await asker(browser, path);
  await expect(member.getByText('Not accepting requests right now')).toBeVisible();
  await page.getByRole('switch', { name: 'Accepting join requests' }).click();
  await expect(page.getByText('Not accepting requests right now')).toHaveCount(0);

  await member.reload();
  await ask(member, 'Designer');
  await page.reload();
  await page.getByRole('button', { name: 'Decline' }).click();
  const decline = page.getByRole('dialog', { name: /^Decline .+’s request\?$/ });
  await decline.getByLabel('Note (optional)').fill('We need a hardware lead first.');
  await decline.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByText('Declined')).toBeVisible();

  await member.reload();
  await expect(
    member.getByText('Note from the team: We need a hardware lead first.'),
  ).toBeVisible();
  await expect(member.getByText(/You can ask to join again after/)).toBeVisible();
  await member.context().close();
});

// The Members tab (PP1.7-S09, PRJ-12, D-f): the owner changes the new member's role; the member
// writes their contribution and leaves.
test('members: the owner changes a role; the member edits their part and leaves', async ({
  page,
  browser,
}) => {
  const path = await publishedProject(page, 'Members');
  const member = await asker(browser, path);
  await ask(member, 'Tester');
  await page.goto(`${path}/team?tab=requests`);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('No requests are waiting for an answer.')).toBeVisible();

  await page.getByRole('tab', { name: 'Members' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Tester' });
  await row.getByRole('button', { name: 'Change role' }).click();
  const change = page.getByRole('dialog', { name: /^Change .+’s role$/ });
  await change.getByRole('radio', { name: /^Editor/ }).click();
  await change.getByRole('button', { name: 'Save changes' }).click();
  await expect(row.getByText('Editor', { exact: true })).toBeVisible();

  await member.goto(`${path}/team`);
  const mine = member.getByRole('listitem').filter({ hasText: '(you)' });
  await mine.getByRole('button', { name: 'Edit my role' }).click();
  const edit = member.getByRole('dialog', { name: 'Your role on this team' });
  await edit.getByLabel('What you contribute').fill('Field tests in Hawassa');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(mine.getByText('Field tests in Hawassa')).toBeVisible();
  await mine.getByRole('button', { name: 'Leave team' }).click();
  await member
    .getByRole('dialog', { name: /^Leave / })
    .getByRole('button', { name: 'Leave team' })
    .click();
  await expect(member).toHaveURL(new RegExp(`${path}$`));
  await page.reload();
  await expect(page.getByRole('listitem').filter({ hasText: 'Tester' })).toHaveCount(0);
  await member.context().close();
});

// Invitations and the ownership offer (PP1.7-S10, PRJ-12, D-c; PP1.9-S09): the owner invites by email
// and revokes; then offers ownership to a teammate, confirming the password, and cancels.
test('invite by email and revoke; offer ownership with the password, then cancel', async ({
  page,
  browser,
}) => {
  const path = await publishedProject(page, 'Invite');
  await page.goto(`${path}/team?tab=invitations`);
  await page.getByRole('button', { name: 'Invite member' }).click();
  const invite = page.getByRole('dialog', { name: 'Invite member' });
  await invite.getByLabel('Email address or name').fill(E2E_EMAIL.admin);
  // An address skips the list: the blind email invite (PP1.9-S09, D-d) gives one answer for all.
  await invite.getByRole('button', { name: 'Find' }).click();
  await invite.getByRole('radio', { name: /^Editor/ }).click();
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  await expect(
    invite.getByText('Invitation sent if this address belongs to an eligible AyoungVest member.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  const pending = page.getByRole('listitem').filter({ hasText: 'Editor' });
  await pending.getByRole('button', { name: 'Revoke invitation' }).click();
  await expect(page.getByText('Revoked')).toBeVisible();

  // A teammate through a join request, then the offer.
  const member = await asker(browser, path);
  await ask(member, 'Engineer');
  await page.goto(`${path}/team?tab=requests`);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('No requests are waiting for an answer.')).toBeVisible();
  await page.getByRole('tab', { name: 'Members' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Engineer' });
  await row.getByRole('button', { name: 'Offer ownership' }).click();
  await page
    .getByRole('dialog', { name: /^Offer ownership to / })
    .getByRole('button', { name: 'Offer ownership' })
    .click();
  await confirmIfAsked(page, page.getByText(/^You offered ownership to /));
  await page.getByRole('button', { name: 'Cancel offer' }).click();
  await expect(page.getByText(/^You offered ownership to /)).toHaveCount(0);
  await member.context().close();
});

// The invitee's side (PP1.7-S11, PRJ-11, PRJ-12, PRF-03, D-c, UC-03 "invite → accept"): the
// invitation in the inbox, the project with its team, the project on the profile; then an
// ownership offer accepted with the password.
test('accept an invitation from the inbox; the project shows on the profile; accept ownership', async ({
  page,
  browser,
}) => {
  const path = await publishedProject(page, 'Inbox');
  const title = titles.get(path)!;
  await page.goto(`${path}/team?tab=invitations`);
  await page.getByRole('button', { name: 'Invite member' }).click();
  const invite = page.getByRole('dialog', { name: 'Invite member' });
  await invite.getByLabel('Email address or name').fill(E2E_EMAIL.admin);
  await invite.getByRole('button', { name: 'Find' }).click();
  await invite.getByRole('radio', { name: /^Editor/ }).click();
  await invite.getByLabel('Role (optional)').fill('Hardware lead');
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Revoke invitation' })).toBeVisible();

  const context = await browser.newContext();
  const member = await context.newPage();
  await openAs(member, 'admin', '/invitations');
  const item = member.getByRole('listitem').filter({ hasText: title });
  await item.getByRole('button', { name: 'Accept' }).click();
  await expect(member).toHaveURL(new RegExp(`${path}$`));
  const team = member.locator('section:has(> h2:text-is("Team"))');
  await expect(team.getByText('Editor · Hardware lead')).toBeVisible();

  await member.goto('/profile');
  await expect(member.getByRole('link', { name: title })).toBeVisible();

  // The owner offers ownership; the new teammate accepts with the password.
  await page.goto(`${path}/team`);
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Hardware lead' })
    .getByRole('button', { name: 'Offer ownership' })
    .click();
  await page
    .getByRole('dialog', { name: /^Offer ownership to / })
    .getByRole('button', { name: 'Offer ownership' })
    .click();
  await confirmIfAsked(page, page.getByText(/^You offered ownership to /));

  await member.goto('/invitations');
  // Phone and desktop runs share this account: accept the offer for this run's project only.
  await member
    .getByRole('listitem')
    .filter({ hasText: title })
    .getByRole('button', { name: 'Accept ownership' })
    .click();
  await confirmIfAsked(member, member.getByRole('link', { name: 'Edit project' }));
  await expect(member).toHaveURL(new RegExp(`${path}$`));
  await page.reload();
  await expect(
    page.getByRole('listitem').filter({ hasText: '(you)' }).getByText('Admin', { exact: true }),
  ).toBeVisible();
  await context.close();
});
