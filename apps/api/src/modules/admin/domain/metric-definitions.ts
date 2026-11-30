import { addDays, daysBetween, reportingDay } from '../../../shared/domain/reporting-time.js';

// ADM-02 metric definitions (PP1.13-S01b; plan T3, Q-16; D-559, A-2 to A-4). Each metric says what is
// counted, by which timestamp it lands on a reporting day, the breakdowns it allows and who sees it.
// The full wording is in docs/metrics.md; S02 computes them. Common rules: days are taken in
// REPORTING_TZ; members with a processing restriction (P1.12) are left out; deleted members count
// only in the deletion metrics; only aggregates are shown, never named members.

export type MetricDimension = 'none' | 'sector' | 'country' | 'action' | 'type';

export type MetricKey =
  | 'signups'
  | 'signups_verified'
  | 'activated_users'
  | 'wau'
  | 'mau'
  | 'projects_published'
  | 'connections'
  | 'opportunities_saved'
  | 'reports_opened'
  | 'reports_closed'
  | 'moderation_actions'
  | 'account_deletions'
  | 'data_requests_created'
  | 'data_requests_closed';

export type MetricDefinition = {
  key: MetricKey;
  /** What one unit is, and the timestamp that places it on a day. */
  counts: string;
  dimensions: readonly MetricDimension[];
  /** Moderators see the moderation metrics in their queue view; everything else is admin only. */
  moderatorVisible: boolean;
  /** A value is a distinct-user count over a trailing window, not a sum of daily events. */
  trailingDays?: number;
};

const D = (
  key: MetricKey,
  counts: string,
  dimensions: readonly MetricDimension[] = ['none'],
  extra: Partial<MetricDefinition> = {},
): MetricDefinition => ({ key, counts, dimensions, moderatorVisible: false, ...extra });

export const METRICS: readonly MetricDefinition[] = [
  D('signups', 'accounts created (createdAt), verified or not (A-2)', [
    'none',
    'sector',
    'country',
  ]),
  D('signups_verified', 'accounts created that day which have verified their email', ['none']),
  D(
    'activated_users',
    'members by sign-up day who are verified, finished onboarding and did an activating action within the window',
    ['none', 'sector', 'country', 'action'],
  ),
  D(
    'wau',
    'distinct members with an activity day in the 7 reporting days ending that day',
    ['none'],
    {
      trailingDays: 7,
    },
  ),
  D(
    'mau',
    'distinct members with an activity day in the 30 reporting days ending that day',
    ['none'],
    {
      trailingDays: 30,
    },
  ),
  D('projects_published', 'projects by first publishedAt', ['none', 'sector', 'country']),
  D('connections', 'connection requests accepted (respondedAt)', ['none']),
  D('opportunities_saved', 'listings saved (createdAt)', ['none']),
  D('reports_opened', 'moderation cases opened (openedAt)', ['none'], { moderatorVisible: true }),
  D('reports_closed', 'moderation cases resolved (resolvedAt)', ['none'], {
    moderatorVisible: true,
  }),
  D('moderation_actions', 'moderator actions (createdAt), by action type', ['none', 'type'], {
    moderatorVisible: true,
  }),
  D('account_deletions', 'account deletions confirmed and accounts purged, by stage', [
    'none',
    'type',
  ]),
  D('data_requests_created', 'data-subject requests received (createdAt), by kind', [
    'none',
    'type',
  ]),
  D('data_requests_closed', 'data-subject requests closed (closedAt), by kind', ['none', 'type']),
];

export const metricByKey = new Map(METRICS.map((m) => [m.key, m]));

/** Breakdown cells below this are shown as "<5"; totals stay true counts (A-4). */
export const SUPPRESS_BELOW = 5;

export type ActivationAction =
  | 'project_published'
  | 'connection_accepted'
  | 'post_created'
  | 'team_joined'
  | 'opportunity_saved';

export type ActivationCandidate = {
  createdAt: Date;
  emailVerifiedAt: Date | null;
  onboardingCompletedAt: Date | null;
  /** The member's first time for each action (user_activation_events). */
  events: readonly { action: ActivationAction; occurredAt: Date }[];
};

/**
 * Activation (D-559): verified, onboarding finished, and at least one activating action within
 * `windowDays` of sign-up. Returns the qualifying actions (for the "action" breakdown); empty when
 * the member is not activated. Events after the window are kept in the data but don't count.
 */
export function activatingActions(
  member: ActivationCandidate,
  windowDays: number,
): ActivationAction[] {
  if (!member.emailVerifiedAt || !member.onboardingCompletedAt) return [];
  const end = member.createdAt.getTime() + windowDays * 24 * 60 * 60 * 1000;
  return member.events
    .filter(
      (e) => e.occurredAt.getTime() >= member.createdAt.getTime() && e.occurredAt.getTime() <= end,
    )
    .map((e) => e.action);
}

/**
 * A sign-up day's activation count is provisional while some of that day's members can still
 * activate, i.e. until the window from the end of that day has passed (A-3).
 */
export function isProvisionalCohort(
  signupDay: string,
  now: Date,
  tz: string,
  windowDays: number,
): boolean {
  return daysBetween(addDays(signupDay, windowDays), reportingDay(now, tz)) <= 0;
}
