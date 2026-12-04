import { beforeAll, describe, expect, it } from 'vitest';

import { renderLanding } from './landing';

// The prerendered landing (PP1.14-S05b, D-599): the approved English text, the public layout, and
// nothing user-specific.

// The English strings, read as the app reads them (shared/i18n), keyed by namespace.
const files = import.meta.glob<Record<string, unknown>>(
  '../../../../packages/shared/locales/en/*.json',
  {
    eager: true,
    import: 'default',
  },
);
const resources = {
  en: Object.fromEntries(
    Object.entries(files).map(([path, json]) => [path.replace(/^.*\/|\.json$/g, ''), json]),
  ),
};
const common = resources.en.common as { landing: { hero: { title: string } } };

// As the build script provides it: a light colour scheme (jsdom has no matchMedia).
beforeAll(() => {
  window.matchMedia = () =>
    ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as MediaQueryList;
});

describe('renderLanding', () => {
  it('renders the public layout and the landing page in English', () => {
    const html = renderLanding(resources);
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    expect(doc.querySelector('h1')?.textContent).toBe(common.landing.hero.title);
    expect(doc.querySelector('header a[href="/"]')?.textContent).toBe('AyoungVest');
    expect(doc.querySelector('main#main')).not.toBeNull();
    expect(html).not.toMatch(/\[!!|{{|e2e-|@example\.com/); // no pseudo text, placeholders or data
  });
});
