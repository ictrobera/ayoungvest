import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// The projects sitemap's rows (PP1.14-S04, D-593): published public-summary projects a visitor
// sees (`view()` gives `summary`: not deleted, visible to moderation). Drafts never show; archived
// projects stay indexable when linked but aren't listed.
export class PrismaProjectSitemap {
  constructor(private readonly prisma: PrismaClient) {}

  indexable(limit: number): Promise<{ id: string; updatedAt: Date }[]> {
    return this.prisma.project.findMany({
      where: {
        status: 'published',
        visibility: 'public_summary',
        deletedAt: null,
        moderationStatus: 'visible',
      },
      select: { id: true, updatedAt: true },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: limit,
    });
  }
}
