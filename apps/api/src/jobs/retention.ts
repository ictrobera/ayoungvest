import type { RetentionService } from '../modules/privacy/application/retention.service.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// The nightly retention run (PP1.12-S05c, SRS §5.2): what is past its rule's cutoff goes, in
// bounded batches; the run is audited with the counts.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'privacy.retention': Record<string, never>;
  }
}

export const RETENTION_SCHEDULE = { pattern: '40 3 * * *', tz: 'UTC' } as const;

export function retentionProcessor(deps: {
  retention: Pick<RetentionService, 'run'>;
  logger: Logger;
}): JobHandler<'privacy.retention'> {
  return async () => {
    const counts = await deps.retention.run();
    deps.logger.info({ counts }, 'retention run');
  };
}
