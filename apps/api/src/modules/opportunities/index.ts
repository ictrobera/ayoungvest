import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';
import { englishLabels, searchLimit, searchStore } from '../search/index.js';

import { CurationService } from './application/curation.service.js';
import { HubService } from './application/hub.service.js';
import { ListingLifecycleService } from './application/listing-lifecycle.service.js';
import { SavedService } from './application/saved.service.js';
import { SourcesService } from './application/sources.service.js';
import { VerificationService } from './application/verification.service.js';
import { curationRoutes } from './http/curation.routes.js';
import { hubRoutes } from './http/hub.routes.js';
import { lifecycleRoutes } from './http/lifecycle.routes.js';
import { savedRoutes } from './http/saved.routes.js';
import { sourcesRoutes } from './http/sources.routes.js';
import { verificationRoutes } from './http/verification.routes.js';
import { opportunitySearchPg } from './infrastructure/opportunity-search.pg.js';
import { PrismaListingRepository } from './infrastructure/prisma-listing.repository.js';
import { PrismaSavedRepository } from './infrastructure/prisma-saved.repository.js';
import { PrismaSourceRepository } from './infrastructure/prisma-source.repository.js';
import { PrismaVerificationRepository } from './infrastructure/prisma-verification.repository.js';

// Opportunity Hub module (PP1.10): listings curated from registered sources (S02), sources and
// verification (S03), the public hub (S04). The rules are in domain/. Other modules use only
// what is exported here.

export function curationService(container: Container): CurationService {
  return new CurationService({
    listings: new PrismaListingRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

export function listingLifecycleService(container: Container): ListingLifecycleService {
  return new ListingLifecycleService({
    listings: new PrismaListingRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
  });
}

export function sourcesService(container: Container): SourcesService {
  return new SourcesService({
    sources: new PrismaSourceRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

export function verificationService(container: Container): VerificationService {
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
    search: opportunitySearchPg(container.prisma),
    index: searchStore(container),
    labels: englishLabels,
    clock: container.clock,
  });
}

export type { ListingLifecycleService } from './application/listing-lifecycle.service.js';

/** Saved listings, the preference and the empty-feed picks (S04b; picks implement P1.8's port). */
export function savedService(container: Container): SavedService {
  return new SavedService({
    saved: new PrismaSavedRepository(container.prisma),
    listings: new PrismaListingRepository(container.prisma),
    clock: container.clock,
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

export function register(container: Container, router: Router): void {
  const curation = curationService(container);
  router.use(curationRoutes(curation));
  router.use(lifecycleRoutes({ lifecycle: listingLifecycleService(container), curation }));
  router.use(sourcesRoutes(sourcesService(container)));
  router.use(verificationRoutes({ verification: verificationService(container), curation }));
  router.use(hubRoutes({ hub: hubService(container), limit: searchLimit(container) }));
  router.use(savedRoutes(savedService(container)));
}
