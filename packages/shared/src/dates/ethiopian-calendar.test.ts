import { afterEach, describe, expect, it } from 'vitest';

import {
  ethiopianMonthDays,
  ethiopianToGregorian,
  fromEthiopian,
  gregorianToEthiopian,
  isEthiopianLeapYear,
  toEthiopian,
} from './ethiopian-calendar.js';

// The Ethiopian calendar converter (PM0.3-S04, D-204), checked against known pairs and, as an
// independent oracle, Node's built-in ICU `ethiopic` calendar for every day from 1990 to 2100.

const g = (year: number, month: number, day: number) => ({ year, month, day });
const e = g;

describe('known pairs', () => {
  it.each([
    [g(2026, 9, 11), e(2019, 1, 1)], // T7: Meskerem 1, 2019
    [g(2027, 9, 12), e(2020, 1, 1)], // New Year on 12 Sept (the Gregorian year before a leap year)
    [g(2027, 9, 11), e(2019, 13, 6)], // Pagume 6, 2019 (leap year)
    [g(2023, 9, 11), e(2015, 13, 6)], // Pagume 6, 2015 (leap year)
    [g(2023, 9, 12), e(2016, 1, 1)], // New Year after a leap year: 12 Sept
    [g(2025, 9, 10), e(2017, 13, 5)], // Pagume 5, 2017 (not a leap year): last day of the year
    [g(2025, 9, 11), e(2018, 1, 1)], // New Year on 11 Sept
    [g(2024, 1, 8), e(2016, 4, 29)], // Tahsas 29, 2016
    [g(2000, 1, 1), e(1992, 4, 22)],
    [g(2026, 12, 31), e(2019, 4, 22)], // year offset −7 until 31 Dec …
    [g(2027, 1, 1), e(2019, 4, 23)], // … and −8 from 1 Jan
  ])('%j ↔ %j', (gregorian, ethiopian) => {
    expect(gregorianToEthiopian(gregorian)).toEqual(ethiopian);
    expect(ethiopianToGregorian(ethiopian)).toEqual(gregorian);
  });
});

describe('leap years and Pagume', () => {
  it('a leap year is year % 4 === 3', () => {
    expect([2011, 2015, 2019, 2023].map(isEthiopianLeapYear)).toEqual([true, true, true, true]);
    expect([2016, 2017, 2018, 2020].map(isEthiopianLeapYear)).toEqual([false, false, false, false]);
  });

  it('Pagume has 6 days in a leap year, 5 otherwise; other months have 30', () => {
    expect(ethiopianMonthDays(2019, 13)).toBe(6);
    expect(ethiopianMonthDays(2018, 13)).toBe(5);
    expect(ethiopianMonthDays(2018, 1)).toBe(30);
  });

  it('Pagume 6 exists only in a leap year', () => {
    expect(ethiopianToGregorian(e(2015, 13, 6))).toEqual(g(2023, 9, 11));
    expect(() => ethiopianToGregorian(e(2018, 13, 6))).toThrow(RangeError);
  });

  it('rejects invalid dates', () => {
    for (const bad of [
      e(2018, 0, 1),
      e(2018, 14, 1),
      e(2018, 1, 31),
      e(2018, 1, 0),
      e(2018.5, 1, 1),
    ]) {
      expect(() => ethiopianToGregorian(bad)).toThrow(RangeError);
    }
  });
});

describe('every day 1990–2100', () => {
  const ethiopic = new Intl.DateTimeFormat('en-u-ca-ethiopic', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const oracle = (time: number) => {
    const parts = ethiopic.formatToParts(new Date(time));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    return e(get('year'), get('month'), get('day'));
  };

  it('agrees with ICU ethiopic and round-trips', () => {
    const mismatches: string[] = [];
    const DAY = 86_400_000;
    for (let time = Date.UTC(1990, 0, 1); time <= Date.UTC(2100, 11, 31); time += DAY) {
      const day = new Date(time);
      const gregorian = g(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate());
      const ethiopian = gregorianToEthiopian(gregorian);
      const expected = oracle(time);
      if (JSON.stringify(ethiopian) !== JSON.stringify(expected)) {
        mismatches.push(
          `${JSON.stringify(gregorian)}: ${JSON.stringify(ethiopian)} vs ICU ${JSON.stringify(expected)}`,
        );
      }
      if (JSON.stringify(ethiopianToGregorian(ethiopian)) !== JSON.stringify(gregorian)) {
        mismatches.push(`round-trip ${JSON.stringify(gregorian)}`);
      }
      if (mismatches.length > 5) break;
    }
    expect(mismatches).toEqual([]);
  });
});

describe('Date wrappers use the local calendar day', () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it.each(['Africa/Addis_Ababa', 'UTC'])('in %s', (tz) => {
    process.env.TZ = tz;
    expect(toEthiopian(new Date(2026, 8, 11, 0, 30))).toEqual(e(2019, 1, 1));
    expect(toEthiopian(new Date(2026, 8, 11, 23, 30))).toEqual(e(2019, 1, 1));
    const midnight = fromEthiopian(2019, 1, 1);
    expect([midnight.getFullYear(), midnight.getMonth() + 1, midnight.getDate()]).toEqual([
      2026, 9, 11,
    ]);
  });
});
