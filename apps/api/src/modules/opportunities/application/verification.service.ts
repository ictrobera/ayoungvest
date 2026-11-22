import type { CheckMethod, SpotCheckResult } from '@ayoungvest/shared';

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../shared/application/errors.js';
import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';

import type { Audit } from './ports.js';

// Verification (PP1.10-S03b; OPP-01, TRS-06; D-422). Any curator or admin (checked by the routes)
// verifies a listing with a check method and a short note; each verification is kept, and the
// latest date drives the "Verified by curators on <date>" label. Verifying also counts as checking
// the listing against its source. With REQUIRE_SECOND_CURATOR, nobody verifies a listing they
// created or last edited. A curator may take the label away again with a reason; a key-field edit
// does it automatically (S02a). Admins list verifications by curator and spot-check them.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    OpportunityVerificationChanged: { opportunityId: string; verified: boolean };
  }
}

export type VerificationRow = {
  id: string;
  opportunityId: string;
  title: string;
  curatorId: string;
  curatorName: string | null;
  method: CheckMethod;
  note: string;
  createdAt: Date;
  spotCheck: { result: SpotCheckResult; at: Date } | null;
};

export interface VerificationRepository {
  /** Who created and last edited the listing, and whether it is verified; null if none. */
  listing(
    tx: Tx,
    id: string,
  ): Promise<{ createdBy: string; updatedBy: string; verified: boolean } | null>;
  verify(
    tx: Tx,
    entry: {
      id: string;
      opportunityId: string;
      curatorId: string;
      method: CheckMethod;
      note: string;
    },
    at: Date,
  ): Promise<void>;
  unverify(tx: Tx, opportunityId: string): Promise<void>;
  /** Newest first; `after` is the last row of the previous page. */
  list(
    curatorId: string | null,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<VerificationRow[]>;
  /** False when there is no such verification. */
  spotCheck(
    tx: Tx,
    id: string,
    check: { result: SpotCheckResult; by: string; at: Date },
  ): Promise<{ opportunityId: string } | null>;
}

export class VerificationService {
  constructor(
    private readonly deps: {
      verifications: VerificationRepository;
      audit: Audit;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      requireSecondCurator: boolean;
    },
  ) {}

  async verify(actor: Actor, opportunityId: string, input: { method: CheckMethod; note: string }) {
    const { verifications, audit, events, clock } = this.deps;
    await this.deps.tx.run(async (t) => {
      const listing = await verifications.listing(t, opportunityId);
      if (!listing) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      const own = listing.createdBy === actor.userId || listing.updatedBy === actor.userId;
      if (this.deps.requireSecondCurator && own)
        throw new ForbiddenError('SECOND_CURATOR_REQUIRED');
      const id = this.deps.newId();
      await verifications.verify(
        t,
        { id, opportunityId, curatorId: actor.userId!, ...input },
        clock.now(),
      );
      await audit.record(t, {
        actor,
        action: 'opportunity.verification.verify',
        targetType: 'opportunity',
        targetId: opportunityId,
        metadata: { method: input.method, verificationId: id, again: listing.verified },
      });
      await events.publish(t, {
        type: 'OpportunityVerificationChanged',
        payload: { opportunityId, verified: true },
      });
    });
  }

  async unverify(actor: Actor, opportunityId: string, reason: string) {
    const { verifications, audit, events } = this.deps;
    await this.deps.tx.run(async (t) => {
      const listing = await verifications.listing(t, opportunityId);
      if (!listing) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      if (!listing.verified)
        throw new ConflictError('OPPORTUNITY_STATE_CONFLICT', { verified: false });
      await verifications.unverify(t, opportunityId);
      await audit.record(t, {
        actor,
        action: 'opportunity.verification.unverify',
        targetType: 'opportunity',
        targetId: opportunityId,
        reason,
      });
      await events.publish(t, {
        type: 'OpportunityVerificationChanged',
        payload: { opportunityId, verified: false },
      });
    });
  }

  list(curatorId: string | null, after: { at: Date; id: string } | null, limit: number) {
    return this.deps.verifications.list(curatorId, after, limit);
  }

  /** Admins only (checked by the route); a later spot check replaces the earlier one. */
  async spotCheck(
    actor: Actor,
    id: string,
    input: { result: SpotCheckResult; note?: string | undefined },
  ) {
    await this.deps.tx.run(async (t) => {
      const checked = await this.deps.verifications.spotCheck(t, id, {
        result: input.result,
        by: actor.userId!,
        at: this.deps.clock.now(),
      });
      if (!checked) throw new NotFoundError('VERIFICATION_NOT_FOUND');
      await this.deps.audit.record(t, {
        actor,
        action: 'opportunity.verification.spot_check',
        targetType: 'opportunity_verification',
        targetId: id,
        ...(input.note ? { reason: input.note } : {}),
        metadata: { result: input.result, opportunityId: checked.opportunityId },
      });
    });
  }
}
