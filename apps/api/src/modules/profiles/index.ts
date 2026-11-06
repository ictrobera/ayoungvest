import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';

import { noBlocks } from './application/ports.js';
import { ProfileEntriesService } from './application/profile-entries.service.js';
import { ProfileService } from './application/profile.service.js';
import { entryRoutes } from './http/entries.routes.js';
import { profileRoutes } from './http/profiles.routes.js';
import { PrismaProfileEntriesRepository } from './infrastructure/prisma-profile-entries.repository.js';
import { PrismaProfileRepository } from './infrastructure/prisma-profile.repository.js';

// Profiles module (PP1.3): data model and visibility policy (S02), profile reads and onboarding
// completion (S03), profile writes (S04), entries (S05); photos and pages follow in S06–S10.
export { canViewProfile, type ViewableProfile } from './domain/profile.policy.js';
export { isYearMonth, normalizeSkillName } from './domain/profile.js';
export { noBlocks, type BlockQuery } from './application/ports.js';

export function register(container: Container, router: Router): void {
  const profiles = new ProfileService({
    profiles: new PrismaProfileRepository(container.prisma, newId),
    blocks: noBlocks, // until P1.5
    clock: container.clock,
    tx: container.tx,
  });
  router.use(profileRoutes({ profiles, publicUrl: (key) => container.storage.publicUrl(key) }));
  const entries = new ProfileEntriesService({
    entries: new PrismaProfileEntriesRepository(),
    tx: container.tx,
    newId,
  });
  router.use(entryRoutes(entries));
}
