import type { JoinMaintenanceService, OwnershipService } from '../modules/projects/index.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Daily team maintenance (PP1.7-S04–S06, D-c, D-e): join-request reminders, expiry notices for
// requests, invitations and ownership offers, history cleanup.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'teams.join-requests-maintenance': Record<string, never>;
  }
}

export const TEAMS_JOIN_MAINTENANCE_SCHEDULE = { pattern: '15 6 * * *', tz: 'UTC' } as const;

export function teamsJoinMaintenanceProcessor(deps: {
  service: JoinMaintenanceService;
  ownership: OwnershipService;
  logger: Logger;
}): JobHandler<'teams.join-requests-maintenance'> {
  return async () => {
    const result = await deps.service.run();
    const offersExpired = await deps.ownership.expire(); // PP1.7-S06: 14-day ownership offers
    deps.logger.info({ ...result, offersExpired }, 'join requests maintained');
  };
}
