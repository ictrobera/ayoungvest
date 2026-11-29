import type { AccountPurgeService } from '../modules/privacy/application/account-purge.service.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Account deletions every 15 minutes (PP1.12-S03c, D-535): the reminders that are due, then the
// purges past their date (each resumes where a failed run stopped).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'privacy.account-deletions': Record<string, never>;
  }
}

export const ACCOUNT_DELETIONS_SCHEDULE = { pattern: '*/15 * * * *', tz: 'UTC' } as const;

export function accountDeletionsProcessor(deps: {
  purge: Pick<AccountPurgeService, 'sweep'>;
  logger: Logger;
}): JobHandler<'privacy.account-deletions'> {
  return async () => {
    const { reminded, purged } = await deps.purge.sweep();
    if (reminded + purged > 0) deps.logger.info({ reminded, purged }, 'account deletions');
  };
}
