import type { ModerationHoldQuery, ProjectRepository } from '../modules/projects/index.js';
import type { Storage } from '../shared/application/ports.js';
import type { Clock } from '../shared/domain/clock.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Nightly project purge (PP1.6-S06, D-i): projects deleted more than 30 days ago (a setting) go
// for good, with their files, follows and everything attached, in batches. A project under an
// open report or moderation case waits until the case is closed (P1.11). A missing file is fine.
// The project's updates go first with their comments, likes, history and images (D-525).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'projects.purge': Record<string, never>;
  }
}

export const PROJECTS_PURGE_SCHEDULE = { pattern: '45 2 * * *', tz: 'UTC' } as const;
const BATCH = 100;
const DAY_MS = 86_400_000;

export function projectsPurgeProcessor(deps: {
  projects: ProjectRepository;
  holds: ModerationHoldQuery;
  storage: Storage;
  deleteFollows: (projectId: string) => Promise<void>;
  removeUpdates: (projectId: string) => Promise<void>;
  restoreDays: number;
  logger: Logger;
  clock: Clock;
}): JobHandler<'projects.purge'> {
  return async () => {
    const before = new Date(deps.clock.now().getTime() - deps.restoreDays * DAY_MS);
    let purged = 0;
    let held = 0;
    for (const project of await deps.projects.purgeCandidates(before, BATCH)) {
      if (await deps.holds.hasOpenCase('project', project.id)) {
        held += 1;
        continue;
      }
      for (const key of project.mediaKeys) {
        await deps.storage.delete({ bucket: 'private', key }); // missing keys succeed
      }
      await deps.removeUpdates(project.id);
      await deps.deleteFollows(project.id);
      await deps.projects.purge(project.id);
      purged += 1;
    }
    deps.logger.info({ purged, held }, 'projects purged');
  };
}
