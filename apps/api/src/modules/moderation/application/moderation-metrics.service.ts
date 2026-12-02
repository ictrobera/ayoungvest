import type {
  AdminMetricsQuery,
  AdminMetricsResponse,
  ModerationMetricsQuery,
  ModerationMetricsResponse,
} from '@ayoungvest/shared';

import type { Clock } from '../../../shared/domain/clock.js';
import { ForbiddenError } from '../../../shared/domain/errors.js';
import { addDays, dayStartUtc } from '../../../shared/domain/reporting-time.js';
import type { MetricEvent } from '../../admin/index.js';
import { highestRole, isModeratorOrAdmin, queuesOf } from '../domain/roles.js';
import { median } from '../domain/stats.js';

import type { ModerationStatsQuery, SignedIn } from './ports.js';

// GET /moderation/metrics (PP1.13-S02c; ADM-02; D-559, D-572). Moderators see the moderation
// metrics of their own queue, admins of every queue; curators none. The series use the admin
// metrics rules (S02b: Monday weeks, today partial, "<5" in the by-type cells) but are computed
// from the viewer's queues, not the stored rows, which count every queue.

export type MetricsSeries = (
  query: AdminMetricsQuery,
  events: (from: Date, to: Date) => Promise<MetricEvent[]>,
) => Promise<AdminMetricsResponse>;

export class ModerationMetricsService {
  constructor(
    private readonly deps: {
      stats: ModerationStatsQuery;
      series: MetricsSeries;
      clock: Clock;
      reportingTz: string;
    },
  ) {}

  async query(viewer: SignedIn, q: ModerationMetricsQuery): Promise<ModerationMetricsResponse> {
    const role = highestRole(viewer.roles);
    if (!isModeratorOrAdmin(role)) throw new ForbiddenError();
    const queues = [...queuesOf(role)];
    const { stats, reportingTz: tz } = this.deps;

    // The series check the range (422 over 400 days) and stop at today.
    const report = await this.deps.series(q, (from, to) => stats.events(queues, from, to));
    const from = dayStartUtc(report.from, tz);
    const to = dayStartUtc(addDays(report.to, 1), tz);
    const [hours, overdueUrgentCases] = await Promise.all([
      report.from <= report.to ? stats.resolutionHours(queues, from, to) : Promise.resolve([]),
      stats.overdueUrgent(queues, this.deps.clock.now()),
    ]);
    const mid = median(hours);
    return {
      ...report,
      queues,
      resolution: { cases: hours.length, medianHours: mid === null ? null : round1(mid) },
      overdueUrgentCases,
    };
  }
}

const round1 = (n: number) => Math.round(n * 10) / 10;
