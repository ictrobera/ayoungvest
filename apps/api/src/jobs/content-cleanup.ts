import type { Storage } from '../shared/application/ports.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Daily content cleanup (PP1.8-S04, D-339, D-345):
// - images uploaded for a post or an update that was never published are removed after 24 hours
//   (the stored file, then the row; a missing file is fine);
// - earlier versions older than CONTENT_REVISION_RETENTION_DAYS (90) are removed, never the ones
//   frozen as evidence for a moderation case.
// Both work in batches of 100 until nothing is left.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'content.cleanup-unattached-media': Record<string, never>;
    'content.purge-revisions': Record<string, never>;
  }
}

export const UNATTACHED_MEDIA_SCHEDULE = { pattern: '15 3 * * *', tz: 'UTC' } as const;
export const PURGE_REVISIONS_SCHEDULE = { pattern: '30 3 * * *', tz: 'UTC' } as const;
const BATCH = 100;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

type Common = { logger: Logger; clock: Clock };

export function unattachedMediaProcessor(
  deps: Common & {
    media: {
      unattachedBefore(before: Date, limit: number): Promise<{ id: string; storageKey: string }[]>;
      removeMedia(ids: readonly string[]): Promise<void>;
    };
    storage: Storage;
  },
): JobHandler<'content.cleanup-unattached-media'> {
  return async () => {
    const before = new Date(deps.clock.now().getTime() - DAY_MS);
    let removed = 0;
    for (;;) {
      const batch = await deps.media.unattachedBefore(before, BATCH);
      if (batch.length === 0) break;
      for (const item of batch)
        await deps.storage.delete({ bucket: 'private', key: item.storageKey });
      await deps.media.removeMedia(batch.map((item) => item.id));
      removed += batch.length;
      if (batch.length < BATCH) break;
    }
    deps.logger.info({ removed }, 'unattached content images removed');
  };
}

export function purgeRevisionsProcessor(
  deps: Common & {
    revisions: { purgeRevisionsBefore(before: Date, limit: number): Promise<number> };
    retentionDays: number;
  },
): JobHandler<'content.purge-revisions'> {
  return async () => {
    const before = new Date(deps.clock.now().getTime() - deps.retentionDays * DAY_MS);
    let purged = 0;
    for (;;) {
      const count = await deps.revisions.purgeRevisionsBefore(before, BATCH);
      purged += count;
      if (count < BATCH) break;
    }
    deps.logger.info({ purged }, 'old content versions purged');
  };
}
