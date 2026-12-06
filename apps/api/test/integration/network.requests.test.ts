import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { pairKey } from '../../src/modules/network/domain/pair.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.5-S02 (NET-01–03, ACC-03, TRS-02, A-3, A-8): the request lifecycle on a fake clock.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let a: Client;
let b: Client;

const send = (from: Client, to: string, note?: string) =>
  from.agent
    .post('/api/v1/connections/requests')
    .set('X-CSRF-Token', from.csrf)
    .send({ addresseeId: to, ...(note === undefined ? {} : { note }) });
const act = (client: Client, id: string, action: 'accept' | 'decline') =>
  client.agent
    .post(`/api/v1/connections/requests/${id}/${action}`)
    .set('X-CSRF-Token', client.csrf);
const withdraw = (client: Client, id: string) =>
  client.agent.delete(`/api/v1/connections/requests/${id}`).set('X-CSRF-Token', client.csrf);
const days = (n: number) => clock.set(new Date(clock.now().getTime() + n * 86_400_000));
/** Moves the clock on; sessions expire, so both sign in again. */
async function later(n: number) {
  days(n);
  [a, b] = await Promise.all([signInAs(app, container, a.user), signInAs(app, container, b.user)]);
}
const pair = () =>
  prisma.connection.findUnique({ where: { pairKey: pairKey(a.user.id, b.user.id) } });
const member = async () => signInAs(app, container, await createVerifiedUser(container));

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  a = await member();
  b = await member();
});
afterAll(() => container.lifecycle.shutdown());

describe('[NET-01, NET-02] request, accept, decline', () => {
  it('a note over 300 characters is refused; a request is pending', async () => {
    await send(a, b.user.id, 'x'.repeat(301)).expect(422);
    const res = await send(a, b.user.id, 'Hello').expect(201);
    expect(res.body.data.status).toBe('pending');
    expect(await pair()).toMatchObject({ status: 'pending', note: 'Hello', held: false });
  });

  it('accepting connects both and makes each follow the other', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(a, id, 'accept').expect(404); // only the recipient may answer
    await act(b, id, 'accept').expect(204);
    expect((await pair())!.status).toBe('accepted');
    expect(await prisma.follow.count({ where: { source: 'connection' } })).toBe(2);
    expect((await send(a, b.user.id).expect(409)).body.error.code).toBe('ALREADY_CONNECTED');
  });

  it('a decline is silent: the requester sees the same answer as for an unanswered one', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'decline').expect(204);
    expect((await send(a, b.user.id).expect(409)).body.error.code).toBe('REQUEST_PENDING');
    expect(await prisma.outboxEvent.count({ where: { type: 'ConnectionAccepted' } })).toBe(0);
  });
});

describe('expiry and the silent hold (A-8)', () => {
  it('after 30 days the recipient can no longer accept, and the requester may send again', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await later(30);
    await act(b, id, 'accept').expect(404);
    await send(a, b.user.id).expect(201);
    expect((await pair())!.held).toBe(false);
  });

  it('a re-send within 90 days of a decline is held; after that it is normal', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'decline').expect(204);
    await later(31);
    await send(a, b.user.id).expect(201);
    expect((await pair())!.held).toBe(true);
    await act(b, id, 'accept').expect(404); // held: the recipient can't see it
    await later(60);
    await send(a, b.user.id).expect(201);
    expect((await pair())!.held).toBe(false);
  });

  it('crossing requests accept each other, even a held one', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await act(b, id, 'decline').expect(204);
    await later(31);
    await send(a, b.user.id).expect(201); // held
    const res = await send(b, a.user.id).expect(201);
    expect(res.body.data.status).toBe('accepted');
    expect((await pair())!.status).toBe('accepted');
  });
});

describe('[NET-03] limits', () => {
  it('the 51st live request is refused, declined ones included (A-3)', async () => {
    const others = await Promise.all(
      Array.from({ length: 50 }, () => createVerifiedUser(container)),
    );
    await prisma.connection.createMany({
      data: others.map((o, i) => ({
        id: newId(),
        requesterId: a.user.id,
        addresseeId: o.id,
        pairKey: pairKey(a.user.id, o.id),
        status: i % 2 ? ('declined' as const) : ('pending' as const),
        createdAt: clock.now(),
      })),
    });
    const res = await send(a, b.user.id).expect(429);
    expect(res.body.error.code).toBe('CONNECTION_PENDING_LIMIT');
  });

  it('the 21st request in 24 hours is refused until the window moves on', async () => {
    const start = clock.now();
    await prisma.connectionRequestLog.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        id: newId(),
        requesterId: a.user.id,
        createdAt: new Date(start.getTime() - (20 - i) * 60_000),
      })),
    });
    const res = await send(a, b.user.id).expect(429);
    expect(res.body.error.code).toBe('CONNECTION_DAILY_LIMIT');
    const oldest = new Date(start.getTime() - 20 * 60_000);
    expect(res.body.error.details.retryAt).toBe(
      new Date(oldest.getTime() + 24 * 3_600_000).toISOString(),
    );
    clock.set(new Date(oldest.getTime() + 24 * 3_600_000 + 1000));
    await send(a, b.user.id).expect(201);
  });

  it('five parallel requests at 49 pending: exactly one passes', async () => {
    const others = await Promise.all(
      Array.from({ length: 49 }, () => createVerifiedUser(container)),
    );
    await prisma.connection.createMany({
      data: others.map((o) => ({
        id: newId(),
        requesterId: a.user.id,
        addresseeId: o.id,
        pairKey: pairKey(a.user.id, o.id),
        status: 'pending' as const,
        createdAt: clock.now(),
      })),
    });
    const targets = await Promise.all(
      Array.from({ length: 5 }, () => createVerifiedUser(container)),
    );
    const results = await Promise.all(targets.map((t) => send(a, t.id)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 429, 429, 429, 429]);
  });

  it('a withdrawn request still counts toward the daily limit', async () => {
    const { id } = (await send(a, b.user.id).expect(201)).body.data;
    await withdraw(a, id).expect(204);
    expect(await prisma.connectionRequestLog.count({ where: { requesterId: a.user.id } })).toBe(1);
    await withdraw(b, id).expect(404);
  });
});

describe('[SEC-01] authorization', () => {
  it('unverified 403; blocked or unknown 404; self 422', async () => {
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    expect((await send(unverified, b.user.id).expect(403)).body.error.code).toBe(
      'EMAIL_NOT_VERIFIED',
    );
    await b.agent.put(`/api/v1/blocks/${a.user.id}`).set('X-CSRF-Token', b.csrf).expect(204);
    await send(a, b.user.id).expect(404);
    await send(a, randomUUID()).expect(404);
    expect((await send(a, a.user.id).expect(422)).body.error.code).toBe('CANNOT_CONNECT_SELF');
  });
});
