import { ALL_LANGUAGES, COUNTRIES, LANGUAGE_NAME_OVERRIDES } from '@ayoungvest/shared/vocab';
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { E2E_EMAIL, E2E_PASSWORD, openAs } from './support/accounts';

// Every R1 page in the en-XA pseudo-locale (PP1.14-S06, L10N-01, UI-06, D-597): no horizontal
// overflow with the longer pseudo text, and no heading, button, form label or legend left in plain
// English (text that skipped translation). Seeded names and titles, the brand, and language and
// country names are content, not interface text: those names come from the browser's
// Intl.DisplayNames in the interface language (D-256), which has no en-XA data and falls back to
// English. So is a title that is wholly a link to a member's project, profile, listing or post. Then dates in the Ethiopian calendar. Pages that need an ID
// (a profile, a project, a listing) are covered by their own specs.

const PAGES = {
  visitor: [
    '/',
    '/sign-in',
    '/sign-up',
    '/forgot-password',
    '/check-email',
    '/legal/terms',
    '/legal/privacy',
    '/legal/conduct',
    '/legal/ip',
    '/about/featured',
    '/opportunities',
  ],
  member: [
    '/home',
    '/network',
    '/projects',
    '/projects/mine',
    '/invitations',
    '/opportunities',
    '/opportunities/saved',
    '/notifications',
    '/profile',
    '/profile/edit',
    '/settings',
    '/settings/account',
    '/settings/preferences',
    '/settings/blocked',
    '/settings/reports',
    '/settings/privacy',
    '/settings/data-export',
    '/settings/data-requests',
    '/settings/delete-account',
  ],
  admin: [
    '/admin',
    '/admin/audit',
    '/admin/users',
    '/admin/featured',
    '/admin/search-abuse',
    '/admin/data-requests',
    '/admin/retention-review',
    '/admin/metrics',
    '/admin/settings',
    '/admin/settings/runtime-limits',
    '/admin/moderation',
    '/admin/moderation/metrics',
    '/admin/opportunities',
    '/admin/opportunities/sources',
    '/admin/opportunities/verifications',
  ],
} as const;

/** Not interface text: the brand, the interface-language names and seeded content (E2E …). */
const CONTENT = /^(AyoungVest|English|አማርኛ|en-XA|E2E\b.*)$/;

async function untranslated(page: Page): Promise<string[]> {
  const vocab = {
    content: CONTENT.source,
    languages: [...ALL_LANGUAGES],
    countries: [...COUNTRIES],
    overrides: { ...LANGUAGE_NAME_OVERRIDES },
  };
  return page.evaluate(({ content, languages, countries, overrides }) => {
    const pattern = new RegExp(content);
    // The names the app shows, as it computes them (shared/vocab/display-names.ts).
    const names = new Set<string>(Object.values(overrides));
    for (const [type, codes] of [
      ['language', languages],
      ['region', countries],
    ] as const) {
      for (const locale of ['en-XA', 'en']) {
        const intl = new Intl.DisplayNames([locale], { type, fallback: 'none' });
        for (const code of codes) {
          const name = intl.of(code);
          if (name) names.add(name);
        }
      }
    }
    const found = new Set<string>();
    for (const el of document.querySelectorAll('h1, h2, h3, button, label, legend')) {
      if (!(el instanceof HTMLElement) || el.offsetParent === null) continue; // hidden
      const text = el.innerText.replace(/\s+/g, ' ').trim();
      if (!/[A-Za-z]{2}/.test(text)) continue; // no words, or not in Latin letters
      if (text.includes('[!!') || text.includes('!!]')) continue; // pseudo-localized
      if (pattern.test(text) || names.has(text)) continue;
      // A title that is wholly a link to a project, profile, listing or post is that item's
      // content (members' project titles in the Marketplace, for example).
      const link = el.querySelector('a[href]');
      const href = link?.getAttribute('href') ?? '';
      if (
        link instanceof HTMLElement &&
        link.innerText.replace(/\s+/g, ' ').trim() === text &&
        /^\/(projects|u|opportunities|posts)\/[^/]+$/.test(href)
      ) {
        continue;
      }
      found.add(`${el.tagName.toLowerCase()}: ${text.slice(0, 80)}`);
    }
    return [...found];
  }, vocab);
}

test.describe('en-XA on every page', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the text checks are the same on every viewport');

  for (const [as, paths] of Object.entries(PAGES) as [keyof typeof PAGES, readonly string[]][]) {
    test(`${as} pages: no overflow and no untranslated text`, async ({ page }) => {
      test.setTimeout(paths.length * 10_000);
      const problems: string[] = [];
      for (const path of paths) {
        await openAs(page, as, `${path}?lng=en-XA`);
        // Loaded in en-XA (the heading itself may be content, e.g. the member's name).
        await expect(page.getByRole('main')).toContainText('[!!');
        await page.waitForLoadState('networkidle');
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) problems.push(`${path}: ${overflow}px wider than the window`);
        for (const text of await untranslated(page)) problems.push(`${path}: untranslated ${text}`);
      }
      expect(problems).toEqual([]);
    });
  }
});

test.describe('Ethiopian calendar', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: dates are the same on every viewport');

  test('opportunity deadlines are shown in Ethiopian dates', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(E2E_EMAIL.l10n);
    await page.getByLabel('Password').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/home$/);

    // The seeded listings close on 31 January next year: Tir 23 in the Ethiopian calendar.
    await page.goto('/opportunities');
    await expect(page.getByText(/Tir 23, \d{4} E\.C\./).first()).toBeVisible();
    await page.getByRole('link', { name: 'E2E Seed Grant' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'E2E Seed Grant' })).toBeVisible();
    await expect(page.getByText(/Tir 23, \d{4} E\.C\./).first()).toBeVisible();
  });
});
