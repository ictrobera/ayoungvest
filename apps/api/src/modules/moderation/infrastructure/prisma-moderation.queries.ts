import type {
  ModerationAction,
  ModerationQueue,
  ReportReason,
  ReportTargetType,
  UserModerationDto,
} from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ModerationHoldQuery,
  ModerationNotices,
  NoticeFacts,
  ReporterFacts,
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

  adminCount(): Promise<number> {
    return this.prisma.userRole.count({ where: { role: 'admin', user: { status: 'active' } } });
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

const DAY_MS = 86_400_000;
/** The abuse-list tier for report abuse (A-4, D-469), next to P1.9's search tiers. */
export const REPORT_ABUSE_TIER = 'report_abuse';

/**
 * An eligible reporter (D-470): email verified (posting needs it), account active and older than
 * the setting, no search restriction in force, and no report-abuse entry on the abuse list.
 */
export class PrismaReporterFacts implements ReporterFacts {
  constructor(private readonly prisma: PrismaClient) {}

  async eligibleForInstantHide(userId: string, minAccountAgeDays: number, now: Date) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, createdAt: true, emailVerifiedAt: true },
    });
    if (!user || user.status !== 'active' || !user.emailVerifiedAt) return false;
    if (now.getTime() - user.createdAt.getTime() < minAccountAgeDays * DAY_MS) return false;
    const [restricted, abuse] = await Promise.all([
      this.prisma.userSearchRestriction.count({ where: { userId, until: { gt: now } } }),
      this.prisma.searchAbuseEvent.count({ where: { userId, tier: REPORT_ABUSE_TIER } }),
    ]);
    return restricted === 0 && abuse === 0;
  }
}

/**
 * Report abuse (A-4, D-469): a reporter with REPORT_ABUSE_THRESHOLD reports rejected as abusive
 * within the window gets one entry a day on the abuse list (P1.9's table, its own tier and key so
 * it never mixes with search rows), for admins to review; nothing is restricted automatically.
 */
export class PrismaReportAbuse {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

  async check(caseId: string, rules: { threshold: number; windowDays: number }, now: Date) {
    const rejected = await this.prisma.report.findMany({
      where: { caseId, status: 'rejected_abusive' },
      select: { reporterId: true },
    });
    const since = new Date(now.getTime() - rules.windowDays * DAY_MS);
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    for (const { reporterId } of rejected) {
      const hits = await this.prisma.report.count({
        where: { reporterId, status: 'rejected_abusive', resolvedAt: { gte: since } },
      });
      if (hits < rules.threshold) continue;
      const subjectKey = `report:${reporterId}`;
      await this.prisma.searchAbuseEvent.upsert({
        where: { subjectKey_windowStart: { subjectKey, windowStart: day } },
        create: {
          id: this.newId(),
          subjectKey,
          userId: reporterId,
          tier: REPORT_ABUSE_TIER,
          hits,
          windowStart: day,
          lastHitAt: now,
        },
        update: { hits, lastHitAt: now },
      });
    }
  }
}

/** A person's moderation overview (S09b, D-507): at most 100 actions and 100 cases, newest first. */
export class PrismaUserModeration {
  constructor(private readonly prisma: PrismaClient) {}

  async overview(userId: string, now: Date): Promise<UserModerationDto | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, suspendedUntil: true },
    });
    if (!user) return null;
    const [restriction, actions, cases] = await Promise.all([
      this.prisma.userSearchRestriction.findFirst({ where: { userId, until: { gt: now } } }),
      this.prisma.moderationAction.findMany({
        where: { subjectUserId: userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
      }),
      this.prisma.moderationCase.findMany({
        where: { targetOwnerId: userId },
        orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
        take: 100,
      }),
    ]);
    return {
      status: user.status,
      suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
      searchRestrictedUntil: restriction?.until.toISOString() ?? null,
      actions: actions.map((a) => ({
        id: a.id,
        action: a.action as ModerationAction,
        actorRole: a.actorRole,
        reason: a.reason,
        reasonCode: a.reasonCode as ReportReason | null,
        reasonCategory: a.reasonCategory,
        suggestionOverrideReason: a.suggestionOverrideReason,
        reversed: a.reversedByAppealId !== null,
        createdAt: a.createdAt.toISOString(),
        targetType: a.targetType as ReportTargetType,
        caseId: a.caseId,
      })),
      cases: cases.map((c) => ({
        id: c.id,
        targetType: c.targetType as ReportTargetType,
        queue: c.queue as ModerationQueue,
        status: c.status,
        reportCount: c.reportCount,
        openedAt: c.openedAt.toISOString(),
        resolvedAt: c.resolvedAt?.toISOString() ?? null,
      })),
    };
  }
}
