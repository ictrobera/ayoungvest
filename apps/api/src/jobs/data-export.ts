import type { DataExportService } from '../modules/privacy/application/data-export.service.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// Builds one data export (PP1.12-S04a, PRF-09): enqueued when the person asks for it.

export function dataExportProcessor(deps: {
  exports: Pick<DataExportService, 'build'>;
}): JobHandler<'privacy.export'> {
  return async (payload) => {
    await deps.exports.build(payload.exportId);
  };
}
