import type { CurationSaveInput, OpportunityFields } from '@ayoungvest/shared';

import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared/application/errors.js';
import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { toLocalDeadline, toUtcInstant } from '../domain/deadline.js';
import { isKeyFieldChange } from '../domain/key-fields.js';
import { normalizeSourceUrl } from '../domain/source-url.js';

import type {
  Audit,
  CurationFilter,
  ListingData,
  ListingRecord,
  ListingCases,
  ListingRepository,
} from './ports.js';

// Curation of listings (PP1.10-S02a; OPP-01, OPP-02, OPP-04, TRS-06; D-422). Curators and admins
// (checked by the routes) create drafts and edit listings in any state, with every field each
// time. A source URL already used by an open or draft listing needs a reason to save anyway
// (kept in the audit log). Editing a key field of a verified listing makes it unverified again;
// marking fields unconfirmed or confirmed is audited one by one. Publishing and the other state
// changes come in S02b; source registration is enforced at publishing. An edit is published as
// OpportunityUpdated, so the search index follows it (S04a).

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    OpportunityUpdated: { opportunityId: string };
  }
}

const STALE_DAYS = 30;

type Fields = OpportunityFields;

/** The fields as the curator entered them, from the stored listing. */
export function fieldsOf(record: ListingData): Fields {
  return {
    title: record.title,
    organizationName: record.organizationName,
    type: record.type,
    sourceId: record.sourceId,
    sourceUrl: record.sourceUrl,
    applicationUrl: record.applicationUrl,
    eligibleGeography: record.eligibleGeography,
    sectors: record.sectors,
    stages: record.stages,
    rolling: record.isRolling,
    deadline:
      record.deadlineAt && record.deadlineTimezone
        ? toLocalDeadline(record.deadlineAt, record.deadlineTimezone, record.deadlineDateOnly)
        : null,
    deadlineTimezone: record.deadlineTimezone,
    publicationDate: record.publicationDate,
    description: record.description,
    eligibility: record.eligibility,
    benefits: record.benefits,
    requirements: record.requirements,
    unconfirmedFields: record.unconfirmedFields as Fields['unconfirmedFields'],
  };
}

function toData(fields: Fields): ListingData {
  const deadline =
    fields.deadline && fields.deadlineTimezone
      ? toUtcInstant(fields.deadline, fields.deadlineTimezone)
      : null;
  return {
    title: fields.title,
    organizationName: fields.organizationName,
    type: fields.type,
    sourceId: fields.sourceId,
    sourceUrl: fields.sourceUrl,
    sourceUrlNormalized: normalizeSourceUrl(fields.sourceUrl),
    applicationUrl: fields.applicationUrl,
    description: fields.description,
    eligibility: fields.eligibility,
    benefits: fields.benefits,
    requirements: fields.requirements,
    deadlineAt: deadline?.at ?? null,
    deadlineTimezone: deadline ? fields.deadlineTimezone : null,
    deadlineDateOnly: deadline?.dateOnly ?? false,
    isRolling: fields.rolling,
    publicationDate: fields.publicationDate,
    unconfirmedFields: [...fields.unconfirmedFields].sort(),
    eligibleGeography: fields.eligibleGeography,
    sectors: fields.sectors,
    stages: fields.stages,
  };
}

/** The names of the fields that differ (no values: the audit log keeps no content). */
function changedFields(before: Fields, after: Fields): string[] {
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(Array.isArray(a) ? [...a].sort() : a) ===
    JSON.stringify(Array.isArray(b) ? [...b].sort() : b);
  return (Object.keys(after) as (keyof Fields)[]).filter((key) => !same(before[key], after[key]));
}

export class CurationService {
  constructor(
    private readonly deps: {
      listings: ListingRepository;
      audit: Audit;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      cases?: ListingCases;
    },
  ) {}

  async get(id: string): Promise<ListingRecord> {
    const record = await this.deps.listings.find(null, id);
    if (!record) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    return record;
  }

