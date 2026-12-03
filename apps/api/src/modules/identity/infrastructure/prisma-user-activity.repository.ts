import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { UserActivityRepository } from '../application/ports.js';

// `user_activity_days` (PP1.1-S09). A portable upsert (PORT-01): create, and treat the primary
// key's unique violation (Prisma P2002) as "already recorded" and a missing account (foreign key,
// P2003: deleted between the response and this write) as nothing to record.
export class PrismaUserActivityRepository implements UserActivityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async recordDay(
    userId: string,
    day: string,
    first: { firstSeenAt: Date; reportingTz: string },
  ): Promise<void> {
    try {
      await this.prisma.userActivityDay.create({ data: { userId, day, ...first } });
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      if (code !== 'P2002' && code !== 'P2003') throw error;
    }
  }
}
