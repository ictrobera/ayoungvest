import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { auditService } from '../audit/index.js';

import { CurationService } from './application/curation.service.js';
import { ListingLifecycleService } from './application/listing-lifecycle.service.js';
import { curationRoutes } from './http/curation.routes.js';
import { lifecycleRoutes } from './http/lifecycle.routes.js';
import { PrismaListingRepository } from './infrastructure/prisma-listing.repository.js';

// Opportunity Hub module (PP1.10): listings curated from registered sources (S02), sources and
// verification (S03), the public hub (S04). The rules are in domain/. Other modules use only
// what is exported here.

export function curationService(container: Container): CurationService {
  return new CurationService({
    listings: new PrismaListingRepository(container.prisma),
    audit: auditService(container),
    tx: container.tx,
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

export function register(container: Container, router: Router): void {
  const curation = curationService(container);
  router.use(curationRoutes(curation));
  router.use(lifecycleRoutes({ lifecycle: listingLifecycleService(container), curation }));
}
