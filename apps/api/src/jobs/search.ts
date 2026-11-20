import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Search upkeep (PP1.9-S02):
// - every 5 minutes, changed follower counts and last-activity times are copied into project
//   documents ("most followed" and "most active" sorts, A-3), instead of on every follow;
// - daily, email-invite attempts older than EMAIL_INVITE_LOG_RETENTION_DAYS (90) are purged (A-4);
// - daily, search abuse records older than SEARCH_ABUSE_RETENTION_DAYS (90) are purged (D-i).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'search.refresh-sort-keys': Record<string, never>;
    'search.purge-abuse': Record<string, never>;
    'teams.purge-email-invites': Record<string, never>;
  }
}

export const REFRESH_SORT_KEYS_SCHEDULE = { pattern: '*/5 * * * *', tz: 'UTC' } as const;
export const PURGE_SEARCH_ABUSE_SCHEDULE = { pattern: '45 3 * * *', tz: 'UTC' } as const;

export function refreshSortKeysProcessor(deps: {
  store: { refreshSortKeys(): Promise<number> };
  logger: Logger;
}): JobHandler<'search.refresh-sort-keys'> {
  return async () => {
    const changed = await deps.store.refreshSortKeys();
    if (changed > 0) deps.logger.info({ changed }, 'search sort keys refreshed');
  };
}

export function purgeSearchAbuseProcessor(deps: {
  abuse: { purge(): Promise<number> };
  logger: Logger;
}): JobHandler<'search.purge-abuse'> {
  return async () => {
    deps.logger.info({ removed: await deps.abuse.purge() }, 'old search abuse records purged');
  };
}

/** Daily: email-invite attempts older than EMAIL_INVITE_LOG_RETENTION_DAYS (PP1.9-S05, A-4). */
export function purgeEmailInvitesProcessor(deps: {
  log: { purgeBefore(before: Date): Promise<number> };
  retentionDays: number;
  clock: { now(): Date };
  logger: Logger;
}): JobHandler<'teams.purge-email-invites'> {
  return async () => {
    const before = new Date(deps.clock.now().getTime() - deps.retentionDays * 86_400_000);
    deps.logger.info(
      { removed: await deps.log.purgeBefore(before) },
      'old email-invite attempts purged',
    );
  };
}
