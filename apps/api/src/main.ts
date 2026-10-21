import { limits } from '@ayoungvest/shared';

import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config/env.js';
import { buildContainer } from './container.js';

// Bootstrap (PM0.2-S01): validated config → container → HTTP → graceful shutdown.
function main(): void {
  const config = loadConfig();
  const container = buildContainer(config);
  const server = createApp(container).listen(config.PORT, '0.0.0.0', () => {
    // pino replaces console logging in PM0.2-S02. The limits count proves the shared import.
    console.info(
      `API listening on port ${config.PORT} (${config.APP_ENV}, ${config.APP_VERSION}; shared limits: ${Object.keys(limits).length})`,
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
    console.info(`${signal} received: shutting down`);
    container.lifecycle
      .shutdown()
      .then(() => process.exit(0))
      .catch(() => process.exit(1));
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
