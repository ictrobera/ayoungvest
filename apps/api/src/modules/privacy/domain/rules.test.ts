import { describe, expect, it } from 'vitest';

import { isPseudonym, pseudonymFor } from './pseudonym.js';
import { purgeAfter, reminderAt, retentionCutoff, retentionCutoffs } from './retention-rules.js';

// Retention cutoffs, purge and reminder times, and the pseudonymous ID (PP1.12-S01; D-f, D-i, A-3).

const NOW = new Date('2026-12-10T12:00:00.000Z');
const DAY = 86_400_000;
const SETTINGS = {
  exportLinkTtlDays: 7,
  authTokenDays: 30,
  outboxDays: 30,
  deletedContentDays: 30,
  closedOpportunityDays: 1095,
  reviewDays: 1095,
};

describe('retention rules', () => {
  it('each rule cuts off its own number of days before now', () => {
    expect(retentionCutoff('usedAuthTokens', NOW, SETTINGS)).toEqual(
      new Date(NOW.getTime() - 30 * DAY),
    );
    expect(retentionCutoff('expiredExports', NOW, SETTINGS)).toEqual(
      new Date(NOW.getTime() - 7 * DAY),
    );
    expect(retentionCutoff('expiredSessions', NOW, SETTINGS)).toEqual(NOW);
    const all = retentionCutoffs(NOW, SETTINGS);
    expect(Object.keys(all)).toHaveLength(7);
    expect(all.reviewListing).toEqual(new Date(NOW.getTime() - 1095 * DAY));
  });

  it('purges after the grace period; reminds 48 hours before, never before confirming', () => {
    const purge = purgeAfter(NOW, 7);
    expect(purge).toEqual(new Date(NOW.getTime() + 7 * DAY));
    expect(reminderAt(NOW, purge, 48)).toEqual(new Date(purge.getTime() - 48 * 3_600_000));
    expect(reminderAt(NOW, purgeAfter(NOW, 1), 48)).toEqual(NOW);
  });
});

describe('the pseudonymous ID (A-3)', () => {
  it('is stable for a person, different per person and per secret, and recognizable', () => {
    const a = pseudonymFor('user-1', 'secret-a');
    expect(pseudonymFor('user-1', 'secret-a')).toBe(a);
    expect(pseudonymFor('user-2', 'secret-a')).not.toBe(a);
    expect(pseudonymFor('user-1', 'secret-b')).not.toBe(a);
    expect(isPseudonym(a)).toBe(true);
    expect(a).not.toContain('user-1');
  });
});
