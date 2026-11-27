import type { NotificationType, ReportTargetType } from '@ayoungvest/shared';

import type { Container } from '../../container.js';
import { registerNotificationHandler, registerTargetResolver } from '../notifications/index.js';

import './application/appeal-review.service.js';
import './application/events.js';
import { moderationTarget } from './application/registry.js';

// The reporters' notices (PP1.11-S03b; D-i, A-5): when a case closes, each reporter gets the same
// generic notice for every item type, never naming anyone or the action. A report rejected as
// abusive gets "found no violation" (it still counts against the reporter, silently). The notice
// links to My reports (its texts use no {{target}}, so the label stays empty).
//
// The owner's notices (S04c, D-482): hidden, hidden while moderators review, removed, warned or
// visible again, with the reason code in `data`. They link to the appeal page (a sign-in link),
// or to the item once it is visible again. Dismissals tell the owner nothing.

const OWNER_NOTICE: Partial<Record<string, NotificationType>> = {
  hide_content: 'moderation.content_hidden',
  remove_content: 'moderation.content_removed',
  warn_user: 'moderation.warning',
  restore_content: 'moderation.content_restored',
  unsuspend_user: 'moderation.account_reinstated',
};

// Resolvers may be set again; mappers only once (the API and the worker both call this).
let mappersRegistered = false;

export function registerModerationNotifications(container: Container): void {
  const { prisma } = container;
  registerTargetResolver('report', async (ids, viewerId) => {
    const rows = await prisma.report.findMany({
      where: { id: { in: [...ids] }, reporterId: viewerId },
      select: { id: true },
    });
    const mine = new Set(rows.map((r) => r.id));
    return new Map(
      ids.map((id) => [id, mine.has(id) ? { label: '', href: '/me/reports' } : null] as const),
    );
  });
  registerTargetResolver('moderation_action', async (ids, viewerId) => {
    const rows = await prisma.moderationAction.findMany({
      where: { id: { in: [...ids] }, subjectUserId: viewerId },
      select: { id: true, action: true, targetType: true, targetId: true },
    });
    const entries = await Promise.all(
      rows.map(async (r) => {
        const item =
          r.action === 'restore_content' || r.action === 'unsuspend_user'
            ? await moderationTarget(r.targetType as ReportTargetType).link?.(r.targetId)
            : null;
        return [r.id, { label: '', href: item ?? `/appeals/${r.id}` }] as const;
      }),
    );
    const found = new Map(entries);
    return new Map(ids.map((id) => [id, found.get(id) ?? null] as const));
  });
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler('AppealDecided', ({ payload }) => [
    {
      kind: 'notify' as const,
      type:
        payload.decision === 'upheld'
          ? ('moderation.appeal_upheld' as const)
          : ('moderation.appeal_overturned' as const),
      recipientId: payload.userId,
      target: { type: 'moderation_action', id: payload.actionId },
      ...(payload.reasonCode ? { data: { reasonCode: payload.reasonCode } } : {}),
    },
  ]);
  registerNotificationHandler('ModerationActionTaken', ({ payload }) => {
    const type =
      payload.bySystem && payload.action === 'hide_content'
        ? 'moderation.content_auto_hidden'
        : OWNER_NOTICE[payload.action];
    if (!type) return [];
    return [
      {
        kind: 'notify' as const,
        type,
        recipientId: payload.subjectUserId,
        target: { type: 'moderation_action', id: payload.actionId },
        ...(payload.reasonCode ? { data: { reasonCode: payload.reasonCode } } : {}),
      },
    ];
  });
  registerNotificationHandler('CaseResolved', async ({ payload }) => {
    const reports = await prisma.report.findMany({
      where: { caseId: payload.caseId, status: { not: 'pending' } },
      select: { id: true, reporterId: true, status: true },
    });
    return reports.map((r) => ({
      kind: 'notify' as const,
      type:
        r.status === 'actioned'
          ? ('report.reviewed_action_taken' as const)
          : ('report.reviewed_no_violation' as const),
      recipientId: r.reporterId,
      target: { type: 'report', id: r.id },
    }));
  });
}
