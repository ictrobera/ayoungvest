import { randomUUID } from 'node:crypto';

import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

import { NotificationQueryService } from '../../src/modules/notifications/application/notification-query.service.js';
import { resetTargetResolvers } from '../../src/modules/notifications/application/target-resolvers.js';
import {
  notificationService,
  registerTargetResolver,
  type NotificationCommand,
} from '../../src/modules/notifications/index.js';
import { PrismaActorLookup } from '../../src/modules/notifications/infrastructure/prisma-actor.lookup.js';
import { PrismaNotificationReader } from '../../src/modules/notifications/infrastructure/prisma-notification.reader.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.4-S02 (NOT-01, COM-02, D-c, D-d, A-2–A-4): the notifications API with live lookups, the
// badge, seen, read, read-all with undo, and [SEC-01] authorization.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;
let other: Client;
let ids: { a: string; b: string; c: string };

const notify = (command: Partial<NotificationCommand> & { type: string }, to = me.user.id) =>
  container.tx.run((tx) =>
    notificationService(container).run(tx, {
      kind: 'notify',
      recipientId: to,
      ...command,
    } as NotificationCommand),
  );
const list = async (client = me, query = '') =>
  (await client.agent.get(`/api/v1/notifications${query}`).expect(200)).body;
const count = async (client = me) =>
  (await client.agent.get('/api/v1/notifications/unread-count').expect(200)).body.data.count;
const post = (path: string, client = me, body?: object) =>
  client.agent.post(`/api/v1/notifications${path}`).set('X-CSRF-Token', client.csrf).send(body);
const later = (seconds: number) => clock.set(new Date(clock.now().getTime() + seconds * 1000));
const removedPosts = new Set<string>();

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(container.prisma, 'notifications:');
  clock.set(new Date());
  me = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Me' }));
  other = await signInAs(app, container, await createVerifiedUser(container));
  const [a, b, c] = await Promise.all(
    ['Hana', 'Dawit', 'Sara'].map((displayName) => createVerifiedUser(container, { displayName })),
  );
  ids = { a: a!.id, b: b!.id, c: c!.id };
  removedPosts.clear();
  registerTargetResolver('post', async (postIds) => {
    return new Map(
      postIds.map((id) => [
        id,
        removedPosts.has(id) ? null : { label: `Post ${id}`, href: `/p/${id}` },
      ]),
    );
  });
});
afterEach(() => resetTargetResolvers());
afterAll(() => container.lifecycle.shutdown());

describe('GET /notifications', () => {
  it('newest activity first, with live names, targets and pages', async () => {
    for (const [i, actorId] of [ids.a, ids.b, ids.c].entries()) {
      later(1);
      await notify({ type: 'comment.created', actorId, target: { type: 'post', id: `p${i}` } });
    }
    const first = await list(me, '?limit=2');
    expect(
      first.data.map((n: { actors: { displayName: string }[] }) => n.actors[0]!.displayName),
    ).toEqual(['Sara', 'Dawit']);
    expect(first.data[0]).toMatchObject({
      type: 'comment.created',
      target: { type: 'post', id: 'p2', label: 'Post p2', href: '/p/p2' },
      targetAvailable: true,
      readAt: null,
      seen: false,
    });
    const second = await list(me, `?limit=2&cursor=${first.nextCursor}`);
    expect(second.data).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
  });

  it('groups likes with up to two names; blocked-free counts; removed content (A-2, A-3)', async () => {
    const target = { type: 'post', id: 'p1' };
    for (const actorId of [ids.a, ids.b, ids.c]) {
      later(1);
      await notify({ type: 'like.created', actorId, target });
    }
    const [group] = (await list()).data;
    expect(group.actorCount).toBe(3);
    expect(group.actors.map((a: { displayName: string }) => a.displayName)).toEqual([
      'Sara',
      'Dawit',
    ]);

    // A comment on removed content stays, as unavailable; a like on it goes.
    await notify({ type: 'comment.created', actorId: ids.a, target: { type: 'post', id: 'gone' } });
    await notify({ type: 'like.created', actorId: ids.b, target: { type: 'post', id: 'gone' } });
    removedPosts.add('gone');
    const rows = (await list()).data;
    expect(rows).toHaveLength(2);
    expect(rows.find((n: { type: string }) => n.type === 'comment.created')).toMatchObject({
      targetAvailable: false,
      targetRemoved: true,
    });
    expect(await prisma.notification.count()).toBe(2); // the like was deleted

    // No resolver yet (feature not built): shown, without a link.
    await notify({
      type: 'connection.requested',
      actorId: ids.c,
      target: { type: 'request', id: 'r1' },
    });
    expect((await list()).data[0]).toMatchObject({
      target: null,
      targetAvailable: false,
      targetRemoved: false,
    });
  });

  it('a removed account shows as "Someone" (null)', async () => {
    await notify({ type: 'comment.created', actorId: ids.a, target: { type: 'post', id: 'p1' } });
    await prisma.user.update({ where: { id: ids.a }, data: { status: 'banned' } });
    expect((await list()).data[0].actors).toEqual([null]);
  });
});

