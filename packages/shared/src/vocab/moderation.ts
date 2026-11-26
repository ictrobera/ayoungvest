// Moderation vocabularies (PP1.11-S01a; TRS-01, TRS-03; D-446, D-447). Codes are stored in the
// database and append-only, like the other lists. English labels arrive with the Report dialog
// (S07, D-446), so these lists are not in VOCABS yet.

/** Why someone reports an item (TRS-01). Each report stores its exact reason (D-447). */
export const REPORT_REASONS = [
  'spam',
  'scam_fraud',
  'harassment',
  'impersonation',
  'ip_concern',
  'false_information',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** The five groups warning history is shown in (D-447 answer 1). */
export const REASON_GROUPS = ['spam_scams', 'abuse', 'rights', 'misinformation', 'other'] as const;
export type ReasonGroup = (typeof REASON_GROUPS)[number];

export const REASON_GROUP_OF: Readonly<Record<ReportReason, ReasonGroup>> = Object.freeze({
  spam: 'spam_scams',
  scam_fraud: 'spam_scams',
  harassment: 'abuse',
  impersonation: 'abuse',
  ip_concern: 'rights',
  false_information: 'misinformation',
  other: 'other',
});

/**
 * Everything that can be reported. `message` and `organization` exist for P2.3 and P2.8 and are
 * refused until then (REPORTABLE_NOW).
 */
export const REPORT_TARGET_TYPES = [
  'profile',
  'post',
  'comment',
  'project',
  'project_update',
  'opportunity',
  'join_request_decline_note',
  'connection_request_note',
  'join_request_message',
  'message',
  'organization',
] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

const LATER: readonly ReportTargetType[] = ['message', 'organization'];
export const REPORTABLE_NOW: readonly ReportTargetType[] = REPORT_TARGET_TYPES.filter(
  (t) => !LATER.includes(t),
);

/** Types whose reports may hide content automatically once enabled (AUTO_HIDE_THRESHOLDS). */
export const AUTO_HIDE_TARGET_TYPES: readonly ReportTargetType[] = REPORTABLE_NOW.filter(
  (t) => t !== 'opportunity', // opportunities keep their fixed P1.10 rules (D-447 answer 4)
);

/**
 * P1.10's curator steps that close a reported listing's case (S04a, D-477): recorded only by those
 * steps, never through the case-action endpoint.
 */
export const LISTING_ACTIONS = ['close_listing', 'archive_listing', 'mark_checked'] as const;

/** What a moderator (or the system) can do (TRS-04). */
export const MODERATION_ACTIONS = [
  'dismiss',
  'hide_content',
  'remove_content',
  'restore_content',
  'warn_user',
  'suspend_user',
  'unsuspend_user',
  'ban_user',
  ...LISTING_ACTIONS,
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];
