import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/application/errors.js';
import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { checkPublish } from '../domain/publish-rules.js';

import type { Audit, ListingCases, ListingRecord, ListingRepository } from './ports.js';

// A listing's states (PP1.10-S02b; OPP-01, OPP-03, OPP-07 hooks, TRS-06; D-422). Curators and
// admins (checked by the routes) publish a draft once it passes the publish rules and its deadline
// is still ahead, close an open listing, archive any listing, and hide or unhide one with a
// reason (P1.11's report rules use the same hooks). Every change is audited and published as an
// event, so search (S04) and previews follow it.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    OpportunityPublished: { opportunityId: string };
    OpportunityClosed: { opportunityId: string };
    OpportunityArchived: { opportunityId: string };
    OpportunityHiddenChanged: { opportunityId: string; hidden: boolean };
  }
}

type Change = 'publish' | 'close' | 'archive';

const ALLOWED: Record<Change, readonly ListingRecord['status'][]> = {
  publish: ['draft'],
  close: ['open'],
  archive: ['draft', 'open', 'closed'],
};

export class ListingLifecycleService {
  constructor(
    private readonly deps: {
      listings: ListingRepository;
      audit: Audit;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      cases?: ListingCases;
    },
  ) {}

  publish(actor: Actor, id: string) {
    return this.change(actor, id, 'publish');
  }

  close(actor: Actor, id: string) {
    return this.change(actor, id, 'close');
  }

  archive(actor: Actor, id: string) {
    return this.change(actor, id, 'archive');
  }

  private async change(actor: Actor, id: string, change: Change): Promise<void> {
    const { listings, audit, events, clock } = this.deps;
    await this.deps.tx.run(async (t) => {
      const listing = await listings.find(t, id);
      if (!listing) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      if (!ALLOWED[change].includes(listing.status)) {
        throw new ConflictError('OPPORTUNITY_STATE_CONFLICT', { status: listing.status });
      }
      const now = clock.now();
      if (change === 'publish') {
        const source = listing.sourceId ? await listings.source(t, listing.sourceId) : null;
        const check = checkPublish(listing, source);
        const problems = check.ok ? [] : [...check.problems];
        if (listing.deadlineAt && listing.deadlineAt.getTime() <= now.getTime()) {
          problems.push('DEADLINE_PASSED');
        }
        if (problems.length > 0) {
          throw new ValidationError({}, 'OPPORTUNITY_NOT_PUBLISHABLE', { problems });
        }
      }
      const status = change === 'publish' ? 'open' : change === 'close' ? 'closed' : 'archived';
      await listings.setStatus(t, id, status, actor.userId!, change === 'close' ? now : null);
      await audit.record(t, {
        actor,
        action: `opportunity.listing.${change}`,
        targetType: 'opportunity',
        targetId: id,
        metadata: { from: listing.status },
      });
      const type =
        change === 'publish'
          ? 'OpportunityPublished'
          : change === 'close'
            ? 'OpportunityClosed'
            : 'OpportunityArchived';
      await events.publish(t, { type, payload: { opportunityId: id } });
      if (change !== 'publish') await this.deps.cases?.closeForListing(t, actor, id, change, null);
    });
  }

  /**
   * OPP-03(b): the 15-minute job closes open listings whose deadline has passed (UTC instants
   * only; rolling ones never), audited as the system, each with an event (index, previews).
   * Returns how many it closed; a big backlog is worked off over several runs.
   */
  async closeExpired(limit = 200): Promise<number> {
    const { listings, audit, events, clock } = this.deps;
    const now = clock.now();
    const ids = await listings.expiredOpen(now, limit);
    if (ids.length === 0) return 0;
    await this.deps.tx.run(async (t) => {
      await listings.closeExpired(t, ids, now);
      for (const id of ids) {
        await audit.record(t, {
          actor: 'system',
          action: 'opportunity.listing.close',
          targetType: 'opportunity',
          targetId: id,
          metadata: { from: 'open', reason: 'deadline_passed' },
        });
        await events.publish(t, { type: 'OpportunityClosed', payload: { opportunityId: id } });
      }
    });
    return ids.length;
  }

  /** Hides a listing from everyone but curators, or shows it again; the reason is audited. */
  async setHidden(actor: Actor, id: string, hidden: boolean, reason: string): Promise<void> {
    const { listings, audit, events, clock } = this.deps;
    await this.deps.tx.run(async (t) => {
      const listing = await listings.find(t, id);
      if (!listing) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      if (listing.hidden === hidden) {
        throw new ConflictError('OPPORTUNITY_STATE_CONFLICT', { hidden });
      }
      await listings.setHidden(
        t,
        id,
        hidden ? { reason, by: actor.userId!, at: clock.now() } : null,
      );
      await audit.record(t, {
        actor,
        action: hidden ? 'opportunity.listing.hide' : 'opportunity.listing.unhide',
        targetType: 'opportunity',
        targetId: id,
        reason,
      });
      await events.publish(t, {
        type: 'OpportunityHiddenChanged',
        payload: { opportunityId: id, hidden },
      });
      await this.deps.cases?.closeForListing(t, actor, id, hidden ? 'hide' : 'unhide', reason);
    });
  }
}
