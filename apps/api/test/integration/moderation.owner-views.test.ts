import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S02b: what owners and others see of hidden and removed posts, updates and comments
// (TRS-04; D-456, D-459 to D-463). Moderation actions are seeded directly (the action services
// arrive in S04).
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let author: Client;
let other: Client;
const now = new Date();

async function seedPost(body = 'Buy followers') {
  const id = newId();
  await prisma.post.create({
    data: {
      id,
      authorId: author.user.id,
      body,
      category: 'progress',
      createdAt: now,
      links: { create: [{ id: newId(), url: 'https://spam.example', position: 0 }] },
    },
  });
  return id;
}

async function moderate(
  targetType: 'post' | 'comment' | 'project_update',
  id: string,
  state: 'hidden' | 'removed',
) {
  const actionId = newId();
  await prisma.moderationAction.create({
    data: {
      id: actionId,
      actorId: 'moderator',
      actorRole: 'moderator',
      action: state === 'hidden' ? 'hide_content' : 'remove_content',
      targetType,
      targetId: id,
      reason: 'Spam links',
      reasonCode: 'spam',
      reasonCategory: 'spam_scams',
      createdAt: now,
    },
  });
  const data = { moderationStatus: state, hiddenBy: 'moderation' as const };
  if (targetType === 'post') await prisma.post.update({ where: { id }, data });
  if (targetType === 'comment') await prisma.comment.update({ where: { id }, data });
  if (targetType === 'project_update') await prisma.projectUpdate.update({ where: { id }, data });
  return actionId;
}

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  author = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'A' }),
  );
  other = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'B' }));
});
afterAll(() => container.lifecycle.shutdown());

describe('posts', () => {
  it('hidden: the author sees it with the notice; others get "not found"; not in any feed', async () => {
    const id = await seedPost();
    const actionId = await moderate('post', id, 'hidden');
    const mine = await author.agent.get(`/api/v1/posts/${id}`).expect(200);
    expect(mine.body.data.body).toBe('Buy followers');
    expect(mine.body.data.moderation).toEqual({ state: 'hidden', reasonCode: 'spam', actionId });
    await other.agent.get(`/api/v1/posts/${id}`).expect(404);
    const feed = await author.agent.get('/api/v1/feed').expect(200);
    expect(JSON.stringify(feed.body.data)).not.toContain(id); // D-462
  });

  it('removed: the author gets the notice without body or links; may delete, not edit', async () => {
    const id = await seedPost();
    await moderate('post', id, 'removed');
    const mine = await author.agent.get(`/api/v1/posts/${id}`).expect(200);
    expect(mine.body.data).toMatchObject({ body: '', links: [], media: [] });
    expect(mine.body.data.moderation.state).toBe('removed');
    await author.agent
      .patch(`/api/v1/posts/${id}`)
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'Fixed' })
      .expect(409)
      .expect((res) => expect(res.body.error.code).toBe('REMOVED_BY_MODERATORS')); // D-467
    await author.agent.delete(`/api/v1/posts/${id}`).set('X-CSRF-Token', author.csrf).expect(204);
  });

  it('the author edits a hidden post: it stays hidden (D-459)', async () => {
    const id = await seedPost();
    await moderate('post', id, 'hidden');
    await author.agent
      .patch(`/api/v1/posts/${id}`)
      .set('X-CSRF-Token', author.csrf)
      .send({ body: 'No more links here' })
      .expect(200);
    expect((await prisma.post.findUniqueOrThrow({ where: { id } })).moderationStatus).toBe(
      'hidden',
    );
  });

  it("the author's own activity lists it with the notice; others' view of it does not", async () => {
    const id = await seedPost();
    await moderate('post', id, 'hidden');
    const mine = await author.agent.get(`/api/v1/users/${author.user.id}/activity`).expect(200);
    const item = mine.body.data.find((i: { post?: { id: string } }) => i.post?.id === id);
    expect(item.post.moderation.state).toBe('hidden');
    const theirs = await other.agent.get(`/api/v1/users/${author.user.id}/activity`).expect(200);
    expect(JSON.stringify(theirs.body.data)).not.toContain(id);
  });
});

describe('comments (D-460)', () => {
  it('with replies: others see the moderators placeholder; the author sees it with the notice', async () => {
    const postId = await seedPost('Hello');
    const commentId = newId();
    await prisma.comment.create({
      data: {
        id: commentId,
        authorId: other.user.id,
        targetType: 'post',
        targetId: postId,
        body: 'Scam link',
        replyCount: 1,
        createdAt: now,
      },
    });
    await prisma.comment.create({
      data: {
        id: newId(),
        authorId: author.user.id,
        targetType: 'post',
        targetId: postId,
        parentId: commentId,
        body: 'Reported',
        createdAt: now,
      },
    });
    await moderate('comment', commentId, 'removed');
    const list = (client: Client) =>
      client.agent.get(`/api/v1/comments?targetType=post&targetId=${postId}`).expect(200);

    const seenByOthers = (await list(author)).body.data[0];
    expect(seenByOthers).toMatchObject({
      id: commentId,
      state: 'removed_by_moderators',
      body: '',
      moderation: null,
    });
    expect(seenByOthers.replies).toHaveLength(1);

    const seenByAuthor = (await list(other)).body.data[0];
    expect(seenByAuthor).toMatchObject({ state: 'visible', body: '' });
    expect(seenByAuthor.moderation.state).toBe('removed');
  });

  it('without replies: it simply disappears for others', async () => {
    const postId = await seedPost('Hello');
    const commentId = newId();
    await prisma.comment.create({
      data: {
        id: commentId,
        authorId: other.user.id,
        targetType: 'post',
        targetId: postId,
        body: 'Spam',
        createdAt: now,
      },
    });
    await moderate('comment', commentId, 'hidden');
    const list = await author.agent
      .get(`/api/v1/comments?targetType=post&targetId=${postId}`)
      .expect(200);
    expect(list.body.data).toEqual([]);
  });
});

describe('project updates (D-461)', () => {
  it('a hidden update: its author and the owner and admins see it; other teammates do not', async () => {
    const owner = author;
    const editor = other;
    const member = await signInAs(app, container, await createVerifiedUser(container));
    const projectId = newId();
    await prisma.project.create({
      data: {
        id: projectId,
        ownerId: owner.user.id,
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
        status: 'published',
        visibility: 'members',
        publishedAt: now,
        lastActivityAt: now,
        createdAt: now,
        updatedAt: now,
        members: {
          create: [
            { userId: owner.user.id, permission: 'owner', joinedAt: now },
            { userId: editor.user.id, permission: 'editor', joinedAt: now },
            { userId: member.user.id, permission: 'member', joinedAt: now },
          ],
        },
      },
    });
    const updateId = newId();
    await prisma.projectUpdate.create({
      data: { id: updateId, projectId, authorId: editor.user.id, body: 'Week 1', createdAt: now },
    });
    await moderate('project_update', updateId, 'hidden');
    const log = async (client: Client) =>
      (await client.agent.get(`/api/v1/projects/${projectId}/updates`).expect(200)).body.data;

    expect((await log(editor))[0].moderation.state).toBe('hidden'); // its author
    expect((await log(owner))[0].moderation.state).toBe('hidden'); // the owner
    expect(await log(member)).toEqual([]); // another teammate
  });
});
