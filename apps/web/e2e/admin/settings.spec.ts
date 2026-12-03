import type { APIRequestContext, Browser, Page } from '@playwright/test';

import { expect, test } from '../fixtures';
import { E2E_PASSWORD, STORAGE_STATE, openAs } from '../support/accounts';

// Admin → Settings, full stack (PP1.13-S05a, S05b; ADM-01, TRS-06; D-582, D-584): a setting changed
// with the password check and audited; an info banner shown to visitors and members, dismissed by
// a member (on every device) and by a visitor (in that browser); a warning banner that can't be
// dismissed; the runtime limits; a team-cap override, audited. These change platform-wide state,
// so the file runs alone in the `platform-wide` project (playwright.config.ts) and puts back what
// it changed. The fixture scans every final page with axe. Playwright runs a project's
// dependencies in full; to run this file alone after a full or setup run:
//   npx playwright test e2e/admin/settings.spec.ts --project=platform-wide --no-deps

const ZONE = 'Africa/Addis_Ababa'; // the test API's REPORTING_TZ (default)
const HOUR = 3_600_000;
const BANNER = 'site.announcementBanner';
const RECHECK = 'opportunities.recheckDays';

test.describe.configure({ mode: 'serial' });

/** A `datetime-local` value in the reporting zone. */
const zoned = (ms: number) =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(ms))
    .replace(' ', 'T');

/** The admin's API, with the password check passed when the server asks for it. */
async function adminApi(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ baseURL, storageState: STORAGE_STATE.admin });
  const request: APIRequestContext = context.request;
  const session = (await (await request.get('/api/v1/auth/session')).json()) as {
    data: { csrfToken: string };
  };
  const headers = { 'X-CSRF-Token': session.data.csrfToken };
  const put = async (path: string, data: unknown) => {
    let response = await request.put(`/api/v1${path}`, { data, headers });
    if (response.status() === 403) {
      await request.post('/api/v1/auth/reauthenticate', {
        data: { password: E2E_PASSWORD },
        headers,
      });
      response = await request.put(`/api/v1${path}`, { data, headers });
    }
    return response;
  };
  const get = async <T>(path: string) =>
    ((await (await request.get(`/api/v1${path}`)).json()) as { data: T }).data;
  return { put, get, close: () => context.close() };
}

/** Clicks Save and confirms the password in "Confirm it's you" when asked. */
async function saveWithPassword(page: Page, save: () => Promise<void>, path: RegExp) {
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && path.test(r.url()));
  await save();
  if ((await saved).status() !== 403) return;
  const dialog = page.getByRole('dialog', { name: "Confirm it's you" });
  await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}

/** A settings card: a section inside the page's own section. */
const card = (page: Page, title: string) =>
  page
    .locator('section section')
    .filter({ has: page.getByRole('heading', { level: 2, name: title }) });
const banner = (page: Page) => page.getByRole('region', { name: 'Announcement' });
const dismissButton = (page: Page) => page.getByRole('button', { name: 'Dismiss announcement' });

/** Schedules a banner through the editor: started an hour ago, ending tomorrow, for everyone. */
async function scheduleBanner(page: Page, text: string, level: 'Information' | 'Warning') {
  await openAs(page, 'admin', '/admin/settings');
  const editor = card(page, 'Announcement banner');
  await editor.getByLabel('Text in English').fill(text);
  await editor.getByRole('radio', { name: new RegExp(`^${level}`) }).click();
  await editor.getByLabel('Starts', { exact: true }).fill(zoned(Date.now() - HOUR));
  await editor.getByLabel('Ends', { exact: true }).fill(zoned(Date.now() + 24 * HOUR));
  await editor.getByRole('radio', { name: 'Everyone' }).click();
  await expect(editor.getByRole('region', { name: 'Announcement' })).toContainText(text);
  await saveWithPassword(
    page,
    () => editor.getByRole('button', { name: 'Save banner' }).click(),
    /\/admin\/settings\/site\.announcementBanner$/,
  );
  await expect(page.getByText('Setting saved.')).toBeVisible();
}

