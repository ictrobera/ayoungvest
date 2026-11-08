import {
  ETHIOPIAN_MONTH_KEYS,
  ethiopianToGregorian,
  gregorianToEthiopian,
  toEthiopian,
} from '@ayoungvest/shared/dates';

// Locale formatting (PM0.3-S04, L10N-01, D-204): dates in the Gregorian or Ethiopian calendar,
// numbers, and relative times, for the current language. Ethiopian dates read "Meskerem 1, 2019
// E.C." with the approved month spellings from `common:dates.*`. Never throws in render.

export type CalendarSystem = 'gregorian' | 'ethiopian';
export type Translate = (key: string, values?: Record<string, unknown>) => string;

type DateOptions = {
  locale: string;
  calendar?: CalendarSystem;
  /** Gregorian only; Ethiopian dates use the one approved pattern. */
  style?: 'short' | 'medium' | 'long';
  t: Translate;
};

const isValidDate = (date: unknown): date is Date =>
  date instanceof Date && !Number.isNaN(date.getTime());

export function formatDate(
  date: Date,
  { locale, calendar = 'gregorian', style = 'medium', t }: DateOptions,
): string {
  if (!isValidDate(date)) {
    if (import.meta.env.DEV) console.warn('formatDate: invalid date', date);
    return '';
  }
  if (calendar === 'ethiopian') {
    const { year, month, day } = toEthiopian(date);
    return t('common:dates.ethiopianDate', {
      month: t(ETHIOPIAN_MONTH_KEYS[month - 1]!),
      day,
      year,
      era: t('common:dates.era'),
    });
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: style }).format(date);
}

/**
 * A month as "Mar 2024" (or "Megabit 2016 E.C.") from a `YYYY-MM` value (PP1.3-S11, A-10). A Gregorian
 * month spans two Ethiopian months; the one holding the 15th is shown.
 */
export function formatMonth(
  value: string,
  { locale, calendar = 'gregorian', t }: Omit<DateOptions, 'style'>,
): string {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? NaN, (month ?? NaN) - 1, 15));
  if (!isValidDate(date)) return '';
  if (calendar === 'ethiopian') {
    const et = toEthiopian(date);
    return t('common:dates.ethiopianMonthYear', {
      month: t(ETHIOPIAN_MONTH_KEYS[et.month - 1]!),
      year: et.year,
      era: t('common:dates.era'),
    });
  }
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** A stored `YYYY-MM` as the month and year to show in a picker for the calendar (A-10). */
export function monthParts(
  value: string | null,
  calendar: CalendarSystem,
): { year: number; month: number } | null {
  const [year, month] = (value ?? '').split('-').map(Number);
  if (!year || !month) return null;
  if (calendar === 'gregorian') return { year, month };
  const et = gregorianToEthiopian({ year, month, day: 15 });
  return { year: et.year, month: et.month };
}

/**
 * A picked month and year as the stored `YYYY-MM`. An Ethiopian month is stored as the Gregorian
 * month holding its 15th, so it shows back as picked; Pagume is not offered (D-271).
 */
export function storedMonth(year: number, month: number, calendar: CalendarSystem): string {
  const g =
    calendar === 'gregorian' ? { year, month } : ethiopianToGregorian({ year, month, day: 15 });
  return `${String(g.year).padStart(4, '0')}-${String(g.month).padStart(2, '0')}`;
}

/** A time of day in the locale's style, e.g. "2:05 PM" (PP1.2-S03: audit entries need the time). */
export function formatTime(date: Date, { locale }: { locale: string }): string {
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(date);
}

export function formatNumber(
  value: number,
  { locale, ...options }: Intl.NumberFormatOptions & { locale: string },
): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * "just now" under a minute, then minutes, hours and days ago (or ahead); from 7 days on, the date
 * itself (in the user's calendar).
 */
export function formatRelative(
  date: Date,
  { now = new Date(), ...options }: DateOptions & { now?: Date },
): string {
  if (!isValidDate(date)) return formatDate(date, options);
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < MINUTE) return options.t('common:dates.justNow');
  if (abs >= 7 * DAY) return formatDate(date, options);
  const relative = new Intl.RelativeTimeFormat(options.locale, { numeric: 'auto' });
  if (abs < HOUR) return relative.format(Math.trunc(seconds / MINUTE), 'minute');
  if (abs < DAY) return relative.format(Math.trunc(seconds / HOUR), 'hour');
  return relative.format(Math.trunc(seconds / DAY), 'day');
}
