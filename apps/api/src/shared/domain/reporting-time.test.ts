import { describe, expect, it } from 'vitest';

import {
  addDays,
  bucketOf,
  dayRange,
  dayStartUtc,
  daysBetween,
  effectiveGranularity,
  reportingDay,
  weekStart,
} from './reporting-time.js';

// PP1.13-S01a/S01b (ADM-02; A-5, A-8; D-559): reporting days in a zone, Monday weeks, ranges.
describe('reportingDay', () => {
  it('turns a UTC instant into the calendar day of the zone', () => {
    expect(reportingDay(new Date('2026-12-01T20:59:59Z'), 'Africa/Addis_Ababa')).toBe('2026-12-01');
    expect(reportingDay(new Date('2026-12-01T21:00:00Z'), 'Africa/Addis_Ababa')).toBe('2026-12-02');
    expect(reportingDay(new Date('2026-12-01T21:00:00Z'), 'UTC')).toBe('2026-12-01');
  });

  it('a member active at 23:30 and 00:30 EAT has two reporting days', () => {
    const tz = 'Africa/Addis_Ababa';
    expect(reportingDay(new Date('2026-12-01T20:30:00Z'), tz)).not.toBe(
      reportingDay(new Date('2026-12-01T21:30:00Z'), tz),
    );
  });

  it('follows daylight saving in a zone that has it', () => {
    // Berlin: UTC+1 in winter, UTC+2 in summer.
    expect(reportingDay(new Date('2026-01-15T23:30:00Z'), 'Europe/Berlin')).toBe('2026-01-16');
    expect(reportingDay(new Date('2026-07-15T21:30:00Z'), 'Europe/Berlin')).toBe('2026-07-15');
    expect(reportingDay(new Date('2026-07-15T22:30:00Z'), 'Europe/Berlin')).toBe('2026-07-16');
  });
});

describe('calendar days', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
    expect(dayRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('weeks start on Monday', () => {
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // a Monday
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // the Sunday after
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
    expect(bucketOf('2026-12-03', 'week')).toBe('2026-11-30');
    expect(bucketOf('2026-12-03', 'day')).toBe('2026-12-03');
  });

  it('day granularity covers up to 120 days, then switches to weeks (A-8)', () => {
    expect(effectiveGranularity('2026-01-01', addDays('2026-01-01', 119), 'day')).toBe('day');
    expect(effectiveGranularity('2026-01-01', addDays('2026-01-01', 120), 'day')).toBe('week');
    expect(effectiveGranularity('2026-01-01', '2026-01-02', 'week')).toBe('week');
  });
});

describe('dayStartUtc (PP1.13-S02a)', () => {
  it('is local midnight of the reporting day, in UTC', () => {
    expect(dayStartUtc('2026-12-02', 'Africa/Addis_Ababa').toISOString()).toBe(
      '2026-12-01T21:00:00.000Z',
    );
    expect(dayStartUtc('2026-12-02', 'UTC').toISOString()).toBe('2026-12-02T00:00:00.000Z');
    expect(dayStartUtc('2026-07-15', 'Europe/Berlin').toISOString()).toBe(
      '2026-07-14T22:00:00.000Z',
    );
    expect(dayStartUtc('2026-01-15', 'Europe/Berlin').toISOString()).toBe(
      '2026-01-14T23:00:00.000Z',
    );
  });

  it('round-trips with reportingDay', () => {
    const tz = 'America/New_York';
    for (const day of ['2026-03-08', '2026-03-09', '2026-11-01', '2026-11-02']) {
      expect(reportingDay(dayStartUtc(day, tz), tz)).toBe(day);
      expect(reportingDay(new Date(dayStartUtc(day, tz).getTime() - 1), tz)).toBe(addDays(day, -1));
    }
  });
});
