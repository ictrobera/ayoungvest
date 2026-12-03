import {
  addDays,
  dayRange,
  dayStartUtc,
  reportingDay,
} from '../../../shared/domain/reporting-time.js';
import {
  METRICS,
  activatingActions,
  type ActivationAction,
  type MetricDimension,
  type MetricKey,
} from '../domain/metric-definitions.js';

import type { MemberFacts, MetricEvent, MetricSource } from './metric-sources.js';

// The daily ADM-02 numbers (PP1.13-S02a; plan T3; D-559, D-568). For each reporting day in a range it
// counts every metric and its breakdowns from the modules' rows, in REPORTING_TZ, and replaces the
// stored rows for those days. Members with a processing restriction are left out of the member
// metrics. Every metric gets a row per day, zero included; breakdown cells only when not zero.

export type MetricRow = {
  day: string;
  metric: MetricKey;
  dimension: MetricDimension;
  dimensionValue: string;
  value: number;
};

export interface MetricStore {
  /** Deletes the stored rows of `days` and writes `rows`, in one transaction. */
  replaceDays(days: string[], rows: MetricRow[], reportingTz: string): Promise<void>;
}

export interface ActivationQuery {
  firstActions(
    userIds: string[],
  ): Promise<{ userId: string; action: ActivationAction; occurredAt: Date }[]>;
}

/** Metrics about members: restricted members are left out (P1.12). */
const MEMBER_METRICS = new Set<MetricKey>([
  'signups',
  'signups_verified',
  'activated_users',
  'wau',
  'mau',
  'opportunities_saved',
]);
const NOT_SET = 'not_set';

export class MetricsMaterializer {
  constructor(
    private readonly deps: {
      sources: () => MetricSource[];
      activation: ActivationQuery;
      store: MetricStore;
      reportingTz: string;
      activationWindowDays: number;
    },
  ) {}

  /** Recomputes and stores `fromDay`..`toDay`; returns the number of rows written. */
  async materialize(fromDay: string, toDay: string): Promise<number> {
    const rows = await this.compute(fromDay, toDay);
    await this.deps.store.replaceDays(dayRange(fromDay, toDay), rows, this.deps.reportingTz);
    return rows.length;
  }

  async compute(fromDay: string, toDay: string): Promise<MetricRow[]> {
    const { reportingTz: tz } = this.deps;
    const days = new Set(dayRange(fromDay, toDay));
    const sources = this.deps.sources();
    const counts = new Map<string, MetricRow>();
    const add = (day: string, metric: MetricKey, dim: MetricDimension, value: string, n = 1) => {
      const key = `${day}|${metric}|${dim}|${value}`;
      const row = counts.get(key) ?? {
        day,
        metric,
        dimension: dim,
        dimensionValue: value,
        value: 0,
      };
      row.value += n;
      counts.set(key, row);
    };
    for (const day of days) for (const m of METRICS) add(day, m.key, 'none', 'all', 0);

    const restricted = new Set(
      (await Promise.all(sources.map((s) => s.restrictedIds?.() ?? []))).flat(),
    );
    const counted = (metric: MetricKey, userId?: string) =>
      !(userId && MEMBER_METRICS.has(metric) && restricted.has(userId));

    // Dated events.
    const from = dayStartUtc(fromDay, tz);
    const to = dayStartUtc(addDays(toDay, 1), tz);
    const events = (await Promise.all(sources.map((s) => s.events?.(from, to) ?? []))).flat();
    const signups: (MetricEvent & { day: string; userId: string })[] = [];
    for (const event of events) {
      const day = reportingDay(event.at, tz);
      if (!days.has(day) || !counted(event.metric, event.userId)) continue;
      if (event.metric === 'signups' && event.userId) {
        signups.push({ ...event, day, userId: event.userId });
        continue;
      }
      add(day, event.metric, 'none', 'all');
      if (event.dims?.type) add(day, event.metric, 'type', event.dims.type);
      if (event.dims?.sector) add(day, event.metric, 'sector', event.dims.sector);
      if (event.dims && 'country' in event.dims) {
        add(day, event.metric, 'country', event.dims.country ?? NOT_SET);
      }
    }

    // Sign-ups and activation, with the members' facts (a member counts under each sector, D-568).
    const facts = await this.memberFacts(
      sources,
      signups.map((s) => s.userId),
    );
    const firstActions = await this.deps.activation.firstActions(signups.map((s) => s.userId));
    const byMember = (metric: MetricKey, day: string, member: MemberFacts | undefined) => {
      add(day, metric, 'none', 'all');
      const sectors = member?.sectors?.length ? member.sectors : [NOT_SET];
      for (const sector of sectors) add(day, metric, 'sector', sector);
      add(day, metric, 'country', member?.country ?? NOT_SET);
    };
    for (const signup of signups) {
      const member = facts.get(signup.userId);
      byMember('signups', signup.day, member);
      if (member?.verified) add(signup.day, 'signups_verified', 'none', 'all');
      const actions = activatingActions(
        {
          createdAt: signup.at,
          emailVerifiedAt: member?.verified ? signup.at : null,
          onboardingCompletedAt: member?.onboarded ? signup.at : null,
          events: firstActions.filter((a) => a.userId === signup.userId),
        },
        this.deps.activationWindowDays,
      );
      if (actions.length === 0) continue;
      byMember('activated_users', signup.day, member);
      for (const action of actions) add(signup.day, 'activated_users', 'action', action);
    }

    // Weekly and monthly active members: distinct members active in the 7 or 30 days ending that day.
    const activity = (
      await Promise.all(sources.map((s) => s.activityDays?.(addDays(fromDay, -29), toDay) ?? []))
    ).flat();
    const activeOn = new Map<string, Set<string>>();
    for (const { userId, day } of activity) {
      if (restricted.has(userId)) continue;
      const set = activeOn.get(day) ?? new Set<string>();
      set.add(userId);
      activeOn.set(day, set);
    }
    for (const day of days) {
      for (const [metric, span] of [
        ['wau', 7],
        ['mau', 30],
      ] as const) {
        const members = new Set<string>();
        for (let i = 0; i < span; i += 1) {
          for (const id of activeOn.get(addDays(day, -i)) ?? []) members.add(id);
        }
        add(day, metric, 'none', 'all', members.size);
      }
    }

    return [...counts.values()].filter((r) => r.dimension === 'none' || r.value > 0);
  }

  private async memberFacts(sources: MetricSource[], userIds: string[]) {
    const merged = new Map<string, MemberFacts>();
    if (userIds.length === 0) return merged;
    const all = (await Promise.all(sources.map((s) => s.members?.(userIds) ?? []))).flat();
    for (const f of all) merged.set(f.userId, { ...merged.get(f.userId), ...f });
    return merged;
  }
}