let restore: { recheckDays: number } | null = null;

test.beforeAll(async ({ browser, baseURL }) => {
  const api = await adminApi(browser, baseURL!);
  const { settings } = await api.get<{ settings: { key: string; value: unknown }[] }>(
    '/admin/settings',
  );
  restore = { recheckDays: settings.find((s) => s.key === RECHECK)!.value as number };
  // A banner left by an earlier, interrupted run would get in the way.
  await api.put(`/admin/settings/${BANNER}`, { value: null });
  await api.close();
});

test.afterAll(async ({ browser, baseURL }) => {
  const api = await adminApi(browser, baseURL!);
  await api.put(`/admin/settings/${BANNER}`, { value: null });
  if (restore) await api.put(`/admin/settings/${RECHECK}`, { value: restore.recheckDays });
  await api.close();
});

test('admin changes recheck days with the password check, and it is audited', async ({
  page,
  browser,
  baseURL,
}) => {
  const next = restore!.recheckDays === 45 ? 46 : 45;
  await openAs(page, 'admin', '/admin/settings');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Platform settings');
  const recheck = card(page, 'Opportunity rechecks');
  await recheck.getByLabel('Days before a listing is rechecked').fill(String(next));
  await saveWithPassword(
    page,
    () => recheck.getByRole('button', { name: 'Save' }).click(),
    /\/admin\/settings\/opportunities\.recheckDays$/,
  );
  await expect(page.getByText('Setting saved.')).toBeVisible();

  const api = await adminApi(browser, baseURL!);
  const [entry] = await api.get<{ action: string; metadata: { after: number } }[]>(
    `/admin/audit-events?action=settings.value.updated&targetId=${RECHECK}&limit=1`,
  );
  expect(entry).toMatchObject({ action: 'settings.value.updated', metadata: { after: next } });
  await api.close();
});

