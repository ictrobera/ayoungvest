import type { ProfileMeta } from '@ayoungvest/shared';

import { anonymousActor } from '../../../shared/application/actor.js';
import type { Cache } from '../../../shared/application/ports.js';
import { canViewProfile } from '../domain/profile.policy.js';

import type { ProfileRepository } from './ports.js';

// Share previews (PP1.3-S07, PRF-06): what a link preview may show of a profile. Only a profile a
// visitor could open is indexable; every other case (members-only, hidden, unknown, malformed id)
// gets the same generic answer, so it reveals nothing. Indexable answers are cached 5 minutes and
// cleared on changes; the generic one isn't, so random ids add no cache rows (R1b-F2, D-627).

export const META_TTL_SEC = 300;
export const metaCacheKey = (userId: string) => `profile-meta:${userId}`;
const GENERIC: ProfileMeta = { indexable: false };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class ProfileMetaService {
  constructor(
    private readonly deps: {
      profiles: Pick<ProfileRepository, 'load'>;
      cache: Cache;
      publicUrl: (key: string) => string;
    },
  ) {}

  async get(userId: string): Promise<ProfileMeta> {
    const id = userId.toLowerCase();
    if (!UUID.test(id)) return GENERIC;
    const cached = await this.deps.cache.get<ProfileMeta>(metaCacheKey(id));
    if (cached) return cached;
    const record = await this.deps.profiles.load(id);
    const meta: ProfileMeta =
      record && canViewProfile(anonymousActor, { ...record, ownerId: record.userId }, false)
        ? {
            indexable: true,
            name: record.displayName,
            headline: record.headline,
            avatarUrl: record.avatarKey ? this.deps.publicUrl(record.avatarKey) : null,
          }
        : GENERIC;
    if (meta.indexable) await this.deps.cache.set(metaCacheKey(id), meta, META_TTL_SEC);
    return meta;
  }

  /** Outbox handler body for ProfileUpdated and ProfileVisibilityChanged (at-least-once safe). */
  invalidate(userId: string): Promise<void> {
    return this.deps.cache.del(metaCacheKey(userId));
  }
}
