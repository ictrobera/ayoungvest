import { z } from 'zod';

import type { ModerationQueue } from './moderation.js';

// Admin metrics contracts (PP1.13-S02b; ADM-02; D-559, D-570): the query, and the series per metric
// with totals and breakdowns. Breakdown cells under 5 are "<5"; totals are true counts (A-4).

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'INVALID_DAY');

export const METRIC_BREAKDOWNS = ['none', 'sector', 'country', 'action', 'type'] as const;
export type MetricBreakdown = (typeof METRIC_BREAKDOWNS)[number];

export const adminMetricsQuerySchema = z
  .object({
    from: day,
    to: day,
    granularity: z.enum(['day', 'week']).default('day'),
    breakdown: z.enum(METRIC_BREAKDOWNS).default('none'),
  })
  .refine((q) => q.from <= q.to, { message: 'FROM_AFTER_TO', path: ['to'] });
export type AdminMetricsQuery = z.infer<typeof adminMetricsQuerySchema>;

/** A count, or "<5" for a small breakdown cell. */
export type MetricValue = number | '<5';

export type MetricPoint = {
  /** The day, or the Monday that starts the week. */
  period: string;
  value: MetricValue;
  /** Today's numbers are still changing. */
  partial?: boolean;
  /** Activation counts of sign-up days whose 14-day window is still open (A-3). */
  provisional?: boolean;
};

export type MetricSeries = {
  key: string;
  total: number;
  series: MetricPoint[];
  /** Present when the metric supports the requested breakdown. */
  breakdown?: { value: string; total: MetricValue; series: MetricPoint[] }[];
};

export type AdminMetricsResponse = {
  from: string;
  to: string;
  granularity: 'day' | 'week';
  breakdown: MetricBreakdown;
  reportingTz: string;
  /** For the page's "All dates in EAT, UTC+3" line. */
  utcOffset: string;
  metrics: MetricSeries[];
};

// Moderation metrics (PP1.13-S02c; D-559, D-572): the moderation series for the viewer's queues
// only, with the median time to resolution and the urgent cases past their review target now.

export const moderationMetricsQuerySchema = z
  .object({
    from: day,
    to: day,
    granularity: z.enum(['day', 'week']).default('day'),
    breakdown: z.enum(['none', 'type']).default('none'),
  })
  .refine((q) => q.from <= q.to, { message: 'FROM_AFTER_TO', path: ['to'] });
export type ModerationMetricsQuery = z.infer<typeof moderationMetricsQuerySchema>;

export type ModerationMetricsResponse = AdminMetricsResponse & {
  /** The queues counted: a moderator's own, every queue for admins. */
  queues: ModerationQueue[];
  /** Cases resolved in the range: how many, and the median hours from opening to resolution. */
  resolution: { cases: number; medianHours: number | null };
  /** Open urgent cases past their review target, as of now. */
  overdueUrgentCases: number;
};