test('an info banner: visitors and members see it; a member dismisses it on every device, a visitor in their browser', async ({
  page,
  browser,
  baseURL,
}) => {
  const text = `Planned maintenance ${Date.now()}.`;
  await scheduleBanner(page, text, 'Information');

  // Members: dismissed on one device, gone on another (the server keeps it).
  const phone = await browser.newContext({ baseURL: baseURL!, storageState: STORAGE_STATE.member });
  const laptop = await browser.newContext({
    baseURL: baseURL!,
    storageState: STORAGE_STATE.member,
  });
  const onPhone = await phone.newPage();
  await onPhone.goto('/home');
  await expect(banner(onPhone)).toContainText(text);
  await expect(banner(onPhone).getByText(text)).toHaveAttribute('lang', 'en');
  const dismissed = onPhone.waitForResponse((r) => /\/me\/banner-dismissals\//.test(r.url()));
  await dismissButton(onPhone).click();
  expect((await dismissed).status()).toBe(204);
  await expect(banner(onPhone)).toBeHidden();
  const onLaptop = await laptop.newPage();
  await onLaptop.goto('/home');
  await expect(onLaptop.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(banner(onLaptop)).toBeHidden();
  await phone.close();
  await laptop.close();

  // Visitors: dismissed in this browser only, at phone width.
  const visitor = await browser.newContext({
    baseURL: baseURL!,
    viewport: { width: 360, height: 740 },
  });
  const visitorPage = await visitor.newPage();
  await visitorPage.goto('/projects');
  await expect(banner(visitorPage)).toContainText(text);
  const width = await visitorPage.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
  await dismissButton(visitorPage).click();
  await expect(banner(visitorPage)).toBeHidden();
  await visitorPage.reload();
  await expect(visitorPage.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(banner(visitorPage)).toBeHidden();
  await visitor.close();

  // Another browser still sees it; this page is the one the fixture scans.
  await page.context().clearCookies();
  await page.goto('/projects');
  await expect(banner(page)).toContainText(text);
});

test('a warning banner stays: there is no way to dismiss it', async ({
  page,
  browser,
  baseURL,
}) => {
  const text = `Sign-ins are slow right now ${Date.now()}.`;
  await scheduleBanner(page, text, 'Warning');
  const member = await browser.newContext({
    baseURL: baseURL!,
    storageState: STORAGE_STATE.member,
  });
  const memberPage = await member.newPage();
  await memberPage.goto('/home');
  await expect(banner(memberPage)).toContainText(text);
  await expect(dismissButton(memberPage)).toHaveCount(0);
  await member.close();

  await page.context().clearCookies();
  await page.goto('/projects');
  await expect(banner(page)).toContainText(text);
  await expect(dismissButton(page)).toHaveCount(0);
});

test('the runtime limits page lists the values with their descriptions', async ({ page }) => {
  await openAs(page, 'admin', '/admin/settings');
  await page.getByRole('link', { name: 'Runtime limits' }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/runtime-limits$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Runtime limits');
  const rates = page.getByRole('table', { name: 'Rate limits' });
  await expect(rates.getByRole('row', { name: /^Sign-in attempts\./ })).toContainText(
    /\d+ in 15 minutes, per email address/,
  );
  const caps = page.getByRole('table', { name: 'Caps' });
  await expect(caps.getByRole('row', { name: /^The default team size/ })).toContainText('TEAM_CAP');
  for (const group of ['Expiry times', 'Grace periods', 'Data retention', 'Time windows']) {
    await expect(page.getByRole('table', { name: group })).toBeVisible();
  }
});

test('a team-cap override raises a project’s cap and is audited', async ({
  page,
  browser,
  baseURL,
}) => {
  // A project of the e2e member's, made through the API.
  const member = await browser.newContext({
    baseURL: baseURL!,
    storageState: STORAGE_STATE.member,
  });
  const session = (await (await member.request.get('/api/v1/auth/session')).json()) as {
    data: { csrfToken: string };
  };
  const created = await member.request.post('/api/v1/projects', {
    data: {
      title: `Team cap ${Date.now()}`,
      summary: 'A project for the team-cap test.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
    },
    headers: { 'X-CSRF-Token': session.data.csrfToken },
  });
  expect(created.status()).toBe(201);
  const { id, title } = ((await created.json()) as { data: { id: string; title: string } }).data;
  await member.close();

  await openAs(page, 'admin', '/admin/settings/team-caps');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Team caps');
  await page.getByLabel('Project link or ID').fill(`${baseURL}/projects/${id}/team`);
  await page.getByRole('button', { name: 'Find project' }).click();
  await expect(page).toHaveURL(new RegExp(`project=${id}`));
  await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
  await expect(page.locator('dd').filter({ hasText: /^\d+ Default$/ })).toBeVisible();
  const label = await page.getByText(/^Use the default \(\d+\)$/).textContent();
  const defaultCap = Number(/\d+/.exec(label ?? '')?.[0]);
  const raised = defaultCap + 30;

  await page.getByRole('radio', { name: 'Set a cap for this project' }).click();
  await page.getByLabel('Cap', { exact: true }).fill(String(raised));
  await page.getByLabel('Reason').fill('Large cohort for the e2e test');
  await page.getByRole('button', { name: 'Save cap' }).click();
  await expect(page.getByText('Team cap saved.')).toBeVisible();
  await expect(
    page.locator('dd').filter({ hasText: `${raised} Set for this project` }),
  ).toBeVisible();

  await page.goto(`/admin/audit?action=project.team_cap.set&targetId=${id}`);
  const row = page.getByRole('row').filter({ hasText: 'Large cohort for the e2e test' });
  await expect(row).toContainText('project.team_cap.set');
  await expect(row).toContainText('E2E admin');
});
