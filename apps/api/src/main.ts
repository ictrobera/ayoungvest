import { limits } from '@ayoungvest/shared';

import { createApp } from './app.js';
import { exitOnSignals, run } from './bootstrap.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';
import { startJobWorkers } from './jobs/runner.js';
import { recordModerationSettings } from './modules/moderation/index.js';

// Bootstrap (PM0.2-S01): validated config → container → HTTP → graceful shutdown.
function main(): void {
  const config = loadConfig();
  const container = buildContainer(config);
  const { logger } = container;
  const server = createApp(container).listen(config.PORT, '0.0.0.0', () => {
    // The limits count proves the shared import (M0.1 T3).
    logger.info(
      { port: config.PORT, appEnv: config.APP_ENV, sharedLimits: Object.keys(limits).length },
      'API listening',
    );
  });

  container.lifecycle.onShutdown(
    'http',
    () => new Promise<void>((resolve) => server.close(() => resolve())),
  );

  if (config.PREVIEW_MODE) {
    // Render PR preview: live credentials replaced, no database, Redis, storage or email (D-189).
    logger.info({ previewMode: true }, 'preview mode: data services disabled');
  } else {
    // Audit-logs changed opportunity report settings (PP1.11-S01a, D-447); never stops the start.
    recordModerationSettings(container).then(
      (written) => logger.info({ written }, 'moderation settings checked'),
      (error: unknown) => logger.error({ err: error }, 'moderation settings check failed'),
    );
  }

  // D-178: on Render's free plan the API can run the job workers itself.
  if (config.WORKER_MODE === 'in-process') {
    startJobWorkers(container).then(
      (jobs) => logger.info({ workerMode: 'in-process', jobs }, 'job workers running in-process'),
      (error: unknown) => logger.error({ err: error }, 'job workers failed to start'),
    );
  } else {
    logger.info({ workerMode: 'separate' }, 'job workers run in the separate worker process');
  }

  exitOnSignals(container);
}

run(main);
