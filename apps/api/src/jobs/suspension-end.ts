import type { ModerationService } from '../modules/moderation/index.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Lifts ended suspensions every 15 minutes (PP1.11-S05a, D-484): the account is active again, the
// content the suspension hid returns, and the person gets an in-app notice.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'moderation.end-suspensions': Record<string, never>;
  }
}

export const END_SUSPENSIONS_SCHEDULE = { pattern: '*/15 * * * *', tz: 'UTC' } as const;

export function endSuspensionsProcessor(deps: {
  moderation: Pick<ModerationService, 'endSuspensions'>;
  logger: Logger;
}): JobHandler<'moderation.end-suspensions'> {
  return async () => {
    const ended = await deps.moderation.endSuspensions();
    if (ended > 0) deps.logger.info({ ended }, 'suspensions ended');
  };
}
