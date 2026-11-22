import { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { SavedRepository } from '../application/saved.service.js';

// Saved listings, the preference and pick candidates in Prisma (PP1.10-S04b). The preference is a
// key in user_preferences.settings (A-2), read by application code only.

const KEY = 'include_unverified';

export class PrismaSavedRepository implements SavedRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async save(userId: string, opportunityId: string, at: Date): Promise<void> {
    await this.prisma.savedOpportunity.createMany({
      data: [{ userId, opportunityId, createdAt: at }],
      skipDuplicates: true,
    });
  }

  async remove(userId: string, opportunityId: string): Promise<void> {
    await this.prisma.savedOpportunity.deleteMany({ where: { userId, opportunityId } });
  }

  async list(userId: string) {
    const rows = await this.prisma.savedOpportunity.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { opportunityId: 'asc' }],
      take: 500,
    });
    return rows.map((r) => ({ opportunityId: r.opportunityId, savedAt: r.createdAt }));
  }

  async includeUnverified(userId: string): Promise<boolean> {
    const row = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { settings: true },
    });
    const settings = (row?.settings ?? {}) as Record<string, unknown>;
    return settings[KEY] === true;
  }

  async setIncludeUnverified(userId: string, value: boolean): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.userPreference.findUnique({ where: { userId } });
      const settings = { ...((row?.settings ?? {}) as Record<string, unknown>), [KEY]: value };
      await tx.userPreference.upsert({
        where: { userId },
        create: { userId, settings: settings as Prisma.InputJsonObject },
        update: { settings: settings as Prisma.InputJsonObject },
      });
    });
  }

  async codes(userId: string): Promise<string[]> {
    const tags = await this.prisma.profileTag.findMany({
      where: { profileId: userId, kind: { in: ['sector', 'interest'] } },
      select: { code: true },
    });
    return [...new Set(tags.map((t) => t.code))];
  }

  async pickCandidates(
    sectors: readonly string[],
    verifiedOnly: boolean,
    now: Date,
    limit: number,
  ) {
    const rows = await this.prisma.opportunity.findMany({
      where: {
        status: 'open',
        hidden: false,
        reviewState: 'normal',
        ...(verifiedOnly ? { verificationStatus: 'verified' as const } : {}),
        OR: [{ isRolling: true }, { deadlineAt: { gt: now } }],
        tags: { some: { kind: 'sector', code: { in: [...sectors] } } },
      },
      select: { id: true },
      orderBy: [{ deadlineAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((r) => r.id);
  }
}
