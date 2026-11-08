import i18next from 'i18next';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import common from '../../../../../packages/shared/locales/en/common.json';

import {
  formatDate,
  formatNumber,
  formatRelative,
  formatTime,
  monthParts,
  storedMonth,
} from './format';

// Locale formatting (PM0.3-S04, D-204).

const i18n = i18next.createInstance();
const t = (key: string, values?: Record<string, unknown>) => i18n.t(key, values ?? {});
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    resources: { en: { common } },
    interpolation: { escapeValue: false },
  });
});

const day = (year: number, month: number, date: number, hour = 12) =>
  new Date(year, month - 1, date, hour);

describe('formatDate', () => {
  it('Gregorian, short/medium/long', () => {
    const date = day(2026, 9, 11);
    expect(formatDate(date, { locale: 'en', style: 'short', t })).toBe('9/11/26');
    expect(formatDate(date, { locale: 'en', t })).toBe('Sep 11, 2026');
    expect(formatDate(date, { locale: 'en', style: 'long', t })).toBe('September 11, 2026');
  });

  it('Ethiopian: "Meskerem 1, 2019 E.C." with the approved spellings', () => {
    expect(formatDate(day(2026, 9, 11), { locale: 'en', calendar: 'ethiopian', t })).toBe(
      'Meskerem 1, 2019 E.C.',
    );
    expect(formatDate(day(2024, 1, 8), { locale: 'en', calendar: 'ethiopian', t })).toBe(
      'Tahsas 29, 2016 E.C.',
    );
  });

  it('Ethiopian New Year falls on 11 or 12 September', () => {
    const ethiopian = (date: Date) => formatDate(date, { locale: 'en', calendar: 'ethiopian', t });
    expect(ethiopian(day(2025, 9, 11))).toBe('Meskerem 1, 2018 E.C.');
    expect(ethiopian(day(2027, 9, 11))).toBe('Pagume 6, 2019 E.C.');
    expect(ethiopian(day(2027, 9, 12))).toBe('Meskerem 1, 2020 E.C.');
  });

  it('Pagume: 6 days in a leap year, 5 otherwise', () => {
    const ethiopian = (date: Date) => formatDate(date, { locale: 'en', calendar: 'ethiopian', t });
    expect(ethiopian(day(2023, 9, 11))).toBe('Pagume 6, 2015 E.C.'); // 2015 E.C. is a leap year
    expect(ethiopian(day(2025, 9, 10))).toBe('Pagume 5, 2017 E.C.'); // 2017 E.C. is not
  });

  it('every month name matches the approved spelling (D-204)', () => {
    expect(Object.values(common.dates.ethiopianMonth)).toEqual([
      'Meskerem',
      'Tikimt',
      'Hidar',
      'Tahsas',
      'Tir',
      'Yekatit',
      'Megabit',
      'Miyazya',
      'Ginbot',
      'Sene',
      'Hamle',
      'Nehase',
      'Pagume',
    ]);
  });

  it('an invalid date gives an empty string and never throws', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(formatDate(new Date('nope'), { locale: 'en', t })).toBe('');
    expect(formatDate(new Date('nope'), { locale: 'en', calendar: 'ethiopian', t })).toBe('');
  });
});

describe('formatNumber', () => {
  it('uses the locale', () => {
    expect(formatNumber(1_234_567.5, { locale: 'en' })).toBe('1,234,567.5');
    expect(formatNumber(0.25, { locale: 'en', style: 'percent' })).toBe('25%');
  });
});

describe('formatRelative', () => {
  const now = new Date(2026, 9, 26, 12, 0, 0);
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);
  const rel = (seconds: number) => formatRelative(ago(seconds), { locale: 'en', now, t });

  it('thresholds', () => {
    expect(rel(59)).toBe('just now');
    expect(rel(60)).toBe('1 minute ago');
    expect(rel(3 * 3600)).toBe('3 hours ago');
    expect(rel(23 * 3600)).toBe('23 hours ago');
    expect(rel(24 * 3600)).toBe('yesterday');
    expect(rel(6 * 86_400)).toBe('6 days ago');
  });

  it('from 7 days on, shows the date in the user calendar', () => {
    expect(rel(7 * 86_400)).toBe('Oct 19, 2026');
    expect(formatRelative(ago(7 * 86_400), { locale: 'en', now, t, calendar: 'ethiopian' })).toBe(
      'Tikimt 9, 2019 E.C.',
    );
  });
});

describe('formatTime (PP1.2-S03)', () => {
  it('gives hours and minutes in the locale style', () => {
    const at = new Date(2026, 10, 5, 14, 5);
    expect(formatTime(at, { locale: 'en' })).toMatch(/^2:05\sPM$/);
  });
});

describe('month pickers (PP1.3-S14, D-271)', () => {
  it('every Ethiopian month except Pagume shows back as picked, 1900–2100', () => {
    for (let year = 1893; year <= 2092; year++) {
      for (let month = 1; month <= 12; month++) {
        const stored = storedMonth(year, month, 'ethiopian');
        expect(monthParts(stored, 'ethiopian')).toEqual({ year, month });
      }
    }
  });

  it('stores Megabit 2016 as March 2024 and Gregorian months as they are', () => {
    expect(storedMonth(2016, 7, 'ethiopian')).toBe('2024-03');
    expect(storedMonth(2024, 3, 'gregorian')).toBe('2024-03');
    expect(monthParts('2024-03', 'gregorian')).toEqual({ year: 2024, month: 3 });
    expect(monthParts(null, 'ethiopian')).toBeNull();
  });
});
