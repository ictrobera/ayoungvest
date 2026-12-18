import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { databaseOf, insensitive } from '../../shared/infrastructure/prisma.js';
import { auditService } from '../audit/index.js';
import { listingCases } from '../moderation/index.js';
import { englishLabels, searchLimit, searchStore } from '../search/index.js';

import { CurationService } from './application/curation.service.js';
import { HubService } from './application/hub.service.js';
import { ListingLifecycleService } from './application/listing-lifecycle.service.js';
import { OpportunityMetaService } from './application/meta.service.js';
import { SavedService } from './application/saved.service.js';
import { SourcesService } from './application/sources.service.js';
import { VerificationService } from './application/verification.service.js';
import { curationRoutes } from './http/curation.routes.js';
import { hubRoutes } from './http/hub.routes.js';
import { lifecycleRoutes } from './http/lifecycle.routes.js';
import { metaRoutes } from './http/meta.routes.js';
import { savedRoutes } from './http/saved.routes.js';
import { sourcesRoutes } from './http/sources.routes.js';
import { verificationRoutes } from './http/verification.routes.js';
import { opportunitySearchMysql } from './infrastructure/opportunity-search.mysql.js';
import { opportunitySearchPg } from './infrastructure/opportunity-search.pg.js';
import { PrismaListingRepository } from './infrastructure/prisma-listing.repository.js';
import { PrismaSavedRepository } from './infrastructure/prisma-saved.repository.js';
import { PrismaSourceRepository } from './infrastructure/prisma-source.repository.js';
import { PrismaVerificationRepository } from './infrastructure/prisma-verification.repository.js';

// Opportunity Hub module (PP1.10): listings curated from registered sources (S02), sources and
// verification (S03), the public hub (S04). The rules are in domain/. Other modules use only
// what is exported here.

/** What the curation services need: also built by the import command, without HTTP. */
export type CoreDeps = Pick<Container, 'prisma' | 'tx' | 'events' | 'clock' | 'displayNames'> & {
  config: Pick<Container['config'], 'REQUIRE_SECOND_CURATOR'>;
};

export function curationService(container: CoreDeps): CurationService {
  return new CurationService({
    listings: new PrismaListingRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    cases: listingCases(container),
  });
}

export function listingLifecycleService(container: CoreDeps): ListingLifecycleService {
  return new ListingLifecycleService({
    listings: new PrismaListingRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    cases: listingCases(container),
  });
}

