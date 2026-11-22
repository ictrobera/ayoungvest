import type { ListingLifecycleService } from '../modules/opportunities/index.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Closes expired Hub listings every 15 minutes (PP1.10-S04b, OPP-03b): open, non-rolling listings
// whose deadline (a UTC instant) has passed become closed, so they leave the default results for
// good and keep their record and source link. Readers already see them as closed (OPP-03a).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'opportunities.close-expired': Record<string, never>;
  }
}

export const OPPORTUNITIES_CLOSE_SCHEDULE = { pattern: '*/15 * * * *', tz: 'UTC' } as const;

export function opportunitiesCloseProcessor(deps: {
  lifecycle: ListingLifecycleService;
  logger: Logger;
}): JobHandler<'opportunities.close-expired'> {
  return async () => {
    const closed = await deps.lifecycle.closeExpired();
    if (closed > 0) deps.logger.info({ closed }, 'expired opportunities closed');
  };
}
