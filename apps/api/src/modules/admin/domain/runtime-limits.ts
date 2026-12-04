import type { RuntimeLimit } from '@ayoungvest/shared';

// The read-only runtime limits view (PP1.13-S03b; D-559 A-7, D-574 answer 5, D-576 answer 5): the
// values a deploy can change, as running. Each phase adds its config values here. Constants written
// in the code are not listed; descriptions are in the web app's locale files (S05).

type Group = RuntimeLimit['group'];
type Unit = RuntimeLimit['unit'];

/** [env name, group, unit, source phase] */
const CONFIG_LIMITS: readonly (readonly [string, Group, Unit, string])[] = [
  ['NOTIFICATIONS_UNDO_SECONDS', 'windows', 'seconds', 'P1.4'],
  ['NOTIFICATIONS_RETENTION_DAYS', 'retention', 'days', 'P1.4'],
  ['MODERATION_NOTICE_RETENTION_DAYS', 'retention', 'days', 'P1.4'],
  ['CONNECTION_PENDING_LIMIT', 'caps', 'count', 'P1.5'],
  ['CONNECTION_DAILY_LIMIT', 'caps', 'count', 'P1.5'],
  ['CONNECTION_DAILY_WINDOW_HOURS', 'windows', 'hours', 'P1.5'],
  ['CONNECTION_REQUEST_EXPIRY_DAYS', 'expiries', 'days', 'P1.5'],
  ['CONNECTION_DECLINE_COOLDOWN_DAYS', 'windows', 'days', 'P1.5'],
  ['PROJECT_RESTORE_DAYS', 'gracePeriods', 'days', 'P1.6'],
  ['TEAM_CAP', 'caps', 'count', 'P1.7'],
  ['JOIN_REQUEST_EXPIRY_DAYS', 'expiries', 'days', 'P1.7'],
  ['INVITATION_EXPIRY_DAYS', 'expiries', 'days', 'P1.7'],
  ['JOIN_DECLINE_COOLDOWN_DAYS', 'windows', 'days', 'P1.7'],
  ['JOIN_EXPIRY_REMINDER_DAYS', 'windows', 'days', 'P1.7'],
  ['OWNERSHIP_OFFER_EXPIRY_DAYS', 'expiries', 'days', 'P1.7'],
  ['TEAM_HISTORY_RETENTION_DAYS', 'retention', 'days', 'P1.7'],
  ['MENTIONS_PER_ITEM', 'caps', 'count', 'P1.8'],
  ['MENTIONS_PER_DAY', 'caps', 'count', 'P1.8'],
  ['CONTENT_REVISION_RETENTION_DAYS', 'retention', 'days', 'P1.8'],
  ['REMOVED_CONTENT_HOLD_DAYS', 'retention', 'days', 'P1.8'],
  ['SEARCH_NEW_ACCOUNT_DAYS', 'windows', 'days', 'P1.9'],
  ['SEARCH_ABUSE_RETENTION_DAYS', 'retention', 'days', 'P1.9'],
  ['EMAIL_INVITE_LOG_RETENTION_DAYS', 'retention', 'days', 'P1.9'],
  ['REQUIRE_SECOND_CURATOR', 'switches', 'switch', 'P1.10'],
  ['OPP_UNDER_REVIEW_REPORTERS', 'caps', 'count', 'P1.10'],
  ['OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS', 'windows', 'days', 'P1.10'],
  ['REPORTS_PER_USER_PER_DAY', 'caps', 'count', 'P1.11'],
  ['URGENT_REVIEW_TARGET_HOURS', 'windows', 'hours', 'P1.11'],
  ['APPEAL_WINDOW_DAYS', 'windows', 'days', 'P1.11'],
  ['APPEAL_REVIEW_TARGET_DAYS', 'windows', 'days', 'P1.11'],
  ['APPEAL_TOKEN_TTL_DAYS', 'expiries', 'days', 'P1.11'],
  ['WARNING_WINDOW_MONTHS', 'windows', 'months', 'P1.11'],
  ['WARNING_SUGGEST_THRESHOLD', 'caps', 'count', 'P1.11'],
  ['MY_REPORTS_RETENTION_DAYS', 'retention', 'days', 'P1.11'],
  ['IP_BLOCK_DEFAULT_HOURS', 'windows', 'hours', 'P1.11'],
  ['IP_BLOCK_MAX_HOURS', 'caps', 'hours', 'P1.11'],
  ['SEARCH_RESTRICTION_MAX_DAYS', 'caps', 'days', 'P1.11'],
  ['REPORT_ABUSE_THRESHOLD', 'caps', 'count', 'P1.11'],
  ['REPORT_ABUSE_WINDOW_DAYS', 'windows', 'days', 'P1.11'],
  ['SUSPENSION_MAX_DAYS', 'caps', 'days', 'P1.11'],
  ['DELETION_GRACE_DAYS', 'gracePeriods', 'days', 'P1.12'],
  ['DELETION_REMINDER_HOURS', 'windows', 'hours', 'P1.12'],
  ['EXPORT_COOLDOWN_HOURS', 'windows', 'hours', 'P1.12'],
  ['EXPORT_LINK_TTL_DAYS', 'expiries', 'days', 'P1.12'],
  ['DSR_DUE_DAYS', 'windows', 'days', 'P1.12'],
  ['RETENTION_AUTH_TOKEN_DAYS', 'retention', 'days', 'P1.12'],
  ['RETENTION_OUTBOX_DAYS', 'retention', 'days', 'P1.12'],
  ['RETENTION_DELETED_CONTENT_DAYS', 'retention', 'days', 'P1.12'],
  ['RETENTION_CLOSED_OPPORTUNITY_DAYS', 'retention', 'days', 'P1.12'],
  ['RETENTION_REVIEW_DAYS', 'retention', 'days', 'P1.12'],
  ['ACTIVATION_WINDOW_DAYS', 'windows', 'days', 'P1.13'],
];