export function sourcesService(container: CoreDeps): SourcesService {
  return new SourcesService({
    sources: new PrismaSourceRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

export function verificationService(container: CoreDeps): VerificationService {
  return new VerificationService({
    verifications: new PrismaVerificationRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    requireSecondCurator: container.config.REQUIRE_SECOND_CURATOR,
  });
}

/** The public Hub (S04a): search, the listing page and the search index. */
export function hubService(container: Container): HubService {
  return new HubService({
    listings: new PrismaListingRepository(container.prisma),
    // The raw-SQL adapter for the client's database (PP1.14-Y3, D-656).
    search: (databaseOf(container.prisma) === 'mysql'
      ? opportunitySearchMysql
      : opportunitySearchPg)(container.prisma),
    index: searchStore(container),
    labels: englishLabels,
    clock: container.clock,
  });
}

export type { ListingLifecycleService } from './application/listing-lifecycle.service.js';

/** Saved listings, the preference and the empty-feed picks (S04b; picks implement P1.8's port). */
export function savedService(container: Container): SavedService {
  return new SavedService({
    tx: container.tx,
    events: container.events,
    saved: new PrismaSavedRepository(container.prisma),
    listings: new PrismaListingRepository(container.prisma),
    clock: container.clock,
  });
}

/** Link previews and the sitemap (S05b). */
export function opportunityMetaService(container: Container): OpportunityMetaService {
  return new OpportunityMetaService({
    listings: new PrismaListingRepository(container.prisma),
    labels: englishLabels,
    clock: container.clock,
    defaultImageUrl: `${container.config.APP_ORIGIN}/og-default.png`,
    appOrigin: container.config.APP_ORIGIN,
    indexable: async (now, limit) =>
      container.prisma.opportunity.findMany({
        where: {
          status: 'open',
          hidden: false,
          reviewState: 'normal',
          verificationStatus: 'verified',
          OR: [{ isRolling: true }, { deadlineAt: { gt: now } }],
        },
        select: { id: true, updatedAt: true },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        take: limit,
      }),
  });
}

/** Events after which a listing's search document is written again or removed (S04a). */
const INDEX_EVENTS = [
  'OpportunityUpdated',
  'OpportunityPublished',
  'OpportunityClosed',
  'OpportunityArchived',
  'OpportunityUnpublished',
  'OpportunityHiddenChanged',
  'OpportunityVerificationChanged',
] as const;

export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const hub = hubService(container);
  for (const type of INDEX_EVENTS) {
    registry.on(type, (event) => hub.index(event.payload.opportunityId));
  }
}

/** The seed import (S05a): what the command needs, from a database connection. */
export function opportunityImport(deps: CoreDeps) {
  return {
    sources: sourcesService(deps),
    curation: curationService(deps),
    lifecycle: listingLifecycleService(deps),
    verification: verificationService(deps),
    lookup: {
      sources: async () => {
        const rows = await deps.prisma.opportunitySource.findMany({ include: { domains: true } });
        return new Map(
          rows.map((r) => [
            r.name.toLowerCase(),
            { id: r.id, permittedUse: r.permittedUse, domains: r.domains.map((d) => d.domain) },
          ]),
        );
      },
      usedUrls: async () =>
        new Set(
          (
            await deps.prisma.opportunity.findMany({
              where: { status: { in: ['open', 'draft'] } },
              select: { sourceUrlNormalized: true },
            })
          ).map((r) => r.sourceUrlNormalized),
        ),
    },
    sourceIdByName: async (name: string) =>
      (
        await deps.prisma.opportunitySource.findFirst({
          where: { name: { equals: name, ...insensitive() } },
          select: { id: true },
        })
      )?.id ?? null,
    setLastChecked: async (id: string, at: Date) => {
      await deps.prisma.opportunity.update({ where: { id }, data: { lastCheckedAt: at } });
    },
  };
}

export {
  planImport,
  commitImport,
  type Row,
  type ImportPlan,
} from './application/import.service.js';

export function register(container: Container, router: Router): void {
  const curation = curationService(container);
  router.use(curationRoutes(curation));
  router.use(lifecycleRoutes({ lifecycle: listingLifecycleService(container), curation }));
  router.use(sourcesRoutes(sourcesService(container)));
  router.use(verificationRoutes({ verification: verificationService(container), curation }));
  // Before the Hub routes, so /opportunities/:id/meta is never taken for a listing id.
  router.use(metaRoutes(opportunityMetaService(container)));
  router.use(hubRoutes({ hub: hubService(container), limit: searchLimit(container) }));
  router.use(savedRoutes(savedService(container)));
}

/**
 * Closed listings closed before the cutoff go for good (PP1.12-S05c; 3 years): their tags, saved
 * rows and checks follow (database cascade), and their search documents. A bounded batch.
 */
export async function purgeClosedListings(
  container: Pick<Container, 'prisma'>,
  cutoff: Date,
): Promise<number> {
  const rows = await container.prisma.opportunity.findMany({
    where: { status: 'closed', closedAt: { lt: cutoff } },
    select: { id: true },
    take: 200,
  });
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return 0;
  await container.prisma.$transaction([
    container.prisma.searchDocument.deleteMany({
      where: { entityType: 'opportunity', entityId: { in: ids } },
    }),
    container.prisma.opportunity.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return ids.length;
}
