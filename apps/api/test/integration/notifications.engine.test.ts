import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { notificationsPurgeProcessor } from '../../src/jobs/notifications-purge.js';
import {
  resetNotificationHandlers,
  notificationEventHandlers,
} from '../../src/modules/notifications/application/handlers.js';
import { NotificationService } from '../../src/modules/notifications/application/notification.service.js';
import {
  notificationRepository,
  registerNotificationHandler,
  type NotificationCommand,
} from '../../src/modules/notifications/index.js';
import { noBlocks, type BlockQuery } from '../../src/modules/profiles/index.js';
import type { DomainEvent } from '../../src/shared/application/events.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, type TestUser } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.4-S01 (NOT-01, D-b, D-e, A-1, A-8): the engine against PostgreSQL, through a test-only event.
declare module '../../src/shared/application/events.js' {
  interface DomainEventMap {
    'test.liked': { likerId: string; ownerId: string; postId: string };
  }
}

const clock = new FakeClock();
const { container } = buildTestApp({ clock });
const { prisma, tx, events } = container;
const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const reporter = { captureException: () => {}, flush: async () => {} };

function service(blocks: BlockQuery = noBlocks) {
  return new NotificationService({
    notifications: notificationRepository(container),
    blocks,
    cache: container.cache,
    clock,
    newId,
  });
}
const run = (command: NotificationCommand, blocks?: BlockQuery, eventId?: string) =>
  tx.run((t) => service(blocks).run(t, command, eventId));
const post = { type: 'post', id: 'p1' };
const like = (actorId: string, recipientId: string): NotificationCommand => ({
  kind: 'notify',
  type: 'like.created',
  recipientId,
  actorId,
  target: post,
});
const rows = (userId: string) =>
  prisma.notification.findMany({ where: { userId }, include: { actors: true } });

let owner: TestUser;
let a: TestUser;
let b: TestUser;
let c: TestUser;

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-03-01T00:00:00.000Z'));
  [owner, a, b, c] = await Promise.all(
    ['Owner', 'A', 'B', 'C'].map((displayName) => createVerifiedUser(container, { displayName })),
  );
});
afterAll(() => container.lifecycle.shutdown());

describe('notify', () => {
  it('[NOT-01] a registered event notifies the right recipient only, once', async () => {
    resetNotificationHandlers();
    registerNotificationHandler('test.liked', (event) => [
      like(event.payload.likerId, event.payload.ownerId),
    ]);
    const registry = new OutboxHandlerRegistry();
    for (const { type, handle } of notificationEventHandlers({ notifications: service(), tx })) {
      registry.on(type, handle);
    }
    await tx.run((t) =>
      events.publish(t, {
        type: 'test.liked',
        payload: { likerId: a.id, ownerId: owner.id, postId: 'p1' },
      }),
    );
    const dispatcher = new OutboxDispatcher({
      prisma,
      registry,
      clock,
      logger: quiet,
      errorReporter: reporter,
      instanceId: 't',
      workerMode: 'separate',
      random: () => 0.5,
    });
    expect(await dispatcher.pollOnce()).toBe(1);
    expect(await prisma.notification.count()).toBe(1);
    expect((await rows(owner.id))[0]).toMatchObject({ type: 'like.created', actorId: a.id });

    // At-least-once delivery: the same event again changes nothing.
    const event =
      (await prisma.outboxEvent.findFirstOrThrow()) as unknown as DomainEvent<'test.liked'>;
    for (const handler of registry.handlersFor('test.liked')) await handler(event);
    expect(await prisma.notification.count()).toBe(1);
    resetNotificationHandlers();
  });

  it('never for self-actions or blocked pairs', async () => {
    await run(like(owner.id, owner.id));
    await run(like(a.id, owner.id), { blockedEither: () => Promise.resolve(true) });
    expect(await prisma.notification.count()).toBe(0);
  });

  it('an ungrouped type with the same event id is stored once', async () => {
    const comment: NotificationCommand = {
      kind: 'notify',
      type: 'comment.created',
      recipientId: owner.id,
      actorId: a.id,
      target: post,
    };
    await run(comment, undefined, 'e1');
    await run(comment, undefined, 'e1');
    await run(comment, undefined, 'e2');
    expect(await prisma.notification.count()).toBe(2);
  });
});