  list(
    filter: Omit<CurationFilter, 'checkedBefore'> & { stale?: boolean },
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<ListingRecord[]> {
    const { stale, ...rest } = filter;
    const checkedBefore = stale
      ? new Date(this.deps.clock.now().getTime() - STALE_DAYS * 86_400_000)
      : undefined;
    return this.deps.listings.list(
      { ...rest, ...(checkedBefore ? { checkedBefore } : {}) },
      after,
      limit,
    );
  }

  /** Creates a draft (id null) or replaces a listing's fields. Returns the listing's id. */
  async save(actor: Actor, id: string | null, input: CurationSaveInput & { fields: Fields }) {
    const { listings, audit, clock } = this.deps;
    const data = toData(input.fields);
    const reason = input.duplicateOverrideReason;
    const by = actor.userId!;
    return this.deps.tx.run(async (t) => {
      const before = id ? await listings.find(t, id) : null;
      if (id && !before) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      if (data.sourceId && !(await listings.sourceExists(t, data.sourceId))) {
        throw new ValidationError({ 'fields.sourceId': ['SOURCE_NOT_FOUND'] });
      }
      let duplicateOf: string[] = [];
      if (!before || before.sourceUrlNormalized !== data.sourceUrlNormalized) {
        const matches = await listings.duplicates(t, data.sourceUrlNormalized, id);
        if (matches.length > 0 && !reason) {
          throw new ConflictError('DUPLICATE_SOURCE_URL', { matches });
        }
        duplicateOf = matches.map((m) => m.id);
      }
      const duplicate =
        duplicateOf.length > 0 ? { reason: reason!, metadata: { duplicateOf } } : null;

      if (!before) {
        const newId = this.deps.newId();
        await listings.create(t, newId, data, by, clock.now());
        await audit.record(t, {
          actor,
          action: 'opportunity.listing.create',
          targetType: 'opportunity',
          targetId: newId,
          ...(duplicate ?? {}),
        });
        return newId;
      }

      const target = { actor, targetType: 'opportunity', targetId: before.id } as const;
      const changed = changedFields(fieldsOf(before), fieldsOf(data));
      const reset = before.verificationStatus === 'verified' && isKeyFieldChange(before, data);
      await listings.update(t, before.id, data, by, { resetVerification: reset });
      await audit.record(t, {
        ...target,
        action: 'opportunity.listing.update',
        ...(duplicate?.reason ? { reason: duplicate.reason } : {}),
        metadata: { fields: changed, ...(duplicate?.metadata ?? {}) },
      });
      if (reset) await audit.record(t, { ...target, action: 'opportunity.verification.reset' });
      for (const field of data.unconfirmedFields.filter(
        (f) => !before.unconfirmedFields.includes(f),
      )) {
        await audit.record(t, {
          ...target,
          action: 'opportunity.field.unconfirmed',
          metadata: { field },
        });
      }
      for (const field of before.unconfirmedFields.filter(
        (f) => !data.unconfirmedFields.includes(f),
      )) {
        await audit.record(t, {
          ...target,
          action: 'opportunity.field.confirmed',
          metadata: { field },
        });
      }
      await this.deps.events.publish(t, {
        type: 'OpportunityUpdated',
        payload: { opportunityId: before.id },
      });
      return before.id;
    });
  }

  /** OPP-02: the curator checked the listing against its source today. */
  async markChecked(actor: Actor, id: string): Promise<void> {
    await this.deps.tx.run(async (t) => {
      if (!(await this.deps.listings.find(t, id))) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
      await this.deps.listings.markChecked(t, id, actor.userId!, this.deps.clock.now());
      await this.deps.audit.record(t, {
        actor,
        action: 'opportunity.listing.mark_checked',
        targetType: 'opportunity',
        targetId: id,
      });
      await this.deps.cases?.closeForListing(t, actor, id, 'mark_checked', null);
    });
  }
}
