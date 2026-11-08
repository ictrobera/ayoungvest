import type {
  NotificationActor,
  NotificationItem,
  NotificationsPage,
  NotificationType,
  ReadAllResult,
} from '@ayoungvest/shared';

import type { Cache } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { GoneError, NotFoundError } from '../../../shared/domain/errors.js';
import { NOTIFICATION_RULES } from '../domain/notification-types.js';

import { unreadCountCacheKey } from './notification.service.js';
import type {
  ActorLookup,
  BlockList,
  NotificationReader,
  StoredNotification,
} from './query-ports.js';
import { targetResolver, type ResolvedTarget } from './target-resolvers.js';

// Reading notifications (PP1.4-S02, D-c, D-d, A-2–A-4). Names and targets are looked up live, in
// one batch per page (actors once, each target type once). Blocked people are left out at read
// time; a like on a removed target is skipped and deleted; the badge counts unread items that
// arrived since the list was last opened.

const COUNT_TTL_SEC = 15;
const MAX_FETCHES = 3;

type Cursor = { at: Date; id: string };
const encodeCursor = (c: Cursor) =>
  Buffer.from(`${c.at.toISOString()}|${c.id}`).toString('base64url');
function decodeCursor(value: string | undefined): Cursor | null {
  if (!value) return null;
  const [at, id] = Buffer.from(value, 'base64url').toString().split('|');
  const date = new Date(at ?? '');
  return id && !Number.isNaN(date.getTime()) ? { at: date, id } : null;
}

export class NotificationQueryService {
  constructor(
    private readonly deps: {
      reader: NotificationReader;
      actors: ActorLookup;
      blocks: BlockList;
      cache: Cache;
      clock: Clock;
      newId: () => string;
      undoSeconds: number;
    },
  ) {}

  async list(
    viewerId: string,
    query: { cursor?: string | undefined; unreadOnly?: boolean | undefined; limit: number },
  ): Promise<NotificationsPage> {
    const { reader, blocks } = this.deps;
    const blocked = [...(await blocks.blockedIdsFor(viewerId))];
    const seenAt = await reader.seenAt(viewerId);
    const items: NotificationItem[] = [];
    let after = decodeCursor(query.cursor);
    let more = true;
    // Skipped rows would make short pages: fetch again, up to three times.
    for (let fetch = 0; fetch < MAX_FETCHES && more && items.length < query.limit; fetch++) {
      const want = query.limit - items.length;
      const rows = await reader.page(viewerId, {
        after,
        unreadOnly: query.unreadOnly ?? false,
        limit: want + 1,
        blocked,
      });
      more = rows.length > want;
      const batch = rows.slice(0, want);
      if (batch.length === 0) break;
      after = { at: batch.at(-1)!.lastActivityAt, id: batch.at(-1)!.id };
      items.push(...(await this.resolve(viewerId, batch, seenAt)));
    }
    // The cursor is the last row fetched, shown or skipped.
    return { data: items, nextCursor: more && after ? encodeCursor(after) : null };
  }

  private async resolve(viewerId: string, rows: StoredNotification[], seenAt: Date | null) {
    const actorIds = new Set<string>();
    for (const row of rows) {
      for (const id of row.grouped ? row.groupActorIds : [row.actorId]) if (id) actorIds.add(id);
    }
    const actors = await this.deps.actors.find([...actorIds]);
    const targets = await this.targets(viewerId, rows);
    const items: NotificationItem[] = [];
    const gone: string[] = [];
    for (const row of rows) {
      const type = row.type as NotificationType;
      const key = row.targetType && row.targetId ? `${row.targetType}:${row.targetId}` : null;
      const target = key ? targets.get(key) : undefined;
      // A-3: `undefined` = no resolver yet (shown, no link); `null` = removed or not visible.
      if (target === null && NOTIFICATION_RULES[type]?.dropWhenTargetMissing) {
        gone.push(row.id);
        continue;
      }
      const count = row.actorCount - row.blockedActorCount;
      if (row.grouped && count <= 0) continue; // only blocked people left (A-2)
      const ids = row.grouped ? row.groupActorIds : row.actorId ? [row.actorId] : [];
      items.push({
        id: row.id,
        type,
        urgent: row.urgent,
        actors: ids.map((id): NotificationActor | null => actors.get(id) ?? null),
        actorCount: row.grouped ? count : ids.length,
        target: target ? { type: row.targetType!, id: row.targetId!, ...target } : null,
        targetAvailable: !!target,
        targetRemoved: target === null,
        data: row.data,
        readAt: row.readAt?.toISOString() ?? null,
        seen: !!seenAt && row.lastActivityAt <= seenAt,
        createdAt: row.createdAt.toISOString(),
        lastActivityAt: row.lastActivityAt.toISOString(),
      });
    }
    if (gone.length > 0) await this.deps.reader.deleteMany(gone);
    return items;
  }

  /** One resolver call per target type on the page. */
  private async targets(viewerId: string, rows: StoredNotification[]) {
    const byType = new Map<string, Set<string>>();
    for (const row of rows) {
      if (row.targetType && row.targetId) {
        const ids = byType.get(row.targetType) ?? new Set();
        byType.set(row.targetType, ids.add(row.targetId));
      }
    }
    const found = new Map<string, ResolvedTarget | null>();
    for (const [type, ids] of byType) {
      const resolve = targetResolver(type);
      if (!resolve) continue;
      const resolved = await resolve([...ids], viewerId);
      for (const id of ids) found.set(`${type}:${id}`, resolved.get(id) ?? null);
    }
    return found;
  }

  async unreadCount(userId: string): Promise<number> {
    const { cache, reader, blocks } = this.deps;
    const key = unreadCountCacheKey(userId);
    const cached = await cache.get<number>(key);
    if (cached !== null) return cached;
    const blocked = [...(await blocks.blockedIdsFor(userId))];
    const count = await reader.countUnread(userId, await reader.seenAt(userId), blocked);
    await cache.set(key, count, COUNT_TTL_SEC);
    return count;
  }

  /** Opening the list clears the badge; the items stay unread (D-c). */
  async markSeen(userId: string): Promise<void> {
    await this.deps.reader.markSeen(userId, this.deps.clock.now());
    await this.changed(userId);
  }

  async markRead(userId: string, id: string): Promise<void> {
    if (!(await this.deps.reader.markOneRead(userId, id, this.deps.clock.now()))) {
      throw new NotFoundError('NOTIFICATION_NOT_FOUND');
    }
    await this.changed(userId);
  }

  async readAll(userId: string): Promise<ReadAllResult> {
    const batchId = this.deps.newId();
    const count = await this.deps.reader.readAll(userId, batchId, this.deps.clock.now());
    await this.changed(userId);
    return { undoToken: count > 0 ? batchId : null, count };
  }

  /** A-4: within the undo window, rows of that batch that are still read become unread again. */
  async undoReadAll(userId: string, undoToken: string): Promise<{ count: number }> {
    const { reader, clock, undoSeconds } = this.deps;
    const readAt = await reader.batchReadAt(userId, undoToken);
    if (!readAt) throw new NotFoundError('NOT_FOUND');
    if (clock.now().getTime() - readAt.getTime() > undoSeconds * 1000) {
      throw new GoneError('UNDO_EXPIRED');
    }
    const count = await reader.undoBatch(userId, undoToken);
    await this.changed(userId);
    return { count };
  }

  private changed(userId: string) {
    return this.deps.cache.del(unreadCountCacheKey(userId));
  }
}
