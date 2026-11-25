import type { Container } from '../../container.js';
import { registerNotificationHandler, registerTargetResolver } from '../notifications/index.js';

import './application/events.js';

// The reporters' notices (PP1.11-S03b; D-i, A-5): when a case closes, each reporter gets the same
// generic notice for every item type, never naming anyone or the action. A report rejected as
// abusive gets "found no violation" (it still counts against the reporter, silently). The notice
// links to My reports (its texts use no {{target}}, so the label stays empty).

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
  if (mappersRegistered) return;
  mappersRegistered = true;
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
