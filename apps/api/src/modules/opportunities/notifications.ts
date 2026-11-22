import type { Container } from '../../container.js';
import { registerNotificationHandler, registerTargetResolver } from '../notifications/index.js';

// Opportunity notifications (PP1.10-S03a, C-6): when a curator marks a source as not permitted,
// the other curators are told, linking to the sources register (curators only).

// Resolvers may be set again; mappers only once (the API and the worker both call this).
let mappersRegistered = false;

export function registerOpportunityNotifications(container: Container): void {
  const { prisma } = container;
  registerTargetResolver('opportunity_source', async (ids, viewerId) => {
    const staff = await prisma.userRole.count({
      where: { userId: viewerId, role: { in: ['curator', 'admin'] } },
    });
    const rows = staff
      ? await prisma.opportunitySource.findMany({
          where: { id: { in: [...ids] } },
          select: { id: true, name: true },
        })
      : [];
    const byId = new Map(rows.map((r) => [r.id, r.name]));
    return new Map(
      ids.map((id) => {
        const name = byId.get(id);
        return [id, name ? { label: name, href: `/curation/sources/${id}` } : null] as const;
      }),
    );
  });
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler('OpportunitySourceNotPermitted', async ({ payload: p }) => {
    const curators = await prisma.userRole.findMany({
      where: { role: 'curator', userId: { not: p.actorId } },
      select: { userId: true },
    });
    return curators.map(({ userId }) => ({
      kind: 'notify' as const,
      type: 'opportunity.source_not_permitted' as const,
      recipientId: userId,
      actorId: p.actorId,
      target: { type: 'opportunity_source', id: p.sourceId },
    }));
  });
}
