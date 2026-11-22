import type { OpportunitySourceInput, PermittedUse } from '@ayoungvest/shared';

import { ConflictError, NotFoundError } from '../../../shared/application/errors.js';
import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';

import type { Audit } from './ports.js';

// The sources register (PP1.10-S03a; C-6, LEG-05, TRS-06; D-422 A-3). Curators and admins
// (checked by the routes) register a website or organization with its domains and what its terms
// permit, from the sources page or inline from the listing form (the same endpoint). A domain
// belongs to one source only. Marking a source "not permitted" moves its open listings back to
// drafts in the same transaction, tells the other curators and is audited; switching it back
// republishes nothing (A-9).

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    OpportunityUnpublished: { opportunityId: string; reason: 'source_not_permitted' };
    OpportunitySourceNotPermitted: { sourceId: string; actorId: string; listingCount: number };
  }
}

export type SourceData = {
  name: string;
  domains: string[];
  permittedUse: PermittedUse;
  termsUrl: string | null;
  termsNote: string | null;
  /** `YYYY-MM-DD`. */
  termsCheckedAt: string | null;
};

export type SourceRecord = SourceData & {
  id: string;
  listingCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export interface SourceRepository {
  list(q: string | null): Promise<SourceRecord[]>;
  find(tx: Tx | null, id: string): Promise<SourceRecord | null>;
  /** Of `domains`, those registered to a source other than `exceptId`. */
  takenDomains(tx: Tx, domains: string[], exceptId: string | null): Promise<string[]>;
  create(tx: Tx, id: string, data: SourceData, by: string, at: Date): Promise<void>;
  update(tx: Tx, id: string, data: SourceData): Promise<void>;
  /** Moves the source's open listings back to drafts; returns their ids. */
  unpublishOpen(tx: Tx, sourceId: string, by: string): Promise<string[]>;
}

type Input = OpportunitySourceInput & SourceData;

export class SourcesService {
  constructor(
    private readonly deps: {
      sources: SourceRepository;
      audit: Audit;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  list(q: string | null): Promise<SourceRecord[]> {
    return this.deps.sources.list(q);
  }

  async get(id: string): Promise<SourceRecord> {
    const source = await this.deps.sources.find(null, id);
    if (!source) throw new NotFoundError('SOURCE_NOT_FOUND');
    return source;
  }

  async create(actor: Actor, input: Input): Promise<string> {
    const id = this.deps.newId();
    await this.deps.tx.run(async (t) => {
      await this.checkDomains(t, input.domains, null);
      await this.deps.sources.create(t, id, input, actor.userId!, this.deps.clock.now());
      await this.deps.audit.record(t, {
        actor,
        action: 'opportunity.source.create',
        targetType: 'opportunity_source',
        targetId: id,
        metadata: { permittedUse: input.permittedUse, domains: input.domains.length },
      });
    });
    return id;
  }

  async update(actor: Actor, id: string, input: Input): Promise<void> {
    const { sources, audit, events } = this.deps;
    await this.deps.tx.run(async (t) => {
      const before = await sources.find(t, id);
      if (!before) throw new NotFoundError('SOURCE_NOT_FOUND');
      await this.checkDomains(t, input.domains, id);
      await sources.update(t, id, input);
      const comparable = (value: unknown) =>
        JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
      const changed = (Object.keys(input) as (keyof SourceData)[]).filter(
        (key) => comparable(before[key]) !== comparable(input[key]),
      );
      await audit.record(t, {
        actor,
        action: 'opportunity.source.update',
        targetType: 'opportunity_source',
        targetId: id,
        metadata: { fields: changed, permittedUse: input.permittedUse },
      });
      if (input.permittedUse !== 'not_permitted' || before.permittedUse === 'not_permitted') return;
      const unpublished = await sources.unpublishOpen(t, id, actor.userId!);
      for (const opportunityId of unpublished) {
        await audit.record(t, {
          actor,
          action: 'opportunity.listing.unpublish',
          targetType: 'opportunity',
          targetId: opportunityId,
          metadata: { reason: 'source_not_permitted', sourceId: id },
        });
        await events.publish(t, {
          type: 'OpportunityUnpublished',
          payload: { opportunityId, reason: 'source_not_permitted' },
        });
      }
      await events.publish(t, {
        type: 'OpportunitySourceNotPermitted',
        payload: { sourceId: id, actorId: actor.userId!, listingCount: unpublished.length },
      });
    });
  }

  private async checkDomains(t: Tx, domains: string[], exceptId: string | null) {
    const taken = await this.deps.sources.takenDomains(t, domains, exceptId);
    if (taken.length > 0) throw new ConflictError('SOURCE_DOMAIN_TAKEN', { domains: taken });
  }
}
