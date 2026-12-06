// Retention (PP1.12-S01; SRS §5.2; D-i): each rule turns "now" into a cutoff; records older than the
// cutoff are removed by the nightly retention job (S05), except the review rule, which only lists
// moderation records and audit events for the monthly retention review (nothing deleted). Expired
// sessions have no extra days: they are deleted once past `expiresAt` (R2-F1, D-607).

const DAY_MS = 86_400_000;

export type RetentionRule =
  | 'expiredExports'
  | 'usedAuthTokens'
  | 'expiredSessions'
  | 'dispatchedOutbox'
  | 'deletedContent'
  | 'closedOpportunities'
  | 'reviewListing';

export type RetentionSettings = {
  exportLinkTtlDays: number;
  authTokenDays: number;
  outboxDays: number;
  deletedContentDays: number;
  closedOpportunityDays: number;
  reviewDays: number;
};

const DAYS: Readonly<Record<RetentionRule, (s: RetentionSettings) => number>> = {
  expiredExports: (s) => s.exportLinkTtlDays,
  usedAuthTokens: (s) => s.authTokenDays,
  expiredSessions: () => 0,
  dispatchedOutbox: (s) => s.outboxDays,
  deletedContent: (s) => s.deletedContentDays,
  closedOpportunities: (s) => s.closedOpportunityDays,
  reviewListing: (s) => s.reviewDays,
};

/** The moment before which a rule's records are past retention. */
export function retentionCutoff(rule: RetentionRule, now: Date, settings: RetentionSettings): Date {
  return new Date(now.getTime() - DAYS[rule](settings) * DAY_MS);
}

/** Every rule's cutoff at once (the retention job reads them together). */
export function retentionCutoffs(now: Date, settings: RetentionSettings) {
  return Object.fromEntries(
    (Object.keys(DAYS) as RetentionRule[]).map((rule) => [
      rule,
      retentionCutoff(rule, now, settings),
    ]),
  ) as Record<RetentionRule, Date>;
}

/** When a confirmed deletion is purged (D-f): the grace period after confirmation. */
export const purgeAfter = (confirmedAt: Date, graceDays: number): Date =>
  new Date(confirmedAt.getTime() + graceDays * DAY_MS);

/** When the reminder goes out: DELETION_REMINDER_HOURS before the purge, never before confirmation. */
export function reminderAt(confirmedAt: Date, purge: Date, reminderHours: number): Date {
  const at = purge.getTime() - reminderHours * 3_600_000;
  return new Date(Math.max(at, confirmedAt.getTime()));
}
