import type {
  DuplicateMatchDto,
  OpportunityStatus,
  PermittedUse,
  ReviewState,
  VerificationStatus,
} from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { PublishSource } from '../domain/publish-rules.js';

// Opportunity Hub ports (PP1.10-S02a). The service works on these shapes; Prisma lives in
// infrastructure/.

/** What a curator writes: the fields as stored (deadline as a UTC instant). */
export type ListingData = {
  title: string;
  organizationName: string;
  type: string;
  sourceId: string | null;
  sourceUrl: string;
  sourceUrlNormalized: string;
  applicationUrl: string | null;
  description: string | null;
  eligibility: string | null;
  benefits: string | null;
  requirements: string | null;
  deadlineAt: Date | null;
  deadlineTimezone: string | null;
  deadlineDateOnly: boolean;
  isRolling: boolean;
  /** `YYYY-MM-DD`. */
  publicationDate: string | null;
  unconfirmedFields: string[];
  eligibleGeography: string[];
  sectors: string[];
  stages: string[];
};

export type ListingRecord = ListingData & {
  id: string;
  status: OpportunityStatus;
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  reviewState: ReviewState;
  hidden: boolean;
  /** What the source permits; null without a source (S04a: full text or a summary). */
  sourcePermittedUse: PermittedUse | null;
  lastCheckedAt: Date;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CurationFilter = {
  status?: OpportunityStatus | undefined;
  verification?: VerificationStatus | undefined;
  reviewState?: ReviewState | undefined;
  hidden?: boolean | undefined;
  /** Open listings last checked before this time. */
  checkedBefore?: Date | undefined;
  q?: string | undefined;
};

export interface ListingRepository {
  find(tx: Tx | null, id: string): Promise<ListingRecord | null>;
  /** In the order of `ids`; missing ones are left out. */
  findMany(ids: readonly string[]): Promise<ListingRecord[]>;
  /** Open and draft listings with this normalized source URL, other than `exceptId`. */
  duplicates(tx: Tx, normalizedUrl: string, exceptId: string | null): Promise<DuplicateMatchDto[]>;
  sourceExists(tx: Tx, sourceId: string): Promise<boolean>;
  create(tx: Tx, id: string, data: ListingData, by: string, at: Date): Promise<void>;
  /** Replaces the fields and tags; `resetVerification` makes the listing unverified. */
  update(
    tx: Tx,
    id: string,
    data: ListingData,
    by: string,
    options: { resetVerification: boolean },
  ): Promise<void>;
  markChecked(tx: Tx, id: string, by: string, at: Date): Promise<void>;
  /** What publishing needs to know about a source (S02b). */
  source(tx: Tx, sourceId: string): Promise<PublishSource | null>;
  /** `closedAt` is set when closing and kept otherwise. */
  setStatus(
    tx: Tx,
    id: string,
    status: OpportunityStatus,
    by: string,
    closedAt: Date | null,
  ): Promise<void>;
  /** Open, non-rolling listings whose deadline has passed, oldest deadline first (S04b). */
  expiredOpen(now: Date, limit: number): Promise<string[]>;
  /** Closes them, keeping who last edited each one. */
  closeExpired(tx: Tx, ids: readonly string[], at: Date): Promise<void>;
  /** null shows the listing again. */
  setHidden(
    tx: Tx,
    id: string,
    hide: { reason: string; by: string; at: Date } | null,
  ): Promise<void>;
  /** Newest change first; `after` is the last row of the previous page. */
  list(
    filter: CurationFilter,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<ListingRecord[]>;
}

export type Audit = {
  record(
    tx: Tx,
    entry: {
      /** 'system' for the close job (S04b). */
      actor: Actor | 'system';
      action: string;
      targetType: string;
      targetId: string;
      reason?: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<unknown>;
};

/** Closes a reported listing's open case in a curator step's transaction (P1.11, D-475). */
export interface ListingCases {
  closeForListing(
    tx: Tx,
    actor: Actor,
    listingId: string,
    step: 'hide' | 'unhide' | 'close' | 'archive' | 'mark_checked',
    reason: string | null,
  ): Promise<void>;
}
