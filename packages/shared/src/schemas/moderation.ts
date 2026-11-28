import { z } from 'zod';

import { limits } from '../constants/limits.js';
import {
  LISTING_ACTIONS,
  MODERATION_ACTIONS,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
  type ModerationAction,
  type ReportReason,
  type ReportTargetType,
} from '../vocab/moderation.js';

// Moderation contracts (PP1.11-S01a; TRS-01, TRS-03–05; D-446, D-447). These check the shape
// only; the rules that need the database, the clock or roles (limits per day, the hierarchy,
// appeal windows, who may review) are in the API's moderation domain (S01b).

const m = limits.moderation;

export const MODERATION_QUEUES = ['moderation', 'curation', 'admin'] as const;
export type ModerationQueue = (typeof MODERATION_QUEUES)[number];
export const CASE_STATUSES = ['open', 'resolved'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
/** `rejected_abusive` is never shown to the reporter (D-i, A-5). */
export const REPORT_STATUSES = ['pending', 'actioned', 'no_violation', 'rejected_abusive'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const APPEAL_STATUSES = ['open', 'upheld', 'overturned'] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];
/** Where an IP block applies: search only in R1 (A-1). */
export const IP_BLOCK_SCOPES = ['search'] as const;
export type IpBlockScope = (typeof IP_BLOCK_SCOPES)[number];
/** Which `hidden by` a content row carries (A-7): lifting a restriction restores only its own. */
export const HIDDEN_BY = ['moderation', 'account_restriction'] as const;
export type HiddenBy = (typeof HIDDEN_BY)[number];

const id = z.string().min(1).max(64);
const reasonText = (min: number, max: number) =>
  z.string().trim().min(min, 'TOO_SHORT').max(max, 'TOO_LONG');

/** POST /reports (S03): one per reporter and item; details are optional. */
export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  details: z
    .string()
    .trim()
    .max(m.reportDetailsMax, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;

const USER_ACTIONS: readonly ModerationAction[] = ['warn_user', 'suspend_user', 'ban_user'];
/** Actions on the owner, where the suspension suggestion applies (D-476). */
const ON_OWNER: readonly ModerationAction[] = [...USER_ACTIONS, 'hide_content', 'remove_content'];
const CASE_ACTIONS = MODERATION_ACTIONS.filter(
  (a) => !(LISTING_ACTIONS as readonly string[]).includes(a),
) as Exclude<ModerationAction, (typeof LISTING_ACTIONS)[number]>[];

/**
 * A moderator's action on a case (S04, S05). Every action has a written reason (TRS-04); all but
 * `dismiss` also store the exact reason code (D-447 B). A suspension needs its end. Hide and remove
 * can also warn the owner (D-476); a dismissal can mark single reports as abusive (D-475).
 */
export const caseActionSchema = z
  .object({
    action: z.enum(CASE_ACTIONS as [ModerationAction, ...ModerationAction[]]),
    reason: reasonText(5, m.actionReasonMax),
    reasonCode: z.enum(REPORT_REASONS).nullable().default(null),
    until: z.iso.datetime({ offset: true }).nullable().default(null),
    /** Required by S04 when the form suggested a suspension and the moderator chose otherwise. */
    suggestionOverrideReason: reasonText(5, m.overrideReasonMax).nullable().default(null),
    alsoWarn: z.boolean().default(false),
    abusiveReportIds: z.array(id).max(1_000).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.action !== 'dismiss' && value.reasonCode === null) {
      ctx.addIssue({ code: 'custom', path: ['reasonCode'], message: 'REQUIRED' });
    }
    if (value.action === 'suspend_user' && value.until === null) {
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'REQUIRED' });
    }
    if (value.action !== 'suspend_user' && value.until !== null) {
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'NOT_ALLOWED' });
    }
    if (value.alsoWarn && value.action !== 'hide_content' && value.action !== 'remove_content') {
      ctx.addIssue({ code: 'custom', path: ['alsoWarn'], message: 'NOT_ALLOWED' });
    }
    if (value.action !== 'dismiss' && value.abusiveReportIds.length > 0) {
      ctx.addIssue({ code: 'custom', path: ['abusiveReportIds'], message: 'NOT_ALLOWED' });
    }
    if (!ON_OWNER.includes(value.action) && value.suggestionOverrideReason !== null) {
      ctx.addIssue({ code: 'custom', path: ['suggestionOverrideReason'], message: 'NOT_ALLOWED' });
    }
  });
export type CaseActionInput = z.infer<typeof caseActionSchema>;

/**
 * An appeal (S06a, D-491): signed in with the action's id, or signed out with the single-use link
 * token from a suspension or ban; exactly one of them.
 */
