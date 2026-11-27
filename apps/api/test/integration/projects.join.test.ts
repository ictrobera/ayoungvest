import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S02, S03 (PRJ-10, PRJ-11, D-b, D-h, A-1, A-3, A-9, D-324): asking to join, accepting within the
// cap, the neutral decline with its optional note and 30-day wait, withdrawing.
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
const answer = (rid: string, action: 'accept' | 'decline', client = owner, body: object = {}) =>
  client.agent.post(`${base()}/${rid}/${action}`).set('X-CSRF-Token', client.csrf).send(body);
const list = (client = owner, status = 'pending') => client.agent.get(`${base()}?status=${status}`);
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
  it('the owner and admins are notified; the request is listed for them', async () => {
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

    const rows = (await list().expect(200)).body.data;
    expect(rows).toEqual([
      expect.objectContaining({
        id: rid,
        member: expect.objectContaining({ id: asker.user.id, displayName: 'Hana' }),
        roleTitle: 'Engineer',
        message: 'I build sensors.',
        status: 'pending',
      }),
    ]);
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

describe('[PRJ-11] accepting', () => {
  it("the requester joins as a member with their role and is told; the deciders' notices are read", async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await deliver();
    await answer(rid, 'accept', admin).expect(204);
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: id, userId: asker.user.id } },
      }),
    ).toMatchObject({ permission: 'member', roleTitle: 'Engineer' });
    expect((await notes(asker)).map((n) => [n.type, n.actorId, n.targetId])).toEqual([
      ['project.join_accepted', null, id],
    ]);
    expect((await notes(owner)).every((n) => n.readAt !== null)).toBe(true);
    expect((await joinStatus()).body.data.state).toBe('member');
    await answer(rid, 'accept').expect(404); // answered already
  });

  it('[SEC-01] editors cannot accept or list (403); outsiders get 404', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await answer(rid, 'accept', editor).expect(403);
    await answer(rid, 'decline', editor).expect(403);
    await list(editor).expect(403);
    const outsider = await signInAs(app, container, await createVerifiedUser(container));
    await answer(rid, 'accept', outsider).expect(404);
    await list(outsider).expect(404);
  });

  it('[D-h] the cap counts members and pending invitations', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await prisma.project.update({ where: { id }, data: { teamCapOverride: 4 } });
    const invitee = await createVerifiedUser(container);
    await prisma.projectInvitation.create({
      data: {
        id: randomUUID(),
        projectId: id,
        inviteeId: invitee.id,
        invitedBy: owner.user.id,
        permission: 'member',
        activeKey: `${id}:${invitee.id}`,
        createdAt: clock.now(),
      },
    });
    const full = await answer(rid, 'accept').expect(409);
    expect(full.body.error).toMatchObject({ code: 'TEAM_FULL', details: { cap: 4 } });
    await prisma.project.update({ where: { id }, data: { teamCapOverride: 5 } });
    await answer(rid, 'accept').expect(204);
  });
});

describe('[D-b, A-1] declining', () => {
  it('neutral notice, the optional note for the requester, then a 30-day wait', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await answer(rid, 'decline', admin, { note: 'We need a hardware lead first.' }).expect(204);
    const [notice] = await notes(asker);
    expect(notice).toMatchObject({ type: 'project.join_declined', actorId: null, targetId: id });
    const status = (await joinStatus()).body.data;
    expect(status).toMatchObject({
      state: 'cooldown',
      declineNote: 'We need a hardware lead first.',
      requestId: rid, // the note can be reported (PP1.11-S07b)
    });
    expect(JSON.stringify(status)).not.toContain(admin.user.id);

    const again = await ask().expect(409);
    expect(again.body.error.code).toBe('JOIN_COOLDOWN');
    expect(new Date(again.body.error.details.retryAt).getTime()).toBe(
      status.until && new Date(status.until).getTime(),
    );
    await later(30);
    expect((await joinStatus()).body.data).toMatchObject({
      state: 'can_request',
      declineNote: null,
    });
    await ask().expect(201);
  });

  it('the note is limited to 200 characters', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await answer(rid, 'decline', owner, { note: 'x'.repeat(201) }).expect(422);
  });

  it('the history lists answered requests for 90 days', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await answer(rid, 'decline').expect(204);
    expect(
      (await list(owner, 'history')).body.data.map((r: { status: string }) => r.status),
    ).toEqual(['declined']);
    expect((await list(owner)).body.data).toEqual([]);
    await later(91);
    expect((await list(owner, 'history')).body.data).toEqual([]);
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

  it('[D-e, A-2] an expired request is shown as expired and never blocks a new one', async () => {
    const rid = (await ask().expect(201)).body.data.id;
    await later(30);
    expect((await joinStatus()).body.data.state).toBe('can_request');
    await answer(rid, 'accept').expect(404);
    expect((await list(owner, 'history')).body.data).toEqual([
      expect.objectContaining({ id: rid, status: 'expired' }),
    ]);
    await ask().expect(201);
  });
});

describe('[A-3] blocks between an admin and the requester', () => {
  it('that admin neither sees nor hears of the request; the owner decides', async () => {
    await admin.agent
      .put(`/api/v1/blocks/${asker.user.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .expect(204);
    const rid = (await ask().expect(201)).body.data.id;
    expect(await notes(admin)).toEqual([]);
    expect((await list(admin)).body.data).toEqual([]);
    await answer(rid, 'accept', admin).expect(404);
    expect((await notes(owner)).map((n) => n.type)).toEqual(['project.join_requested']);
    await answer(rid, 'accept').expect(204);
  });
});
