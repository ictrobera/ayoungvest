import { describe, expect, it } from 'vitest';

import { settingValueSchemas } from './admin-settings.js';

// PP1.13-S03b (D-559, D-576): the announcement banner's value schema.
const schema = settingValueSchemas['site.announcementBanner'];
const banner = (over: Record<string, unknown> = {}) => ({
  texts: { en: 'Maintenance tonight.' },
  level: 'info',
  startsAt: '2026-12-02T12:00:00+03:00',
  endsAt: '2026-12-03T12:00:00+03:00',
  audience: 'everyone',
  ...over,
});
const problems = (value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('site.announcementBanner', () => {
  it('accepts a banner, trims texts, stores times in UTC and no link as null', () => {
    expect(schema.parse(banner({ texts: { en: '  Maintenance tonight. ' } }))).toEqual({
      texts: { en: 'Maintenance tonight.' },
      level: 'info',
      linkUrl: null,
      startsAt: '2026-12-02T09:00:00.000Z',
      endsAt: '2026-12-03T09:00:00.000Z',
      audience: 'everyone',
    });
    expect(schema.parse(null)).toBeNull();
  });

  it('keeps an ID (the server sets it) and Amharic and Afaan Oromoo texts', () => {
    const id = '0193a7e0-0000-7000-8000-000000000001';
    const texts = { en: 'Hello', am: 'ሰላም', om: 'Akkam' };
    expect(schema.parse(banner({ id, texts }))).toMatchObject({ id, texts });
  });

  it.each([
    ['an end before the start', banner({ endsAt: '2026-12-02T08:59:59Z' }), 'ENDS_BEFORE_START'],
    ['an end equal to the start', banner({ endsAt: '2026-12-02T09:00:00Z' }), 'ENDS_BEFORE_START'],
    ['an http link', banner({ linkUrl: 'http://example.org' }), 'HTTPS_REQUIRED'],
    ['no English text', banner({ texts: { am: 'ሰላም' } }), undefined],
    ['blank English text', banner({ texts: { en: '   ' } }), 'REQUIRED'],
    ['301 characters', banner({ texts: { en: 'a'.repeat(301) } }), 'TOO_LONG'],
    ['a line break', banner({ texts: { en: 'One\ntwo' } }), 'PLAIN_TEXT_ONLY'],
    ['a control character', banner({ texts: { om: 'Akkam\u0007' } }), 'PLAIN_TEXT_ONLY'],
    ['a time without a zone', banner({ startsAt: '2026-12-02T12:00:00' }), undefined],
  ])('refuses %s', (_case, value, code) => {
    const found = problems(value);
    expect(found).not.toEqual([]);
    if (code) expect(found).toContain(code);
  });

  it('allows exactly 300 characters', () => {
    expect(problems(banner({ texts: { en: 'a'.repeat(300) } }))).toEqual([]);
  });
});
