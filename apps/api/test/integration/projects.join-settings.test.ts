import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { joinMaintenanceService } from '../../src/modules/projects/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S04 (PRJ-10, D-b, D-e, D-g, A-2): the accepting switch, closures on archive and delete,
// and the daily job (owner reminder, expiry notice, 90-day cleanup).
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let admin: Client;
let editor: Client;
let asker: Client;
let id: string;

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
const types = async (client: Client) => {
  await deliver();
  const rows = await prisma.notification.findMany({
    where: { userId: client.user.id },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((n) => n.type);
};
const ask = async (client = asker) =>
  (
    await client.agent
      .post(`/api/v1/projects/${id}/join-requests`)
      .set('X-CSRF-Token', client.csrf)
      .send({ roleTitle: 'Engineer' })
      .expect(201)
  ).body.data.id as string;
const toggle = (body: object, client = owner) =>
  client.agent
    .put(`/api/v1/projects/${id}/accepting-join-requests`)
    .set('X-CSRF-Token', client.csrf)
    .send(body);
const row = (rid: string) => prisma.projectJoinRequest.findUnique({ where: { id: rid } });
const job = () => joinMaintenanceService(container).run();
async function later(days: number) {
  clock.advance(days * DAY);
  owner = await signInAs(app, container, owner.user);
  asker = await signInAs(app, container, asker.user);
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  admin = await signInAs(app, container, await createVerifiedUser(container));
  editor = await signInAs(app, container, await createVerifiedUser(container));
  asker = await signInAs(app, container, await createVerifiedUser(container));
  id = (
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
  ).body.data.id;
  await prisma.project.update({
    where: { id },
    data: { status: 'published', visibility: 'members', publishedAt: clock.now() },
  });
  for (const [client, permission] of [
    [admin, 'admin'],
    [editor, 'editor'],
  ] as const) {
    await prisma.projectMember.create({
      data: { projectId: id, userId: client.user.id, permission, joinedAt: clock.now() },
    });
  }
});
afterAll(() => container.lifecycle.shutdown());

describe('[D-g] the accepting switch', () => {
  it('off and keep: pending requests stay decidable; new ones are refused; recorded', async () => {
    const rid = await ask();
    expect((await toggle({ accepting: false }, admin).expect(200)).body.data).toEqual({
      accepting: false,
    });
    expect((await row(rid))?.status).toBe('pending');
    expect((await prisma.project.findUnique({ where: { id } }))?.acceptingJoinRequests).toBe(false);
    const revisions = await prisma.projectRevision.findMany({
      where: { projectId: id, section: 'team_settings' },
    });
    expect(revisions.map((r) => r.changedFields)).toEqual([
      { acceptingJoinRequests: { before: true, after: false } },
    ]);
    await owner.agent
      .post(`/api/v1/projects/${id}/join-requests/${rid}/accept`)
      .set('X-CSRF-Token', owner.csrf)
      .send({})
      .expect(204);
    await toggle({ accepting: false }).expect(200); // no change, no new revision
    expect(await prisma.projectRevision.count({ where: { section: 'team_settings' } })).toBe(1);
    await toggle({ accepting: true }).expect(200);
  });

  it('off and close: pending requests close with the neutral notice', async () => {
    const rid = await ask();
    await toggle({ accepting: false, closePending: true }).expect(200);
    expect(await row(rid)).toMatchObject({
      status: 'closed',
      closeReason: 'no_longer_accepting',
      activeKey: null,
    });
    expect(await types(asker)).toEqual(['project.join_request_closed']);
    const owners = await prisma.notification.findMany({ where: { userId: owner.user.id } });
    expect(owners.every((n) => n.readAt !== null)).toBe(true);
  });

  it('[SEC-01] editors 403; outsiders 404; the body is checked', async () => {
    await toggle({ accepting: false }, editor).expect(403);
    await toggle({ accepting: false }, asker).expect(404);
    await toggle({ accepting: 'no' }).expect(422);
  });
});

describe('[D-b] archive and delete close pending requests', () => {
  it('archive: closed with the notice; delete: the same', async () => {
    const rid = await ask();
    await owner.agent
      .post(`/api/v1/projects/${id}/archive`)
      .set('X-CSRF-Token', owner.csrf)
      .send({})
      .expect(200);
    await deliver();
    expect((await row(rid))?.status).toBe('closed');
    expect(await types(asker)).toEqual(['project.join_request_closed']);

    await owner.agent
      .post(`/api/v1/projects/${id}/unarchive`)
      .set('X-CSRF-Token', owner.csrf)
      .send({})
      .expect(200);
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const second = await ask(other);
    await owner.agent
      .delete(`/api/v1/projects/${id}`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ confirmTitle: 'Soil sensors' })
      .expect(204);
    await deliver();
    expect((await row(second))?.status).toBe('closed');
  });
});

describe('[D-e] the daily job', () => {
  it('reminds the owner and admins once, 3 days before; tells the requester on expiry', async () => {
    const rid = await ask();
    await later(26);
    expect(await job()).toMatchObject({ reminded: 0, expired: 0 });
    await later(1);
    expect(await job()).toMatchObject({ reminded: 1 });
    expect(await job()).toMatchObject({ reminded: 0 }); // once
    expect(await types(owner)).toEqual(['project.join_requested', 'project.join_request_expiring']);
    expect(await types(admin)).toEqual(['project.join_requested', 'project.join_request_expiring']);
    expect(await types(editor)).toEqual([]);

    await later(3);
    expect(await job()).toMatchObject({ expired: 1 });
    expect(await job()).toMatchObject({ expired: 0 });
    expect(await row(rid)).toMatchObject({ status: 'pending', activeKey: null });
    expect(await types(asker)).toEqual(['project.join_request_expired']);
    await ask(); // A-2: nothing blocks a new request
  });

  it('removes answered requests after 90 days and expired ones 90 days after they expired', async () => {
    const declined = await ask();
    await owner.agent
      .post(`/api/v1/projects/${id}/join-requests/${declined}/decline`)
      .set('X-CSRF-Token', owner.csrf)
      .send({})
      .expect(204);
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const expires = await ask(other);
    await later(90);
    expect((await job()).deleted).toBe(0);
    await later(1);
    await job();
    expect(await row(declined)).toBeNull();
    expect(await row(expires)).not.toBeNull();
    await later(30);
    await job();
    expect(await row(expires)).toBeNull();
  });
});
