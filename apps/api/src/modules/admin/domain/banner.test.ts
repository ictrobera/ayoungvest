import type { AnnouncementBanner } from '@ayoungvest/shared';
import { describe, expect, it } from 'vitest';

import { bannerFor, prepareBanner } from './banner.js';
import { runtimeLimits } from './runtime-limits.js';

// PP1.13-S03b (D-559, D-576): the banner rules and the runtime limits list.
const banner: AnnouncementBanner = {
  id: 'b1',
  texts: { en: 'Maintenance tonight.', am: 'ጥገና ዛሬ ማታ' },
  level: 'info',
  linkUrl: null,
  startsAt: '2026-12-02T09:00:00.000Z',
  endsAt: '2026-12-02T21:00:00.000Z',
  audience: 'everyone',
};
const now = (iso: string) => new Date(iso);
const viewer = (over: Partial<Parameters<typeof bannerFor>[1]> = {}) => ({
  signedIn: false,
  lang: 'en' as const,
  now: now('2026-12-02T10:00:00.000Z'),
  ...over,
});

describe('bannerFor', () => {
  it('shown from the start time up to, not at, the end time', () => {
    expect(bannerFor(banner, viewer({ now: now('2026-12-02T08:59:59.999Z') }))).toBeNull();
    expect(bannerFor(banner, viewer({ now: now(banner.startsAt) }))).not.toBeNull();
    expect(bannerFor(banner, viewer({ now: now('2026-12-02T20:59:59.999Z') }))).not.toBeNull();
    expect(bannerFor(banner, viewer({ now: now(banner.endsAt) }))).toBeNull();
    expect(bannerFor(null, viewer())).toBeNull();
  });

  it('a signed-in-only banner is shown to members only', () => {
    const forMembers = { ...banner, audience: 'signed_in' as const };
    expect(bannerFor(forMembers, viewer())).toBeNull();
    expect(bannerFor(forMembers, viewer({ signedIn: true }))).not.toBeNull();
  });

  it('the requested language, or English, named in `lang`', () => {
    expect(bannerFor(banner, viewer({ lang: 'am' }))).toMatchObject({
      text: 'ጥገና ዛሬ ማታ',
      lang: 'am',
    });
    expect(bannerFor(banner, viewer({ lang: 'om' }))).toMatchObject({
      text: 'Maintenance tonight.',
      lang: 'en',
    });
  });

  it('info banners can be dismissed, warning banners can’t', () => {
    expect(bannerFor(banner, viewer())!.dismissible).toBe(true);
    expect(bannerFor({ ...banner, level: 'warning' }, viewer())!.dismissible).toBe(false);
  });
});

describe('prepareBanner', () => {
  const ctx = { now: now('2026-12-02T10:00:00.000Z'), newId: () => 'new' };

  it('a new banner gets a new ID; an ID sent with it is ignored', () => {
    expect(prepareBanner(null, banner, ctx)).toEqual({ ok: true, value: { ...banner, id: 'new' } });
  });

  it('keeps the ID when only the times or audience change', () => {
    const moved = { ...banner, id: 'x', endsAt: '2026-12-03T21:00:00.000Z', audience: 'signed_in' };
    expect(prepareBanner(banner, moved as AnnouncementBanner, ctx)).toMatchObject({
      value: { id: 'b1' },
    });
  });

  it.each([
    ['text', { texts: { en: 'Other' } }],
    ['level', { level: 'warning' }],
    ['link', { linkUrl: 'https://example.org' }],
  ])('a changed %s gets a new ID', (_case, change) => {
    const changed = { ...banner, ...change } as AnnouncementBanner;
    expect(prepareBanner(banner, changed, ctx)).toMatchObject({ value: { id: 'new' } });
  });

  it('an end time already passed → ENDS_IN_PAST; none passes', () => {
    const ended = { ...banner, endsAt: '2026-12-02T10:00:00.000Z' };
    expect(prepareBanner(null, ended, ctx)).toEqual({ ok: false, problems: ['ENDS_IN_PAST'] });
    expect(prepareBanner(banner, null, ctx)).toEqual({ ok: true, value: null });
  });
});

describe('runtimeLimits', () => {
  const config = new Proxy({} as Record<string, unknown>, {
    get: (_t, key) => (key === 'AUTO_HIDE_THRESHOLDS' ? { post: 5 } : 7),
  });
  const policies = {
    signIn: [
      { windowSec: 900, max: 10, keyBy: 'email' as const },
      { windowSec: 900, max: 50, keyBy: 'ip' as const },
    ],
    report: [{ windowSec: 60, max: 5, keyBy: 'user' as const }],
  };
  const list = runtimeLimits(config, policies);

  it('one entry per rate-limit rule, with its source phase', () => {
    expect(list.filter((l) => l.code === 'rateLimit.signIn')).toEqual([
      expect.objectContaining({ value: 10, per: 'email', windowSeconds: 900, source: 'M0.2' }),
      expect.objectContaining({ value: 50, per: 'ip', windowSeconds: 900, source: 'M0.2' }),
    ]);
    expect(list.find((l) => l.code === 'rateLimit.report')!.source).toBe('P1.11');
  });

  it('config values by env name, auto-hide thresholds per type; codes unique apart from rules', () => {
    expect(list.find((l) => l.code === 'TEAM_CAP')).toEqual({
      code: 'TEAM_CAP',
      group: 'caps',
      unit: 'count',
      source: 'P1.7',
      value: 7,
    });
    expect(list.find((l) => l.code === 'AUTO_HIDE_THRESHOLDS.post')!.value).toBe(5);
    const codes = list.filter((l) => l.group !== 'rateLimits').map((l) => l.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
