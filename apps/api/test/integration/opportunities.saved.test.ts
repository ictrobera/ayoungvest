import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { listingLifecycleService } from '../../src/modules/opportunities/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.10-S04b (OPP-03, OPP-06, SEC-01; D-422 A-5, A-8; P1.8 commitment): saved listings with days
// remaining, private to their owner; "No longer available" when a listing stops being public; the
// "Include unverified" preference; the empty-feed picks; the 15-minute close job.
const clock = new FakeClock(new Date('2026-12-01T09:00:00Z'));
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let curator: Client;
let member: Client;
let other: Client;
let sourceId: string;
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

const as = (client: Client) => ({
  post: (path: string, body: object = {}) =>
    client.agent.post(`/api/v1${path}`).set('X-CSRF-Token', client.csrf).send(body),
  put: (path: string, body?: object) =>
    client.agent
      .put(`/api/v1${path}`)
      .set('X-CSRF-Token', client.csrf)
      .send(body ?? {}),
  del: (path: string) => client.agent.delete(`/api/v1${path}`).set('X-CSRF-Token', client.csrf),
  get: (path: string) => client.agent.get(`/api/v1${path}`),
});

async function listing(title: string, extra: Record<string, unknown> = {}, verify = true) {
  const c = as(curator);
  const res = await c.post('/curation/opportunities', {
    fields: {
      title,
      organizationName: 'Example Foundation',
      type: 'grant',
      sourceId,
      sourceUrl: `https://example.org/${randomUUID()}`,
      eligibleGeography: ['global'],
      sectors: ['agritech'],
      stages: ['idea'],
      deadline: '2027-01-31',
      deadlineTimezone: 'Africa/Nairobi',
      ...extra,
    },
  });
  expect(res.status).toBe(201);
  const id = res.body.data.id as string;
  expect((await c.post(`/curation/opportunities/${id}/publish`)).status).toBe(200);
  if (verify) {
    await c.post(`/curation/opportunities/${id}/verify`, {
      method: 'official_source_page',
      note: 'Checked the call page.',
    });
  }
  return id;
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-12-01T09:00:00Z'));
  curator = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { roles: ['member', 'curator'] }),
  );
  const memberUser = await createVerifiedUser(container);
  await prisma.profileTag.create({
    data: { profileId: memberUser.id, kind: 'sector', code: 'agritech' },
  });
  member = await signInAs(app, container, memberUser);
  other = await signInAs(app, container, await createVerifiedUser(container));
  sourceId = newId();
  await prisma.opportunitySource.create({
    data: {
      id: sourceId,
      name: 'Example Foundation',
      permittedUse: 'link_and_summary',
      createdBy: curator.user.id,
      createdAt: clock.now(),
      domains: { create: [{ domain: 'example.org' }] },
    },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[OPP-06] saved listings', () => {
  it('needs sign-in; saves once, lists with days remaining in the given zone, removes', async () => {
    const id = await listing('Green Seed Grant');
    expect((await asVisitor(app).get('/api/v1/me/saved-opportunities')).status).toBe(401);
    const m = as(member);
    expect((await m.put(`/me/saved-opportunities/${id}`)).status).toBe(204);
    expect((await m.put(`/me/saved-opportunities/${id}`)).status).toBe(204);
    const list = (await m.get('/me/saved-opportunities?tz=Europe/London').expect(200)).body.data;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id,
      available: true,
      listing: { title: 'Green Seed Grant', deadline: { label: { kind: 'days_left', days: 61 } } },
    });
    expect((await m.del(`/me/saved-opportunities/${id}`)).status).toBe(204);
    expect((await m.get('/me/saved-opportunities').expect(200)).body.data).toEqual([]);
  });

  it("is private: another member sees an empty list and can't remove someone else's save", async () => {
    const id = await listing('Green Seed Grant');
    await as(member).put(`/me/saved-opportunities/${id}`);
    expect((await as(other).get('/me/saved-opportunities').expect(200)).body.data).toEqual([]);
    await as(other).del(`/me/saved-opportunities/${id}`);
    expect((await as(member).get('/me/saved-opportunities').expect(200)).body.data).toHaveLength(1);
  });

  it('[A-8] a listing that stops being public reads "No longer available"; drafts cannot be saved', async () => {
    const id = await listing('Green Seed Grant');
    await as(member).put(`/me/saved-opportunities/${id}`);
    await as(curator).post(`/curation/opportunities/${id}/hide`, { reason: 'Reported as a scam' });
    const [row] = (await as(member).get('/me/saved-opportunities').expect(200)).body.data;
    expect(row).toEqual({ id, available: false, savedAt: clock.now().toISOString() });
    expect((await as(member).put(`/me/saved-opportunities/${id}`)).status).toBe(404);
    expect((await as(member).put(`/me/saved-opportunities/${newId()}`)).status).toBe(404);
  });
});

