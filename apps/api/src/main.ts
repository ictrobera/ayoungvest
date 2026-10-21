import { limits } from '@ayoungvest/shared';

import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/env.js';
import { buildContainer } from './container.js';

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

  let shuttingDown = false;
  const stop = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    container.lifecycle
      .shutdown()
      .then((result) => {
        if (result.failed.length > 0)
          logger.warn({ failed: result.failed }, 'shutdown hooks failed');
        logger.info('shutdown complete');
        process.exit(0);
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'shutdown timed out');
        process.exit(1);
      });
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

try {
  main();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    // `npm run dev` runs in watch mode, which restarts on the next file change (D-166).
    if (process.env.npm_lifecycle_event === 'dev') {
      console.error('Fix your .env and save; dev will restart automatically.');
    }
    process.exitCode = 1;
  } else {
    throw error;
  }
}
