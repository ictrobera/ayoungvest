import { describe, expect, it } from 'vitest';

import { anonymousActor, type Actor } from '../../../shared/domain/actor.js';

import { isOrderedRange, isYearMonth, normalizeSkillName } from './profile.js';
import { canViewProfile, type ViewableProfile } from './profile.policy.js';

// Profile rules (PP1.3-S02): skill names, entry dates and the visibility policy (PRF-06, T3).

describe('normalizeSkillName', () => {
  it.each([
    ['UX Design', 'ux design'],
    ['  ux   design ', 'ux design'],
    ['ＵＸ　Ｄｅｓｉｇｎ', 'ux design'], // full-width letters and space (NFKC)
    ['Data\tScience\n', 'data science'],
  ])('%j → %j', (input, expected) => {
    expect(normalizeSkillName(input)).toBe(expected);
  });

  it('leaves Ethiopic intact', () => {
    expect(normalizeSkillName(' ዲዛይን ')).toBe('ዲዛይን');
    expect(normalizeSkillName('ዲዛይን  ስራ')).toBe('ዲዛይን ስራ');
  });
});

describe('isYearMonth and isOrderedRange (D-256 A-10)', () => {
  it.each(['2026-01', '2026-12', '1900-06', '2100-12'])('accepts %s', (value) => {
    expect(isYearMonth(value)).toBe(true);
  });

  it.each(['2026-00', '2026-13', '2026-1', '26-01', '2026/01', '1899-12', '2101-01', ''])(
    'rejects %j',
    (value) => {
      expect(isYearMonth(value)).toBe(false);
    },
  );

  it('orders ranges', () => {
    expect(isOrderedRange('2020-05', '2021-01')).toBe(true);
    expect(isOrderedRange('2021-01', '2021-01')).toBe(true);
    expect(isOrderedRange('2021-02', '2021-01')).toBe(false);
  });
});

describe('canViewProfile (PRF-06, T3 matrix)', () => {
  const owner = 'u-owner';
  const member: Actor = {
    userId: 'u-other',
    roles: ['member'],
    emailVerified: true,
    status: 'active',
  };
  const self: Actor = { ...member, userId: owner };
  const profile = (overrides: Partial<ViewableProfile> = {}): ViewableProfile => ({
    ownerId: owner,
    visibility: 'members',
    deletedAt: null,
    ownerStatus: 'active',
    moderation: 'visible',
    ...overrides,
  });

  it('[PP1.11-S02c] a hidden or removed profile: only its owner sees it', () => {
    for (const moderation of ['hidden', 'removed'] as const) {
      expect(canViewProfile(member, profile({ moderation }), false)).toBe(false);
      expect(canViewProfile(self, profile({ moderation }), false)).toBe(true);
    }
  });

  it('owners always see their own profile, whatever its state', () => {
    for (const p of [
      profile(),
      profile({ visibility: 'public' }),
      profile({ ownerStatus: 'suspended' }),
      profile({ deletedAt: new Date() }),
    ]) {
      expect(canViewProfile(self, p, true)).toBe(true);
    }
  });

  it('members see public and members-only profiles; visitors only public ones', () => {
    expect(canViewProfile(member, profile({ visibility: 'public' }), false)).toBe(true);
    expect(canViewProfile(member, profile({ visibility: 'members' }), false)).toBe(true);
    expect(canViewProfile(anonymousActor, profile({ visibility: 'public' }), false)).toBe(true);
    expect(canViewProfile(anonymousActor, profile({ visibility: 'members' }), false)).toBe(false);
  });

  it.each(['suspended', 'banned', 'pending_deletion', 'deleted'] as const)(
    'a %s owner is hidden from everyone else',
    (ownerStatus) => {
      const p = profile({ visibility: 'public', ownerStatus });
      expect(canViewProfile(member, p, false)).toBe(false);
      expect(canViewProfile(anonymousActor, p, false)).toBe(false);
    },
  );

  it('a deleted profile and a block either way hide it from others', () => {
    expect(
      canViewProfile(member, profile({ visibility: 'public', deletedAt: new Date() }), false),
    ).toBe(false);
    expect(canViewProfile(member, profile({ visibility: 'public' }), true)).toBe(false);
  });
});
