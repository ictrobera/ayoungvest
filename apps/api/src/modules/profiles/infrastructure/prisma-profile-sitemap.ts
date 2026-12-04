import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// The profiles sitemap's rows (PP1.14-S04, D-593): the profiles a visitor could open
// (`canViewProfile` with no viewer: active account, not deleted, visible to moderation, public),
// minus the accounts the caller leaves out (processing-restricted ones, A-2).
export class PrismaProfileSitemap {
  constructor(private readonly prisma: PrismaClient) {}

  async indexable(
    limit: number,
    excludeUserIds: readonly string[],
  ): Promise<{ id: string; updatedAt: Date }[]> {
    const rows = await this.prisma.profile.findMany({
      where: {
        visibility: 'public',
        deletedAt: null,
        moderationStatus: 'visible',
        user: { status: 'active' },
        ...(excludeUserIds.length > 0 ? { userId: { notIn: [...excludeUserIds] } } : {}),
      },
      select: { userId: true, updatedAt: true },
      orderBy: [{ updatedAt: 'desc' }, { userId: 'asc' }],
      take: limit,
    });
    return rows.map((r) => ({ id: r.userId, updatedAt: r.updatedAt }));
  }
}
