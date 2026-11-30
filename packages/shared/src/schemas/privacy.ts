import { z } from 'zod';

// Account deletion (PP1.12-S03a; PRF-08; D-c, D-d): the preview, the request and the email link.

const id = z.string().min(1).max(64);

/** The updates in shared projects the person chooses to delete; the rest stay as "Former member". */
export const deletionRequestSchema = z.object({
  deleteUpdateIds: z.array(id).max(1000).default([]),
  deleteAllUpdates: z.boolean().default(false),
});
export type DeletionRequestInput = z.infer<typeof deletionRequestSchema>;

export const deletionConfirmSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'DELETION_LINK_INVALID'),
});

/** The cancel link (S03b), from the email or the sign-in answer. */
export const deletionCancelSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'CANCEL_LINK_INVALID'),
});

/** What happens to a shared project the person owns (P1.7, D-525). */
export type SharedProjectOutcome =
  { kind: 'transfer'; newOwnerName: string | null } | { kind: 'archive' };

export type DeletionPreviewDto = {
  /** Days between confirming and the purge (DELETION_GRACE_DAYS). */
  graceDays: number;
  /** Deleted with everything in them. */
  soloProjects: { id: string; title: string }[];
  sharedProjects: { id: string; title: string; outcome: SharedProjectOutcome }[];
  /** The person's updates in shared projects: kept as "Former member" unless chosen. */
  updates: { id: string; projectTitle: string; excerpt: string; createdAt: string }[];
  /** What each part of the account deletes and keeps (counts). */
  modules: { module: string; deleted: Record<string, number>; kept: Record<string, number> }[];
  /** Something of theirs is under review: kept as evidence (D-e). */
  underReview: boolean;
};

/** One data export as the person's export page lists it (PP1.12-S04a, PRF-09). */
export type DataExportDto = {
  id: string;
  status: 'queued' | 'running' | 'ready' | 'failed' | 'expired';
  requestedAt: string;
  readyAt: string | null;
  /** Until when the download works (EXPORT_LINK_TTL_DAYS after it is ready). */
  expiresAt: string | null;
};

// Data-subject requests (PP1.12-S05a; SRS §5.3; D-545). Access and erasure are logged by the export
// and the deletion flows; these four are asked for in writing and answered by an admin.

export const DATA_REQUEST_TYPES = ['restrict', 'object', 'correct', 'other'] as const;
export type DataRequestType = (typeof DATA_REQUEST_TYPES)[number] | 'access' | 'erase';
export type DataRequestStatus = 'open' | 'in_progress' | 'completed' | 'rejected';

export const dataRequestCreateSchema = z.object({
  type: z.enum(DATA_REQUEST_TYPES),
  details: z.string().trim().min(10, 'TOO_SHORT').max(2000, 'TOO_LONG'),
});
export type DataRequestCreateInput = z.infer<typeof dataRequestCreateSchema>;

/** One request as the person sees it: the admin's resolution once decided (D-545). */
export type DataRequestDto = {
  id: string;
  type: DataRequestType;
  details: string;
  status: DataRequestStatus;
  resolution: string | null;
  dueAt: string;
  createdAt: string;
  closedAt: string | null;
};

export const adminDataRequestsQuerySchema = z.object({
  status: z.enum(['open', 'in_progress', 'completed', 'rejected']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const decideDataRequestSchema = z
  .object({
    status: z.enum(['in_progress', 'completed', 'rejected']),
    resolution: z.string().trim().max(2000, 'TOO_LONG').optional(),
  })
  .refine((v) => v.status === 'in_progress' || (v.resolution?.length ?? 0) > 0, {
    path: ['resolution'],
    message: 'REQUIRED',
  });
export type DecideDataRequestInput = z.infer<typeof decideDataRequestSchema>;

/** One request in the admin queue: who asked, and whether it is past its due date. */
export type AdminDataRequestDto = DataRequestDto & {
  user: { id: string; displayName: string | null; email: string | null } | null;
  overdue: boolean;
};

// The privacy switches and the processing restriction (PP1.12-S05b; A-7; D-547).

export const privacySettingsSchema = z
  .object({
    showInPeopleSearch: z.boolean().optional(),
    showInSuggestions: z.boolean().optional(),
  })
  .refine((v) => v.showInPeopleSearch !== undefined || v.showInSuggestions !== undefined, {
    path: ['showInPeopleSearch'],
    message: 'REQUIRED',
  });
export type PrivacySettingsInput = z.infer<typeof privacySettingsSchema>;

export type PrivacySettingsDto = {
  showInPeopleSearch: boolean;
  showInSuggestions: boolean;
  /** An admin restricted the processing of this account's data (out of search and picks). */
  processingRestricted: boolean;
};

export const processingRestrictionSchema = z.object({
  reason: z.string().trim().min(3, 'TOO_SHORT').max(500, 'TOO_LONG'),
});

/** The monthly retention review for admins (PP1.12-S05d): counts only, nothing deleted. */
export type RetentionReviewDto = {
  /** Records older than this many days are counted (RETENTION_REVIEW_DAYS). */
  reviewDays: number;
  oldestModerationAt: string | null;
  oldestAuditAt: string | null;
  runs: { id: string; ranAt: string; moderationCount: number; auditCount: number }[];
};

/** One consent the person gave, as Settings → Privacy lists it (PP1.12-S07a; LEG-01). */
export type ConsentDto = {
  kind: 'terms' | 'privacy' | 'code_of_conduct' | 'data_hosting';
  documentVersion: string | null;
  grantedAt: string;
  withdrawnAt: string | null;
};

/** An account's processing restriction for the admin user page (PP1.12-S07b). */
export type ProcessingRestrictionDto = { reason: string; appliedAt: string } | null;
