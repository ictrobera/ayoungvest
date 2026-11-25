import type { ReportReason, ReportTargetType } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ModerationHoldQuery,
  ModerationNotices,
  NoticeFacts,
  RolesQuery,
} from '../application/ports.js';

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

export class PrismaModerationNotices implements ModerationNotices {
  constructor(private readonly prisma: PrismaClient) {}

  async latest(targetType: ReportTargetType, ids: readonly string[]) {
    const notices = new Map<string, NoticeFacts>();
    if (ids.length === 0) return notices;
    const rows = await this.prisma.moderationAction.findMany({
      where: {
        targetType,
        targetId: { in: [...ids] },
        action: { in: ['hide_content', 'remove_content'] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, targetId: true, reasonCode: true },
    });
    for (const row of rows) {
      if (notices.has(row.targetId)) continue; // newest first
      notices.set(row.targetId, {
        reasonCode: row.reasonCode as ReportReason | null,
        actionId: row.id,
      });
    }
    return notices;
  }
}