describe('the badge (D-c)', () => {
  it('counts unread items since the list was last opened', async () => {
    for (const actorId of [ids.a, ids.b, ids.c]) {
      await notify({ type: 'comment.created', actorId, target: { type: 'post', id: actorId } });
    }
    expect(await count()).toBe(3);
    later(1);
    await post('/seen').expect(204);
    expect(await count()).toBe(0);
    expect(
      (await list()).data.every((n: { readAt: null; seen: boolean }) => n.seen && !n.readAt),
    ).toBe(true);
    later(1);
    await notify({ type: 'mention.created', actorId: ids.a, target: { type: 'post', id: 'x' } });
    expect(await count()).toBe(1);
  });

  it('a like group that grows after "seen" counts again', async () => {
    const target = { type: 'post', id: 'p1' };
    await notify({ type: 'like.created', actorId: ids.a, target });
    later(1);
    await post('/seen').expect(204);
    expect(await count()).toBe(0);
    later(1);
    await notify({ type: 'like.created', actorId: ids.b, target });
    expect(await count()).toBe(1);
  });
});

describe('read, read all and undo (A-4)', () => {
  it('reading one, then all, then undo within the window', async () => {
    for (const actorId of [ids.a, ids.b, ids.c]) {
      await notify({ type: 'comment.created', actorId, target: { type: 'post', id: actorId } });
    }
    const [first] = (await list()).data;
    await post(`/${first.id}/read`).expect(204);
    await post(`/${first.id}/read`).expect(204); // idempotent
    expect(await count()).toBe(2);

    const { undoToken, count: marked } = (await post('/read-all').expect(200)).body.data;
    expect(marked).toBe(2);
    expect(await count()).toBe(0);
    // Opened again after "read all": it stays read when undone.
    const [, second] = (await list()).data;
    await post(`/${second.id}/read`).expect(204);
    later(5);
    expect((await post('/read-all/undo', me, { undoToken }).expect(200)).body.data.count).toBe(1);
    expect(await count()).toBe(1);
  });

  it('after the window: 410 UNDO_EXPIRED', async () => {
    await notify({ type: 'comment.created', actorId: ids.a, target: { type: 'post', id: 'p' } });
    const { undoToken } = (await post('/read-all').expect(200)).body.data;
    later(11);
    const res = await post('/read-all/undo', me, { undoToken }).expect(410);
    expect(res.body.error.code).toBe('UNDO_EXPIRED');
  });
});

describe('[SEC-01] authorization', () => {
  it('visitors get 401; another member gets 404; CSRF is required', async () => {
    await notify({ type: 'comment.created', actorId: ids.a, target: { type: 'post', id: 'p' } });
    const [mine] = (await list()).data;
    const visitor = asVisitor(app);
    for (const path of ['', '/unread-count']) {
      await visitor.get(`/api/v1/notifications${path}`).expect(401);
    }
    await visitor
      .post('/api/v1/notifications/seen')
      .expect((r) => expect([401, 403]).toContain(r.status));
    expect((await list(other)).data).toEqual([]);
    expect(await count(other)).toBe(0);
    const res = await post(`/${mine.id}/read`, other).expect(404);
    expect(res.body.error.code).toBe('NOTIFICATION_NOT_FOUND');
    const { undoToken } = (await post('/read-all').expect(200)).body.data;
    await post('/read-all/undo', other, { undoToken }).expect(404);
    await me.agent.post('/api/v1/notifications/read-all').expect(403);
    expect(await prisma.notification.count({ where: { readAt: null } })).toBe(0);
  });
});

describe('blocks and batching (A-2, PERF-02)', () => {
  function queryService(blocked: string[], calls: { actors: number; targets: number }) {
    const actors = new PrismaActorLookup(prisma, (key) => container.storage.publicUrl(key));
    return new NotificationQueryService({
      reader: new PrismaNotificationReader(prisma),
      actors: { find: (list) => ((calls.actors += 1), actors.find(list)) },
      blocks: { blockedIdsFor: async () => new Set(blocked) },
      cache: container.cache,
      clock,
      newId,
      undoSeconds: 10,
    });
  }

  it('blocked people leave names, counts and the list; one lookup per page', async () => {
    const calls = { actors: 0, targets: 0 };
    resetTargetResolvers();
    registerTargetResolver('post', async (postIds) => {
      calls.targets += 1;
      return new Map(postIds.map((id) => [id, { href: `/p/${id}` }]));
    });
    const like = { type: 'post', id: 'p1' };
    for (const actorId of [ids.a, ids.b, ids.c]) {
      later(1);
      await notify({ type: 'like.created', actorId, target: like });
    }
    for (let i = 0; i < 15; i++) {
      later(1);
      await notify({
        type: 'comment.created',
        actorId: i % 2 ? ids.a : ids.b,
        target: { type: 'post', id: `c${i}` },
      });
    }
    const page = await queryService([ids.c], calls).list(me.user.id, { limit: 20 });
    expect(page.data).toHaveLength(16);
    const group = page.data.find((n) => n.type === 'like.created')!;
    expect(group.actorCount).toBe(2);
    expect(group.actors.map((a) => a?.displayName)).toEqual(['Dawit', 'Hana']);
    expect(calls).toEqual({ actors: 1, targets: 1 });

    // Blocking every author drops their rows, and a group with only blocked likers goes.
    const strict = queryService([ids.a, ids.b, ids.c], { actors: 0, targets: 0 });
    expect((await strict.list(me.user.id, { limit: 20 })).data).toEqual([]);
  });
});
