// Reporting days (PP1.13-S01a; ADM-02; A-5, D-559): timestamps are stored in UTC and turned into
// calendar days in REPORTING_TZ (default Africa/Addis_Ababa) in application code, so the zone can
// change without changing the data.

const formats = new Map<string, Intl.DateTimeFormat>();

/** The "YYYY-MM-DD" calendar day of `at` in time zone `tz`. */
export function reportingDay(at: Date, tz: string): string {
  let format = formats.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formats.set(tz, format);
  }
  return format.format(at);
}

// Calendar arithmetic on "YYYY-MM-DD" days (PP1.13-S01b). A reporting day is already a calendar date,
// so adding days or finding the week needs no time zone: it is done on the date alone, in UTC.

const DAY_MS = 24 * 60 * 60 * 1000;
const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** `day` moved by `n` calendar days (negative goes back). */
export function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * DAY_MS);
}

/** Whole days from `from` to `to` (0 when equal, negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** The Monday that starts the week of `day` (weeks start on Monday, D-559). */
export function weekStart(day: string): string {
  const weekday = new Date(toUtc(day)).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** Every day from `from` to `to`, both included. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export type Granularity = 'day' | 'week';

/** Day granularity covers ranges up to 120 days; longer ranges switch to weeks (A-8). */
export const MAX_DAY_RANGE = 120;

export function effectiveGranularity(from: string, to: string, asked: Granularity): Granularity {
  return asked === 'day' && daysBetween(from, to) + 1 > MAX_DAY_RANGE ? 'week' : asked;
}

/** The bucket a day falls in: the day itself, or its week's Monday. */
export function bucketOf(day: string, granularity: Granularity): string {
  return granularity === 'day' ? day : weekStart(day);
}

const offsetFormats = new Map<string, Intl.DateTimeFormat>();

/** How far `tz`'s wall clock is ahead of UTC at instant `ms`, in milliseconds. */
function offsetAt(ms: number, tz: string): number {
  let format = offsetFormats.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    offsetFormats.set(tz, format);
  }
  const p = Object.fromEntries(format.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const wall = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return wall - Math.floor(ms / 1000) * 1000;
}

/** The UTC instant when reporting day `day` starts in `tz` (PP1.13-S02a: query ranges). */
export function dayStartUtc(day: string, tz: string): Date {
  const midnight = toUtc(day);
  const first = midnight - offsetAt(midnight, tz);
  return new Date(midnight - offsetAt(first, tz));
}

/** "UTC+3", "UTC-4", "UTC+5:30" or "UTC": the zone's offset at `at` (PP1.13-S02b). */
export function utcOffsetLabel(at: Date, tz: string): string {
  const minutes = Math.round(offsetAt(at.getTime(), tz) / 60_000);
  if (minutes === 0) return 'UTC';
  const sign = minutes > 0 ? '+' : '-';
  const h = Math.floor(Math.abs(minutes) / 60);
  const m = Math.abs(minutes) % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}
