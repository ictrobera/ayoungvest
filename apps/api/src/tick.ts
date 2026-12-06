import { run } from './bootstrap.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';
import { CRON_TICK_BUDGET_MS, tickOnce } from './jobs/runner.js';

// One job tick, then exit (PP1.14-H1, D-618): `npm run tick` from cron every 5 minutes on shared
// hosting (cPanel → Cron Jobs), where no process may run all the time. Runs the due repeating jobs,
// the outbox and the due jobs for up to 4 minutes; ticks running at once share the work safely.
function main(): void {
  // The tick serves nothing, and a cron job has no port; any valid one satisfies the config.
  process.env.PORT ??= '3000';
  const config = loadConfig();
  const container = buildContainer(config, { service: 'tick' });
  tickOnce(container, CRON_TICK_BUDGET_MS)
    .catch((error: unknown) => {
      container.logger.error({ err: error }, 'job tick failed');
      process.exitCode = 1;
    })
    .finally(() => void container.lifecycle.shutdown());
}

run(main);
