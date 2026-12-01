import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// Moderation in account deletion and export (PP1.12-S02d1; PRF-08, PRF-09; D-e, D-516). The records
// are kept, with every account ID of the person replaced by the pseudonymous ID: reports and
// appeals of an open case keep their text as evidence; for a closed case the report details and
// the appeal message are erased and the outcome kept. Restrictions on the account itself and its
// appeal links go (the account is gone). Snapshots of reported content stay as evidence (D-e).
// The export has the person's reports, appeals and the actions taken on their account, never who
// reported them or who decided. Outside the moderation index to avoid a cycle with privacy.

export const MODERATION_MODELS = [
  'ModerationCase',
  'Report',
  'ModerationAction',
  'Appeal',
  'UserSearchRestriction',
  'IpBlock',
];

export function registerModerationPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('moderation', {
    models: MODERATION_MODELS,
    order: 80,
    async plan(userId) {
      const [reports, appeals] = await Promise.all([
        prisma.report.count({ where: { reporterId: userId } }),
        prisma.appeal.count({ where: { userId } }),
      ]);
      return { module: 'moderation', deleted: {}, kept: { reports, appeals } };
    },
    async erase(tx, userId, { pseudonym }) {
      const db = asPrismaTx(tx);
      const as = (column: string) => ({
        where: { [column]: userId },
        data: { [column]: pseudonym },
      });
      // Closed cases first lose the person's own words, then every ID is replaced.
      await db.report.updateMany({
        where: { reporterId: userId, case: { status: { not: 'open' } } },
        data: { details: null },
      });
      await db.appeal.updateMany({
        where: { userId, status: { not: 'open' } },
        data: { message: '' },
      });
      await db.appealToken.deleteMany({ where: { action: { subjectUserId: userId } } });
      await db.userSearchRestriction.deleteMany({ where: { userId } });
      await db.report.updateMany(as('reporterId'));
      await db.appeal.updateMany(as('userId'));
      await db.appeal.updateMany(as('decidedBy'));
      await db.moderationCase.updateMany(as('targetOwnerId'));
      await db.moderationCase.updateMany(as('resolvedBy'));
      await db.moderationAction.updateMany(as('actorId'));
      await db.moderationAction.updateMany(as('subjectUserId'));
      await db.userSearchRestriction.updateMany(as('createdBy'));
      await db.ipBlock.updateMany(as('createdBy'));
    },
  });

  registerExporter({
    module: 'moderation',
    async export(userId) {
      const [reports, appeals, actions] = await Promise.all([
        prisma.report.findMany({ where: { reporterId: userId }, orderBy: { createdAt: 'asc' } }),
        prisma.appeal.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
        prisma.moderationAction.findMany({
          where: { subjectUserId: userId },
          orderBy: { createdAt: 'asc' },
          select: { action: true, targetType: true, reasonCode: true, createdAt: true },
        }),
      ]);
      const reportRows = reports.map((r) => ({
        on: r.targetType,
        reason: r.reason,
        details: r.details,
        status: r.status,
        createdAt: iso(r.createdAt),
      }));
      return {
        json: {
          reportsFiled: reportRows,
          appeals: appeals.map((a) => ({
            message: a.message,
            status: a.status,
            createdAt: iso(a.createdAt),
            decidedAt: iso(a.decidedAt),
          })),
          actionsOnYourAccount: actions.map((x) => ({
            action: x.action,
            on: x.targetType,
            reasonCode: x.reasonCode,
            at: iso(x.createdAt),
          })),
        },
        csv: [{ name: 'reports-filed', rows: reportRows }],
        files: [],
      };
    },
  });
}
