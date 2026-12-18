import type { ProfileMeta } from '@ayoungvest/shared';
import type { Router } from 'express';

import type { Container } from '../../container.js';
import type { Actor } from '../../shared/domain/actor.js';
import { newId } from '../../shared/domain/ids.js';
import type { OutboxHandlerRegistry } from '../../shared/infrastructure/outbox.js';
import { moderationNotices } from '../moderation/index.js';
import { blockQuery } from '../network/index.js';

import { AvatarService } from './application/avatar.service.js';
import { ProfileMetaService } from './application/meta.service.js';
import { ProfileEntriesService } from './application/profile-entries.service.js';
import { ProfileService } from './application/profile.service.js';
import { avatarRoutes } from './http/avatar.routes.js';
import { entryRoutes } from './http/entries.routes.js';
import { metaRoutes } from './http/meta.routes.js';
import { profileRoutes } from './http/profiles.routes.js';
import { removedProfileGuard } from './http/removed-guard.js';
import { PrismaProfileEntriesRepository } from './infrastructure/prisma-profile-entries.repository.js';
import { PrismaProfileSitemap } from './infrastructure/prisma-profile-sitemap.js';
import {
  PrismaAvatarStore,
  PrismaProfileRepository,
} from './infrastructure/prisma-profile.repository.js';
import { SharpImageProcessor } from './infrastructure/sharp-image.processor.js';

// Profiles module (PP1.3): data model and visibility policy (S02), profile reads and onboarding
// completion (S03), profile writes (S04), entries (S05), photos (S06), share
// previews (S07); pickers and pages follow in S08–S11.
export { canViewProfile, type ViewableProfile } from './domain/profile.policy.js';
export { isYearMonth, normalizeSkillName } from './domain/profile.js';
export { noBlocks, type BlockQuery } from './application/ports.js';

/**
 * Throws "not found" unless the viewer may see this member's profile (blocks, visibility). Other
 * modules use it for lists shown on a profile, such as its projects (PP1.7-S07).
 */
export function profileGuard(container: Container) {
  const profiles = new ProfileService({
    profiles: new PrismaProfileRepository(container.prisma, newId),
    blocks: blockQuery(container),
    clock: container.clock,
    tx: container.tx,
    events: container.events,
    notices: moderationNotices(container),
  });
  return async (viewer: Actor, userId: string): Promise<void> => {
    await profiles.getProfile(viewer, userId);
  };
}

/** The profiles sitemap's rows (PP1.14-S04): public profiles, minus the given accounts. */
export function profileSitemap(container: Pick<Container, 'prisma'>) {
  const query = new PrismaProfileSitemap(container.prisma);
  return (limit: number, excludeUserIds: readonly string[]) =>
    query.indexable(limit, excludeUserIds);
}

export function register(container: Container, router: Router): void {
  const profiles = new ProfileService({
    profiles: new PrismaProfileRepository(container.prisma, newId),
    blocks: blockQuery(container), // PP1.5-S01
    clock: container.clock,
    tx: container.tx,
    events: container.events,
    notices: moderationNotices(container),
  });
  router.use(metaRoutes(metaService(container)));
  router.use(
    removedProfileGuard(async (userId) => {
      const row = await container.prisma.profile.findUnique({
        where: { userId },
        select: { moderationStatus: true },
      });
      return row?.moderationStatus === 'removed';
    }),
  );
  router.use(profileRoutes({ profiles, publicUrl: (key) => container.storage.publicUrl(key) }));
  const entries = new ProfileEntriesService({
    entries: new PrismaProfileEntriesRepository(),
    tx: container.tx,
    newId,
  });
  router.use(entryRoutes(entries));
  const avatars = new AvatarService({
    images: new SharpImageProcessor(),
    avatars: new PrismaAvatarStore(),
    storage: container.storage,
    tx: container.tx,
    events: container.events,
    newId,
    publicUrl: (key) => container.storage.publicUrl(key),
    onCleanupError: (error, key) => {
      container.logger.warn(
        { errorName: (error as Error | null)?.name, key },
        'avatar clean-up failed',
      );
    },
  });
  router.use(avatarRoutes({ avatars, uploadLimit: container.rateLimit('upload') }));
}

/** A profile's link-preview data (PP1.3-S07), for the site's own preview pages (PP1.14-Y5). */
export function profileMeta(container: Container): (userId: string) => Promise<ProfileMeta> {
  const meta = metaService(container);
  return (userId) => meta.get(userId);
}

function metaService(container: Container): ProfileMetaService {
  return new ProfileMetaService({
    profiles: new PrismaProfileRepository(container.prisma, newId),
    cache: container.cache,
    publicUrl: (key) => container.storage.publicUrl(key),
  });
}

/** Share-preview cache invalidation (PP1.3-S07); registered where the outbox dispatcher runs. */
export function registerOutboxHandlers(registry: OutboxHandlerRegistry, container: Container) {
  const meta = metaService(container);
  registry.on('ProfileUpdated', (event) => meta.invalidate(event.payload.userId));
  registry.on('ProfileVisibilityChanged', (event) => meta.invalidate(event.payload.userId));
}