describe('the "Include unverified" preference', () => {
  it('is off by default and can be turned on', async () => {
    const m = as(member);
    expect((await m.get('/me/preferences/opportunities').expect(200)).body.data).toEqual({
      includeUnverified: false,
    });
    expect((await m.put('/me/preferences/opportunities', { includeUnverified: true })).status).toBe(
      200,
    );
    expect((await m.get('/me/preferences/opportunities').expect(200)).body.data).toEqual({
      includeUnverified: true,
    });
    expect(
      (await m.put('/me/preferences/opportunities', { includeUnverified: 'yes' })).status,
    ).toBe(422);
  });
});

describe('picks for the empty feed (P1.8 commitment)', () => {
  const picks = async () =>
    (
      (await as(member).get('/feed/picks').expect(200)).body.data.opportunities as {
        title: string;
      }[]
    ).map((p) => p.title);

  it('verified, matching, open, normal review; soonest confirmed deadline first; at most 3', async () => {
    await listing('Later', { deadline: '2027-03-01' });
    await listing('Soonest', { deadline: '2026-12-10' });
    await listing('Rolling', { deadline: null, deadlineTimezone: null, rolling: true });
    await listing('Soon but unconfirmed', {
      deadline: '2026-12-05',
      unconfirmedFields: ['deadline'],
    });
    await listing('Soon', { deadline: '2026-12-20' });
    await listing('Unverified', { deadline: '2026-12-02' }, false);
    await listing('Other sector', { sectors: ['fintech'], deadline: '2026-12-02' });
    const reviewed = await listing('Under review', { deadline: '2026-12-03' });
    await prisma.opportunity.update({
      where: { id: reviewed },
      data: { reviewState: 'under_review' },
    });
    const hidden = await listing('Hidden', { deadline: '2026-12-03' });
    await as(curator).post(`/curation/opportunities/${hidden}/hide`, {
      reason: 'Reported as a scam',
    });
    expect(await picks()).toEqual(['Soonest', 'Soon', 'Later']);
  });

  it('includes unverified listings once the member chooses to; never expired ones', async () => {
    await listing('Unverified', { deadline: '2026-12-02' }, false);
    await listing('Expires today', { deadline: '2026-12-01T13:00' });
    expect(await picks()).toEqual(['Expires today']);
    await as(member).put('/me/preferences/opportunities', { includeUnverified: true });
    clock.advance(2 * 3_600_000); // past 13:00 in Nairobi
    expect(await picks()).toEqual(['Unverified']);
  });
});

describe('[OPP-03] the close job', () => {
  it('closes open listings past their deadline (never rolling ones), audited as the system, reindexed', async () => {
    const expiring = await listing('Expiring', { deadline: '2026-12-01T13:00' });
    const rolling = await listing('Rolling', {
      deadline: null,
      deadlineTimezone: null,
      rolling: true,
    });
    await deliver();
    clock.advance(2 * 3_600_000);
    expect(await listingLifecycleService(container).closeExpired()).toBe(1);
    const row = await prisma.opportunity.findUniqueOrThrow({ where: { id: expiring } });
    expect(row).toMatchObject({
      status: 'closed',
      closedAt: clock.now(),
      updatedBy: curator.user.id,
    });
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: rolling } })).status).toBe(
      'open',
    );
    await expectAudited(container, 'opportunity.listing.close', expiring, {
      actorId: null,
      metadata: { reason: 'deadline_passed' },
    });
    await deliver();
    const closed = (await asVisitor(app).get('/api/v1/opportunities?status=closed').expect(200))
      .body.data.data;
    expect(closed.map((r: { id: string }) => r.id)).toEqual([expiring]);
    expect(await listingLifecycleService(container).closeExpired()).toBe(0);
  });
});
