import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.3-S02: the profile tables (migration 0003_p1_3_profiles): defaults, keys and cascades.
const { container } = buildTestApp();
const { prisma } = container;

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

async function profileWithEverything() {
  const { id } = await createVerifiedUser(container, { displayName: 'Tigist Bekele' });
  const skill = await prisma.skill.create({
    data: { id: newId(), name: 'UX Design', nameNormalized: 'ux design' },
  });
  await prisma.profile.update({
    where: { userId: id },
    data: {
      tags: {
        create: [
          { kind: 'sector', code: 'agritech' },
          { kind: 'role', code: 'founder' },
        ],
      },
      languages: { create: [{ code: 'am', proficiency: 'native', position: 0 }] },
      skills: { create: [{ skillId: skill.id, position: 0 }] },
      links: { create: [{ id: newId(), label: 'Site', url: 'https://example.com', position: 0 }] },
      experiences: {
        create: [
          {
            id: newId(),
            title: 'Founder',
            organization: 'Agri Co',
            startDate: '2024-03',
            isCurrent: true,
            position: 0,
          },
        ],
      },
      educations: {
        create: [
          {
            id: newId(),
            kind: 'training',
            institution: 'Hub',
            qualification: 'Bootcamp',
            position: 0,
          },
        ],
      },
      publications: {
        create: [{ id: newId(), kind: 'research', title: 'Soil study', year: 2025, position: 0 }],
      },
    },
  });
  return { userId: id, skillId: skill.id };
}

describe('profile tables', () => {
  it('a new profile is members-only, whatever created it (PRF-06, D-b)', async () => {
    const { id } = await createVerifiedUser(container);
    const profile = await prisma.profile.findUniqueOrThrow({ where: { userId: id } });
    expect(profile).toMatchObject({
      visibility: 'members',
      headline: null,
      onboardingCompletedAt: null,
      deletedAt: null,
    });
  });

  it('deleting the account removes the profile and every child row; shared skills stay', async () => {
    const { userId, skillId } = await profileWithEverything();
    await prisma.user.delete({ where: { id: userId } });
    for (const count of [
      prisma.profile.count(),
      prisma.profileTag.count(),
      prisma.profileLanguage.count(),
      prisma.profileSkill.count(),
      prisma.profileLink.count(),
      prisma.experience.count(),
      prisma.education.count(),
      prisma.publication.count(),
    ]) {
      expect(await count).toBe(0);
    }
    expect(await prisma.skill.findUnique({ where: { id: skillId } })).not.toBeNull();
  });

  it('a skill name is stored once (unique normalized name)', async () => {
    await prisma.skill.create({
      data: { id: newId(), name: 'UX Design', nameNormalized: 'ux design' },
    });
    await expect(
      prisma.skill.create({
        data: { id: newId(), name: 'ux  DESIGN', nameNormalized: 'ux design' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('a tag, a language and a skill appear at most once per profile (primary keys)', async () => {
    const { userId, skillId } = await profileWithEverything();
    await expect(
      prisma.profileTag.create({ data: { profileId: userId, kind: 'sector', code: 'agritech' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.profileLanguage.create({ data: { profileId: userId, code: 'am', position: 1 } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.profileSkill.create({ data: { profileId: userId, skillId, position: 1 } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    // The same code under another kind is fine (e.g. a sector that is also an interest).
    await prisma.profileTag.create({
      data: { profileId: userId, kind: 'interest', code: 'agritech' },
    });
  });
});
