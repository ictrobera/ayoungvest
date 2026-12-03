import type { OpportunityPickDto, SavedOpportunityDto } from '@ayoungvest/shared';

import { NotFoundError } from '../../../shared/application/errors.js';
import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { isOpen } from '../domain/deadline.js';

import { toSummary, viewerZone } from './hub.service.js';
import type { ListingRecord, ListingRepository } from './ports.js';

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    /** A member saved a listing (PP1.13-S01a: the activation metric). */
    OpportunitySaved: { userId: string; opportunityId: string };
  }
}

// Saved listings, the "Include unverified" preference and the empty-feed picks (PP1.10-S04b;
// OPP-06; D-422 A-5, A-8; the P1.8 commitment). Saving is a private bookmark: it needs sign-in only
// (A-5), and nobody else ever sees a member's list. A saved listing that is no longer public reads
// "No longer available" and can still be removed (A-8). Picks: up to 3 open listings matching the
// member's sectors or interests, never hidden or "Under review", verified only unless the member
// chose "Include unverified", soonest confirmed deadline first (rolling and unconfirmed after).

const PICKS = 3;
const CANDIDATES = 50;

export interface SavedRepository {
  /** Saving twice is harmless. */
  save(userId: string, opportunityId: string, at: Date): Promise<void>;
  remove(userId: string, opportunityId: string): Promise<void>;
  /** Newest save first. */
  list(userId: string): Promise<{ opportunityId: string; savedAt: Date }[]>;
  includeUnverified(userId: string): Promise<boolean>;
  setIncludeUnverified(userId: string, value: boolean): Promise<void>;
  /** The member's sector and interest codes. */
  codes(userId: string): Promise<string[]>;
  /** Open, visible, normal-review listings tagged with any of the sectors (S04b picks). */
  pickCandidates(
    sectors: readonly string[],
    verifiedOnly: boolean,
    now: Date,
    limit: number,
  ): Promise<string[]>;
}

const isPublic = (listing: ListingRecord) =>
  !listing.hidden && (listing.status === 'open' || listing.status === 'closed');

export class SavedService {
  constructor(
    private readonly deps: {
      tx: TransactionRunner;
      events: EventPublisher;
      saved: SavedRepository;
      listings: ListingRepository;
      clock: Clock;
    },
  ) {}

  /** Only a listing the public may see can be saved. */
  async save(userId: string, opportunityId: string): Promise<void> {
    const listing = await this.deps.listings.find(null, opportunityId);
    if (!listing || !isPublic(listing)) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    await this.deps.saved.save(userId, opportunityId, this.deps.clock.now());
    // For the activation metric (PP1.13-S01a); a repeated save is harmless there.
    await this.deps.tx.run((t) =>
      this.deps.events.publish(t, { type: 'OpportunitySaved', payload: { userId, opportunityId } }),
    );
  }

  remove(userId: string, opportunityId: string): Promise<void> {
    return this.deps.saved.remove(userId, opportunityId);
  }

  async list(userId: string, tz: string | undefined): Promise<SavedOpportunityDto[]> {
    const rows = await this.deps.saved.list(userId);
    const listings = new Map(
      (await this.deps.listings.findMany(rows.map((r) => r.opportunityId))).map((l) => [l.id, l]),
    );
    const zone = viewerZone(tz);
    const now = this.deps.clock.now();
    return rows.map(({ opportunityId: id, savedAt }) => {
      const listing = listings.get(id);
      const at = savedAt.toISOString();
      return listing && isPublic(listing)
        ? { id, available: true, savedAt: at, listing: toSummary(listing, zone, now) }
        : { id, available: false, savedAt: at };
    });
  }

  includeUnverified(userId: string): Promise<boolean> {
    return this.deps.saved.includeUnverified(userId);
  }

  setIncludeUnverified(userId: string, value: boolean): Promise<void> {
    return this.deps.saved.setIncludeUnverified(userId, value);
  }

  /** The P1.8 port (OpportunityPicksQuery). Built fresh, so a changed preference shows at once. */
  async forUser(userId: string): Promise<OpportunityPickDto[]> {
    const { saved, listings, clock } = this.deps;
    const codes = await saved.codes(userId);
    if (codes.length === 0) return [];
    const now = clock.now();
    const verifiedOnly = !(await saved.includeUnverified(userId));
    const ids = await saved.pickCandidates(codes, verifiedOnly, now, CANDIDATES);
    const confirmed = (l: ListingRecord) =>
      !l.isRolling && l.deadlineAt !== null && !l.unconfirmedFields.includes('deadline');
    return (await listings.findMany(ids))
      .filter((l) => isOpen(l, now) && !l.hidden && l.reviewState === 'normal')
      .sort((a, b) => {
        if (confirmed(a) !== confirmed(b)) return confirmed(a) ? -1 : 1;
        const byDeadline = (a.deadlineAt?.getTime() ?? 0) - (b.deadlineAt?.getTime() ?? 0);
        return confirmed(a) && byDeadline !== 0
          ? byDeadline
          : b.createdAt.getTime() - a.createdAt.getTime();
      })
      .slice(0, PICKS)
      .map((l) => ({ id: l.id, title: l.title }));
  }
}
