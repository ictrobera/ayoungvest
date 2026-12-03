import { describe, expect, it } from 'vitest';

import { bannerValue } from './components/BannerEditor';
import { fromZonedInput, toZonedInput } from './zoned-time';

// PP1.13-S05a (D-582): banner times in the reporting zone, and the editor's own check (the shared
// schema plus an end already passed) before anything is sent.

const EAT = 'Africa/Addis_Ababa';

describe('zoned time', () => {
  it('EAT wall clock ↔ UTC', () => {
    expect(fromZonedInput('2026-12-10T09:00', EAT)).toBe('2026-12-10T06:00:00.000Z');
    expect(toZonedInput('2026-12-10T06:00:00.000Z', EAT)).toBe('2026-12-10T09:00');
    expect(toZonedInput('2026-12-31T22:30:00.000Z', EAT)).toBe('2027-01-01T01:30');
  });

  it('follows a zone with summer time', () => {
    expect(fromZonedInput('2026-07-01T12:00', 'Europe/Berlin')).toBe('2026-07-01T10:00:00.000Z');
    expect(fromZonedInput('2026-12-01T12:00', 'Europe/Berlin')).toBe('2026-12-01T11:00:00.000Z');
  });

  it('an unfinished field is no time', () => {
    expect(fromZonedInput('', EAT)).toBeNull();
    expect(fromZonedInput('2026-12-10', EAT)).toBeNull();
  });
});

describe('bannerValue', () => {
  const now = new Date('2026-12-03T06:00:00.000Z');
  const draft = (over: Partial<Parameters<typeof bannerValue>[0]> = {}) => ({
    texts: { en: ' Maintenance tonight. ', am: '', om: 'Akkam' },
    level: 'info' as const,
    linkUrl: '',
    startsAt: '2026-12-03T20:00',
    endsAt: '2026-12-04T06:00',
    audience: 'everyone' as const,
    ...over,
  });

  it('a valid banner: trimmed, empty translations left out, UTC times, no link as null', () => {
    expect(bannerValue(draft(), EAT, now)).toEqual({
      value: {
        texts: { en: 'Maintenance tonight.', om: 'Akkam' },
        level: 'info',
        linkUrl: null,
        startsAt: '2026-12-03T17:00:00.000Z',
        endsAt: '2026-12-04T03:00:00.000Z',
        audience: 'everyone',
      },
      problems: {},
    });
  });

  it.each([
    ['no English', { texts: { en: '  ', am: '', om: '' } }, 'texts.en', 'REQUIRED'],
    ['a line break', { texts: { en: 'One\ntwo', am: '', om: '' } }, 'texts.en', 'PLAIN_TEXT_ONLY'],
    ['an http link', { linkUrl: 'http://example.org' }, 'linkUrl', 'HTTPS_REQUIRED'],
    ['no start', { startsAt: '' }, 'startsAt', 'REQUIRED'],
    ['an end before the start', { endsAt: '2026-12-03T19:00' }, 'endsAt', 'ENDS_BEFORE_START'],
    [
      'an end already passed',
      { startsAt: '2026-12-02T08:00', endsAt: '2026-12-03T08:00' },
      'endsAt',
      'ENDS_IN_PAST',
    ],
  ])('%s → %s %s', (_case, over, path, code) => {
    expect(bannerValue(draft(over), EAT, now).problems[path]).toContain(code);
  });
});
