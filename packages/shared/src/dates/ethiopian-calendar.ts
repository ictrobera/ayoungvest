// Gregorian ↔ Ethiopian calendar (PM0.3-S04, L10N-01). Pure and dependency-free, via Julian Day
// Numbers, on calendar dates only (no time zones). The Ethiopian year has 12 months of 30 days and
// Pagume (month 13) with 5 days, or 6 in a leap year (year % 4 === 3).

export type CalendarDate = { year: number; month: number; day: number };

/** Julian Day Number of the day before Meskerem 1, year 1 (Amete Mihret epoch). */
const ETHIOPIAN_EPOCH = 1_723_856;

/** Translation keys of the month names, months 1–13 (`common:dates.ethiopianMonth.<n>`, D-204). */
export const ETHIOPIAN_MONTH_KEYS = Array.from(
  { length: 13 },
  (_, index) => `common:dates.ethiopianMonth.${index + 1}`,
);

export function isEthiopianLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function ethiopianMonthDays(year: number, month: number): number {
  if (month !== 13) return 30;
  return isEthiopianLeapYear(year) ? 6 : 5;
}

function assertEthiopianDate({ year, month, day }: CalendarDate): void {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    throw new RangeError('Ethiopian date parts must be integers');
  }
  if (month < 1 || month > 13)
    throw new RangeError(`Ethiopian month ${month} is out of range 1–13`);
  const days = ethiopianMonthDays(year, month);
  if (day < 1 || day > days) {
    throw new RangeError(`Ethiopian day ${day} is out of range 1–${days} for ${year}-${month}`);
  }
}

// Gregorian ↔ JDN (Fliegel and Van Flandern), valid for all proleptic Gregorian dates in use.
function gregorianToJdn({ year, month, day }: CalendarDate): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32_045
  );
}

function jdnToGregorian(jdn: number): CalendarDate {
  const a = jdn + 32_044;
  const b = Math.floor((4 * a + 3) / 146_097);
  const c = a - Math.floor((146_097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1_461);
  const e = c - Math.floor((1_461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    year: 100 * b + d - 4800 + Math.floor(m / 10),
    month: m + 3 - 12 * Math.floor(m / 10),
    day: e - Math.floor((153 * m + 2) / 5) + 1,
  };
}

function ethiopianToJdn({ year, month, day }: CalendarDate): number {
  return ETHIOPIAN_EPOCH + 365 + 365 * (year - 1) + Math.floor(year / 4) + 30 * month + day - 31;
}

function jdnToEthiopian(jdn: number): CalendarDate {
  const r = (((jdn - ETHIOPIAN_EPOCH) % 1_461) + 1_461) % 1_461;
  const n = (r % 365) + 365 * Math.floor(r / 1_460);
  return {
    year:
      4 * Math.floor((jdn - ETHIOPIAN_EPOCH) / 1_461) + Math.floor(r / 365) - Math.floor(r / 1_460),
    month: Math.floor(n / 30) + 1,
    day: (n % 30) + 1,
  };
}

/** Gregorian calendar date (month 1–12) → Ethiopian date (month 1–13). */
export function gregorianToEthiopian(date: CalendarDate): CalendarDate {
  return jdnToEthiopian(gregorianToJdn(date));
}

/** Ethiopian date (month 1–13) → Gregorian calendar date; throws RangeError for invalid dates. */
export function ethiopianToGregorian(date: CalendarDate): CalendarDate {
  assertEthiopianDate(date);
  return jdnToGregorian(ethiopianToJdn(date));
}

/** The Ethiopian date of a `Date`'s local calendar day (the converter itself has no time zones). */
export function toEthiopian(date: Date): CalendarDate {
  return gregorianToEthiopian({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

/** Local midnight of the Gregorian day matching an Ethiopian date. */
export function fromEthiopian(year: number, month: number, day: number): Date {
  const g = ethiopianToGregorian({ year, month, day });
  return new Date(g.year, g.month - 1, g.day);
}
