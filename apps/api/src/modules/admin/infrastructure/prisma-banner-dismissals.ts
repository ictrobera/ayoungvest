import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { BannerDismissals } from '../application/banner.service.js';

// banner_dismissals (PP1.13-S03b; table from S01a): at most one row per member, for the banner
// they dismissed last (D-576 answer 3).
export class PrismaBannerDismissals implements BannerDismissals {
  constructor(private readonly prisma: PrismaClient) {}

  async has(userId: string, bannerId: string): Promise<boolean> {
    const row = await this.prisma.bannerDismissal.findUnique({
      where: { userId_bannerId: { userId, bannerId } },
      select: { userId: true },
    });
    return row !== null;
  }

  async dismiss(userId: string, bannerId: string, at: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.bannerDismissal.deleteMany({ where: { userId, bannerId: { not: bannerId } } }),
      this.prisma.bannerDismissal.upsert({
        where: { userId_bannerId: { userId, bannerId } },
        create: { userId, bannerId, dismissedAt: at },
        update: {},
      }),
    ]);
  }

  forUser(userId: string) {
    return this.prisma.bannerDismissal.findMany({
      where: { userId },
      select: { bannerId: true, dismissedAt: true },
      orderBy: { dismissedAt: 'asc' },
    });
  }
}
