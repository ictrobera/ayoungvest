import type { NotificationRepository } from '../modules/notifications/index.js';
import { typesInRetention } from '../modules/notifications/index.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Nightly notification purge (PP1.4-S01, D-e, PRIV-01): notifications older than their retention
// (90 days; moderation notices 365) go in batches of 1,000 with a short pause between batches.
// What they pointed to is never touched; moderation records and the audit log keep their own.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'notifications.purge': Record<string, never>;
  }
}

export const NOTIFICATIONS_PURGE_SCHEDULE = { pattern: '30 2 * * *', tz: 'UTC' } as const;
const BATCH = 1_000;
const DAY_MS = 86_400_000;

export function notificationsPurgeProcessor(deps: {
  notifications: NotificationRepository;
  retentionDays: { default: number; moderation: number };
  logger: Logger;
  clock: Clock;
  pauseMs?: number;
  batchSize?: number;
}): JobHandler<'notifications.purge'> {
  const batch = deps.batchSize ?? BATCH;
  return async () => {
    const now = deps.clock.now().getTime();
    let deleted = 0;
    for (const retention of ['default', 'moderation'] as const) {
      const before = new Date(now - deps.retentionDays[retention] * DAY_MS);
      const types = typesInRetention(retention);
      for (;;) {
        const count = await deps.notifications.purgeBatch(before, types, batch);
        deleted += count;
        if (count < batch) break;
        await new Promise((resolve) => setTimeout(resolve, deps.pauseMs ?? 200));
      }
    }
    deps.logger.info({ deleted }, 'notifications purged');
  };
}
