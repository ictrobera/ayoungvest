import { describe, expect, it } from 'vitest';

import { deadlineLabel, isOpen, localDate, toLocalDeadline, toUtcInstant } from './deadline.js';

// Deadlines and time zones (PP1.10-S01b, OPP-03, plan T3, D-422): stored as a UTC instant plus the
// source's zone; date-only means 23:59:59 there; days remaining are calendar days for the viewer.

const at = (iso: string) => new Date(iso);

describe('toUtcInstant', () => {
  it('a date only is the end of that day in the source zone', () => {
    // Addis Ababa is UTC+3 all year.
    expect(toUtcInstant('2026-11-30', 'Africa/Addis_Ababa')).toEqual({
      at: at('2026-11-30T20:59:59.000Z'),
      dateOnly: true,
    });
  });

  it('a date and time is that wall time in the source zone', () => {
    expect(toUtcInstant('2026-12-15T17:00', 'Africa/Nairobi').at).toEqual(
      at('2026-12-15T14:00:00Z'),
    );
    expect(toUtcInstant('2026-12-15T17:00', 'UTC').at).toEqual(at('2026-12-15T17:00:00Z'));
  });

  it('follows daylight saving time in the source zone', () => {
    // London: GMT in January, BST (UTC+1) in July.
    expect(toUtcInstant('2027-01-15T12:00', 'Europe/London').at).toEqual(
      at('2027-01-15T12:00:00Z'),
    );
    expect(toUtcInstant('2027-07-15T12:00', 'Europe/London').at).toEqual(
      at('2027-07-15T11:00:00Z'),
    );
    expect(toUtcInstant('2027-07-15', 'America/New_York').at).toEqual(at('2027-07-16T03:59:59Z'));
  });

  it('a wall time skipped by the clock change lands just after it', () => {
    // 2027-03-28 01:30 doesn't exist in London (01:00 → 02:00).
    expect(toUtcInstant('2027-03-28T01:30', 'Europe/London').at).toEqual(
      at('2027-03-28T01:30:00Z'),
    );
  });
});

describe('toLocalDeadline', () => {
  it('gives back what was entered', () => {
    for (const [local, zone] of [
      ['2026-11-30', 'Africa/Addis_Ababa'],
      ['2027-07-15T12:00', 'Europe/London'],
      ['2027-01-15T09:30', 'America/New_York'],
    ] as const) {
      const { at, dateOnly } = toUtcInstant(local, zone);
      expect(toLocalDeadline(at, zone, dateOnly)).toBe(local);
    }
  });
});

describe('localDate', () => {
  it('is the calendar date in the given zone', () => {
    const instant = at('2026-11-30T22:30:00Z');
    expect(localDate(instant, 'UTC')).toBe('2026-11-30');
    expect(localDate(instant, 'Africa/Addis_Ababa')).toBe('2026-12-01');
    expect(localDate(instant, 'America/New_York')).toBe('2026-11-30');
  });
});

describe('isOpen (OPP-03a: closed by the clock before the job runs)', () => {
  const now = at('2026-12-01T12:00:00Z');
  it('open listings are open until their deadline; rolling ones while open', () => {
    expect(
      isOpen({ status: 'open', isRolling: false, deadlineAt: at('2026-12-01T12:00:01Z') }, now),
    ).toBe(true);
    expect(isOpen({ status: 'open', isRolling: false, deadlineAt: now }, now)).toBe(false);
    expect(isOpen({ status: 'open', isRolling: true, deadlineAt: null }, now)).toBe(true);
    for (const status of ['draft', 'closed', 'archived'] as const) {
      expect(isOpen({ status, isRolling: true, deadlineAt: null }, now)).toBe(false);
    }
  });
});

describe('deadlineLabel', () => {
  const now = at('2026-12-01T09:00:00Z'); // 12:00 in Addis Ababa
  const label = (deadlineAt: Date | null, viewerTz = 'Africa/Addis_Ababa', extra = {}) =>
    deadlineLabel(
      { deadlineAt, isRolling: deadlineAt === null, unconfirmed: false, ...extra },
      viewerTz,
      now,
    );

  it('rolling, closed, and hours under 24', () => {
    expect(label(null)).toEqual({ kind: 'rolling' });
    expect(label(at('2026-12-01T09:00:00Z'))).toEqual({ kind: 'closed' });
    expect(label(at('2026-12-01T09:00:01Z'))).toEqual({
      kind: 'closes_in_hours',
      hours: 1,
      today: true,
    });
    expect(label(at('2026-12-01T14:30:00Z'))).toEqual({
      kind: 'closes_in_hours',
      hours: 6,
      today: true,
    });
    expect(label(at('2026-12-02T08:59:59Z'))).toEqual({
      kind: 'closes_in_hours',
      hours: 24,
      today: false,
    });
  });

  it('calendar days in the viewer zone from 24 hours on', () => {
    // 2026-12-02 20:59:59Z is the end of 2 December in Addis Ababa: 1 calendar day away.
    expect(label(at('2026-12-02T20:59:59Z'))).toEqual({ kind: 'days_left', days: 1 });
    expect(label(at('2026-12-10T20:59:59Z'))).toEqual({ kind: 'days_left', days: 9 });
  });

  it('counts days in the viewer zone, across a DST change there', () => {
    // A viewer in London on 2027-03-27 (GMT), deadline at the end of 29 March in London (BST).
    const viewerNow = at('2027-03-27T09:00:00Z');
    const deadline = toUtcInstant('2027-03-29', 'Europe/London').at;
    expect(
      deadlineLabel(
        { deadlineAt: deadline, isRolling: false, unconfirmed: false },
        'Europe/London',
        viewerNow,
      ),
    ).toEqual({ kind: 'days_left', days: 2 });
  });

  it('an unconfirmed deadline is labelled as such while open; closed wins once past', () => {
    expect(label(at('2026-12-10T20:59:59Z'), 'Africa/Addis_Ababa', { unconfirmed: true })).toEqual({
      kind: 'deadline_unconfirmed',
    });
    expect(label(at('2026-11-30T20:59:59Z'), 'Africa/Addis_Ababa', { unconfirmed: true })).toEqual({
      kind: 'closed',
    });
  });
});
