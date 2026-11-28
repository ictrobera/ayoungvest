import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { auditService } from '../audit/index.js';
import { canOpen, registerModerationTarget } from '../moderation/index.js';

import { hubService } from './index.js';

// Opportunities as moderation targets (PP1.11-S02a; OPP-07; A-3, D-451, D-457). No owner to
// notify (curators look after listings). Hiding uses the P1.10 hook: the hidden flag with reason,
// actor and time, and the same event, so search and previews update; curation cases only hide or
// restore (D-451). Outside the opportunities index to avoid a cycle.

export function registerOpportunityModerationTargets(container: Container): void {
  const { prisma, events, clock, config } = container;
  const audit = auditService(container);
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

    // P1.10's report rules (OPP-07, D-470), exactly: every report audited; the badge (and demotion)
    // at OPP_UNDER_REVIEW_REPORTERS distinct reporters; an instant hide on a single scam report only
    // for an unverified listing and an eligible reporter. Verified listings are never auto-hidden.
    async afterReport(tx, id, report) {
      const db = asPrismaTx(tx);
      const system = { actor: 'system' as const, targetType: 'opportunity', targetId: id };
      await audit.record(tx, {
        ...system,
        action: 'opportunity.report.received',
        metadata: { reportId: report.reportId, reason: report.reason },
      });
      const row = await db.opportunity.findUniqueOrThrow({ where: { id } });
      if (
        report.distinctReporters >= config.OPP_UNDER_REVIEW_REPORTERS &&
        row.reviewState === 'normal'
      ) {
        await db.opportunity.update({ where: { id }, data: { reviewState: 'under_review' } });
        await audit.record(tx, {
          ...system,
          action: 'opportunity.listing.under_review',
          metadata: { distinctReporters: report.distinctReporters },
        });
        await events.publish(tx, { type: 'OpportunityUpdated', payload: { opportunityId: id } });
      }
      const instant =
        report.reason === 'scam_fraud' &&
        report.reporterEligible &&
        row.verificationStatus === 'unverified' &&
        !row.hidden;
      if (instant) {
        await db.opportunity.update({
          where: { id },
          data: {
            hidden: true,
            hiddenReason: 'auto_scam_report',
            hiddenBy: 'system',
            hiddenAt: clock.now(),
          },
        });
        await audit.record(tx, {
          ...system,
          action: 'opportunity.listing.auto_hide',
          reason: 'auto_scam_report',
          metadata: { reportId: report.reportId },
        });
        await events.publish(tx, {
          type: 'OpportunityHiddenChanged',
          payload: { opportunityId: id, hidden: true },
        });
      }
    },

    // The badge clears when curators close the case with no violation (D-473).
    async onResolved(id, outcome) {
      if (outcome !== 'no_violation') return;
      await container.tx.run(async (tx) => {
        const { count } = await asPrismaTx(tx).opportunity.updateMany({
          where: { id, reviewState: 'under_review' },
          data: { reviewState: 'normal' },
        });
        if (count === 0) return;
        await audit.record(tx, {
          actor: 'system',
          action: 'opportunity.listing.review_cleared',
          targetType: 'opportunity',
          targetId: id,
        });
        await events.publish(tx, { type: 'OpportunityUpdated', payload: { opportunityId: id } });
      });
    },

    link: async (id) => `/opportunities/${id}`,
  });
}
