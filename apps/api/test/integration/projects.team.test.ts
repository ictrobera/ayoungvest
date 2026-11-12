import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { joinMaintenanceService } from '../../src/modules/projects/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S05 (PRJ-06, PRJ-11, PRJ-12, D-d, D-f, D-h, A-4, A-5, A-6, D-321): invitations, the
// members list, permission changes, removal and leaving.
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let admin: Client;
let guest: Client;
let other: Client;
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
const notes = async (client: Client) => {
  while ((await dispatcher.pollOnce()) > 0);
  return prisma.notification.findMany({
    where: { userId: client.user.id },
    orderBy: { createdAt: 'asc' },
  });
};
const send = (
  client: Client,
  method: 'post' | 'patch' | 'delete' | 'put',
  path: string,
  body: object = {},
) => client.agent[method](`/api/v1${path}`).set('X-CSRF-Token', client.csrf).send(body);
const invite = (to: Client | string, permission = 'editor', by = owner) =>
  send(by, 'post', `/projects/${id}/invitations`, {
    inviteeId: typeof to === 'string' ? to : to.user.id,
    permission,
    roleTitle: 'Engineer',
  });
const accept = async (client: Client, permission = 'editor', by = owner) => {
  const iid = (await invite(client, permission, by).expect(201)).body.data.id;
  await send(client, 'post', `/invitations/${iid}/accept`).expect(200);
  return iid;
};
const patch = (client: Client, userId: string, body: object) =>
  send(client, 'patch', `/projects/${id}/members/${userId}`, body);
const remove = (client: Client, userId: string) =>
  send(client, 'delete', `/projects/${id}/members/${userId}`);
const permissionOf = async (userId: string) =>
  (
    await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: id, userId } },
    })
  )?.permission ?? null;

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  for (const key of await container.redis.keys('rl:*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Abebe' }),
  );
  admin = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Sara' }),
  );
  guest = await signInAs(
    app,
    container,
    await createVerifiedUser(container, {
      displayName: 'Hana',
      email: `hana${Date.now()}@example.com`,
    }),
  );
  other = await signInAs(
    app,
    container,
    await createVerifiedUser(container, { displayName: 'Dawit' }),
  );
  id = (
    await send(owner, 'post', '/projects', {
      title: 'Soil sensors',
      summary: 'Sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
    }).expect(201)
  ).body.data.id;
  await prisma.project.update({
    where: { id },
    data: { status: 'published', visibility: 'invited', publishedAt: clock.now() },
  });
  await prisma.projectMember.create({
    data: { projectId: id, userId: admin.user.id, permission: 'admin', joinedAt: clock.now() },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRJ-12] invitations', () => {
  it('invite as editor → notified → accept → can edit content, not visibility; audited', async () => {
    await guest.agent.get(`/api/v1/projects/${id}`).expect(403);
    const iid = (await invite(guest).expect(201)).body.data.id;
    const [n] = await notes(guest);
    expect(n).toMatchObject({
      type: 'project.invited',
      actorId: owner.user.id,
      data: { role: 'editor' },
    });
    // PRJ-06: the invitee sees the "Invited people" project while the invitation is open.
    await guest.agent.get(`/api/v1/projects/${id}`).expect(200);
    const mine = (await guest.agent.get('/api/v1/me/invitations').expect(200)).body.data;
    expect(mine).toEqual([
      expect.objectContaining({
        id: iid,
        project: { id, title: 'Soil sensors' },
        permission: 'editor',
        status: 'pending',
      }),
    ]);

    expect((await send(guest, 'post', `/invitations/${iid}/accept`).expect(200)).body.data).toEqual(
      { projectId: id },
    );
    expect(await permissionOf(guest.user.id)).toBe('editor');
    await expectAudited(container, 'project.member.joined', `${id}:${guest.user.id}`, {
      actorId: guest.user.id,
      metadata: { after: 'editor' },
    });
    const row = await prisma.auditEvent.findFirst({ where: { action: 'project.member.joined' } });
    expect(row?.actorRole).toBe('member'); // A-5
    await send(guest, 'patch', `/projects/${id}/sections/basics`, {
      expectedVersion: 0,
      fields: {
        title: 'Soil sensors 2',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      },
    }).expect(200);
    await send(guest, 'put', `/projects/${id}/visibility`, { visibility: 'members' }).expect(403);
    await send(guest, 'post', `/invitations/${iid}/accept`).expect(404); // answered
  });

  it('[D-f] only the owner invites admins; admins invite editors and members', async () => {
    await invite(guest, 'admin', admin).expect(403);
    await invite(guest, 'member', admin).expect(201);
    await invite(other, 'admin').expect(201);
    const editor = await signInAs(app, container, await createVerifiedUser(container));
    await accept(editor);
    await invite(await createVerifiedUser(container).then((u) => u.id), 'member', editor).expect(
      403,
    );
  });

  it('refusals: unknown, unverified, blocked, on the team, pending, has a join request, team full', async () => {
    await invite(randomUUID()).expect(404);
    await invite(owner.user.id).expect(404);
    const unverified = await createVerifiedUser(container, { verified: false });
    await invite(unverified.id).expect(404);
    await send(other, 'put', `/blocks/${owner.user.id}`).expect(204);
    await invite(other).expect(404);
    expect((await invite(admin).expect(409)).body.error.code).toBe('ALREADY_ON_TEAM');
    await invite(guest).expect(201);
    expect((await invite(guest).expect(409)).body.error.code).toBe('INVITATION_PENDING');

    const asker = await signInAs(app, container, await createVerifiedUser(container));
    await prisma.project.update({ where: { id }, data: { visibility: 'members' } });
    await send(asker, 'post', `/projects/${id}/join-requests`, { roleTitle: 'Designer' }).expect(
      201,
    );
    expect((await invite(asker).expect(409)).body.error.code).toBe('HAS_JOIN_REQUEST'); // A-6

    await prisma.project.update({ where: { id }, data: { teamCapOverride: 3 } }); // owner, admin, guest's invitation
    const full = await invite(await createVerifiedUser(container).then((u) => u.id)).expect(409);
    expect(full.body.error).toMatchObject({ code: 'TEAM_FULL', details: { cap: 3 } });
  });

  it('[A-4] decline tells nobody and closes access; revoke retracts the notice', async () => {
    const iid = (await invite(guest).expect(201)).body.data.id;
    await send(guest, 'post', `/invitations/${iid}/decline`).expect(204);
    await guest.agent.get(`/api/v1/projects/${id}`).expect(403);
    expect(await notes(owner)).toEqual([]);
    const team = (
      await owner.agent.get(`/api/v1/projects/${id}/invitations?status=history`).expect(200)
    ).body.data;
    expect(team).toEqual([expect.objectContaining({ id: iid, status: 'declined' })]);

    const second = (await invite(other, 'admin').expect(201)).body.data.id;
    await send(admin, 'delete', `/projects/${id}/invitations/${second}`).expect(403); // the owner's admin invitation
    await send(owner, 'delete', `/projects/${id}/invitations/${second}`).expect(204);
    expect(await notes(other)).toEqual([]);
    await other.agent.get(`/api/v1/projects/${id}`).expect(403);
  });

  it('[D-e] invitations expire after 30 days; the invitee is told once', async () => {
    const iid = (await invite(guest).expect(201)).body.data.id;
    clock.advance(30 * DAY);
    guest = await signInAs(app, container, guest.user);
    await guest.agent.get(`/api/v1/projects/${id}`).expect(403);
    await send(guest, 'post', `/invitations/${iid}/accept`).expect(404);
    expect((await joinMaintenanceService(container).run()).invitations.expired).toBe(1);
    expect((await joinMaintenanceService(container).run()).invitations.expired).toBe(0);
    expect((await notes(guest)).map((n) => n.type).sort()).toEqual([
      'project.invitation_expired',
      'project.invited',
    ]);
    owner = await signInAs(app, container, owner.user);
    await invite(guest).expect(201); // A-2
    clock.advance(121 * DAY);
    await joinMaintenanceService(container).run();
    expect(await prisma.projectInvitation.findUnique({ where: { id: iid } })).toBeNull();
  });
});

