import type { NotificationActor } from '@ayoungvest/shared';

// Read-side ports of the notifications module (PP1.4-S02).

/** Everyone the viewer blocks or is blocked by (NET-04): one call per request. P1.5 fills it. */
export interface BlockList {
  blockedIdsFor(userId: string): Promise<ReadonlySet<string>>;
}
export const noBlockList: BlockList = { blockedIdsFor: () => Promise.resolve(new Set()) };

/** Names and photos of many people at once; removed or restricted accounts are left out. */
export interface ActorLookup {
  find(ids: readonly string[]): Promise<Map<string, NotificationActor>>;
}

export type StoredNotification = {
  id: string;
  type: string;
  urgent: boolean;
  actorId: string | null;
  targetType: string | null;
  targetId: string | null;
  grouped: boolean;
  /** The newest non-blocked actors of a group (up to 2). */
  groupActorIds: string[];
  actorCount: number;
  blockedActorCount: number;
  data: Record<string, string | number | boolean>;
  readAt: Date | null;
  createdAt: Date;
  lastActivityAt: Date;
};

export type PageQuery = {
  after: { at: Date; id: string } | null;
  unreadOnly: boolean;
  limit: number;
  blocked: readonly string[];
};

export interface NotificationReader {
  page(userId: string, query: PageQuery): Promise<StoredNotification[]>;
  /** Unread rows with activity after `since` (all unread when null), blocked actors excluded. */
  countUnread(userId: string, since: Date | null, blocked: readonly string[]): Promise<number>;
  seenAt(userId: string): Promise<Date | null>;
  markSeen(userId: string, at: Date): Promise<void>;
  /** True when the row is the user's (read now or before). */
  markOneRead(userId: string, id: string, at: Date): Promise<boolean>;
  readAll(userId: string, batchId: string, at: Date): Promise<number>;
  /** When the batch was read, if it is the user's and anything in it is still read. */
  batchReadAt(userId: string, batchId: string): Promise<Date | null>;
  undoBatch(userId: string, batchId: string): Promise<number>;
  deleteMany(ids: readonly string[]): Promise<void>;
}
