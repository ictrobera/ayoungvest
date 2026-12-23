import { describe, expect, it } from 'vitest';

import {
  escapeHtml,
  opportunityTags,
  profileTags,
  projectTags,
  robotsTxt,
  tagPage,
} from './link-preview.js';

// PP1.14-Y5 (D-666): the same tags as the Pages edge (apps/web/edge/edge.test.ts).
const page = '<head><!--av:meta:start--><title>AyoungVest</title><!--av:meta:end--></head>';
const url = 'https://site.test/x';

describe('opportunityTags', () => {
  const listing = {
    title: 'Seed <grant>',
    organizationName: 'Example & Co',
    type: 'Grant',
    deadline: '31 Jan 2027',
    verification: 'Verified',
    description: 'Up to $5,000.',
    imageUrl: 'https://site.test/og.png',
  } as const;

  it('open and verified: tags with the facts and the canonical URL, indexable', () => {
    const tags = opportunityTags({ preview: 'indexable', ...listing }, url);
    expect(tags?.index).toBe(true);
    expect(tags?.block).toContain('<title>Seed &lt;grant&gt; — AyoungVest</title>');
    expect(tags?.block).toContain(
      'content="Example &amp; Co · Grant · 31 Jan 2027 · Verified Up to $5,000."',
    );
    expect(tags?.block).toContain(`<link rel="canonical" href="${url}" />`);
  });

  it('open, not verified: tags but noindex; anything else: nothing', () => {
    expect(opportunityTags({ preview: 'preview_only', ...listing }, url)?.index).toBe(false);
    expect(opportunityTags({ preview: 'none' }, url)).toBeNull();
  });
});

describe('profileTags and projectTags', () => {
  it('non-public profiles and non-indexable projects get no tags', () => {
    expect(profileTags({ indexable: false }, url, '')).toBeNull();
    const hidden = {
      indexable: false,
      title: null,
      summary: null,
      primarySector: null,
      stage: null,
      imageUrl: null,
    };
    expect(projectTags(hidden, url)).toBeNull();
  });

  it('a profile photo goes in og:image, escaped', () => {
    const tags = profileTags(
      { indexable: true, name: 'A', headline: 'H"', avatarUrl: 'https://x.test/a?b=1&c=2' },
      url,
      '',
    );
    expect(tags?.block).toContain('content="https://x.test/a?b=1&amp;c=2"');
    expect(tags?.block).toContain('content="H&quot;"');
  });
});

describe('tagPage', () => {
  it('replaces the block, or leaves the page as it is and not indexable', () => {
    expect(tagPage(page, { block: '<title>T</title>', index: true })).toEqual({
      html: '<head><title>T</title></head>',
      index: true,
    });
    expect(tagPage(page, null)).toEqual({ html: page, index: false });
  });

  it("keeps a member's `$` as text: no replacement patterns (R1c-F1)", () => {
    const tags = projectTags(
      {
        indexable: true,
        title: `Earn $"more" $' $\` $&`,
        summary: 'Costs $<100',
        primarySector: null,
        stage: null,
        imageUrl: 'https://x.test/i.webp',
      },
      url,
    )!;
    const { html } = tagPage(page, tags);
    expect(html).toBe(`<head>${tags.block}</head>`);
    expect(html).not.toContain('av:meta');
    expect(html).toContain('Earn $&quot;more&quot; $&#39; $` $&amp;');
  });
});

describe('robotsTxt and escapeHtml', () => {
  it('the sitemap on the given origin', () => {
    expect(robotsTxt('https://site.test')).toMatch(
      /\nSitemap: https:\/\/site\.test\/sitemap\.xml\n$/,
    );
  });

  it('escapes the five characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
