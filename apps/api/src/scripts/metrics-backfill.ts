import { metricsMaterializer } from '../modules/admin/index.js';
import { registerMetricsHooks } from '../modules/metrics-hooks.js';
import { daysBetween } from '../shared/domain/reporting-time.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// `npm run metrics:backfill -w @ayoungvest/api -- --from YYYY-MM-DD --to YYYY-MM-DD` (PP1.13-S02a):
// recomputes the ADM-02 numbers of those reporting days, as the nightly job does for the last two.
// Repeating it is harmless (each day's rows are replaced). Uses REPORTING_TZ and
// ACTIVATION_WINDOW_DAYS from the environment, with the API's defaults.
const USAGE = 'usage: npm run metrics:backfill -- --from YYYY-MM-DD --to YYYY-MM-DD';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 400;

export async function backfillMetrics(
  deps: CliDeps,
  args: readonly string[],
  env: Record<string, string | undefined> = process.env,
): Promise<string> {
  const from = argValue(args, 'from');
  const to = argValue(args, 'to');
  if (!from || !to || !DAY.test(from) || !DAY.test(to) || from > to) throw new UsageError(USAGE);
  if (daysBetween(from, to) + 1 > MAX_DAYS) {
    throw new UsageError(`At most ${MAX_DAYS} days at a time. ${USAGE}`);
  }
  const config = {
    REPORTING_TZ: env.REPORTING_TZ || 'Africa/Addis_Ababa',
    ACTIVATION_WINDOW_DAYS: Number(env.ACTIVATION_WINDOW_DAYS || 14),
  };
  registerMetricsHooks(deps);
  const rows = await metricsMaterializer({ prisma: deps.prisma, config }).materialize(from, to);
  return `Recomputed ${from} to ${to} (${config.REPORTING_TZ}): ${rows} row(s).`;
}

if (isMain(import.meta.url)) {
  await runCli('metrics:backfill', (deps) => backfillMetrics(deps, process.argv.slice(2)));
}
