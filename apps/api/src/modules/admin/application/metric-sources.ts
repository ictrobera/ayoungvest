import type { MetricKey } from '../domain/metric-definitions.js';

// What each module gives the ADM-02 metrics (PP1.13-S02a): plain dated rows from its own tables,
// registered at start (modules/metrics-hooks.ts), so the admin module never reads another module's
// tables. Registering a name again replaces it (the API and the worker both register).

/** Breakdown values a row can carry; "type" is the action, stage or request kind. */
export type MetricDims = { sector?: string; country?: string | null; type?: string };

/** A dated event that counts once towards `metric` on its reporting day. */
export type MetricEvent = { metric: MetricKey; at: Date; userId?: string; dims?: MetricDims };

/** What a module knows about members (merged by userId across modules). */
export type MemberFacts = {
  userId: string;
  verified?: boolean;
  onboarded?: boolean;
  createdAt?: Date;
  sectors?: string[];
  country?: string | null;
};

export type MetricSource = {
  /** Events with `at` in [from, to). */
  events?(from: Date, to: Date): Promise<MetricEvent[]>;
  /** Facts about these members. */
  members?(userIds: string[]): Promise<MemberFacts[]>;
  /** Activity days (already reporting days) from `fromDay` to `toDay`, both included. */
  activityDays?(fromDay: string, toDay: string): Promise<{ userId: string; day: string }[]>;
  /** Members whose processing is restricted (P1.12): left out of member metrics. */
  restrictedIds?(): Promise<string[]>;
  /** Data-subject requests open past their due date at `now` (P1.12; the admin home, S02c). */
  overdueRequests?(now: Date): Promise<number>;
};

const sources = new Map<string, MetricSource>();

export function registerMetricSource(name: string, source: MetricSource): void {
  sources.set(name, source);
}

export const metricSources = (): MetricSource[] => [...sources.values()];
