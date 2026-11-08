import type { Cache, Tx } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import type { BlockQuery } from '../../profiles/index.js';
import { NOTIFICATION_RULES } from '../domain/notification-types.js';
import {
  checkCommand,
  groupKey,
  isSelfAction,
  type NotificationCommand,
  type NotifyCommand,
  type RetractCommand,
} from '../domain/notification.js';

import type { NotificationRepository } from './ports.js';

// The notification engine (PP1.4-S01, NOT-01, D-b, D-d, A-1, A-8). Commands come from feature
// handlers (handlers.ts) and run inside their transaction. Self-actions and blocked pairs never
// notify; unread likes on one target are grouped; every command is safe to repeat, because the
// outbox delivers at least once.

/** The bell badge count is cached under this key (S02); every change drops it. */
export const unreadCountCacheKey = (userId: string) => `notifications:unread:${userId}`;

export class NotificationService {
  constructor(
    private readonly deps: {
      notifications: NotificationRepository;
      blocks: BlockQuery;
      cache: Cache;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  /** Runs one command; `sourceEventId` is the outbox event that caused it. */
  async run(tx: Tx, command: NotificationCommand, sourceEventId?: string): Promise<void> {
    const { notifications, clock } = this.deps;
    if (command.kind === 'notify') return this.notify(tx, command, sourceEventId ?? null);
    if (command.kind === 'retract') return this.retract(tx, command);
    if (command.kind === 'mark-read-by-target') {
      const changed = await notifications.markRead(tx, command.userId, command, clock.now());
      if (changed > 0) await this.changed(command.userId);
      return;
    }
    // Deleting notifications never deletes what they point to.
    await notifications.deleteForTarget(tx, command);
  }

  private async notify(tx: Tx, command: NotifyCommand, sourceEventId: string | null) {
    checkCommand(command);
    const { notifications, blocks, clock, newId } = this.deps;
    const actorId = command.actorId ?? null;
    if (isSelfAction(command)) return;
    if (actorId && (await blocks.blockedEither(actorId, command.recipientId))) return;
    const rule = NOTIFICATION_RULES[command.type];
    const key = groupKey(command.type, command.target);
    const at = clock.now();
    const id = newId();
    // A-1: insert; if an unread group (or this event) is already there, add to it instead.
    const inserted = await notifications.insert(tx, {
      id,
      userId: command.recipientId,
      type: command.type,
      actorId,
      target: command.target ?? null,
      groupKey: key,
      urgent: rule.urgent,
      data: command.data ?? {},
      sourceEventId,
      at,
    });
    if (inserted) {
      if (key && actorId) await notifications.addActor(tx, id, actorId, at);
    } else {
      const group = key ? await notifications.findGroup(tx, command.recipientId, key) : null;
      if (!group || !actorId) return; // the same event again
      await notifications.lock(tx, group.id);
      if (!(await notifications.addActor(tx, group.id, actorId, at))) return;
      await notifications.recount(tx, group.id, at);
    }
    await this.changed(command.recipientId);
  }

  /** An unlike: the actor leaves the unread group, which goes at zero. */
  private async retract(tx: Tx, command: RetractCommand) {
    const { notifications } = this.deps;
    const key = groupKey(command.type, command.target);
    if (!key) {
      const removed = await notifications.deleteUnread(tx, {
        ...command,
        userId: command.recipientId,
      });
      if (removed > 0) await this.changed(command.recipientId);
      return;
    }
    const group = await notifications.findGroup(tx, command.recipientId, key);
    if (!group) return;
    await notifications.lock(tx, group.id);
    if (!(await notifications.removeActor(tx, group.id, command.actorId))) return;
    if ((await notifications.recount(tx, group.id)) === 0) await notifications.delete(tx, group.id);
    await this.changed(command.recipientId);
  }

  private changed(userId: string) {
    return this.deps.cache.del(unreadCountCacheKey(userId));
  }
}
