import type { ReportTargetType } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ModerationHoldQuery, RolesQuery } from '../application/ports.js';

// Reads over the moderation tables and roles (PP1.11-S02a, D-457).

export class PrismaModerationHolds implements ModerationHoldQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async hasOpenCase(targetType: ReportTargetType, targetId: string): Promise<boolean> {
    const open = await this.prisma.moderationCase.count({
      where: { targetType, targetId, status: 'open' },
    });
    return open > 0;
  }
}

export class PrismaRolesQuery implements RolesQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async rolesOf(userId: string): Promise<string[]> {
    const rows = await this.prisma.userRole.findMany({ where: { userId }, select: { role: true } });
    return rows.map((r) => r.role);
  }
}
