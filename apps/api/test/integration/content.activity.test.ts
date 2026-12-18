import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.8-S10 (PRF-05, NET-07, TRS-02; D-355): a member's activity as each reader may see it, and
// @mention suggestions.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let reader: Client;

const send = (client: Client, path: string, body: object) => {
  clock.advance(1000);
  return client.agent.post(path).set('X-CSRF-Token', client.csrf).send(body).expect(201);
};
const activity = (client: Client, id = owner.user.id) =>
  client.agent.get(`/api/v1/users/${id}/activity`);
const kinds = async (client: Client) =>
  (await activity(client).expect(200)).body.data.map((i: { kind: string }) => i.kind);
async function project(by: Client, visibility: 'members' | 'invited') {
  const id = (
    await by.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', by.csrf)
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
const block = async (blocker: string, blocked: string) => {
  await prisma.block.create({
    data: { blockerId: blocker, blockedId: blocked, createdAt: new Date() },
  });
  await container.cache.del(`blocks:${blocker}`);
  await container.cache.del(`blocks:${blocked}`);
};

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Liya Tesfaye' }),
  );
  reader = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Abel' }),
  );
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-05] activity', () => {
  it('posts, updates and comments newest first, leaving out what the reader may not see', async () => {
    const open = await project(owner, 'members');
    const closed = await project(owner, 'invited');
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const theirPost = (
      await send(other, '/api/v1/posts', { body: 'Other post', category: 'question' })
    ).body.data.id;
    await send(owner, '/api/v1/posts', { body: 'My post', category: 'progress' });
    await send(owner, `/api/v1/projects/${open}/updates`, { body: 'Open update' });
    await send(owner, `/api/v1/projects/${closed}/updates`, { body: 'Invited-only update' });
    await send(owner, '/api/v1/comments', {
      targetType: 'post',
      targetId: theirPost,
      body: 'My comment',
    });
    const res = await activity(reader).expect(200);
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.body.data.map((i: { kind: string }) => i.kind)).toEqual([
      'comment',
      'update',
      'post',
    ]);
    expect(res.body.data[0]).toMatchObject({
      comment: { body: 'My comment' },
      href: `/posts/${theirPost}`,
    });
    // The commented post's author blocks the reader: that comment drops out of the reader's view.
    await block(other.user.id, reader.user.id);
    expect(await kinds(reader)).toEqual(['update', 'post']);
    expect(await kinds(owner)).toEqual(['comment', 'update', 'update', 'post']); // all of it for the owner
  });

  it('members only; nothing across a block; unknown ids are "not found"', async () => {
    await asVisitor(app).get(`/api/v1/users/${owner.user.id}/activity`).expect(401);
    await activity(reader, randomUUID()).expect(404);
    await block(owner.user.id, reader.user.id);
    await activity(reader).expect(404);
  });
});

describe('[NET-07] mention suggestions', () => {
  it('connections first, then others whose name starts with the text; never yourself or blocked people', async () => {
    const make = async (name: string) =>
      (await createVerifiedUser(container, { displayName: name })).id;
    await make('Lidya Bekele');
    const liban = await make('Liban Ahmed');
    const blocked = await make('Lily Haile');
    await make('ሊያ ተስፋዬ');
    await prisma.connection.create({
      data: {
        id: randomUUID(),
        requesterId: reader.user.id,
        addresseeId: liban,
        pairKey: [reader.user.id, liban].sort().join(':'),
        status: 'accepted',
        createdAt: new Date(),
      },
    });
    await block(reader.user.id, blocked);
    const names = async (q: string) =>
      (
        await reader.agent
          .get(`/api/v1/users/mention-search?q=${encodeURIComponent(q)}`)
          .expect(200)
      ).body.data.map((p: { displayName: string }) => p.displayName);
    expect(await names('li')).toEqual(['Liban Ahmed', 'Lidya Bekele', 'Liya Tesfaye']);
    expect(await names('LI')).toEqual(['Liban Ahmed', 'Lidya Bekele', 'Liya Tesfaye']); // D-652
    expect(await names('ሊያ')).toEqual(['ሊያ ተስፋዬ']);
    expect(await names('Abel')).toEqual([]); // the reader themself
    expect(await names('  ')).toEqual([]);
  });
});
