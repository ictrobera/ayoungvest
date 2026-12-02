import { describe, expect, it } from 'vitest';

import { breakdownOf, daysIn, presetRange, readView, validCustom, writeView } from './range';

// PP1.13-S04a (D-577): the Metrics page's view in the URL.
const today = new Date(2026, 11, 2, 15, 0); // 2 Dec 2026, local time

describe('readView', () => {
  it('defaults to the last 30 days by day, sign-ups selected', () => {
    expect(readView(new URLSearchParams(), today)).toEqual({
      range: '30d',
      from: '2026-11-03',
      to: '2026-12-02',
      granularity: 'day',
      metric: 'signups',
      breakdown: 'none',
    });
  });

  it('reads a preset, weeks and the selected metric', () => {
    expect(readView(new URLSearchParams('range=12m&by=week&metric=wau'), today)).toMatchObject({
      range: '12m',
      from: '2025-12-03',
      to: '2026-12-02',
      granularity: 'week',
      metric: 'wau',
    });
  });

  it('reads valid custom dates; invalid ones or over 400 days fall back to 30 days', () => {
    const custom = (q: string) => readView(new URLSearchParams(`range=custom&${q}`), today);
    expect(custom('from=2026-01-01&to=2026-01-31')).toMatchObject({
      range: 'custom',
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(custom('from=2026-02-01&to=2026-01-31').range).toBe('30d');
    expect(custom('from=2025-01-01&to=2026-02-05').range).toBe('30d');
    expect(custom('from=yesterday&to=2026-01-31').range).toBe('30d');
  });
});

describe('helpers', () => {
  it('a preset covers exactly its days up to today', () => {
    const { from, to } = presetRange('7d', today);
    expect(daysIn(from, to)).toBe(7);
    expect(to).toBe('2026-12-02');
  });

  it('400 days is the longest custom range', () => {
    expect(validCustom('2025-11-27', '2025-12-31')).toBe(true);
    expect(daysIn('2025-01-01', '2026-02-04')).toBe(400);
    expect(validCustom('2025-01-01', '2026-02-04')).toBe(true);
    expect(validCustom('2025-01-01', '2026-02-05')).toBe(false);
  });

  it('writes custom dates only for a custom range, and the metric only when not the default', () => {
    expect(
      writeView({
        range: '7d',
        from: 'x',
        to: 'y',
        granularity: 'day',
        metric: 'signups',
        breakdown: 'none',
      }).toString(),
    ).toBe('range=7d&by=day');
    expect(
      writeView({
        range: 'custom',
        from: '2026-01-01',
        to: '2026-01-31',
        granularity: 'week',
        metric: 'activated_users',
        breakdown: 'action',
      }).toString(),
    ).toBe(
      'range=custom&by=week&from=2026-01-01&to=2026-01-31&metric=activated_users&breakdown=action',
    );
  });
});

describe('breakdowns (S04b)', () => {
  it('reads a known breakdown; an unknown one is none', () => {
    expect(readView(new URLSearchParams('breakdown=sector'), today).breakdown).toBe('sector');
    expect(readView(new URLSearchParams('breakdown=city'), today).breakdown).toBe('none');
  });

  it('applies only when the metric allows it', () => {
    expect(breakdownOf({ metric: 'signups', breakdown: 'country' })).toBe('country');
    expect(breakdownOf({ metric: 'activated_users', breakdown: 'action' })).toBe('action');
    expect(breakdownOf({ metric: 'signups', breakdown: 'action' })).toBe('none');
    expect(breakdownOf({ metric: 'wau', breakdown: 'sector' })).toBe('none');
    expect(breakdownOf({ metric: 'moderation_actions', breakdown: 'type' })).toBe('type');
  });
});