describe('[PP1.7-S08] the project answer for teammates', () => {
  it('an editor gets the section versions and their permission; outsiders get neither', async () => {
    await accept(guest);
    const mine = (await guest.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data;
    expect(mine).toMatchObject({ myPermission: 'editor', acceptingJoinRequests: true });
    expect(mine.sectionVersions).toBeDefined();
    await prisma.project.update({ where: { id }, data: { visibility: 'members' } });
    const theirs = (await other.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data;
    expect(theirs.myPermission).toBeUndefined();
    expect(theirs.sectionVersions).toBeUndefined();
  });
});

describe('[PRJ-11, D-d] the members list', () => {
  it('owner first, with roles; a blocked teammate is anonymous with no ID', async () => {
    await accept(guest);
    const list = (await guest.agent.get(`/api/v1/projects/${id}/members`).expect(200)).body.data;
    expect(list.map((m: { permission: string }) => m.permission)).toEqual([
      'owner',
      'admin',
      'editor',
    ]);
    expect(list[0]).toMatchObject({
      shownAs: 'person',
      person: { id: owner.user.id, displayName: 'Abebe' },
    });

    await send(guest, 'put', `/blocks/${owner.user.id}`).expect(204);
    const blocked = (await guest.agent.get(`/api/v1/projects/${id}/members`).expect(200)).body.data;
    expect(blocked[0]).toMatchObject({
      shownAs: 'the_project_owner',
      person: null,
      permission: 'owner',
    });
    expect(JSON.stringify(blocked[0])).not.toContain(owner.user.id);
  });

  it('[SEC-01] outsiders get what the project gives them (403 here); visitors 404', async () => {
    await other.agent.get(`/api/v1/projects/${id}/members`).expect(403);
    await asVisitor(app).get(`/api/v1/projects/${id}/members`).expect(404);
  });
});

describe('[D-f, A-5] permissions, contributions, removal', () => {
  it('the owner grants admin: audited, recorded, the person told', async () => {
    await accept(guest);
    await patch(owner, guest.user.id, { permission: 'admin' }).expect(204);
    expect(await permissionOf(guest.user.id)).toBe('admin');
    await expectAudited(container, 'project.member.permission_changed', `${id}:${guest.user.id}`, {
      actorId: owner.user.id,
      metadata: { before: 'editor', after: 'admin' },
    });
    const revision = await prisma.projectRevision.findFirst({
      where: {
        projectId: id,
        section: 'team',
        editorId: owner.user.id,
        changedFields: { path: [`member:${guest.user.id}`, 'after'], equals: 'admin' },
      },
    });
    expect(revision).not.toBeNull();
    expect((await notes(guest)).map((n) => [n.type, n.data])).toContainEqual([
      'project.role_changed',
      { role: 'admin' },
    ]);
  });

  it('admins cannot touch admins or the owner; an admin may step down', async () => {
    await accept(guest, 'admin');
    await patch(admin, guest.user.id, { permission: 'editor' }).expect(403);
    await patch(admin, owner.user.id, { permission: 'editor' }).expect(403);
    await remove(admin, owner.user.id).expect(403);
    await remove(admin, guest.user.id).expect(403);
    await patch(admin, admin.user.id, { permission: 'editor' }).expect(204); // step down
    await expectAudited(container, 'project.member.permission_changed', `${id}:${admin.user.id}`, {
      metadata: { before: 'admin', after: 'editor' },
    });
    await patch(admin, admin.user.id, { permission: 'admin' }).expect(403); // no way back up
  });

  it("members write their own contribution and nobody else's", async () => {
    await accept(guest);
    await patch(guest, guest.user.id, { contribution: 'Firmware and field tests' }).expect(204);
    await patch(owner, guest.user.id, { contribution: 'Something' }).expect(403);
    await patch(guest, admin.user.id, { roleTitle: 'Boss' }).expect(403);
    await patch(owner, guest.user.id, { roleTitle: 'Hardware lead' }).expect(204);
    await patch(guest, guest.user.id, { contribution: 'x'.repeat(301) }).expect(422);
    await patch(guest, guest.user.id, {}).expect(422);
    const me = (await guest.agent.get(`/api/v1/projects/${id}/members`)).body.data[2];
    expect(me).toMatchObject({
      roleTitle: 'Hardware lead',
      contribution: 'Firmware and field tests',
    });
  });

  it('remove: the person is told and loses access; leave: quiet; the owner must transfer', async () => {
    await accept(guest);
    await remove(owner, guest.user.id).expect(204);
    await guest.agent.get(`/api/v1/projects/${id}`).expect(403);
    expect((await notes(guest)).map((n) => n.type)).toContain('project.member_removed');
    await expectAudited(container, 'project.member.removed', `${id}:${guest.user.id}`);

    await remove(admin, admin.user.id).expect(204);
    await expectAudited(container, 'project.member.left', `${id}:${admin.user.id}`);
    expect((await notes(admin)).map((n) => n.type)).not.toContain('project.member_removed');
    expect((await remove(owner, owner.user.id).expect(409)).body.error.code).toBe(
      'OWNER_MUST_TRANSFER',
    );
    await remove(owner, randomUUID()).expect(404);
  });
});

describe('[D-321, A-10] finding someone to invite', () => {
  const lookup = (q: string, client = owner) =>
    client.agent.get(`/api/v1/projects/${id}/invite-lookup?${q}`);

  it('an exact email finds a verified member; part of one finds nobody', async () => {
    const found = (
      await lookup(`email=${encodeURIComponent(guest.user.email.toUpperCase())}`).expect(200)
    ).body.data;
    expect(found).toEqual([
      expect.objectContaining({
        id: guest.user.id,
        displayName: 'Hana',
        onTeam: false,
        invited: false,
      }),
    ]);
    expect((await lookup(`email=${encodeURIComponent(guest.user.email.slice(0, 4))}`)).status).toBe(
      422,
    );
    expect((await lookup('email=nobody@example.com').expect(200)).body.data).toEqual([]);
  });

  it('a name searches only my connections; blocked people never show', async () => {
    expect((await lookup('name=Hana').expect(200)).body.data).toEqual([]);
    await prisma.connection.create({
      data: {
        id: randomUUID(),
        requesterId: owner.user.id,
        addresseeId: guest.user.id,
        pairKey: [owner.user.id, guest.user.id].sort().join(':'),
        status: 'accepted',
        createdAt: clock.now(),
      },
    });
    await invite(guest).expect(201);
    expect((await lookup('name=han').expect(200)).body.data).toEqual([
      expect.objectContaining({ id: guest.user.id, invited: true }),
    ]);
    await send(guest, 'put', `/blocks/${owner.user.id}`).expect(204);
    expect((await lookup('name=han').expect(200)).body.data).toEqual([]);
  });

  it('[SEC-01] owners and admins only', async () => {
    await accept(guest);
    await lookup('name=Ab', guest).expect(403);
    await lookup('name=Ab', other).expect(404);
  });
});
