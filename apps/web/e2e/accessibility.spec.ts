import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { openAs } from './support/accounts';
import { allStops, type Stop, tabTo, typeText } from './support/keyboard';
import { extractLink, latestEmailTo } from './support/mailpit';

// Keyboard, zoom and reflow (P1.14 R4, ACC-A-01, WCAG 2.2 AA; D-608; results in docs/a11y/r1.md).
// UC-01 and UC-04 are done with the keyboard only: every control is reached with Tab (arrows in
// a radio group) and used with Enter or Space; every stop on the way shows its focus. The main
// pages have a visible focus on every stop, the skip link first, and no sideways scrolling at
// 320 px (WCAG 1.4.10), at 200% zoom (640 px) or with 200% text (1.4.4). Desktop only: the
// viewports are set per check. The fixture's axe scan runs at the end of each test as well.

test.skip(({ isMobile }) => isMobile, 'one run: the viewports are set per check');

/** Tabs to a control and checks that every stop on the way showed its focus. */
async function reach(page: Page, target: string | RegExp, max?: number) {
  const stops = await tabTo(page, target, { max });
  expect(hidden(stops), `stops without a visible focus on the way to ${String(target)}`).toEqual(
    [],
  );
}
const hidden = (stops: Stop[]) => stops.filter((s) => !s.visibleFocus).map((s) => s.name);

/** Keeps the last focus events in the page, for the message when focus isn't where expected. */
async function recordFocus(page: Page) {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __focusLog: string[] }).__focusLog = log;
    const describe = (el: EventTarget | null) =>
      el instanceof Element
        ? `${el.tagName}:${(el.textContent ?? '').trim().slice(0, 16)}`
        : String(el);
    for (const type of ['focusin', 'focusout'] as const) {
      document.addEventListener(
        type,
        (event) => {
          log.push(
            `${Math.round(performance.now())} ${type} ${describe(event.target)} ${location.pathname}`,
          );
          if (log.length > 12) log.shift();
        },
        true,
      );
    }
  });
}

/** R4-F1: after a navigation, <main> has focus. On failure, says what has it and the last events. */
async function expectMainFocused(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const el = document.activeElement;
          if (el?.id === 'main') return 'main';
          const name = `${el?.tagName ?? 'none'} "${(el?.textContent ?? '').trim().slice(0, 30)}"`;
          const log = (window as unknown as { __focusLog?: string[] }).__focusLog ?? [];
          return `${name}, page ${document.visibilityState}; ${log.join(' | ')}`;
        }),
      { message: 'focus after navigation (R4-F1)' },
    )
    .toBe('main');
}

test('UC-01 with the keyboard only: sign up, set up the profile, post and publish a project', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await recordFocus(page);
  const email = `keyboard-${Date.now()}@example.com`;
  const since = new Date();
  await page.goto('/sign-up');
  await reach(page, 'Name');
  await typeText(page, 'Keyboard Person');
  await reach(page, 'Email');
  await typeText(page, email);
  await reach(page, /^Password/);
  await typeText(page, 'a long enough passphrase');
  for (const box of [
    /Terms of Service/,
    /Privacy Notice$/,
    /Code of Conduct/,
    /outside Ethiopia/,
  ]) {
    await reach(page, box);
    await page.keyboard.press('Space');
  }
  await reach(page, 'Create account');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/check-email$/);

  // The email link is opened from the inbox, as a person would.
  await page.goto(extractLink(await latestEmailTo(email, { since }), '/verify-email'));
  await expect(page.getByText('Step 1 of 8')).toBeVisible();
  await reach(page, 'Founder');
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Founder' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await reach(page, 'Continue');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Step 2 of 8')).toBeVisible();
  await reach(page, 'Country');
  await typeText(page, 'Ethiopia'); // a native select picks the option typed
  await reach(page, 'City or town');
  await typeText(page, 'Addis Ababa');
  await reach(page, 'Continue');
  await page.keyboard.press('Enter');
  for (let step = 3; step <= 7; step += 1) {
    await expect(page.getByText(`Step ${step} of 8`)).toBeVisible();
    // R4-F2: each new step starts at its heading.
    await expect(page.getByRole('heading', { level: 2 })).toBeFocused();
    await reach(page, 'Skip for now');
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText('Step 8 of 8')).toBeVisible();
  // A radio group is one stop (the checked radio); the arrows choose.
  await reach(page, 'Members only');
  console.log(
    'DBG before',
    JSON.stringify(
      await page.evaluate(() => [
        document.activeElement?.outerHTML.slice(0, 300),
        Array.from(document.querySelectorAll('[role=radio]')).map((r) => r.outerHTML.slice(0, 200)),
      ]),
    ),
  );
  // Held like a person would: Radix checks a radio only while the arrow key is still down.
  await page.keyboard.press('ArrowDown', { delay: 50 });
  await page.waitForTimeout(300);
  console.log(
    'DBG after',
    JSON.stringify(
      await page.evaluate(() => [
        document.activeElement?.outerHTML.slice(0, 300),
        Array.from(document.querySelectorAll('[role=radio]')).map((r) =>
          r.getAttribute('aria-checked'),
        ),
      ]),
    ),
  );
  await expect(page.getByRole('radio', { name: 'Public' })).toBeChecked();
  await reach(page, 'Finish setup');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole('heading', { level: 1, name: 'Keyboard Person' })).toBeVisible();
  await expectMainFocused(page);

  await reach(page, 'Post a project', 120);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Post a project' })).toBeVisible();
  await reach(page, 'Project name');
  await typeText(page, `Keyboard ${Date.now()}`);
  await reach(page, 'One-line summary');
  await typeText(page, 'Sensors for smallholders.');
  for (const [label, option] of [
    ['Type of project', 'Startup'],
    ['Stage', 'Idea'],
    ['Main sector', 'Agriculture'],
  ] as const) {
    await reach(page, label);
    await typeText(page, option);
  }
  await reach(page, 'Save draft');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Edit project' })).toBeVisible();

  await reach(page, 'Publish project', 150);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Publish project' });
  await expect(dialog).toBeVisible();
  // Focus starts inside the dialog and Tab never leaves it.
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await reach(page, 'Private');
  await page.keyboard.press('Space');
  await reach(page, /^Publish project$/);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Visible to: Private')).toBeVisible();
  // The fixture's accessibility scan follows: let the confirmation finish fading in first (a
  // half-faded toast measures as low contrast).
  await expect(page.getByText('Project published.')).toBeVisible();
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== 'running'),
  );
});