export const createAppealSchema = z
  .object({
    message: reasonText(10, m.appealMessageMax),
    actionId: id.optional(),
    token: z.string().min(20).max(200).optional(),
  })
  .refine((v) => (v.actionId === undefined) !== (v.token === undefined), {
    path: ['actionId'],
    message: 'REQUIRED',
  });
export type CreateAppealInput = z.infer<typeof createAppealSchema>;

export const decideAppealSchema = z.object({
  decision: z.enum(['upheld', 'overturned']),
  reason: reasonText(5, m.decisionReasonMax),
});
export type DecideAppealInput = z.infer<typeof decideAppealSchema>;

/**
 * What an item's owner sees on their own hidden or removed item (PP1.11-S02b; D-c, D-456, D-459):
 * the state, the reason code and the action, from which the web app builds the appeal link (S10).
 * Others never get it: for them the item is missing (or a "Removed by moderators" placeholder for
 * a comment with replies, D-460).
 */
export type ModerationNoticeDto = {
  state: 'hidden' | 'removed';
  reasonCode: ReportReason | null;
  actionId: string | null;
};

/**
 * One entry of My reports (PP1.11-S03b, D-473), kept 90 days: never the outcome beyond the generic
 * notice, nor who else reported. `href` while the reporter can still open the item.
 */
export type MyReportDto = {
  id: string;
  targetType: ReportTargetType;
  reason: ReportReason;
  status: 'open' | 'reviewed';
  createdAt: string;
  href: string | null;
};

/** A case in a queue (PP1.11-S04b): reporter IDs only for moderators and admins. */
export type ModerationCaseDto = {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  queue: ModerationQueue;
  status: CaseStatus;
  urgent: boolean;
  overdue: boolean;
  reviewDueAt: string | null;
  reportCount: number;
  openedAt: string;
  owner: { id: string; displayName: string | null; role: string; status: string } | null;
  resolvedAt: string | null;
  snapshot: { title: string | null; text: string } | null;
  reports: {
    id: string;
    reason: ReportReason;
    details: string | null;
    status: ReportStatus;
    createdAt: string;
    reporterId?: string;
  }[];
};

/** One recorded action on a case or in the owner's history. */
export type ModerationActionDto = {
  id: string;
  action: ModerationAction;
  actorRole: string;
  reason: string;
  reasonCode: ReportReason | null;
  reasonCategory: string | null;
  suggestionOverrideReason: string | null;
  reversed: boolean;
  createdAt: string;
};

/**
 * The case detail (S04b, D-480): every snapshot with 5-minute links to its evidence images, the
 * actions, and the owner's warning history (D-g).
 */
export type ModerationCaseDetailDto = ModerationCaseDto & {
  snapshots: {
    id: string;
    title: string | null;
    text: string;
    links: string[];
    images: string[];
    createdAt: string;
  }[];
  /** The P1.8 audited revisions, where the item has versions. */
  revisionsHref: string | null;
  actions: ModerationActionDto[];
  history: { group: string; actions: ModerationActionDto[] }[];
  warnings: number;
  suggestSuspension: boolean;
};

/**
 * What the appeal page shows (S06a, D-491): the action, whether it can still be appealed and until
 * when, and for hidden or removed content the version moderators reviewed (read-only).
 */
export type AppealContextDto = {
  actionId: string;
  action: ModerationAction;
  reasonCode: ReportReason | null;
  createdAt: string;
  /** A suspension's end. */
  until: string | null;
  appealableUntil: string;
  eligible: boolean;
  refusal: 'NOT_APPEALABLE' | 'ALREADY_APPEALED' | 'REVERSED' | 'WINDOW_CLOSED' | null;
  snapshot: { title: string | null; text: string; links: string[] } | null;
};

/** An appeal for reviewers (PP1.11-S06b, S09a; D-493, D-505). */
export type ModerationAppealDto = {
  id: string;
  userId: string;
  message: string;
  status: AppealStatus;
  selfReview: boolean;
  decidedBy: string | null;
  overdue: boolean;
  reviewDueAt: string;
  createdAt: string;
  decidedAt: string | null;
  action: {
    id: string;
    action: ModerationAction;
    actorId: string;
    actorRole: string;
    targetType: ReportTargetType;
    targetId: string;
    reasonCode: ReportReason | null;
    reason: string;
    caseId: string | null;
    createdAt: string;
  };
};

/**
 * A person's moderation overview on the admin user page (PP1.11-S09b, D-507): their account state,
 * every action on them newest first, and the cases about their items.
 */
export type UserModerationDto = {
  status: string;
  suspendedUntil: string | null;
  searchRestrictedUntil: string | null;
  actions: (ModerationActionDto & { targetType: ReportTargetType; caseId: string | null })[];
  cases: {
    id: string;
    targetType: ReportTargetType;
    queue: ModerationQueue;
    status: CaseStatus;
    reportCount: number;
    openedAt: string;
    resolvedAt: string | null;
  }[];
};
