import type { OpportunityMetaDto } from '@ayoungvest/shared';

import type { Clock } from '../../../shared/domain/clock.js';
import { isOpen } from '../domain/deadline.js';

import type { Labels } from './hub.service.js';
import type { ListingRecord, ListingRepository } from './ports.js';

// Link previews and the sitemap (PP1.10-S05b; D-422 "Indexing and previews", A-7, D-430). Open,
// verified listings not under review are indexable (and in the sitemap). Open unverified ones keep
// a preview, labelled "Not yet verified", but are noindex. Closed and "Under review" listings are
// noindex without a rich preview; hidden, draft and archived ones get the generic answer. The
// preview shows the title, organization, type, the deadline (with "unconfirmed" when so) and the
// verification label; the description is cut to 200 characters. English only, like the index.

const SNIPPET = 200;
const SITEMAP_MAX = 5_000;

const day = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: zone,
  }).format(at);
const zoneName = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value ?? zone;
const time = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(
    at,
  );

/** "Deadline: 30 Nov 2026 (end of day, EAT)", "Deadline: 15 Dec 2026, 17:00 EAT", "Rolling deadline". */
export function deadlineText(listing: ListingRecord): string {
  if (listing.isRolling || !listing.deadlineAt || !listing.deadlineTimezone)
    return 'Rolling deadline';
  if (listing.unconfirmedFields.includes('deadline')) return 'Deadline unconfirmed';
  const zone = listing.deadlineTimezone;
  const at = listing.deadlineAt;
  return listing.deadlineDateOnly
    ? `Deadline: ${day(at, zone)} (end of day, ${zoneName(at, zone)})`
    : `Deadline: ${day(at, zone)}, ${time(at, zone)} ${zoneName(at, zone)}`;
}

export function verificationText(listing: ListingRecord): string {
  return listing.verificationStatus === 'verified' && listing.verifiedAt
    ? `Verified by curators on ${day(listing.verifiedAt, 'Africa/Addis_Ababa')}`
    : 'Not yet verified — check the official source before applying.';
}

const GENERIC: OpportunityMetaDto = { preview: 'none' };

export class OpportunityMetaService {
  constructor(
    private readonly deps: {
      listings: ListingRepository;
      labels: Labels;
      clock: Clock;
      defaultImageUrl: string;
      appOrigin: string;
      /** Open, verified, unhidden, normal-review listings with their last change (sitemap). */
      indexable: (now: Date, limit: number) => Promise<{ id: string; updatedAt: Date }[]>;
    },
  ) {}

  async get(id: string): Promise<OpportunityMetaDto> {
    const listing = await this.deps.listings.find(null, id);
    if (!listing || listing.hidden) return GENERIC;
    const now = this.deps.clock.now();
    if (!isOpen(listing, now) || listing.reviewState !== 'normal') return GENERIC;
    const description = listing.description
      ? listing.description.length > SNIPPET
        ? `${listing.description.slice(0, SNIPPET - 1).trimEnd()}…`
        : listing.description
      : null;
    return {
      preview: listing.verificationStatus === 'verified' ? 'indexable' : 'preview_only',
      title: listing.title,
      organizationName: listing.organizationName,
      type: this.deps.labels('opportunityTypes', listing.type),
      deadline: deadlineText(listing),
      verification: verificationText(listing),
      description,
      imageUrl: this.deps.defaultImageUrl,
    };
  }

  /** The opportunities sitemap (A-7, D-430): indexable listings only. */
  async sitemap(): Promise<string> {
    const rows = await this.deps.indexable(this.deps.clock.now(), SITEMAP_MAX);
    const urls = rows.map(
      (r) =>
        `  <url><loc>${this.deps.appOrigin}/opportunities/${r.id}</loc><lastmod>${r.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`,
    );
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls,
      '</urlset>',
      '',
    ].join('\n');
  }
}
