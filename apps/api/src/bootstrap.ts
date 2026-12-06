import { ConfigError } from './config/env.js';
import type { Container } from './container.js';

// Process plumbing shared by the API (main.ts) and the cron tick (tick.ts): graceful shutdown on
// SIGTERM/SIGINT (PM0.2-S01) and readable config errors.

export function exitOnSignals({ lifecycle, logger }: Container): void {
  let shuttingDown = false;
  const stop = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');
    lifecycle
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

export function run(main: () => void): void {
  try {
    main();
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      // `npm run dev` runs in watch mode, which restarts on the next file change (D-166).
      if (process.env.npm_lifecycle_event?.startsWith('dev')) {
        console.error('Fix your .env and save; dev will restart automatically.');
      }
      process.exitCode = 1;
    } else {
      throw error;
    }
  }
}