/** Rate-limit policies added after the central table (PM0.2-S11); the rest are from M0.2. */
const POLICY_SOURCES: Readonly<Record<string, string>> = {
  connectionsList: 'P1.5',
  likersList: 'P1.8',
  mentionSearch: 'P1.8',
  searchMember: 'P1.9',
  searchNewAccount: 'P1.9',
  searchVisitor: 'P1.9',
  emailInvite: 'P1.9',
  report: 'P1.11',
  appeal: 'P1.11',
  deletionLink: 'P1.12',
  dataRequest: 'P1.12',
  errorTest: 'P1.14',
  cspReport: 'P1.14',
};

type Rule = { windowSec: number; max: number; keyBy: 'ip' | 'user' | 'email' | 'token' };

/** The list, from the running config and rate-limit policies (after any overrides). */
export function runtimeLimits(
  config: Readonly<Record<string, unknown>>,
  policies: Readonly<Record<string, readonly Rule[]>>,
): RuntimeLimit[] {
  const fromConfig = CONFIG_LIMITS.map(([code, group, unit, source]) => ({
    code,
    group,
    unit,
    source,
    value: config[code] as number | boolean,
  }));
  // Reports that hide content automatically, per content type (P1.11); none listed when off.
  const autoHide = Object.entries(config.AUTO_HIDE_THRESHOLDS as Record<string, number>).map(
    ([type, value]) => ({
      code: `AUTO_HIDE_THRESHOLDS.${type}`,
      group: 'caps' as const,
      unit: 'count' as const,
      source: 'P1.11',
      value,
    }),
  );
  const rateLimits = Object.entries(policies).flatMap(([policy, rules]) =>
    rules.map((rule) => ({
      code: `rateLimit.${policy}`,
      group: 'rateLimits' as const,
      unit: 'requests' as const,
      source: POLICY_SOURCES[policy] ?? 'M0.2',
      value: rule.max,
      per: rule.keyBy,
      windowSeconds: rule.windowSec,
    })),
  );
  return [...rateLimits, ...fromConfig, ...autoHide];
}
