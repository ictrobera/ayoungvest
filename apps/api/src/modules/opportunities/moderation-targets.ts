import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { canOpen, registerModerationTarget } from '../moderation/index.js';

import { hubService } from './index.js';

// Opportunities as moderation targets (PP1.11-S02a; OPP-07; A-3, D-451, D-457). No owner to
// notify (curators look after listings). Hiding uses the P1.10 hook: the hidden flag with reason,
// actor and time, and the same event, so search and previews update; curation cases only hide or
// restore (D-451). Outside the opportunities index to avoid a cycle.

export function registerOpportunityModerationTargets(container: Container): void {
  const { prisma, events, clock } = container;
  const find = (id: string) =>
    prisma.opportunity.findFirst({ where: { id, status: { in: ['open', 'closed'] } } });

  registerModerationTarget('opportunity', {
    async facts(id) {
      const row = await find(id);
      return row && { ownerId: null, status: row.hidden ? 'hidden' : 'visible' };
    },
    canReport: (_viewer, id) => canOpen(() => hubService(container).get(id, undefined)),
    async snapshot(id) {
      const row = await find(id);
      if (!row) return null;
      return {
        title: row.title,
        text: [row.organizationName, row.description].filter(Boolean).join('\n\n'),
        links: [row.sourceUrl, row.applicationUrl].filter((u): u is string => !!u),
        images: [],
      };
    },
    async setStatus(tx: Tx, id, change) {
      if (change.status === 'removed') throw new Error('Opportunities are hidden, not removed');
      const hidden = change.status === 'hidden';
      await asPrismaTx(tx).opportunity.update({
        where: { id },
        data: hidden
          ? { hidden, hiddenReason: change.reason, hiddenBy: change.actorId, hiddenAt: clock.now() }
          : { hidden, hiddenReason: null, hiddenBy: null, hiddenAt: null },
      });
      await events.publish(tx, {
        type: 'OpportunityHiddenChanged',
        payload: { opportunityId: id, hidden },
      });
    },
  });
}
