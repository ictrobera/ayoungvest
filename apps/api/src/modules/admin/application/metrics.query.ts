import type {
  AdminMetricsQuery,
  AdminMetricsResponse,
  MetricPoint,
  MetricSeries,
  MetricValue,
} from '@ayoungvest/shared';

import { ValidationError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  bucketOf,
  dayRange,
  daysBetween,
  effectiveGranularity,
  reportingDay,
  utcOffsetLabel,
  type Granularity,
} from '../../../shared/domain/reporting-time.js';
import {
  METRICS,
  SUPPRESS_BELOW,
  isProvisionalCohort,
  type MetricDefinition,
} from '../domain/metric-definitions.js';

import type { MetricRow, MetricsMaterializer } from './metrics-materializer.js';

// GET /admin/metrics (PP1.13-S02b; ADM-02; D-559 A-3, A-4, A-8; D-570). Stored days come from
// metrics_daily; today, and any day the nightly job hasn't stored yet, are computed live (today is
// marked partial). Weeks start on Monday; most metrics add up over a week, WAU and MAU take the
// week's last day. Breakdown cells under 5 read "<5"; totals are true counts.

export const MAX_RANGE_DAYS = 400;
const TRAILING = new Set(['wau', 'mau']);

export interface MetricReader {
  read(fromDay: string, toDay: string): Promise<MetricRow[]>;
}

const suppress = (n: number): MetricValue => (n > 0 && n < SUPPRESS_BELOW ? '<5' : n);

export class MetricsQueryService {
  constructor(
    private readonly deps: {
      reader: MetricReader;
      materializer: Pick<MetricsMaterializer, 'compute'>;
      clock: Clock;
      reportingTz: string;
      activationWindowDays: number;
      /** The metrics to return; all of them unless given (moderators get theirs, S02c). */
      metrics?: readonly MetricDefinition[];
    },
  ) {}

  async query(q: AdminMetricsQuery): Promise<AdminMetricsResponse> {
    const { reportingTz: tz, clock } = this.deps;
    if (daysBetween(q.from, q.to) + 1 > MAX_RANGE_DAYS) {
      throw new ValidationError({ to: ['RANGE_TOO_LONG'] });
    }
    const now = clock.now();
    const today = reportingDay(now, tz);
    const to = q.to > today ? today : q.to;
    const granularity = effectiveGranularity(q.from, to, q.granularity);
    const rows = await this.rows(q.from, to, today);
    const days = q.from <= to ? dayRange(q.from, to) : [];

    const metrics: MetricSeries[] = (this.deps.metrics ?? METRICS).map((def) => {
      const own = rows.filter((r) => r.metric === def.key);
      const value = (dim: string, val: string, day: string) =>
        own.find((r) => r.day === day && r.dimension === dim && r.dimensionValue === val)?.value ??
        0;
      const series = (dim: string, val: string, small: boolean) =>
        this.series(def, days, granularity, today, now, (d) => value(dim, val, d), small);
      const main = series('none', 'all', false);
      const out: MetricSeries = {
        key: def.key,
        total: this.total(def, main.raw),
        series: main.points,
      };
      if (q.breakdown !== 'none' && def.dimensions.includes(q.breakdown)) {
        const values = [
          ...new Set(own.filter((r) => r.dimension === q.breakdown).map((r) => r.dimensionValue)),
        ].sort();
        out.breakdown = values.map((val) => {
          const s = series(q.breakdown, val, true);
          return { value: val, total: suppress(this.total(def, s.raw)), series: s.points };
        });
      }
      return out;
    });

    return {
      from: q.from,
      to,
      granularity,
      breakdown: q.breakdown,
      reportingTz: tz,
      utcOffset: utcOffsetLabel(now, tz),
      metrics,
    };
  }

  /** Stored rows, plus live rows for today and for days the nightly job hasn't stored. */
  private async rows(from: string, to: string, today: string): Promise<MetricRow[]> {
    if (from > to) return [];
    const stored = (await this.deps.reader.read(from, to)).filter((r) => r.day !== today);
    const have = new Set(stored.filter((r) => r.metric === 'signups').map((r) => r.day));
    const missing = dayRange(from, to).filter((d) => !have.has(d));
    if (missing.length === 0) return stored;
    const live = await this.deps.materializer.compute(missing[0]!, missing.at(-1)!);
    return [...stored, ...live.filter((r) => missing.includes(r.day))];
  }

  private series(
    def: MetricDefinition,
    days: string[],
    granularity: Granularity,
    today: string,
    now: Date,
    valueOn: (day: string) => number,
    small: boolean,
  ): { points: MetricPoint[]; raw: { period: string; value: number }[] } {
    const periods = new Map<string, string[]>();
    for (const day of days) {
      const key = bucketOf(day, granularity);
      periods.set(key, [...(periods.get(key) ?? []), day]);
    }
    const raw: { period: string; value: number }[] = [];
    const points: MetricPoint[] = [];
    for (const [period, inPeriod] of periods) {
      const value = TRAILING.has(def.key)
        ? valueOn(inPeriod.at(-1)!)
        : inPeriod.reduce((sum, d) => sum + valueOn(d), 0);
      raw.push({ period, value });
      const point: MetricPoint = { period, value: small ? suppress(value) : value };
      if (inPeriod.includes(today)) point.partial = true;
      if (
        def.key === 'activated_users' &&
        inPeriod.some((d) =>
          isProvisionalCohort(d, now, this.deps.reportingTz, this.deps.activationWindowDays),
        )
      ) {
        point.provisional = true;
      }
      points.push(point);
    }
    return { points, raw };
  }

  /** A range total: the sum, or for WAU/MAU the value at the end of the range. */
  private total(def: MetricDefinition, raw: { value: number }[]): number {
    if (TRAILING.has(def.key)) return raw.at(-1)?.value ?? 0;
    return raw.reduce((sum, p) => sum + p.value, 0);
  }
}

/** The CSV of a response (D-570): one row per value, the zone in a first comment line. */
export function metricsCsv(r: AdminMetricsResponse): string {
  const cell = (v: string | number | boolean) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    `# All dates in ${r.reportingTz} (${r.utcOffset}); ${r.granularity}s from ${r.from} to ${r.to}; values under 5 in breakdowns are shown as <5`,
    'period,metric,breakdown,value,partial,provisional',
  ];
  for (const m of r.metrics) {
    const add = (breakdown: string, p: MetricPoint) =>
      lines.push(
        [p.period, m.key, breakdown, p.value, !!p.partial, !!p.provisional].map(cell).join(','),
      );
    for (const p of m.series) add('all', p);
    for (const b of m.breakdown ?? []) {
      for (const p of b.series) add(`${r.breakdown}:${b.value}`, p);
    }
  }
  return `${lines.join('\n')}\n`;
}
