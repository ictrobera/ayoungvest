import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { openAs } from './support/accounts';

// App navigation and layouts (PM0.3-S05), on the real routes (PM0.3-S06) with real seeded
// sessions since PP1.1-S10 (D-244).

const LATER_ITEMS = ['Messages', 'Mentors', 'Lab', 'Challenges', 'Mentor'];
// Declared before the test body runs, so a skipped test never opens a page (or gets an axe scan).
const phoneOnly = () => test.skip(({ isMobile }) => !isMobile, 'phone layout');
const desktopOnly = () => test.skip(({ isMobile }) => isMobile, 'desktop layout');
// The page loads lazily; wait for it before using the keyboard.
const ready = (page: Page) => page.getByRole('heading', { level: 1 }).waitFor();
const open = openAs;

test.describe('phone', () => {
  phoneOnly();

  test('mobile: 5 bottom tabs, FAB, bell in the top bar, More sheet by keyboard', async ({
    page,
  }) => {
    await open(page, 'member', '/home');

    const tabBar = page.getByRole('navigation', { name: 'Main' });
    const tabs = tabBar.getByRole('listitem');
    await expect(tabs).toHaveCount(5); // T4 verify: ≤ 5 tab items at 360 px
    await expect(tabs).toHaveText(['Home', 'Network', 'Marketplace', 'Opportunities', 'More']);
    await expect(page.getByRole('link', { name: 'Post a project' })).toBeVisible();
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Notifications' }),
    ).toBeVisible();

    await ready(page);
    const more = page.getByRole('button', { name: 'More' });
    await more.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'More' });
    await expect(sheet.getByRole('link')).toHaveText(['Profile', 'Settings']);
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(more).toBeFocused();

    for (const name of LATER_ITEMS)
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  });

  // Founder, 2026-10-26: at 360 px no English tab label is cut off, also when bold as the active
  // tab, except "Opportunities": whether it fits depends on the device's system font (CI's Linux
  // font is wider than phone fonts), so it must either fit or end in a clean ellipsis with its full
  // name kept as tooltip and accessible name. Exact text width vs. label box (scrollWidth rounds).
  for (const path of ['/home', '/projects', '/opportunities']) {
    test(`bottom-tab labels fit at 360 px (active: ${path})`, async ({ page }) => {
      await open(page, 'member', path);
      await ready(page);
      const tabBar = page.getByRole('navigation', { name: 'Main' });
      const readLabels = () =>
        tabBar.locator('li span').evaluateAll((spans) =>
          spans.map((span) => {
            const range = document.createRange();
            range.selectNodeContents(span);
            const style = getComputedStyle(span);
            return {
              label: span.textContent ?? '',
              text: range.getBoundingClientRect().width,
              box: span.getBoundingClientRect().width,
              ellipsis: style.textOverflow === 'ellipsis' && style.overflow === 'hidden',
            };
          }),
        );
      // The label texts can render after the links (whose title already names them) under load:
      // measure only once the "Opportunities" label itself is there.
      await expect
        .poll(async () => (await readLabels()).some(({ label }) => label === 'Opportunities'))
        .toBe(true);
      const labels = await readLabels();
      const cut = labels
        .filter(({ label, text, box }) => label !== 'Opportunities' && text > box + 0.01)
        .map(({ label, text, box }) => `${label}: ${text.toFixed(2)} > ${box.toFixed(2)}`);
      expect(cut).toEqual([]);

      const opportunities = labels.find(({ label }) => label === 'Opportunities');
      expect(opportunities?.ellipsis, 'Opportunities truncates with an ellipsis if needed').toBe(
        true,
      );
      const link = tabBar.getByRole('link', { name: 'Opportunities', exact: true });
      await expect(link).toHaveAttribute('title', 'Opportunities');
    });
  }
});

test.describe('desktop', () => {
  desktopOnly();

  test('desktop: side nav in UI-01 order with Post a project; no bottom bar', async ({ page }) => {
    await open(page, 'member', '/home');

    const side = page.getByRole('navigation', { name: 'Main' });
    await expect(side.getByRole('link')).toHaveText([
      'Post a project',
      'Home',
      'Network',
      'Marketplace',
      'Opportunities',
      'Notifications',
      'Profile',
    ]);
    await expect(side.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'More' })).toBeHidden();
    await expect(
      page.getByRole('banner').getByRole('combobox', { name: 'Language' }),
    ).toBeVisible();
    for (const name of LATER_ITEMS)
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  });

  test('exactly 768 px uses the desktop layout', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 800 });
    await open(page, 'member', '/home');
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'More' })).toBeHidden();
  });
});

test('the theme toggle switches dark and light, and the choice survives a reload', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, 'member', '/home');
  const html = page.locator('html');

  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.getByRole('button', { name: 'Theme' }).click();
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(html).not.toHaveClass(/\bdark\b/);
});

// M0.3 bundle follow-up: the language and theme controls load their Radix code on first use. By keyboard they
// open on the first key press, and Escape returns focus to the trigger.
test('language and theme controls open by keyboard on first use; focus returns', async ({
  page,
}) => {
  await open(page, 'visitor', '/');
  await ready(page);
  const language = page.getByRole('combobox', { name: 'Language' });
  await language.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'English' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(language).toBeFocused();

  const theme = page.getByRole('button', { name: 'Theme' });
  await theme.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitemradio', { name: 'System' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(theme).toBeFocused();
});

test('the skip link is the first tab stop and moves focus to main', async ({ page }) => {
  await open(page, 'member', '/home');
  await ready(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

for (const [layout, as, path] of [
  ['app', 'member', '/home'],
  ['public', 'visitor', '/'],
  ['admin', 'admin', '/admin'],
] as const) {
  test(`${layout} layout: en-XA labels don't overflow horizontally`, async ({ page }) => {
    await open(page, as, `${path}?lng=en-XA`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('[!!');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('public layout: Sign in but no Sign up, and a footer with no legal links yet (D-197, D-593, D-680)', async ({
  page,
}) => {
  await open(page, 'visitor', '/');
  const banner = page.getByRole('banner');
  await expect(banner.getByRole('link', { name: 'AyoungVest' })).toBeVisible();
  // Sign in is shown since D-680 (an icon below 640 px, with its label for screen readers);
  // Sign up waits for the sign-up switch.
  await expect(banner.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('link', { name: /sign up/i })).toHaveCount(0);
  // The footer holds the designation notice (LEG-03); the legal links wait for the legal review.
  await expect(page.getByRole('contentinfo').getByRole('link')).toHaveCount(0);
});

test('admin layout: link back to the app', async ({ page }) => {
  await open(page, 'admin', '/admin');
  await expect(page.getByRole('link', { name: 'Back to app' })).toBeVisible();
});

// LEG-03 (PP1.14-S04, D-593): the designation notice closes public pages, both sizes; signed-in
// pages no longer show it (Sabona, 2026-12-23, D-689).
test('the designation notice closes a public page, not a signed-in page', async ({ page }) => {
  const notice = 'AyoungVest doesn’t grant startup designation.';
  await page.goto('/opportunities');
  await expect(page.getByRole('contentinfo')).toContainText(notice);
  await open(page, 'member', '/home');
  await ready(page);
  await expect(page.getByRole('main')).not.toContainText(notice);
});
