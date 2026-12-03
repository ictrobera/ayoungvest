import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ActivationQuery,
  MetricRow,
  MetricStore,
} from '../application/metrics-materializer.js';
import type { MetricReader } from '../application/metrics.query.js';

// metrics_daily and user_activation_events (PP1.13-S02a).
export class PrismaMetricsRepository implements MetricStore, ActivationQuery, MetricReader {
  constructor(private readonly prisma: PrismaClient) {}

  async replaceDays(days: string[], rows: MetricRow[], reportingTz: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.metricDaily.deleteMany({ where: { day: { in: days } } }),
      this.prisma.metricDaily.createMany({ data: rows.map((r) => ({ ...r, reportingTz })) }),
    ]);
  }

  async read(fromDay: string, toDay: string): Promise<MetricRow[]> {
    const rows = await this.prisma.metricDaily.findMany({
      where: { day: { gte: fromDay, lte: toDay } },
      select: { day: true, metric: true, dimension: true, dimensionValue: true, value: true },
    });
    return rows as MetricRow[];
  }

  firstActions(userIds: string[]) {
    if (userIds.length === 0) return Promise.resolve([]);
    return this.prisma.userActivationEvent.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, action: true, occurredAt: true },
    });
  }
}
