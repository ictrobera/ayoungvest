import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S08 (NET-07, NOT-01, TRS-02; D-339 A-5; D-352, D-353): likes, the likers list, like
// notifications, and teammates' updates folded across a block.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let author: Client;
let alice: Client;
let bob: Client;
let postId: string;
const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  instanceId: 't',
  workerMode: 'separate',
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};
const like = (client: Client, type = 'post', id = postId) =>
  client.agent.put(`/api/v1/likes/${type}/${id}`).set('X-CSRF-Token', client.csrf);
const unlike = (client: Client, type = 'post', id = postId) =>
  client.agent.delete(`/api/v1/likes/${type}/${id}`).set('X-CSRF-Token', client.csrf);
const likeCount = async () =>
  (await prisma.post.findUniqueOrThrow({ where: { id: postId } })).likeCount;
const block = async (blocker: Client, blocked: Client) => {
  await prisma.block.create({
    data: { blockerId: blocker.user.id, blockedId: blocked.user.id, createdAt: new Date() },
  });
  await container.cache.del(`blocks:${blocker.user.id}`);
  await container.cache.del(`blocks:${blocked.user.id}`);
};

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  author = await signInAs(app, container, await createVerifiedUser(container));
  alice = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Alice' }),
  );
  bob = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Bob' }));
  postId = (
    await author.agent
      .post('/api/v1/posts')
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'Field trial results.', category: 'progress' })
      .expect(201)
  ).body.data.id;
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-07] likes', () => {
  it('liking and unliking can be repeated; the count stays right, also in parallel', async () => {
    await Promise.all([like(alice).expect(204), like(alice).expect(204)]);
    await like(bob).expect(204);
    expect(await likeCount()).toBe(2);
    const read = await alice.agent.get(`/api/v1/posts/${postId}`).expect(200);
    expect(read.body.data).toMatchObject({ likeCount: 2, likedByMe: true });
    await unlike(alice).expect(204);
    await unlike(alice).expect(204);
    expect(await likeCount()).toBe(1);
  });

  it('comments can be liked; nothing the reader can’t see', async () => {
    const commentId = (
      await bob.agent
        .post('/api/v1/comments')
        .set('X-CSRF-Token', bob.csrf)
        .send({ targetType: 'post', targetId: postId, body: 'Nice' })
        .expect(201)
    ).body.data.id;
    await like(alice, 'comment', commentId).expect(204);
    expect((await prisma.comment.findUniqueOrThrow({ where: { id: commentId } })).likeCount).toBe(
      1,
    );
    await block(author, alice);
    await like(alice).expect(404);
    await like(alice, 'post', randomUUID()).expect(404);
    await like(alice, 'nonsense', postId).expect(404);
  });
});

describe('[NOT-01] like notifications', () => {
  it('likes are grouped for the author; your own like and a withdrawn one leave nothing', async () => {
    await like(author).expect(204); // self
    await like(alice).expect(204);
    clock.advance(1000);
    await like(bob).expect(204);
    await deliver();
    const [n] = (await author.agent.get('/api/v1/notifications').expect(200)).body.data;
    expect(n).toMatchObject({ type: 'like.created', target: { href: `/posts/${postId}` } });
    expect(await prisma.notification.count({ where: { userId: author.user.id } })).toBe(1);
    await unlike(alice).expect(204);
    await unlike(bob).expect(204);
    await deliver();
    expect(await prisma.notification.count({ where: { userId: author.user.id } })).toBe(0);
  });
});

describe('[A-5] who liked it', () => {
  it('newest first, members only, leaving out anyone in a block with the reader', async () => {
    await like(alice).expect(204);
    clock.advance(1000);
    await like(bob).expect(204);
    const list = await author.agent.get(`/api/v1/likes/post/${postId}/users`).expect(200);
    expect(list.body.data.map((u: { displayName: string }) => u.displayName)).toEqual([
      'Bob',
      'Alice',
    ]);
    await block(author, bob);
    const after = await author.agent.get(`/api/v1/likes/post/${postId}/users`).expect(200);
    expect(after.body.data.map((u: { displayName: string }) => u.displayName)).toEqual(['Alice']);
    await asVisitor(app).get(`/api/v1/likes/post/${postId}/users`).expect(401);
  });

  it('[PP1.8-S16] each row says whether the reader follows or is connected with them', async () => {
    await like(alice).expect(204);
    clock.advance(1000);
    await like(bob).expect(204);
    await prisma.follow.create({
      data: {
        id: randomUUID(),
        followerId: author.user.id,
        targetType: 'user',
        targetId: alice.user.id,
        source: 'manual',
        createdAt: new Date(),
      },
    });
    await prisma.connection.create({
      data: {
        id: randomUUID(),
        requesterId: author.user.id,
        addresseeId: bob.user.id,
        pairKey: [author.user.id, bob.user.id].sort().join(':'),
        status: 'accepted',
        createdAt: new Date(),
      },
    });
    const list = await author.agent.get(`/api/v1/likes/post/${postId}/users`).expect(200);
    expect(
      list.body.data.map((u: { displayName: string; following: boolean; connected: boolean }) => [
        u.displayName,
        u.following,
        u.connected,
      ]),
    ).toEqual([
      ['Bob', false, true],
      ['Alice', true, false],
    ]);
  });
});

describe('[D-353] teammates’ updates across a block', () => {
  it('a teammate sees a blocked teammate’s update folded; others don’t see it at all', async () => {
    const projectId = (
      await author.agent
        .post('/api/v1/projects')
        .set('X-CSRF-Token', author.csrf)
        .send({
          title: 'Soil sensors',
          summary: 'Sensors.',
          type: 'startup',
          stage: 'idea',
          primarySector: 'agritech',
        })
        .expect(201)
    ).body.data.id;
    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'published', visibility: 'members', publishedAt: new Date() },
    });
    await prisma.projectMember.create({
      data: { projectId, userId: alice.user.id, permission: 'editor', joinedAt: new Date() },
    });
    const updateId = (
      await author.agent
        .post(`/api/v1/projects/${projectId}/updates`)
        .set('X-CSRF-Token', author.csrf)
        .send({ body: 'Week 1' })
        .expect(201)
    ).body.data.id;
    await block(alice, author);
    await block(bob, author);
    const teammate = (await alice.agent.get(`/api/v1/projects/${projectId}/updates`).expect(200))
      .body.data;
    expect(teammate).toMatchObject([{ id: updateId, collapsed: true }]);
    await like(alice, 'project_update', updateId).expect(204); // still reachable for the teammate
    // Not on the team and in a block with the owner: the whole project is "not found" for Bob.
    await bob.agent.get(`/api/v1/projects/${projectId}/updates`).expect(404);
  });
});
