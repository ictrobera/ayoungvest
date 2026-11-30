import type { OwnershipOfferStatus } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';

import type { Person } from './team-members-ports.js';

// Ownership offers in storage (PP1.7-S06, D-c). One open offer per project (`activeKey` = project
// id while pending); writes run after the project row is locked.

export type OfferRow = {
  id: string;
  projectId: string;
  fromUserId: string;
  toUserId: string;
  status: OwnershipOfferStatus;
  createdAt: Date;
  respondedAt: Date | null;
};
export type OfferListRow = OfferRow & {
  project: { id: string; title: string };
  from: Person;
  to: Person;
};

export interface OwnershipRepository {
  findOffer(tx: Tx | null, id: string): Promise<OfferRow | null>;
  /** The project's pending offers, newest first (at most one is open). */
  pendingOffers(tx: Tx | null, projectId: string): Promise<OfferRow[]>;
  releaseExpiredKey(tx: Tx, projectId: string, createdBefore: Date): Promise<void>;
  insertOffer(tx: Tx, row: OfferRow & { activeKey: string }): Promise<void>;
  setStatus(
    tx: Tx,
    id: string,
    status: Exclude<OwnershipOfferStatus, 'pending'>,
    at: Date,
  ): Promise<boolean>;
  /** Pending offers sent after `since`, with names, for one project or one recipient. */
  openOffers(
    where: { projectId: string } | { toUserId: string },
    since: Date,
  ): Promise<OfferListRow[]>;
  /** Pending offers sent at or before `before`, for the daily job. */
  expiredOffers(before: Date, limit: number): Promise<OfferRow[]>;
  /** Pending offers between a project's owner and one member, either way (blocks, leaving). */
  pendingOffersTo(tx: Tx, projectId: string, toUserId: string): Promise<OfferRow[]>;
  /** PP1.7-S07: pending offers from one of the two to the other. */
  pendingOffersBetween(tx: Tx, a: string, b: string): Promise<OfferRow[]>;
  /** Moves `projects.owner_id` and swaps the two permissions: new owner, old owner admin. */
  transfer(tx: Tx, projectId: string, from: string, to: string): Promise<void>;
  /** The admin who joined first (D-c's account-deletion path). */
  longestServingAdmin(tx: Tx, projectId: string): Promise<string | null>;
  /** Any teammate but the given owner, earliest first (a deleted owner's draft, D-525). */
  longestServingMember(tx: Tx, projectId: string, ownerId: string): Promise<string | null>;
}
