import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.8-S09 (NET-05, NET-06, PRJ-08, TRS-02; D-353, D-356): the home feed against PostgreSQL.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;
let friend: Client;
let stranger: Client;

const post = async (client: Client, body: string) => {
  clock.advance(1000);
  return (
    await client.agent
      .post('/api/v1/posts')
      .set('X-CSRF-Token', client.csrf)
      .send({ body, category: 'progress' })
      .expect(201)
  ).body.data.id as string;
};
const feed = async (client: Client, cursor?: string) =>
  (
    await client.agent
      .get(`/api/v1/feed${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`)
      .expect(200)
  ).body as {
    data: {
      kind: string;
      post?: { body: string };
      update?: { body: string; collapsed: boolean };
    }[];
    nextCursor: string | null;
  };
const bodies = async (client: Client) =>
  (await feed(client)).data.map((i) => (i.kind === 'post' ? i.post!.body : i.update!.body));
const follow = (follower: Client, targetType: 'user' | 'project', targetId: string) =>
  prisma.follow.create({
    data: {
      id: randomUUID(),
      followerId: follower.user.id,
      targetType,
      targetId,
      source: 'manual',
      createdAt: new Date(),
    },
  });
async function project(owner: Client, visibility: 'members' | 'invited') {
  const id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id as string;
  await prisma.project.update({
    where: { id },
    data: { status: 'published', visibility, publishedAt: new Date() },
  });
  return id;
}
const postUpdate = async (client: Client, projectId: string, body: string) => {
  clock.advance(1000);
  await client.agent
    .post(`/api/v1/projects/${projectId}/updates`)
    .set('X-CSRF-Token', client.csrf)
    .send({ body })
    .expect(201);
};

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  me = await signInAs(app, container, await createVerifiedUser(container));
  friend = await signInAs(app, container, await createVerifiedUser(container));
  stranger = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-05, NET-06] who and what', () => {
  it('my posts and those of people I follow, newest first; not strangers’; deleted ones vanish', async () => {
    await follow(me, 'user', friend.user.id);
    await post(friend, 'Friend 1');
    await post(stranger, 'Stranger');
    await post(me, 'Mine');
    const gone = await post(friend, 'Friend 2');
    expect(await bodies(me)).toEqual(['Friend 2', 'Mine', 'Friend 1']);
    await friend.agent.delete(`/api/v1/posts/${gone}`).set('X-CSRF-Token', friend.csrf).expect(204);
    expect(await bodies(me)).toEqual(['Mine', 'Friend 1']);
    await asVisitor(app).get('/api/v1/feed').expect(401);
  });

  it('[PRJ-08] updates from projects I follow or am on, when I may see the full project', async () => {
    const followed = await project(friend, 'members');
    const hidden = await project(friend, 'invited');
    const mine = await project(me, 'invited');
    await follow(me, 'project', followed);
    await follow(me, 'project', hidden);
    await postUpdate(friend, followed, 'Followed project');
    await postUpdate(friend, hidden, 'Invited-only project');
    await post(friend, 'Not followed person');
    await postUpdate(me, mine, 'My project');
    expect(await bodies(me)).toEqual(['My project', 'Followed project']);
  });
});

describe('[NET-06] paging', () => {
  it('stays stable while new posts arrive', async () => {
    await follow(me, 'user', friend.user.id);
    // Straight into the database: 22 posts through the API would pass the hourly post limit.
    for (let i = 1; i <= 22; i++) {
      clock.advance(1000);
      await prisma.post.create({
        data: {
          id: randomUUID(),
          authorId: friend.user.id,
          body: `P${i}`,
          category: 'progress',
          createdAt: clock.now(),
        },
      });
    }
    const first = await feed(me);
    expect(first.data).toHaveLength(20);
    expect(first.data[0]!.post!.body).toBe('P22');
    await post(friend, 'Newest');
    const second = await feed(me, first.nextCursor!);
    expect(second.data.map((i) => i.post!.body)).toEqual(['P2', 'P1']);
    expect(second.nextCursor).toBeNull();
  });
});

describe('[TRS-02, D-353] blocks', () => {
  it('a blocked person’s posts are gone; a blocked teammate’s update on my project is folded', async () => {
    await follow(me, 'user', friend.user.id);
    const mine = await project(me, 'members');
    await prisma.projectMember.create({
      data: { projectId: mine, userId: friend.user.id, permission: 'editor', joinedAt: new Date() },
    });
    await post(friend, 'A post');
    await postUpdate(friend, mine, 'An update');
    await prisma.block.create({
      data: { blockerId: me.user.id, blockedId: friend.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${me.user.id}`);
    const items = (await feed(me)).data;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'update',
      update: { body: 'An update', collapsed: true },
    });
  });
});
