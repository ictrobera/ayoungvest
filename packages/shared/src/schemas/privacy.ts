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
