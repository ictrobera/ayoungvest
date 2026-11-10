import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.5-S03 (NET-01, NET-02, NOT-01, A-4, A-8): request lists, relationship status, removing a
// connection, and the request notifications through the real outbox handlers.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let a: Client;
let b: Client;
const registry = new OutboxHandlerRegistry();
const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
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

const send = (from: Client, to: string) =>
  from.agent
    .post('/api/v1/connections/requests')
    .set('X-CSRF-Token', from.csrf)
    .send({ addresseeId: to, note: 'Hi' });
const act = (client: Client, id: string, action: 'accept' | 'decline') =>
  client.agent
    .post(`/api/v1/connections/requests/${id}/${action}`)
    .set('X-CSRF-Token', client.csrf);
const list = async (client: Client, direction: 'incoming' | 'outgoing') =>
  (await client.agent.get(`/api/v1/connections/requests?direction=${direction}`).expect(200)).body
    .data;
const status = async (client: Client, other: string) =>
  (await client.agent.get(`/api/v1/me/connection-status/${other}`).expect(200)).body.data;
async function later(days: number) {
  clock.set(new Date(clock.now().getTime() + days * 86_400_000));
  [a, b] = await Promise.all([signInAs(app, container, a.user), signInAs(app, container, b.user)]);
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  a = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Abebe' }));
  b = await signInAs(app, container, await createVerifiedUser(container, { displayName: 'Bontu' }));
});
afterAll(() => container.lifecycle.shutdown());

describe('request lists and status', () => {
  it('both sides see the request; a decline still reads pending to the sender', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    expect(await list(b, 'incoming')).toMatchObject([
      { id, note: 'Hi', member: { displayName: 'Abebe' } },
    ]);
    expect(await list(a, 'outgoing')).toMatchObject([
      { id, status: 'pending', member: { displayName: 'Bontu' } },
    ]);
    expect((await status(a, b.user.id)).status).toBe('pending_outgoing');
    expect((await status(b, a.user.id)).requestId).toBe(id);
    expect((await status(b, a.user.id)).status).toBe('pending_incoming');

    await act(b, id, 'decline').expect(204);
    expect(await list(b, 'incoming')).toEqual([]);
    expect(await list(a, 'outgoing')).toMatchObject([{ id, status: 'pending' }]);
    expect((await status(a, b.user.id)).status).toBe('pending_outgoing');
    expect((await status(b, a.user.id)).status).toBe('none');

    await later(30);
    expect(await list(a, 'outgoing')).toMatchObject([{ id, status: 'expired' }]);
    expect((await status(a, b.user.id)).status).toBe('expired_outgoing');
  });

  it('a held request never shows to the recipient', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'decline').expect(204);
    await later(31);
    await send(a, b.user.id).expect(201);
    expect(await list(b, 'incoming')).toEqual([]);
    expect((await status(b, a.user.id)).status).toBe('none');
  });

  it('a block removes the request from both lists (A-4)', async () => {
    await send(a, b.user.id).expect(201);
    await b.agent.put(`/api/v1/blocks/${a.user.id}`).set('X-CSRF-Token', b.csrf).expect(204);
    expect(await list(a, 'outgoing')).toEqual([]);
    expect(await list(b, 'incoming')).toEqual([]);
    expect((await status(a, b.user.id)).status).toBe('none');
  });
});

describe('remove connection', () => {
  it('is silent, keeps follows people added, and allows a new request', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'accept').expect(204);
    expect(await status(a, b.user.id)).toEqual({
      status: 'connected',
      requestId: null,
      following: true,
      followsYou: true,
    });
    // Bontu's follow becomes one she chose herself.
    await prisma.follow.updateMany({
      where: { followerId: b.user.id },
      data: { source: 'manual' },
    });
    await a.agent
      .delete(`/api/v1/connections/${b.user.id}`)
      .set('X-CSRF-Token', a.csrf)
      .expect(204);
    expect(await status(a, b.user.id)).toEqual({
      status: 'none',
      requestId: null,
      following: false,
      followsYou: true,
    });
    const res = await a.agent
      .delete(`/api/v1/connections/${b.user.id}`)
      .set('X-CSRF-Token', a.csrf)
      .expect(404);
    expect(res.body.error.code).toBe('NOT_CONNECTED');
    await send(a, b.user.id).expect(201);
  });
});

describe('[NOT-01] request notifications', () => {
  const mine = (userId: string) =>
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

  it('request, accept and their links', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await deliver();
    expect(await mine(b.user.id)).toMatchObject([
      { type: 'connection.requested', actorId: a.user.id, readAt: null },
    ]);
    const { body } = await b.agent.get('/api/v1/notifications').expect(200);
    expect(body.data[0].target).toMatchObject({ href: '/network?tab=requests' });

    await act(b, id, 'accept').expect(204);
    await deliver();
    expect((await mine(b.user.id))[0]!.readAt).not.toBeNull();
    expect(await mine(a.user.id)).toMatchObject([
      { type: 'connection.accepted', actorId: b.user.id },
    ]);
    const accepted = (await a.agent.get('/api/v1/notifications').expect(200)).body.data[0];
    expect(accepted.target).toMatchObject({ href: `/u/${b.user.id}` });
  });

  it('crossing requests notify both; a held one and a decline notify nobody', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'decline').expect(204);
    await later(31);
    await send(a, b.user.id).expect(201); // held
    await deliver();
    expect(await prisma.notification.count({ where: { userId: a.user.id } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: b.user.id, readAt: null } })).toBe(0);
    await send(b, a.user.id).expect(201); // accepts the held one
    await deliver();
    expect((await mine(a.user.id)).map((n) => n.type)).toEqual(['connection.accepted']);
    expect((await mine(b.user.id)).map((n) => n.type)).toContain('connection.accepted');
  });

  it('a withdrawn request takes its notification back', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await deliver();
    await a.agent
      .delete(`/api/v1/connections/requests/${id}`)
      .set('X-CSRF-Token', a.csrf)
      .expect(204);
    await deliver();
    expect(await mine(b.user.id)).toEqual([]);
  });
});
