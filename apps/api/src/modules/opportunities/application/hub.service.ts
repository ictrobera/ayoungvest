import {
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_CAP,
  countryName,
  isValidCode,
  type OpportunityDto,
  type OpportunitySummaryDto,
  type OpportunityType,
  type PublicOpportunityQuery,
  type SearchPageDto,
} from '@ayoungvest/shared';

import { NotFoundError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { deadlineLabel, isOpen } from '../domain/deadline.js';
import { fieldView } from '../domain/not-stated.js';

import type { ListingRecord, ListingRepository } from './ports.js';

// The public Hub (PP1.10-S04a; OPP-02–05; D-422 A-4). Visitors and members search open listings
// (or closed ones on request) and open any open or closed one; hidden, draft and archived listings
// are "not found" to the public. What readers see is worked out from the clock: past its deadline
// a listing reads as closed even before the close job runs (OPP-03a). Deadlines are labelled in
// the viewer's zone (Addis Ababa when unknown). Each field reaches the reader as its value,
// "Unconfirmed" or "Not stated by source" (OPP-04).

const DEFAULT_ZONE = 'Africa/Addis_Ababa';

export type HubFilters = {
  q: string | null;
  types: string[];
  sectors: string[];
  stages: string[];
  geographies: string[];
  deadlineWithinDays: number | null;
  status: 'open' | 'closed' | 'all';
  verifiedOnly: boolean;
  now: Date;
};

export interface HubSearchStore {
  search(
    filters: HubFilters,
    page: { limit: number; offset: number; countCap: number },
  ): Promise<{ ids: string[]; total: number }>;
}

/** The search index's store (the search module's, PP1.9-S01). */
export type OpportunityDocument = {
  entityType: 'opportunity';
  entityId: string;
  audience: 'public';
  publicText: string;
  memberText: string;
  sortNewest: Date | null;
  sortActive: Date | null;
  sortFollowed: number;
  archived: boolean;
};
export interface IndexStore {
  upsert(doc: OpportunityDocument, at: Date): Promise<void>;
  remove(entityType: 'opportunity', entityId: string): Promise<void>;
}

export type Labels = (group: string, code: string) => string;

/** A zone the runtime knows, or the default. */
export function viewerZone(tz: string | undefined): string {
  if (!tz) return DEFAULT_ZONE;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_ZONE;
  }
}

const geographyLabel = (labels: Labels, code: string) =>
  /^[A-Z]{2}$/.test(code) ? countryName(code) : labels('geographyRegions', code);

export class HubService {
  constructor(
    private readonly deps: {
      listings: ListingRepository;
      search: HubSearchStore;
      index: IndexStore;
      labels: Labels;
      clock: Clock;
    },
  ) {}

  /** Writes or deletes the listing's search document; repeating it is harmless. */
  async index(id: string): Promise<void> {
    const { listings, index, labels, clock } = this.deps;
    const listing = await listings.find(null, id);
    if (!listing || listing.hidden || !['open', 'closed'].includes(listing.status)) {
      await index.remove('opportunity', id);
      return;
    }
    const text = [
      listing.title,
      listing.organizationName,
      labels('opportunityTypes', listing.type),
      ...listing.sectors.map((code) => labels('sectors', code)),
      ...listing.stages.map((code) => labels('projectStages', code)),
      ...listing.eligibleGeography.map((code) => geographyLabel(labels, code)),
      listing.description,
      listing.eligibility,
      listing.benefits,
    ]
      .filter((part): part is string => !!part)
      .join(' ');
    await index.upsert(
      {
        entityType: 'opportunity',
        entityId: id,
        audience: 'public',
        publicText: text,
        memberText: text,
        sortNewest: listing.createdAt,
        sortActive: listing.deadlineAt,
        sortFollowed: 0,
        archived: listing.status === 'closed',
      },
      clock.now(),
    );
  }

  async search(query: PublicOpportunityQuery): Promise<SearchPageDto<OpportunitySummaryDto>> {
    const now = this.deps.clock.now();
    const offset = (query.page - 1) * SEARCH_PAGE_SIZE;
    const { ids, total } = await this.deps.search.search(
      {
        q: query.q || null,
        types: query.types ?? [],
        sectors: query.sectors ?? [],
        stages: query.stages ?? [],
        geographies: query.geographies ?? [],
        deadlineWithinDays: query.deadlineWithinDays ?? null,
        status: query.status,
        verifiedOnly: query.verifiedOnly === 'true',
        now,
      },
      { limit: SEARCH_PAGE_SIZE, offset, countCap: SEARCH_RESULT_CAP + 1 },
    );
    const zone = viewerZone(query.tz);
    const rows = await this.deps.listings.findMany(ids);
    return {
      data: rows.map((row) => toSummary(row, zone, now)),
      total: total > SEARCH_RESULT_CAP ? '500+' : total,
      page: query.page,
    };
  }

  /** A-4: open and closed listings only; anything else is the generic "not found". */
  async get(id: string, tz: string | undefined): Promise<OpportunityDto> {
    const listing = await this.deps.listings.find(null, id);
    if (!listing || listing.hidden || !['open', 'closed'].includes(listing.status)) {
      throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    }
    return toDetail(listing, viewerZone(tz), this.deps.clock.now());
  }
}

export function toSummary(row: ListingRecord, zone: string, now: Date): OpportunitySummaryDto {
  const unconfirmed = (field: string) => row.unconfirmedFields.includes(field);
  return {
    id: row.id,
    title: row.title,
    organizationName: row.organizationName,
    type: (isValidCode('opportunityTypes', row.type) ? row.type : 'program') as OpportunityType,
    eligibleGeography: fieldView(row.eligibleGeography, unconfirmed('eligibleGeography')),
    sectors: row.sectors,
    stages: row.stages,
    status: isOpen(row, now) ? 'open' : 'closed',
    deadline: {
      at: row.deadlineAt?.toISOString() ?? null,
      timezone: row.deadlineTimezone,
      dateOnly: row.deadlineDateOnly,
      unconfirmed: unconfirmed('deadline'),
      label: deadlineLabel(
        {
          deadlineAt: row.status === 'closed' ? (row.closedAt ?? now) : row.deadlineAt,
          isRolling: row.isRolling && row.status !== 'closed',
          unconfirmed: unconfirmed('deadline'),
        },
        zone,
        now,
      ),
    },
    verification: {
      verified: row.verificationStatus === 'verified',
      verifiedAt: row.verifiedAt?.toISOString() ?? null,
    },
    underReview: row.reviewState === 'under_review',
    lastCheckedAt: row.lastCheckedAt.toISOString(),
  };
}

function toDetail(row: ListingRecord, zone: string, now: Date): OpportunityDto {
  const unconfirmed = (field: string) => row.unconfirmedFields.includes(field);
  return {
    ...toSummary(row, zone, now),
    sourceUrl: row.sourceUrl,
    applicationUrl: fieldView(row.applicationUrl, unconfirmed('applicationUrl')),
    description: fieldView(row.description, false),
    eligibility: fieldView(row.eligibility, unconfirmed('eligibility')),
    benefits: fieldView(row.benefits, unconfirmed('benefits')),
    requirements: fieldView(row.requirements, unconfirmed('requirements')),
    publicationDate: fieldView(row.publicationDate, unconfirmed('publicationDate')),
    fullTextPermitted: row.sourcePermittedUse === 'full_text_permitted',
    closedAt: row.closedAt?.toISOString() ?? null,
  };
}
