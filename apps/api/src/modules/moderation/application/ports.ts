import type { ModerationQueue, ReportReason, ReportTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { MetricEvent } from '../../admin/index.js';

// Ports of the moderation module (PP1.11-S02a; TRS-01, TRS-04; D-455 to D-458). Each module that
// owns a reportable item implements a `ModerationTarget` and registers it (registry.ts), so
// moderation never imports module internals.

export type ContentStatus = 'visible' | 'hidden' | 'removed';
export type SignedIn = Actor & { userId: string };

export type TargetFacts = {
  /** The owner, or a note's writer; null for opportunities (A-3). */
  ownerId: string | null;
  /** Null for items without a moderation status yet (profiles and notes until S02b). */
  status: ContentStatus | null;
};

/** What a moderator sees of the item at the time of the report (D-455, D-457). */
export type TargetSnapshot = {
  title: string | null;
  text: string;
  links: string[];
  /** Copied into the private evidence folder when the report freezes it (S03, D-458). */
  images: { bucket: 'public' | 'private'; key: string }[];
};

export type StatusChange = {
  status: ContentStatus;
  hiddenBy: 'moderation' | 'account_restriction' | null;
  actorId: string;
  reason: string;
};

export interface ModerationTarget {
  /** The item's owner and status; null when it doesn't exist or was deleted. */
  facts(targetId: string): Promise<TargetFacts | null>;
  /**
   * Whether `viewer` may report it: they can open it now through the normal pages (D-457), and for
   * notes they are its recipient (D-456).
   */
  canReport(viewer: SignedIn, targetId: string): Promise<boolean>;
  snapshot(targetId: string): Promise<TargetSnapshot | null>;
  /**
   * Applies a content effect inside the caller's transaction (S04). Absent where the item has no
   * moderation status yet (profiles and notes gain one in S02b).
   */
  setStatus?(tx: Tx, targetId: string, change: StatusChange): Promise<void>;
  /** Keeps the item's own current version as evidence for the case (P1.8 versions; S03a). */
  freeze?(tx: Tx, targetId: string, caseId: string): Promise<void>;
  /** Rules a module applies after each report, inside its transaction (opportunities, S03b). */
  afterReport?(tx: Tx, targetId: string, report: AfterReport): Promise<void>;
  /** When the item's case closes (S03b: the opportunity badge clears on "no violation"). */
  onResolved?(targetId: string, outcome: CaseOutcome): Promise<void>;
  /** Where the item opens, for My reports (S03b, D-473); null for notes. */
  link?(targetId: string): Promise<string | null>;
}

export type CaseOutcome = 'action_taken' | 'no_violation';
export type AfterReport = {
  reportId: string;
  reason: ReportReason;
  distinctReporters: number;
  /** The reporter may trigger an instant hide (D-470): only computed for scam reports. */
  reporterEligible: boolean;
};

/** Whether a reporter may trigger an instant hide of an unverified listing (P1.10, D-470). */
export interface ReporterFacts {
  eligibleForInstantHide(userId: string, minAccountAgeDays: number, now: Date): Promise<boolean>;
}

/** Open cases hold the item's purges (P1.6 projects, P1.8 versions; P1.12 deleted content). */
export interface ModerationHoldQuery {
  hasOpenCase(targetType: ReportTargetType, targetId: string): Promise<boolean>;
}

/** The roles of an item's owner, for routing (S01b `routeCase`) and the hierarchy. */
export interface RolesQuery {
  rolesOf(userId: string): Promise<string[]>;
  /** How many admins there are (the single-admin command, S05b). */
  adminCount(): Promise<number>;
}

/** The reason and action behind an owner's notice (S02b, D-456): the latest hide or remove. */
export type NoticeFacts = { reasonCode: ReportReason | null; actionId: string };

export interface ModerationNotices {
  latest(targetType: ReportTargetType, ids: readonly string[]): Promise<Map<string, NoticeFacts>>;
}

/**
 * The moderation metrics of some queues (PP1.13-S02c, D-572). With every queue, actions taken
 * without a case count too.
 */
export interface ModerationStatsQuery {
  /** Cases opened and resolved, and actions taken, with the time in [from, to). */
  events(queues: readonly ModerationQueue[], from: Date, to: Date): Promise<MetricEvent[]>;
  /** Hours from opening to resolution of the cases resolved in [from, to). */
  resolutionHours(queues: readonly ModerationQueue[], from: Date, to: Date): Promise<number[]>;
  /** Open urgent cases whose review target is before `now`. */
  overdueUrgent(queues: readonly ModerationQueue[], now: Date): Promise<number>;
}
