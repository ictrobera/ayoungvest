import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ProfileRecord, ProfileRepository } from '../application/ports.js';

// Profile reads (PP1.3-S03): the profile, its owner's status and every child list in saved order.

const byPosition = { orderBy: { position: 'asc' as const } };

export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async load(userId: string): Promise<ProfileRecord | null> {
    const row = await this.prisma.profile.findUnique({
      where: { userId },
      omit: { createdAt: true, updatedAt: true },
      include: {
        user: { select: { status: true } },
        tags: { select: { kind: true, code: true }, orderBy: [{ kind: 'asc' }, { code: 'asc' }] },
        languages: { select: { code: true, proficiency: true }, ...byPosition },
        skills: { select: { skill: { select: { name: true } } }, ...byPosition },
        links: { select: { label: true, url: true }, ...byPosition },
        experiences: { omit: { profileId: true, position: true }, ...byPosition },
        educations: { omit: { profileId: true, position: true }, ...byPosition },
        publications: { omit: { profileId: true, position: true }, ...byPosition },
      },
    });
    if (!row) return null;
    const { user, skills, ...rest } = row;
    return { ...rest, ownerStatus: user.status, skills: skills.map((s) => s.skill.name) };
  }

  async markOnboardingComplete(userId: string, at: Date): Promise<void> {
    await this.prisma.profile.updateMany({
      where: { userId, onboardingCompletedAt: null },
      data: { onboardingCompletedAt: at },
    });
  }

  async searchSkills(prefix: string, limit: number): Promise<string[]> {
    const rows = await this.prisma.skill.findMany({
      where: { nameNormalized: { startsWith: prefix } },
      orderBy: { nameNormalized: 'asc' },
      take: limit,
      select: { name: true },
    });
    return rows.map((row) => row.name);
  }
}
