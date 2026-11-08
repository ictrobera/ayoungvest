import type { NotificationType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { NotificationData, NotificationTarget } from '../domain/notification.js';

// Ports of the notifications module (PP1.4-S01). Blocks come from the profiles module's
// `BlockQuery` (a stub until P1.5).

export type NewNotification = {
  id: string;
  userId: string;
  type: NotificationType;
  actorId: string | null;
  target: NotificationTarget | null;
  groupKey: string | null;
  urgent: boolean;
  data: NotificationData;
  sourceEventId: string | null;
  at: Date;
};

export type TargetFilter = { target: NotificationTarget; types?: readonly NotificationType[] };

export interface NotificationRepository {
  /** Inserts unless a row with the same event or unread group exists; true when inserted. */
  insert(tx: Tx, row: NewNotification): Promise<boolean>;
  /** The unread group of a recipient, if any. */
  findGroup(tx: Tx, userId: string, groupKey: string): Promise<{ id: string } | null>;
  /** Takes the row lock on a group, so concurrent likes count one after another (A-1). */
  lock(tx: Tx, notificationId: string): Promise<void>;
  /** Adds an actor (ignored when already there); true when added. */
  addActor(tx: Tx, notificationId: string, actorId: string, at: Date): Promise<boolean>;
  removeActor(tx: Tx, notificationId: string, actorId: string): Promise<boolean>;
  /** Sets `actorCount` from the actor rows (and bumps `lastActivityAt` when given); the count. */
  recount(tx: Tx, notificationId: string, bumpAt?: Date): Promise<number>;
  delete(tx: Tx, notificationId: string): Promise<void>;
  deleteUnread(
    tx: Tx,
    where: { userId: string; type: NotificationType; actorId: string; target: NotificationTarget },
  ): Promise<number>;
  /** Marks unread rows read (and closes their groups). */
  markRead(tx: Tx, userId: string, filter: TargetFilter, at: Date): Promise<number>;
  deleteForTarget(tx: Tx, filter: TargetFilter): Promise<number>;
  /** Deletes up to `limit` rows of these types created before `before`; the number deleted. */
  purgeBatch(before: Date, types: readonly NotificationType[], limit: number): Promise<number>;
}
