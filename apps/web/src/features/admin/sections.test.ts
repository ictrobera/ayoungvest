import { describe, expect, it } from 'vitest';

import { ADMIN_SECTIONS, isStaff, visibleSections, type AdminSection } from './sections';

// PP1.2-S03: each role sees only its built sections (D-253 A-8).
const ids = (roles: string[], sections?: readonly AdminSection[]) =>
  visibleSections(roles, sections).map((s) => s.id);

describe('visibleSections', () => {
  it('admins see Users, the audit log, featured projects, search abuse, moderation, opportunities, data requests, the retention review, metrics and settings; moderators Users and moderation; curators opportunities', () => {
    expect(ids(['member', 'admin'])).toEqual([
      'users',
      'audit',
      'featured',
      'searchAbuse',
      'moderation',
      'opportunities',
      'verifications',
      'sources',
      'dataRequests',
      'retentionReview',
      'metrics',
      'settings',
    ]);
    expect(ids(['member', 'moderator'])).toEqual(['users', 'moderation']);
    expect(ids(['member', 'curator'])).toEqual(['opportunities', 'sources']);
    expect(ids(['member'])).toEqual([]);
  });

  it('shows an available section to any of its roles, in registry order', () => {
    const all = ADMIN_SECTIONS.map((s) => ({ ...s, available: true }));
    expect(ids(['moderator'], all)).toEqual(['users', 'moderation']);
    expect(ids(['curator'], all)).toEqual(['opportunities', 'sources']);
    expect(ids(['admin'], all)).toEqual([
      'users',
      'audit',
      'featured',
      'searchAbuse',
      'moderation',
      'opportunities',
      'verifications',
      'sources',
      'dataRequests',
      'retentionReview',
      'metrics',
      'settings',
    ]);
  });

  it('every section names at least one role', () => {
    for (const section of ADMIN_SECTIONS) expect(section.roles.length).toBeGreaterThan(0);
  });
});

describe('isStaff', () => {
  it.each([
    [['member'], false],
    [['member', 'curator'], true],
    [['member', 'moderator'], true],
    [['member', 'admin'], true],
  ])('%j → %s', (roles, expected) => {
    expect(isStaff(roles)).toBe(expected);
  });
});
