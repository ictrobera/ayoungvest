import type { MetricsMaterializer } from '../modules/admin/application/metrics-materializer.js';
import type { Clock } from '../shared/domain/clock.js';
import { addDays, reportingDay } from '../shared/domain/reporting-time.js';
import type { Logger } from '../shared/infrastructure/logger.js';
import type { JobHandler } from '../shared/infrastructure/queue.js';

// The nightly ADM-02 numbers (PP1.13-S02a; plan T3): at 02:30 in REPORTING_TZ it recomputes the two
// previous reporting days, so events that arrive late are counted. A payload with `from` and `to`
// recomputes that range instead (the backfill).

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'metrics.daily': { from?: string; to?: string };
  }
}

export const metricsDailySchedule = (reportingTz: string) =>
  ({ pattern: '30 2 * * *', tz: reportingTz }) as const;

export function metricsDailyProcessor(deps: {
  materializer: Pick<MetricsMaterializer, 'materialize'>;
  clock: Clock;
  reportingTz: string;
  logger: Logger;
}): JobHandler<'metrics.daily'> {
  return async (payload) => {
    const today = reportingDay(deps.clock.now(), deps.reportingTz);
    const from = payload.from ?? addDays(today, -2);
    const to = payload.to ?? addDays(today, -1);
    const rows = await deps.materializer.materialize(from, to);
    deps.logger.info({ from, to, rows }, 'metrics materialized');
  };
}
