import { describe, expect, it } from 'vitest';

import {
  profileDocument,
  projectDocument,
  type ProfileFacts,
  type ProjectFacts,
} from './documents.js';

// Search documents per audience (PP1.9-S01; D-f, A-1): what each audience may match.

const labels = (group: string, code: string) => `${group}:${code}`;
const PROFILE: ProfileFacts = {
  userId: 'u1',
  accountActive: true,
  emailVerified: true,
  deleted: false,
  moderationVisible: true,
  hiddenFromSearch: false,
  visibility: 'public',
  displayName: 'ሀና Girma',
  headline: 'UX/UI Designer',
  city: 'Addis Ababa',
  countryName: 'Ethiopia',
  skills: ['Figma'],
  tags: [
    { kind: 'role', code: 'founder' },
    { kind: 'looking_for', code: 'cofounder' },
  ],
};
const PROJECT: ProjectFacts = {
  projectId: 'p1',
  status: 'published',
  visibility: 'public_summary',
  deleted: false,
  moderationVisible: true,
  hiddenFromSearch: false,
  title: 'Soil sensors',
  summary: 'Cheap moisture sensors.',
  stage: 'idea',
  primarySector: 'agritech',
  sectors: ['climate'],
  supportNeeded: ['funding'],
  city: 'Hawassa',
  countryName: 'Ethiopia',
  problem: 'Farmers overwater',
  solution: 'Sensor network',
  targetUsers: 'Smallholders',
  publishedAt: new Date('2026-11-01'),
  lastActivityAt: new Date('2026-11-10'),
  followersCount: 7,
};

describe('profile documents', () => {
  it('a public profile: the same normalized text for both audiences, with labels', () => {
    const doc = profileDocument(PROFILE, labels)!;
    expect(doc.audience).toBe('public');
    expect(doc.publicText).toBe(doc.memberText);
    expect(doc.memberText).toContain('ሀና girma ux ui designer addis ababa ethiopia figma');
    expect(doc.memberText).toContain('roles founder');
    expect(doc.memberText).toContain('lookingfor cofounder');
  });

  it('a members-only profile has no public text', () => {
    const doc = profileDocument({ ...PROFILE, visibility: 'members' }, labels)!;
    expect(doc).toMatchObject({ audience: 'members', publicText: '' });
    expect(doc.memberText).toContain('ሀና');
  });

  it.each([
    ['suspended', { accountActive: false }],
    ['unverified', { emailVerified: false }],
    ['deleted', { deleted: true }],
    ['moderated (PP1.11-S02c)', { moderationVisible: false }],
  ])('a %s account has no document', (_label, change) => {
    expect(profileDocument({ ...PROFILE, ...change }, labels)).toBeNull();
  });
});

describe('project documents', () => {
  it('Public summary: visitors match summary fields only; members also problem and solution', () => {
    const doc = projectDocument(PROJECT, labels)!;
    expect(doc.audience).toBe('public');
    expect(doc.publicText).toContain('soil sensors cheap moisture sensors');
    expect(doc.publicText).toContain('supportneeded funding');
    expect(doc.publicText).not.toContain('overwater');
    expect(doc.publicText).not.toContain('smallholders');
    expect(doc.memberText).toContain('farmers overwater sensor network smallholders');
    expect(doc).toMatchObject({ sortFollowed: 7, archived: false });
  });

  it('Members level: no public text at all', () => {
    const doc = projectDocument({ ...PROJECT, visibility: 'members' }, labels)!;
    expect(doc).toMatchObject({ audience: 'members', publicText: '' });
  });

  it('archived projects stay searchable, marked archived', () => {
    expect(projectDocument({ ...PROJECT, status: 'archived' }, labels)).toMatchObject({
      archived: true,
    });
  });

  it.each([
    ['Invited only', { visibility: 'invited' }],
    ['Private', { visibility: 'private' }],
    ['a draft', { status: 'draft' }],
    ['deleted', { deleted: true }],
    ['hidden by moderators', { moderationVisible: false }],
  ])('%s: no document', (_label, change) => {
    expect(projectDocument({ ...PROJECT, ...change }, labels)).toBeNull();
  });
});
