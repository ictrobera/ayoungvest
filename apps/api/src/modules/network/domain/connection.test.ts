import { describe, expect, it } from 'vitest';

import {
  evaluateLimits,
  isCoolingDown,
  isLiveForRequester,
  isVisibleToAddressee,
  type ConnectionRow,
  type ConnectionRules,
} from './connection.js';

// PP1.5-S02 (NET-01–03, A-3, A-8): what each side sees, the silent hold, and the limits.

const rules: ConnectionRules = {
  expiryDays: 30,
  cooldownDays: 90,
  pendingLimit: 50,
  dailyLimit: 20,
  dailyWindowHours: 24,
};
const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000);
const row = (over: Partial<ConnectionRow> = {}): ConnectionRow => ({
  id: 'c1',
  requesterId: 'a',
  addresseeId: 'b',
  status: 'pending',
  held: false,
  createdAt: day(0),
  declinedAt: null,
  requesterFollowOptOut: false,
  addresseeFollowOptOut: false,
  ...over,
});

describe('a silent decline', () => {
  it('looks pending to the requester until it expires, whether declined or not', () => {
    for (const status of ['pending', 'declined'] as const) {
      expect(isLiveForRequester(row({ status }), day(29), rules)).toBe(true);
      expect(isLiveForRequester(row({ status }), day(30), rules)).toBe(false);
    }
  });

  it('the recipient sees neither held, declined nor expired requests (A-8)', () => {
    expect(isVisibleToAddressee(row(), day(1), rules)).toBe(true);
    expect(isVisibleToAddressee(row({ held: true }), day(1), rules)).toBe(false);
    expect(isVisibleToAddressee(row({ status: 'declined' }), day(1), rules)).toBe(false);
    expect(isVisibleToAddressee(row(), day(30), rules)).toBe(false);
  });

  it('a re-send by the same person within 90 days of a decline is held', () => {
    const declined = row({ status: 'declined', declinedAt: day(0) });
    expect(isCoolingDown(declined, 'a', day(89), rules)).toBe(true);
    expect(isCoolingDown(declined, 'a', day(90), rules)).toBe(false);
    expect(isCoolingDown(declined, 'b', day(10), rules)).toBe(false); // the other person
  });
});

describe('[NET-03] limits', () => {
  const counts = { pending: 0, sentInWindow: 0, oldestInWindow: null };
  it('49 pending is fine; 50 is the limit', () => {
    expect(evaluateLimits({ ...counts, pending: 49 }, rules)).toEqual({ ok: true });
    expect(evaluateLimits({ ...counts, pending: 50 }, rules)).toEqual({
      ok: false,
      code: 'CONNECTION_PENDING_LIMIT',
    });
  });

  it('19 in the window is fine; 20 is the limit, until the oldest leaves the window', () => {
    expect(evaluateLimits({ ...counts, sentInWindow: 19 }, rules)).toEqual({ ok: true });
    const oldest = new Date('2026-01-01T08:00:00.000Z');
    expect(evaluateLimits({ ...counts, sentInWindow: 20, oldestInWindow: oldest }, rules)).toEqual({
      ok: false,
      code: 'CONNECTION_DAILY_LIMIT',
      retryAt: new Date('2026-01-02T08:00:00.000Z'),
    });
  });
});
