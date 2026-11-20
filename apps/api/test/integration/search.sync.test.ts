import { randomUUID } from 'node:crypto';

import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Low limits for this file only (read when the container is built below).
process.env.RATE_LIMIT_OVERRIDES = JSON.stringify({
  searchMember: [{ windowSec: 60, max: 3, keyBy: 'user' }],
  searchNewAccount: [{ windowSec: 60, max: 1, keyBy: 'user' }],
  searchVisitor: [{ windowSec: 60, max: 1, keyBy: 'ip' }],
});

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { searchAbuseLog, searchLimit, searchStore } from '../../src/modules/search/index.js';
import type { Actor } from '../../src/shared/domain/actor.js';
import { errorHandler } from '../../src/shared/http/middleware/error-handler.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.9-S02 (D-e, D-i, A-3): the index follows events; sort keys refresh; search limits come in
// tiers, log abuse with hashed IPs only, and the log is listed for admins and purged.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
delete process.env.RATE_LIMIT_OVERRIDES; // only for this container
const { prisma } = container;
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
const doc = async (id: string) =>
  (
    await prisma.$queryRaw<{ audience: string; sort_followed: number }[]>`
      SELECT audience::text, sort_followed FROM search_documents WHERE entity_id = ${id}`
  )[0];
async function project(ownerId: string) {
  const id = randomUUID();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title: 'Soil sensors',
      summary: 'Cheap sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility: 'public_summary',
      publishedAt: new Date(),
      lastActivityAt: new Date(),
      createdAt: new Date(),
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: new Date() } },
    },
  });
  return id;
}
const publish = (event: Parameters<typeof container.events.publish>[1]) =>
  container.tx.run((t) => container.events.publish(t, event));

/** A tiny search route behind the tiered limit, with the actor set by the test. */
function limited(actor: Actor) {
  const server = express();
  server.use((req, _res, next) => {
    req.actor = actor;
    next();
  });
  server.get('/search', searchLimit(container), (_req, res) => res.json({ ok: true }));
  server.use(errorHandler({ logger: container.logger, errorReporter: container.errorReporter }));
  return server;
}
const member = (userId: string): Actor => ({
  userId,
  roles: ['member'],
  emailVerified: true,
  status: 'active',
});

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-09] the index follows events', () => {
  it('a project made private leaves the index after its event; a new verified email joins it', async () => {
    const owner = await createVerifiedUser(container);
    const id = await project(owner.id);
    await publish({
      type: 'ProjectPublished',
      payload: { projectId: id, visibility: 'public_summary' },
    });
    await deliver();
    expect(await doc(id)).toMatchObject({ audience: 'public' });
    await prisma.project.update({ where: { id }, data: { visibility: 'private' } });
    await publish({
      type: 'ProjectVisibilityChanged',
      payload: { projectId: id, from: 'public_summary', to: 'private' },
    });
    await deliver();
    expect(await doc(id)).toBeUndefined();

    await publish({ type: 'EmailVerified', payload: { userId: owner.id } });
    await deliver();
    expect(await doc(owner.id)).toMatchObject({ audience: 'members' });
  });

  it('[A-3] follower counts reach the index with the refresh', async () => {
    const owner = await createVerifiedUser(container);
    const id = await project(owner.id);
    await publish({
      type: 'ProjectPublished',
      payload: { projectId: id, visibility: 'public_summary' },
    });
    await deliver();
    await prisma.project.update({ where: { id }, data: { followersCount: 12 } });
    expect(await searchStore(container).refreshSortKeys()).toBe(1);
    expect(await doc(id)).toMatchObject({ sort_followed: 12 });
    expect(await searchStore(container).refreshSortKeys()).toBe(0);
  });
});

describe('[D-e] search limits by tier', () => {
  it('members get 3 here, new accounts 1, visitors 1 per IP; a hit is 429 with search wording', async () => {
    const old = await createVerifiedUser(container);
    await prisma.user.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - 30 * 86_400_000) },
    });
    const young = await createVerifiedUser(container);
    const asOld = limited(member(old.id));
    for (let i = 0; i < 3; i++) await request(asOld).get('/search').expect(200);
    const blocked = await request(asOld).get('/search').expect(429);
    expect(blocked.body.error.code).toBe('SEARCH_RATE_LIMITED');
    expect(blocked.headers['retry-after']).toBeDefined();
    const asYoung = limited(member(young.id));
    await request(asYoung).get('/search').expect(200);
    await request(asYoung).get('/search').expect(429);
    const visitor = limited({ userId: null, roles: [], emailVerified: false, status: 'anonymous' });
    await request(visitor).get('/search').expect(200);
    await request(visitor).get('/search').expect(429);
    await request(visitor).get('/search').expect(429);

    // One row per subject and hour; the visitor appears only as a hash.
    await new Promise((r) => setTimeout(r, 100));
    const rows = await prisma.searchAbuseEvent.findMany({ orderBy: { tier: 'asc' } });
    expect(rows.map((r) => [r.tier, r.hits])).toEqual([
      ['searchMember', 1],
      ['searchNewAccount', 1],
      ['searchVisitor', 2],
    ]);
    const ip = rows.find((r) => r.tier === 'searchVisitor')!;
    expect(ip.userId).toBeNull();
    expect(ip.ipHash).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('[D-i] the abuse log', () => {
  it('admins list it newest first; members may not; old rows are purged after 90 days', async () => {
    const someone = await createVerifiedUser(container, { displayName: 'Quick Searcher' });
    const log = searchAbuseLog(container);
    clock.set(new Date(Date.now() - 91 * 86_400_000));
    await log.record({ ipHash: 'a'.repeat(32) }, 'searchVisitor');
    clock.set(new Date());
    await log.record({ userId: someone.id }, 'searchMember');
    const admin = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { roles: ['admin'] }),
    );
    const list = await admin.agent.get('/api/v1/admin/search-abuse').expect(200);
    expect(list.body.data.map((r: { displayName: string | null }) => r.displayName)).toEqual([
      'Quick Searcher',
      null,
    ]);
    const plain = await signInAs(app, container, someone);
    await plain.agent.get('/api/v1/admin/search-abuse').expect(403);
    expect(await log.purge()).toBe(1);
    expect(await prisma.searchAbuseEvent.count()).toBe(1);
  });
});
