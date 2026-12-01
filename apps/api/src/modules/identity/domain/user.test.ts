import { describe, expect, it } from 'vitest';

import { normalizeEmail, signInEligibility, type AccountState } from './user.js';

const now = new Date('2026-01-01T12:00:00.000Z');
const verified: AccountState = { status: 'active', emailVerifiedAt: now, suspendedUntil: null };

describe('normalizeEmail (PP1.1-S02)', () => {
  it('trims and lowercases, without provider-specific folding', () => {
    expect(normalizeEmail(' A@Example.COM ')).toBe('a@example.com');
    expect(normalizeEmail('first.last+tag@gmail.com')).toBe('first.last+tag@gmail.com');
  });
});

describe('signInEligibility (PP1.1-S02; D-c, D-h, A-2, A-3)', () => {
  it('active and verified → ok; active and unverified → unverified', () => {
    expect(signInEligibility(verified, now)).toEqual({ kind: 'ok' });
    expect(signInEligibility({ ...verified, emailVerifiedAt: null }, now)).toEqual({
      kind: 'unverified',
    });
  });

  it('suspended until later → suspended (with the end time); ended suspension → ok (A-2)', () => {
    const later = new Date(now.getTime() + 60_000);
    expect(
      signInEligibility({ ...verified, status: 'suspended', suspendedUntil: later }, now),
    ).toEqual({
      kind: 'suspended',
      until: later,
    });
    expect(
      signInEligibility({ ...verified, status: 'suspended', suspendedUntil: now }, now),
    ).toEqual({ kind: 'ok' });
    expect(
      signInEligibility({ ...verified, status: 'suspended', suspendedUntil: null }, now),
    ).toEqual({
      kind: 'suspended',
      until: null,
    });
  });

  it('banned → banned; pending deletion and deleted → unavailable (generic 401, A-3)', () => {
    expect(signInEligibility({ ...verified, status: 'banned' }, now)).toEqual({ kind: 'banned' });
    expect(signInEligibility({ ...verified, status: 'pending_deletion' }, now)).toEqual({
      kind: 'deletion_scheduled',
    });
    expect(signInEligibility({ ...verified, status: 'deleted' }, now)).toEqual({
      kind: 'unavailable',
    });
  });
});
