import { exitOnSignals, run } from './bootstrap.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';
import { startJobWorkers } from './jobs/runner.js';

// Worker process (PM0.2-S06): same codebase as the API, runs the registered job processors and
// repeatable schedules. The outbox dispatcher joins in M0.2-S08.
function main(): void {
  const config = loadConfig();
  const container = buildContainer(config, { service: 'worker' });
  const { logger } = container;
  if (config.WORKER_MODE === 'in-process') {
    logger.warn(
      { workerMode: 'in-process' },
      'WORKER_MODE=in-process: the API also runs job workers; this process adds more workers',
    );
  }
  // Stay up until shutdown even with no jobs registered (nothing else holds the event loop), so
  // the hosted worker doesn't exit and restart in a loop.
  const keepAlive = setInterval(() => {}, 60_000);
  container.lifecycle.onShutdown('keep-alive', () => clearInterval(keepAlive));
  exitOnSignals(container);
  startJobWorkers(container).then(
    (jobs) => logger.info({ workerMode: 'separate', jobs }, 'worker started'),
    (error: unknown) => {
      logger.error({ err: error }, 'worker failed to start');
      process.exitCode = 1;
      void container.lifecycle.shutdown().finally(() => process.exit(1));
    },
  );
}

run(main);