describe('grouped likes (D-b, A-1)', () => {
  it('three likers make one unread group; the same liker twice counts once', async () => {
    await run(like(a.id, owner.id));
    clock.set(new Date('2026-03-01T01:00:00.000Z'));
    await run(like(b.id, owner.id));
    await run(like(c.id, owner.id));
    await run(like(c.id, owner.id));
    const [group, ...others] = await rows(owner.id);
    expect(others).toHaveLength(0);
    expect(group).toMatchObject({ actorCount: 3, groupKey: 'like.created:post:p1' });
    expect(group!.actors).toHaveLength(3);
    expect(group!.lastActivityAt).toEqual(new Date('2026-03-01T01:00:00.000Z'));
  });

  it('likes arriving at the same moment still make one group', async () => {
    const likers = await Promise.all(
      Array.from({ length: 6 }, (_, i) => createVerifiedUser(container, { displayName: `L${i}` })),
    );
    await Promise.all(likers.map((liker) => run(like(liker.id, owner.id))));
    const all = await rows(owner.id);
    expect(all).toHaveLength(1);
    expect(all[0]!.actorCount).toBe(6);
  });

  it('after the group is read, a new like starts a new group', async () => {
    await run(like(a.id, owner.id));
    await run({ kind: 'mark-read-by-target', userId: owner.id, target: post });
    await run(like(b.id, owner.id));
    const all = await rows(owner.id);
    expect(all).toHaveLength(2);
    expect(all.filter((n) => n.readAt === null)).toHaveLength(1);
  });

  it('unlikes lower the count, and the group goes at zero', async () => {
    await run(like(a.id, owner.id));
    await run(like(b.id, owner.id));
    const retract = (actorId: string): NotificationCommand => ({
      kind: 'retract',
      type: 'like.created',
      recipientId: owner.id,
      actorId,
      target: post,
    });
    await run(retract(a.id));
    expect((await rows(owner.id))[0]!.actorCount).toBe(1);
    await run(retract(b.id));
    expect(await rows(owner.id)).toHaveLength(0);
  });
});

describe('mark read and delete by target', () => {
  it('marks only the matching unread rows read', async () => {
    await run(like(a.id, owner.id));
    await run({ ...like(a.id, b.id) });
    await run({
      ...like(a.id, owner.id),
      target: { type: 'post', id: 'p2' },
    } as NotificationCommand);
    await run({ kind: 'mark-read-by-target', userId: owner.id, target: post });
    const mine = await rows(owner.id);
    expect(mine.find((n) => n.targetId === 'p1')!.readAt).not.toBeNull();
    expect(mine.find((n) => n.targetId === 'p2')!.readAt).toBeNull();
    expect((await rows(b.id))[0]!.readAt).toBeNull();
  });

  it('deletes likes on a removed target, for every recipient', async () => {
    await run(like(a.id, owner.id));
    await run(like(a.id, b.id));
    await run({ kind: 'delete-for-target', target: post, types: ['like.created'] });
    expect(await prisma.notification.count()).toBe(0);
  });
});

describe('notifications.purge (D-e)', () => {
  it('keeps 90 days (moderation notices 365), in batches, and touches nothing else', async () => {
    const old = new Date('2025-11-01T00:00:00.000Z'); // 120 days before 2026-03-01
    const veryOld = new Date('2025-01-01T00:00:00.000Z');
    const make = (type: string, createdAt: Date, n = 1) =>
      prisma.notification.createMany({
        data: Array.from({ length: n }, () => ({
          id: newId(),
          userId: owner.id,
          type,
          createdAt,
          lastActivityAt: createdAt,
        })),
      });
    await make('comment.created', old, 5);
    await make('comment.created', new Date('2026-02-20T00:00:00.000Z'));
    await make('moderation.warning', old);
    await make('moderation.warning', veryOld);
    const purge = notificationsPurgeProcessor({
      notifications: notificationRepository(container),
      retentionDays: { default: 90, moderation: 365 },
      logger: quiet,
      clock,
      pauseMs: 0,
      batchSize: 2, // five old rows: three batches
    });
    await purge({} as never, {} as never);
    const left = await prisma.notification.findMany({ select: { type: true, createdAt: true } });
    expect(left).toHaveLength(2);
    expect(left.map((n) => n.type).sort()).toEqual(['comment.created', 'moderation.warning']);
    expect(await prisma.user.count()).toBe(4);
  });
});
