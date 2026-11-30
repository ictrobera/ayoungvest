import type { DataExportService } from '../modules/privacy/application/data-export.service.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Builds one data export when asked for (PP1.12-S04a), with its attempt number so only the last
// failed attempt fails the export (S04b); and every night deletes the files of expired exports.

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'privacy.expire-exports': Record<string, never>;
  }
}

export const EXPIRE_EXPORTS_SCHEDULE = { pattern: '20 3 * * *', tz: 'UTC' } as const;

export function dataExportProcessor(deps: {
  exports: Pick<DataExportService, 'build'>;
}): JobHandler<'privacy.export'> {
  return async (payload, job) => {
    await deps.exports.build(payload.exportId, job.attempt);
  };
}

export function expireExportsProcessor(deps: {
  exports: Pick<DataExportService, 'expireOld'>;
  logger: Logger;
}): JobHandler<'privacy.expire-exports'> {
  return async () => {
    const expired = await deps.exports.expireOld();
    if (expired > 0) deps.logger.info({ expired }, 'data exports expired');
  };
}
