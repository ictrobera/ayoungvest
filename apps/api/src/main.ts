import { limits } from '@ayoungvest/shared';

import { createApp } from './app.js';
import { exitOnSignals, run } from './bootstrap.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';
import { startJobs } from './jobs/runner.js';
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

  if (config.APP_ENV === 'production' && !config.SENTRY_DSN) {
    // SENTRY_DSN=off (D-683): accepted until the Sentry account exists, never silently.
    logger.warn('error tracking is off (SENTRY_DSN=off): errors are only in this log');
  }

  if (config.PREVIEW_MODE) {
    // Render PR preview: live credentials replaced, no database, storage or email (D-189).
    logger.info({ previewMode: true }, 'preview mode: data services disabled');
  } else {
    // Audit-logs changed opportunity report settings (PP1.11-S01a, D-447); never stops the start.
    recordModerationSettings(container).then(
      (written) => logger.info({ written }, 'moderation settings checked'),
      (error: unknown) => logger.error({ err: error }, 'moderation settings check failed'),
    );
  }

  // Background jobs run as ticks over the database (PP1.14-H1, D-618): after requests that queued
  // work, and every minute with JOB_TICK=timer; with JOB_TICK=cron, cron runs `npm run tick`.
  const jobs = startJobs(container);
  logger.info({ jobTick: config.JOB_TICK, jobs }, 'background jobs ready');

  exitOnSignals(container);
}

run(main);
