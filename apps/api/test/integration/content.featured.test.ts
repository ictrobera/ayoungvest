import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.8-S12 (PRJ-14, NET-06; D-355): admins pin featured projects (audited, owner told, at most
// 10); owners opt out; featured projects show first in new members' picks.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let admin: Client;
let owner: Client;
let newcomer: Client;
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
const project = async (
  title: string,
  visibility: 'public_summary' | 'members' = 'public_summary',
  ownerId = owner.user.id,
) => {
  const id = randomUUID();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title,
      summary: `${title}.`,
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility,
      publishedAt: new Date(),
      lastActivityAt: new Date(),
      createdAt: new Date(),
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: new Date() } },
    },
  });
  return id;
};
const pin = (client: Client, id: string) =>
  client.agent.put(`/api/v1/admin/featured-projects/${id}`).set('X-CSRF-Token', client.csrf);
const unpin = (client: Client, id: string) =>
  client.agent.delete(`/api/v1/admin/featured-projects/${id}`).set('X-CSRF-Token', client.csrf);
const optOut = (client: Client, id: string, value: boolean) =>
  client.agent
    .put(`/api/v1/projects/${id}/feature-opt-out`)
    .set('X-CSRF-Token', client.csrf)
    .send({ optOut: value });
const audits = (action: string) => prisma.auditEvent.count({ where: { action } });
const featuredTitles = async () =>
  (await newcomer.agent.get('/api/v1/feed/picks').expect(200)).body.data.featured.map(
    (p: { title: string }) => p.title,
  );

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  admin = await signInAs(app, container, await createVerifiedUser(container, { roles: ['admin'] }));
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Liya' }),
  );
  newcomer = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-14] featured projects', () => {
  it('an admin pins a Public summary project: audited, the owner told, first in the picks', async () => {
    const id = await project('Soil sensors');
    await project('Mobile savings');
    const res = await pin(admin, id).expect(200);
    expect(new Date(res.body.data.reviewAt).getTime()).toBe(
      clock.now().getTime() + 30 * 86_400_000,
    );
    expect(await audits('project.featured.pin')).toBe(1);
    await deliver();
    const [note] = (await owner.agent.get('/api/v1/notifications').expect(200)).body.data;
    expect(note).toMatchObject({ type: 'project.featured', target: { href: `/projects/${id}` } });
    expect(note.actor ?? null).toBeNull();
    const picks = (await newcomer.agent.get('/api/v1/feed/picks').expect(200)).body.data;
    expect(picks.featured.map((p: { title: string }) => p.title)).toEqual(['Soil sensors']);
    expect(picks.projects.map((p: { title: string }) => p.title)).toEqual(['Mobile savings']);
    // Pinning again renews the review date without telling the owner twice.
    clock.advance(86_400_000);
    await pin(admin, id).expect(200);
    await deliver();
    expect((await owner.agent.get('/api/v1/notifications').expect(200)).body.data.length).toBe(1);
    const list = (await admin.agent.get('/api/v1/admin/featured-projects').expect(200)).body.data;
    expect(list).toMatchObject([{ projectId: id, title: 'Soil sensors', eligible: true }]);
    await unpin(admin, id).expect(204);
    expect(await audits('project.featured.unpin')).toBe(1);
    expect(await featuredTitles()).toEqual([]);
    await unpin(admin, id).expect(404);
  });

  it('only admins; only published Public summary projects not opted out; at most 10', async () => {
    const id = await project('Soil sensors');
    await pin(owner, id).expect(403);
    await owner.agent.get('/api/v1/admin/featured-projects').expect(403);
    const membersOnly = await project('Members only', 'members');
    expect((await pin(admin, membersOnly).expect(409)).body.error.code).toBe('NOT_FEATURABLE');
    await pin(admin, randomUUID()).expect(404);
    for (let i = 0; i < 10; i++) await pin(admin, await project(`P${i}`)).expect(200);
    const full = await pin(admin, id).expect(409);
    expect(full.body.error).toMatchObject({ code: 'FEATURED_FULL', details: { cap: 10 } });
    expect(await prisma.featuredProject.count()).toBe(10);
  });

  it('the owner opts out (unpinned, audited) and back in; others may not; left out once private', async () => {
    const id = await project('Soil sensors');
    await pin(admin, id).expect(200);
    await optOut(newcomer, id, true).expect(404);
    await optOut(owner, id, true).expect(204);
    // PP1.8-S19: the owner sees the choice in the project data (for the editor switch).
    expect(
      (await owner.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data.featureOptOut,
    ).toBe(true);
    expect(await prisma.featuredProject.count()).toBe(0);
    expect(await audits('project.featured.opt_out')).toBe(1);
    expect((await pin(admin, id).expect(409)).body.error.code).toBe('NOT_FEATURABLE');
    await optOut(owner, id, false).expect(204);
    await pin(admin, id).expect(200);
    expect(await featuredTitles()).toEqual(['Soil sensors']);
    // The team makes it Members level: kept in the admin list as not eligible, gone from picks.
    await prisma.project.update({ where: { id }, data: { visibility: 'members' } });
    expect(await featuredTitles()).toEqual([]);
    const list = (await admin.agent.get('/api/v1/admin/featured-projects').expect(200)).body.data;
    expect(list[0]).toMatchObject({ projectId: id, eligible: false });
  });
});
