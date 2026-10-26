import { describe, expect, it } from 'vitest';

import common from '../../../../../packages/shared/locales/en/common.json';
import html from '../../../index.html?raw';

// The static tags in index.html (PM0.3-S10, D-207) serve link previews and crawlers without
// JavaScript; they must carry exactly the approved text in common.json (D-199).
const doc = new DOMParser().parseFromString(html, 'text/html');
const meta = (selector: string) => doc.head.querySelector(selector)?.getAttribute('content');

describe('index.html metadata (PM0.3-S10, D-207)', () => {
  it('has one description and the Open Graph title and description, all approved text', () => {
    expect(doc.title).toBe(common.appName);
    expect(doc.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(meta('meta[name="description"]')).toBe(common.meta.description);
    expect(meta('meta[property="og:title"]')).toBe(common.appName);
    expect(meta('meta[property="og:description"]')).toBe(common.meta.description);
  });

  it('has no og:image or og:url until the M0.4 logo and a domain exist', () => {
    expect(doc.head.querySelector('meta[property="og:image"]')).toBeNull();
    expect(doc.head.querySelector('meta[property="og:url"]')).toBeNull();
  });
});
