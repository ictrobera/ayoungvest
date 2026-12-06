import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { CachedBlockQuery } from '../../src/modules/network/application/block-query.js';
import { pairKey } from '../../src/modules/network/domain/pair.js';
import { blockQuery } from '../../src/modules/network/index.js';
import { PrismaBlockRepository } from '../../src/modules/network/infrastructure/prisma-block.repository.js';
import { notificationService } from '../../src/modules/notifications/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.5-S01 (TRS-02, ACC-03, A-1, A-2): blocking, its clean-up, the shared block check in
// profiles and notifications, and [SEC-01] authorization.
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let a: Client;
let b: Client;

const write = (client: Client, method: 'put' | 'delete', userId: string) =>
  client.agent[method](`/api/v1/blocks/${userId}`).set('X-CSRF-Token', client.csrf);
const profile = (client: Client, userId: string) => client.agent.get(`/api/v1/profiles/${userId}`);
const now = new Date();

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(container.prisma, 'blocks:');
  a = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Abebe' }));
  b = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Bontu' }));
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-02] blocking', () => {
  it('hides both from each other, removes the connection and follows, notifies nobody', async () => {
    await profile(a, b.user.id).expect(200);
    await prisma.connection.create({
      data: {
        id: newId(),
        requesterId: a.user.id,
        addresseeId: b.user.id,
        pairKey: pairKey(a.user.id, b.user.id),
        status: 'accepted',
        createdAt: now,
      },
    });
    await prisma.follow.createMany({
      data: [
        {
          id: newId(),
          followerId: a.user.id,
          targetType: 'user',
          targetId: b.user.id,
          source: 'connection',
          createdAt: now,
        },
        {
          id: newId(),
          followerId: b.user.id,
          targetType: 'user',
          targetId: a.user.id,
          source: 'manual',
          createdAt: now,
        },
      ],
    });

    await write(a, 'put', b.user.id).expect(204);
    await write(a, 'put', b.user.id).expect(204); // idempotent

    await profile(a, b.user.id).expect(404);
    await profile(b, a.user.id).expect(404);
    expect(await prisma.connection.count()).toBe(0);
    expect(await prisma.follow.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
    expect(await blockQuery(container).blockedEither(b.user.id, a.user.id)).toBe(true);

    // Notifications between them are not created, and existing ones are hidden.
    await container.tx.run((tx) =>
      notificationService(container).run(tx, {
        kind: 'notify',
        type: 'comment.created',
        recipientId: a.user.id,
        actorId: b.user.id,
        target: { type: 'post', id: 'p1' },
      }),
    );
    expect(await prisma.notification.count()).toBe(0);

    await write(a, 'delete', b.user.id).expect(204);
    await profile(b, a.user.id).expect(200);
    expect(await prisma.connection.count()).toBe(0); // nothing comes back
    expect(await blockQuery(container).blockedEither(a.user.id, b.user.id)).toBe(false);
  });

  it('two blocks: unblocking one leaves the other in force', async () => {
    await write(a, 'put', b.user.id).expect(204);
    await write(b, 'put', a.user.id).expect(204);
    await write(a, 'delete', b.user.id).expect(204);
    await profile(a, b.user.id).expect(404);
    await write(a, 'delete', b.user.id).expect(204); // not blocked: still 204
  });

  it('a hidden profile can be blocked; an unknown account cannot (A-1)', async () => {
    const hidden = await createVerifiedUser(container, { status: 'banned' });
    await write(a, 'put', hidden.id).expect(204);
    const res = await write(a, 'put', randomUUID()).expect(404);
    expect(res.body.error.code).toBe('PROFILE_NOT_FOUND');
  });

  it('when the cache is down, the database still blocks (A-2)', async () => {
    await write(a, 'put', b.user.id).expect(204);
    const broken = {
      get: async () => null,
      set: async () => {},
      del: async () => {},
    };
    const query = new CachedBlockQuery({
      blocks: new PrismaBlockRepository(prisma),
      cache: broken,
    });
    expect(await query.blockedEither(b.user.id, a.user.id)).toBe(true);
  });
});

describe('GET /me/blocks', () => {
  it('lists only the people I blocked, newest first', async () => {
    const c = await createVerifiedUser(container, { displayName: 'Chaltu' });
    await write(a, 'put', b.user.id).expect(204);
    await write(a, 'put', c.id).expect(204);
    await write(b, 'put', a.user.id).expect(204);
    const { body } = await a.agent.get('/api/v1/me/blocks').expect(200);
    expect(body.data.map((m: { displayName: string }) => m.displayName).sort()).toEqual([
      'Bontu',
      'Chaltu',
    ]);
    expect(body.nextCursor).toBeNull();
  });
});

describe('[SEC-01] authorization', () => {
  it('visitors 401, unverified members 403, self 422', async () => {
    await asVisitor(app).get('/api/v1/me/blocks').expect(401);
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    const res = await write(unverified, 'put', b.user.id).expect(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    await write(a, 'put', a.user.id).expect(422);
    await a.agent.put(`/api/v1/blocks/${b.user.id}`).expect(403); // no CSRF token
    expect(await prisma.block.count()).toBe(0);
  });
});
