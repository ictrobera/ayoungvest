// Deadlines and time zones (PP1.10-S01b, OPP-03, plan T3, D-422). A deadline is stored as a UTC
// instant plus the source's IANA zone; a date without a time is 23:59:59 that day in that zone.
// Server jobs use only the instant. Days remaining are calendar days in the viewer's zone.
// `Intl` only: no time-zone library.

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

const partsFormat = new Map<string, Intl.DateTimeFormat>();
function formatFor(zone: string): Intl.DateTimeFormat {
  let format = partsFormat.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsFormat.set(zone, format);
  }
  return format;
}

/** The wall-clock time in `zone` at `instant`, as if it were UTC (milliseconds). */
function wallTimeMs(instant: number, zone: string): number {
  const parts: Record<string, number> = {};
  for (const part of formatFor(zone).formatToParts(new Date(instant))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return Date.UTC(
    parts.year!,
    parts.month! - 1,
    parts.day!,
    parts.hour!,
    parts.minute!,
    parts.second!,
  );
}

const offsetMs = (instant: number, zone: string) =>
  wallTimeMs(instant, zone) - Math.floor(instant / 1_000) * 1_000;

/**
 * `2026-12-15` (end of that day) or `2026-12-15T17:00` in `zone`, as a UTC instant. A wall time the
 * clock skips (spring forward) lands just after the gap, at the same distance from midnight.
 */
export function toUtcInstant(local: string, zone: string): { at: Date; dateOnly: boolean } {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(local);
  if (!match) throw new Error('toUtcInstant: invalid local date');
  const [, y, mo, d, h, mi] = match;
  const dateOnly = h === undefined;
  const wall = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    dateOnly ? 23 : Number(h),
    dateOnly ? 59 : Number(mi),
    dateOnly ? 59 : 0,
  );
  // Two passes: the offset at the first guess may differ from the offset at the answer (DST).
  const first = wall - offsetMs(wall, zone);
  const second = wall - offsetMs(first, zone);
  return { at: new Date(second), dateOnly };
}

/** The calendar date (`YYYY-MM-DD`) at `instant` in `zone`. */
export function localDate(instant: Date, zone: string): string {
  return new Date(wallTimeMs(instant.getTime(), zone)).toISOString().slice(0, 10);
}

export type OpenState = {
  status: 'draft' | 'open' | 'closed' | 'archived';
  isRolling: boolean;
  deadlineAt: Date | null;
};

/** OPP-03(a): past its deadline a listing counts as closed even before the close job runs. */
export function isOpen(listing: OpenState, now: Date): boolean {
  if (listing.status !== 'open') return false;
  if (listing.isRolling) return true;
  return listing.deadlineAt !== null && listing.deadlineAt.getTime() > now.getTime();
}

export type DeadlineLabel =
  | { kind: 'rolling' }
  | { kind: 'closed' }
  | { kind: 'deadline_unconfirmed' }
  | { kind: 'closes_in_hours'; hours: number; today: boolean }
  | { kind: 'days_left'; days: number };

/**
 * What the viewer sees: "Rolling", "Closed", "Deadline unconfirmed", "Closes in X hours" (under
 * 24 hours; `today` while it is still the same calendar day, for "Closes today") or "N days
 * left" (calendar days in the viewer's zone). An unconfirmed deadline never drives "closing
 * soon"; once it has passed, the listing shows as closed like any other.
 */
export function deadlineLabel(
  listing: { deadlineAt: Date | null; isRolling: boolean; unconfirmed: boolean },
  viewerZone: string,
  now: Date,
): DeadlineLabel {
  if (listing.isRolling || listing.deadlineAt === null) return { kind: 'rolling' };
  const left = listing.deadlineAt.getTime() - now.getTime();
  if (left <= 0) return { kind: 'closed' };
  if (listing.unconfirmed) return { kind: 'deadline_unconfirmed' };
  const today = localDate(listing.deadlineAt, viewerZone) === localDate(now, viewerZone);
  if (left <= DAY_MS) return { kind: 'closes_in_hours', hours: Math.ceil(left / HOUR_MS), today };
  const days =
    (Date.parse(localDate(listing.deadlineAt, viewerZone)) -
      Date.parse(localDate(now, viewerZone))) /
    DAY_MS;
  return { kind: 'days_left', days: Math.max(1, Math.round(days)) };
}

/** The stored deadline back in the form it was entered: `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. */
export function toLocalDeadline(at: Date, zone: string, dateOnly: boolean): string {
  const wall = new Date(wallTimeMs(at.getTime(), zone)).toISOString();
  return dateOnly ? wall.slice(0, 10) : wall.slice(0, 16);
}
