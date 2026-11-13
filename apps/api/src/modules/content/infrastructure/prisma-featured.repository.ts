import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  FeaturedCandidate,
  FeaturedRepository,
  FeaturedRow,
} from '../application/featured.service.js';
import type { ProjectPick } from '../application/picks.service.js';

// Featured projects in Prisma (PP1.8-S12).

export class PrismaFeaturedRepository implements FeaturedRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<FeaturedRow[]> {
    const rows = await this.prisma.featuredProject.findMany({
      orderBy: [{ pinnedAt: 'desc' }, { projectId: 'asc' }],
      include: { project: true },
    });
    return rows.map((r) => ({
      projectId: r.projectId,
      title: r.project.title,
      ownerId: r.project.ownerId,
      pinnedAt: r.pinnedAt,
      reviewAt: r.reviewAt,
      eligible:
        r.project.status === 'published' &&
        r.project.visibility === 'public_summary' &&
        r.project.deletedAt === null &&
        r.project.moderationStatus === 'visible' &&
        !r.project.featureOptOut,
    }));
  }

  /** Pinned projects that still qualify, newest pin first (for the picks). */
  async featuredPicks(): Promise<ProjectPick[]> {
    const rows = await this.prisma.featuredProject.findMany({
      where: {
        project: {
          status: 'published',
          visibility: 'public_summary',
          deletedAt: null,
          moderationStatus: 'visible',
          featureOptOut: false,
        },
      },
      orderBy: [{ pinnedAt: 'desc' }, { projectId: 'asc' }],
      select: { project: { select: { id: true, title: true, summary: true, ownerId: true } } },
    });
    return rows.map((r) => r.project);
  }

  async candidate(tx: Tx, projectId: string): Promise<FeaturedCandidate | null> {
    const db = asPrismaTx(tx);
    const { count } = await db.project.updateMany({
      where: { id: projectId },
      data: { followersCount: { increment: 0 } },
    });
    if (count === 0) return null;
    const p = (await db.project.findUnique({ where: { id: projectId } }))!;
    return {
      ownerId: p.ownerId,
      status: p.status,
      visibility: p.visibility,
      deleted: p.deletedAt !== null,
      hidden: p.moderationStatus !== 'visible',
      optOut: p.featureOptOut,
    };
  }

  count(tx: Tx): Promise<number> {
    return asPrismaTx(tx).featuredProject.count();
  }

  async pin(tx: Tx, projectId: string, by: string, at: Date, reviewAt: Date) {
    const db = asPrismaTx(tx);
    const { count } = await db.featuredProject.updateMany({
      where: { projectId },
      data: { pinnedBy: by, reviewAt },
    });
    if (count === 1) return false;
    await db.featuredProject.create({ data: { projectId, pinnedBy: by, pinnedAt: at, reviewAt } });
    return true;
  }

  async unpin(tx: Tx, projectId: string) {
    const { count } = await asPrismaTx(tx).featuredProject.deleteMany({ where: { projectId } });
    return count === 1;
  }

  async setOptOut(tx: Tx, projectId: string, optOut: boolean) {
    await asPrismaTx(tx).project.update({
      where: { id: projectId },
      data: { featureOptOut: optOut },
    });
  }
}
