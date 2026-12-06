import type { DbCounters } from '../shared/infrastructure/counters.js';
import type { JobHandler } from '../shared/infrastructure/jobs.js';
import type { Logger } from '../shared/infrastructure/logger.js';

// Deletes expired counters and cache entries every hour (PP1.14-H2, D-618). An expired row already
// counts as absent; this only keeps the tables small (Redis dropped them on its own).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'counters.purge': Record<string, never>;
  }
}

export const COUNTERS_PURGE_SCHEDULE = { pattern: '7 * * * *', tz: 'UTC' } as const;

export function countersPurgeProcessor(deps: {
  counters: DbCounters;
  logger: Logger;
}): JobHandler<'counters.purge'> {
  return async () => {
    const deleted = await deps.counters.purgeExpired();
    if (deleted > 0) deps.logger.debug({ deleted }, 'expired counters and cache entries deleted');
  };
}