test('UC-04 with the keyboard only: filter the Hub, open a listing, check the source, save', async ({
  page,
}) => {
  await recordFocus(page);
  await openAs(page, 'member', '/opportunities');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
  await reach(page, 'Verified only');
  await page.keyboard.press('Space');
  await expect(page.getByRole('link', { name: 'E2E Water Fellowship' })).toHaveCount(0);
  await reach(page, /^Filters/);
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  await reach(page, 'Agriculture and food');
  await page.keyboard.press('Space');
  await reach(page, 'Show results');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/sectors=agritech/);
  // R4-F3: closing the sheet returns focus to its button.
  await expect(page.getByRole('button', { name: /^Filters/ })).toBeFocused();
  await reach(page, 'E2E Seed Grant');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Seed Grant' })).toBeVisible();
  // R4-F1: the new page starts at main, not at the top of the browser window.
  await expectMainFocused(page);
  await reach(page, 'View source');
  await reach(page, 'Save');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeFocused();
  // Leaves the seed as it was for other runs.
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
});

/** How far the page scrolls sideways (0 when everything reflows). */
const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('main pages: visible focus on every stop, skip link first, no sideways scrolling at 320 px, 200% zoom or 200% text', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openAs(page, 'member', '/opportunities');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name: 'E2E Seed Grant' })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass({ timeout: 30_000 });
  const listing = await page.getByRole('link', { name: 'E2E Seed Grant' }).getAttribute('href');
  const session = (await (await page.request.get('/api/v1/auth/session')).json()) as {
    data: { user: { id: string } };
  };
  const member = [
    '/home',
    '/opportunities',
    listing!,
    '/projects',
    `/u/${session.data.user.id}`,
    '/projects/new',
    '/network',
    '/notifications',
    '/settings/account',
    '/settings/privacy',
    '/search/people?q=e2e',
  ];
  const visitor = ['/', '/sign-in', '/sign-up', '/opportunities', '/projects'];
  const cookies = await page.context().cookies();
  const problems: string[] = [];
  for (const [as, path] of [
    ...member.map((p) => ['member', p] as const),
    ...visitor.map((p) => ['visitor', p] as const),
  ]) {
    if (as === 'visitor') await page.context().clearCookies();
    else await page.context().addCookies(cookies);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const stops = await allStops(page);
    if (stops[0]?.name !== 'Skip to main content')
      problems.push(`${path}: first stop ${stops[0]?.name}`);
    for (const name of hidden(stops)) problems.push(`${path}: no visible focus on "${name}"`);
    for (const stop of stops.filter((s) => !s.onScreen))
      problems.push(`${path}: "${stop.name}" off screen`);
    for (const [width, height] of [
      [320, 640],
      [640, 400],
    ] as const) {
      await page.setViewportSize({ width, height });
      const x = await sideways(page);
      if (x > 0) problems.push(`${path}: scrolls ${x} px sideways at ${width} px`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    const x = await sideways(page);
    if (x > 0) problems.push(`${path}: scrolls ${x} px sideways with 200% text`);
    await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  }
  await page.context().addCookies(cookies);
  expect(problems).toEqual([]);
});
