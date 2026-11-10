import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { connectionQuery } from '../../src/modules/network/index.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.5-S04 (NET-02, NET-04, TRS-02, A-5–A-7): connections lists, counts, mutual connections,
// follows, and my following and followers.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let a: Client;
let b: Client;
let c: Client;

const csrf = (client: Client) => ({ 'X-CSRF-Token': client.csrf });
async function connect(x: Client, y: Client) {
  const { id } = (
    await x.agent
      .post('/api/v1/connections/requests')
      .set(csrf(x))
      .send({ addresseeId: y.user.id })
      .expect(201)
  ).body.data;
  await y.agent.post(`/api/v1/connections/requests/${id}/accept`).set(csrf(y)).expect(204);
}
const get = (client: Client, path: string) => client.agent.get(`/api/v1${path}`);
const names = (rows: { displayName: string }[]) => rows.map((r) => r.displayName).sort();
const member = async (displayName: string) =>
  signInAs(app, container, await createVerifiedUser(container, { displayName }));

beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  [a, b, c] = await Promise.all([member('Abebe'), member('Bontu'), member('Chaltu')]);
});
afterAll(() => container.lifecycle.shutdown());

describe('connections, counts and mutuals', () => {
  it('lists for the member and their connections only (A-5); mutuals', async () => {
    await connect(a, b);
    await connect(a, c);
    await connect(b, c);
    const d = await member('Dawit');
    expect(names((await get(a, `/users/${a.user.id}/connections`).expect(200)).body.data)).toEqual([
      'Bontu',
      'Chaltu',
    ]);
    expect(names((await get(b, `/users/${a.user.id}/connections`).expect(200)).body.data)).toEqual([
      'Bontu',
      'Chaltu',
    ]);
    const res = await get(d, `/users/${a.user.id}/connections`).expect(403);
    expect(res.body.error.code).toBe('CONNECTIONS_LIST_PRIVATE');
    const mutual = (await get(b, `/users/${a.user.id}/mutual-connections`).expect(200)).body.data;
    expect(mutual).toMatchObject({ total: 1, members: [{ displayName: 'Chaltu' }] });
    expect((await get(d, `/users/${a.user.id}/network-counts`).expect(200)).body.data).toEqual({
      connections: 2,
      followers: 2,
    });
  });

  it("blocks leave lists and mutuals; counts use the owner's blocks only (A-7)", async () => {
    await connect(a, b);
    await connect(a, c);
    await connect(b, c);
    await c.agent.put(`/api/v1/blocks/${b.user.id}`).set(csrf(c)).expect(204); // removes b–c too
    expect(names((await get(b, `/users/${a.user.id}/connections`).expect(200)).body.data)).toEqual([
      'Bontu',
    ]);
    expect(
      (await get(b, `/users/${a.user.id}/mutual-connections`).expect(200)).body.data.total,
    ).toBe(0);
    // Abebe isn't in the block: everyone sees the same counts for his profile.
    for (const viewer of [b, c]) {
      expect(
        (await get(viewer, `/users/${a.user.id}/network-counts`).expect(200)).body.data.connections,
      ).toBe(2);
    }
    expect(await connectionQuery(container).areConnected(b.user.id, c.user.id)).toBe(false);
  });

  it('visitors see counts on public profiles only', async () => {
    await asVisitor(app).get(`/api/v1/users/${a.user.id}/network-counts`).expect(404);
    await prisma.profile.update({ where: { userId: a.user.id }, data: { visibility: 'public' } });
    await asVisitor(app).get(`/api/v1/users/${a.user.id}/network-counts`).expect(200);
    await asVisitor(app).get(`/api/v1/users/${a.user.id}/connections`).expect(401);
  });
});

describe('[NET-04] follows', () => {
  const follow = (x: Client, id: string, method: 'put' | 'delete' = 'put', type = 'user') =>
    x.agent[method](`/api/v1/follows/${type}/${id}`).set(csrf(x));

  it('follow is idempotent; projects, organizations and self are refused', async () => {
    await follow(a, b.user.id).expect(204);
    await follow(a, b.user.id).expect(204);
    expect(names((await get(a, '/me/following').expect(200)).body.data)).toEqual(['Bontu']);
    expect((await get(b, '/me/followers').expect(200)).body.data).toMatchObject([
      { displayName: 'Abebe', following: false, connected: false },
    ]);
    // Projects can be followed since PP1.6-S03 (an unknown one is not found); organizations later.
    await follow(a, randomUUID(), 'put', 'project').expect(404);
    for (const type of ['organization']) {
      expect((await follow(a, randomUUID(), 'put', type).expect(422)).body.error.code).toBe(
        'TARGET_TYPE_NOT_AVAILABLE',
      );
    }
    expect((await follow(a, a.user.id).expect(422)).body.error.code).toBe('CANNOT_FOLLOW_SELF');
    await follow(a, b.user.id, 'delete').expect(204);
    expect((await get(a, '/me/following').expect(200)).body.data).toEqual([]);
  });

  it('unfollowing a connection is never undone automatically; removing a follower is silent', async () => {
    await connect(a, b);
    await follow(a, b.user.id, 'delete').expect(204);
    // A new connection later does not bring Abebe's follow back.
    await a.agent.delete(`/api/v1/connections/${b.user.id}`).set(csrf(a)).expect(204);
    await connect(b, a);
    expect(await prisma.follow.count({ where: { followerId: a.user.id } })).toBe(0);
    expect(await prisma.follow.count({ where: { followerId: b.user.id } })).toBe(1);

    await b.agent.delete(`/api/v1/me/followers/${c.user.id}`).set(csrf(b)).expect(204); // not a follower: fine
    await a.agent.delete(`/api/v1/me/followers/${b.user.id}`).set(csrf(a)).expect(204);
    expect(await prisma.follow.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
  });

  it('a blocked or hidden member cannot be followed', async () => {
    await b.agent.put(`/api/v1/blocks/${a.user.id}`).set(csrf(b)).expect(204);
    await follow(a, b.user.id).expect(404);
    await prisma.user.update({ where: { id: c.user.id }, data: { status: 'banned' } });
    await follow(a, c.user.id).expect(404);
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    await follow(unverified, a.user.id).expect(403);
  });
});
