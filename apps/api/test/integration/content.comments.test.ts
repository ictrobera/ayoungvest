import { randomUUID } from 'node:crypto';

import { formatMention } from '@ayoungvest/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S07 (NET-07, NOT-01, TRS-02; D-339 A-6; D-352): comments on posts and updates, one reply
// level, placeholders, owners' removal, blocks and the notifications they send.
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
const comment = (client: Client, body: string, extra: object = {}) =>
  client.agent
    .post('/api/v1/comments')
    .set('X-CSRF-Token', client.csrf)
    .send({ targetType: 'post', targetId: postId, body, ...extra });
const list = async (client: Client, targetId = postId, targetType = 'post') =>
  (
    await client.agent
      .get(`/api/v1/comments?targetType=${targetType}&targetId=${targetId}`)
      .expect(200)
  ).body.data;
const types = async (client: Client) =>
  (await client.agent.get('/api/v1/notifications').expect(200)).body.data.map(
    (n: { type: string }) => n.type,
  );
const later = () => clock.advance(1000);

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  author = await signInAs(app, container, await createVerifiedUser(container));
  alice = await signInAs(app, container, await createVerifiedUser(container));
  bob = await signInAs(app, container, await createVerifiedUser(container));
  postId = (
    await author.agent
      .post('/api/v1/posts')
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'Field trial results.', category: 'progress' })
      .expect(201)
  ).body.data.id;
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-07] comments and replies', () => {
  it('top comments oldest first with their first replies; a reply to a reply goes under the top one', async () => {
    const first = (await comment(alice, 'First').expect(201)).body.data.id;
    later();
    await comment(bob, 'Second').expect(201);
    later();
    const reply = (await comment(bob, 'A reply', { parentId: first }).expect(201)).body.data;
    expect(reply.parentId).toBe(first);
    later();
    const nested = (await comment(author, 'Reply to the reply', { parentId: reply.id }).expect(201))
      .body.data;
    expect(nested.parentId).toBe(first); // one level
    const rows = await list(author);
    expect(rows.map((c: { body: string }) => c.body)).toEqual(['First', 'Second']);
    expect(rows[0]).toMatchObject({ replyCount: 2, state: 'visible' });
    expect(rows[0].replies.map((c: { body: string }) => c.body)).toEqual([
      'A reply',
      'Reply to the reply',
    ]);
    expect((await prisma.post.findUniqueOrThrow({ where: { id: postId } })).commentCount).toBe(4);
    await asVisitor(app).get(`/api/v1/comments?targetType=post&targetId=${postId}`).expect(401);
  });

  it('authors edit (Edited, versions kept) and delete (a placeholder keeps the replies)', async () => {
    const id = (await comment(alice, 'Typo').expect(201)).body.data.id;
    await comment(bob, 'Reply', { parentId: id }).expect(201);
    const edited = await alice.agent
      .patch(`/api/v1/comments/${id}`)
      .set('X-CSRF-Token', alice.csrf)
      .send({ body: 'Fixed' })
      .expect(200);
    expect(edited.body.data.editedAt).not.toBeNull();
    expect(await prisma.contentRevision.count({ where: { targetId: id } })).toBe(2);
    await bob.agent
      .patch(`/api/v1/comments/${id}`)
      .set('X-CSRF-Token', bob.csrf)
      .send({ body: 'Mine' })
      .expect(404);
    await alice.agent.delete(`/api/v1/comments/${id}`).set('X-CSRF-Token', alice.csrf).expect(204);
    const [placeholder] = await list(author);
    expect(placeholder).toMatchObject({ state: 'deleted', body: '', replyCount: 1 });
    expect(placeholder.replies).toHaveLength(1);
    expect((await prisma.post.findUniqueOrThrow({ where: { id: postId } })).commentCount).toBe(1);
  });

  it('nothing on a post the reader may not see', async () => {
    await prisma.block.create({
      data: { blockerId: author.user.id, blockedId: alice.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${alice.user.id}`);
    expect((await comment(alice, 'Hi').expect(404)).body.error.code).toBe('POST_NOT_FOUND');
    await alice.agent.get(`/api/v1/comments?targetType=post&targetId=${postId}`).expect(404);
  });
});

describe('[NOT-01, A-6] notifications', () => {
  it('a comment tells the post author once; a reply tells only the parent’s author; none for yourself', async () => {
    const top = (await comment(alice, 'Nice').expect(201)).body.data.id;
    await comment(author, 'Thanks').expect(201); // the author on their own post
    await comment(bob, 'Agreed', { parentId: top }).expect(201);
    await deliver();
    expect(await types(author)).toEqual(['comment.created']);
    expect(await types(alice)).toEqual(['comment.created']);
    expect(await types(bob)).toEqual([]);
  });

  it('a mention in a comment notifies, linking to the post', async () => {
    await comment(alice, `Ask ${formatMention('Bob', bob.user.id)}`).expect(201);
    await deliver();
    const [n] = (await bob.agent.get('/api/v1/notifications').expect(200)).body.data;
    expect(n).toMatchObject({ type: 'mention.created', target: { href: `/posts/${postId}` } });
  });
});

describe('owners tidy their space', () => {
  it('the post’s author removes a comment: a placeholder, audited, the commenter told', async () => {
    const id = (await comment(alice, 'Off topic').expect(201)).body.data.id;
    await bob.agent.post(`/api/v1/comments/${id}/remove`).set('X-CSRF-Token', bob.csrf).expect(404);
    await author.agent
      .post(`/api/v1/comments/${id}/remove`)
      .set('X-CSRF-Token', author.csrf)
      .expect(204);
    expect((await list(bob))[0]).toMatchObject({ state: 'removed_by_post_author', body: '' });
    expect(
      await prisma.auditEvent.count({ where: { action: 'content.comment.remove', targetId: id } }),
    ).toBe(1);
    await deliver();
    expect(await types(alice)).toContain('content.comment_removed');
  });

  it('on updates: the owner and admins are told of comments and may remove them; blocked teammates are folded', async () => {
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
    await prisma.projectMember.createMany({
      data: [
        { projectId, userId: alice.user.id, permission: 'admin', joinedAt: new Date() },
        { projectId, userId: bob.user.id, permission: 'editor', joinedAt: new Date() },
      ],
    });
    const updateId = (
      await author.agent
        .post(`/api/v1/projects/${projectId}/updates`)
        .set('X-CSRF-Token', author.csrf)
        .send({ body: 'Week 1' })
        .expect(201)
    ).body.data.id;
    const c = await bob.agent
      .post('/api/v1/comments')
      .set('X-CSRF-Token', bob.csrf)
      .send({ targetType: 'project_update', targetId: updateId, body: 'More soon' })
      .expect(201);
    await deliver();
    expect(await types(author)).toContain('comment.created');
    expect(await types(alice)).toContain('comment.created');
    // Teammates who blocked each other: folded, not hidden.
    await prisma.block.create({
      data: { blockerId: alice.user.id, blockedId: bob.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${alice.user.id}`);
    expect((await list(alice, updateId, 'project_update'))[0]).toMatchObject({ collapsed: true });
    await alice.agent
      .post(`/api/v1/comments/${c.body.data.id}/remove`)
      .set('X-CSRF-Token', alice.csrf)
      .expect(204);
    expect((await list(author, updateId, 'project_update'))[0].state).toBe(
      'removed_by_project_team',
    );
  });
});
