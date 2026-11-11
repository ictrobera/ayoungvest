import type { JoinMaintenanceService } from '../modules/projects/index.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Daily join-request maintenance (PP1.7-S04, D-e): reminders, expiry notices, history cleanup.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'teams.join-requests-maintenance': Record<string, never>;
  }
}

export const TEAMS_JOIN_MAINTENANCE_SCHEDULE = { pattern: '15 6 * * *', tz: 'UTC' } as const;

export function teamsJoinMaintenanceProcessor(deps: {
  service: JoinMaintenanceService;
  logger: Logger;
}): JobHandler<'teams.join-requests-maintenance'> {
  return async () => {
    deps.logger.info(await deps.service.run(), 'join requests maintained');
  };
}
