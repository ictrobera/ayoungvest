import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S02 (PRJ-10, D-b, D-h, A-1, A-3, A-9, D-324): asking to join, the Join button state,
// the 30-day wait after a decline, withdrawing; S03 adds the team's answers.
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
const notes = async (client: Client) => {
  await deliver();
  return prisma.notification.findMany({
    where: { userId: client.user.id },
    orderBy: { createdAt: 'asc' },
  });
};

const base = () => `/api/v1/projects/${id}/join-requests`;
const ask = (
  client = asker,
  body: object = { roleTitle: 'Engineer', message: 'I build sensors.' },
) => client.agent.post(base()).set('X-CSRF-Token', client.csrf).send(body);
const joinStatus = (client = asker) => client.agent.get(`/api/v1/projects/${id}/my-join-status`);
const member = (userId: string, permission: 'admin' | 'editor' | 'member', projectId = id) =>
  prisma.projectMember.create({
    data: { projectId, userId, permission, joinedAt: clock.now() },
  });
async function later(days: number) {
  clock.advance(days * DAY);
  asker = await signInAs(app, container, asker.user);
  owner = await signInAs(app, container, owner.user);
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Abebe' }),
  );
  admin = await signInAs(app, container, await createVerifiedUser(container));
  editor = await signInAs(app, container, await createVerifiedUser(container));
  asker = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Hana' }),
  );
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
  await member(admin.user.id, 'admin');
  await member(editor.user.id, 'editor');
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-10] asking to join', () => {
  it('the owner and admins are notified', async () => {
    expect((await joinStatus().expect(200)).body.data).toMatchObject({ state: 'can_request' });
    const rid = (await ask().expect(201)).body.data.id;
    for (const decider of [owner, admin]) {
      expect((await notes(decider)).map((n) => [n.type, n.actorId, n.targetType])).toEqual([
        ['project.join_requested', asker.user.id, 'join_request'],
      ]);
    }
    expect(await notes(editor)).toEqual([]);
    const { body } = await owner.agent.get('/api/v1/notifications').expect(200);
    expect(body.data[0].target).toMatchObject({ href: `/projects/${id}/team?tab=requests` });

    expect((await joinStatus().expect(200)).body.data).toMatchObject({
      state: 'pending',
      requestId: rid,
    });
  });

  it('a second request while one is pending is refused (409); so are team members', async () => {
    await ask().expect(201);
    expect((await ask().expect(409)).body.error.code).toBe('JOIN_REQUEST_PENDING');
    expect((await ask(editor).expect(409)).body.error.code).toBe('ALREADY_MEMBER');
  });

  it('a project the member cannot see, a draft or a block with the owner: not found', async () => {
    await prisma.project.update({ where: { id }, data: { visibility: 'private' } });
    expect((await ask().expect(404)).body.error.code).toBe('PROJECT_NOT_FOUND');
    await joinStatus().expect(404);
    await prisma.project.update({
      where: { id },
      data: { visibility: 'members', status: 'draft' },
    });
    await ask().expect(404);
    await prisma.project.update({ where: { id }, data: { status: 'published' } });
    await owner.agent
      .put(`/api/v1/blocks/${asker.user.id}`)
      .set('X-CSRF-Token', owner.csrf)
      .expect(204);
    await ask().expect(404);
    await joinStatus().expect(404);
  });

  it('not accepting: 409; an invitation-only full team: TEAM_FULL', async () => {
    await prisma.project.update({ where: { id }, data: { acceptingJoinRequests: false } });
    expect((await ask().expect(409)).body.error.code).toBe('NOT_ACCEPTING_REQUESTS');
    expect((await joinStatus()).body.data.state).toBe('not_accepting');
    await prisma.project.update({
      where: { id },
      data: { acceptingJoinRequests: true, teamCapOverride: 3 },
    });
    const full = await ask().expect(409);
    expect(full.body.error).toMatchObject({ code: 'TEAM_FULL', details: { cap: 3 } });
  });

  it('[SEC-01] visitors 401; unverified members 403; a bad id is not found', async () => {
    await asVisitor(app)
      .post(base())
      .send({ roleTitle: 'x' })
      .expect((r) => expect([401, 403]).toContain(r.status));
    const unverified = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { verified: false }),
    );
    await ask(unverified).expect(403);
    await asker.agent
      .post('/api/v1/projects/nope/join-requests')
      .set('X-CSRF-Token', asker.csrf)
      .send({ roleTitle: 'x' })
      .expect(404);
    expect((await ask(asker, { roleTitle: '' }).expect(422)).body.error.code).toBe(
      'VALIDATION_FAILED',
    );
  });
});

describe('withdrawing and expiry', () => {
  it("withdraw retracts the deciders' notices; only the requester may", async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await deliver();
    await owner.agent.delete(`${base()}/${rid}`).set('X-CSRF-Token', owner.csrf).expect(404);
    await asker.agent.delete(`${base()}/${rid}`).set('X-CSRF-Token', asker.csrf).expect(204);
    expect(await notes(owner)).toEqual([]);
    await ask().expect(201); // no wait after a withdrawal
  });

  it('[D-e, A-2] an expired request never blocks a new one', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await later(30);
    expect((await joinStatus()).body.data.state).toBe('can_request');
    expect((await prisma.projectJoinRequest.findUnique({ where: { id: rid } }))?.status).toBe(
      'pending',
    );
    await ask().expect(201);
  });
});

describe('[A-3] blocks between an admin and the requester', () => {
  it('that admin is not told of the request; the owner is', async () => {
    await admin.agent
      .put(`/api/v1/blocks/${asker.user.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .expect(204);
    await ask().expect(201);
    expect(await notes(admin)).toEqual([]);
    expect((await notes(owner)).map((n) => n.type)).toEqual(['project.join_requested']);
  });
});

describe('[D-b] the 30-day wait after a decline', () => {
  it('asking again is refused until it ends; the note shows on the Join button', async () => {
    const respondedAt = clock.now();
    await prisma.projectJoinRequest.create({
      data: {
        id: randomUUID(),
        projectId: id,
        userId: asker.user.id,
        roleTitle: 'Engineer',
        status: 'declined',
        declineNote: 'We need a hardware lead first.',
        respondedBy: admin.user.id,
        createdAt: respondedAt,
        respondedAt,
      },
    });
    const status = (await joinStatus()).body.data;
    expect(status).toMatchObject({
      state: 'cooldown',
      declineNote: 'We need a hardware lead first.',
      until: new Date(respondedAt.getTime() + 30 * DAY).toISOString(),
    });
    expect(JSON.stringify(status)).not.toContain(admin.user.id);
    const again = await ask().expect(409);
    expect(again.body.error).toMatchObject({
      code: 'JOIN_COOLDOWN',
      details: { retryAt: status.until },
    });
    await later(30);
    expect((await joinStatus()).body.data).toMatchObject({
      state: 'can_request',
      declineNote: null,
    });
    await ask().expect(201);
  });
});
