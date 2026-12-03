import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { expectAudited } from '../helpers/audit.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// PP1.7-S07 (TRS-02, PRF-03, PRJ-11, D-d, D-h, D-i, A-8): blocks inside teams, the admin team cap,
// profile projects and the hide switch.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let mate: Client;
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
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};
const notes = async (client: Client) => {
  await deliver();
  return prisma.notification.findMany({ where: { userId: client.user.id } });
};
const send = (client: Client, method: 'post' | 'put' | 'delete', path: string, body: object = {}) =>
  client.agent[method](`/api/v1${path}`).set('X-CSRF-Token', client.csrf).send(body);
const block = (by: Client, who: Client) => send(by, 'put', `/blocks/${who.user.id}`).expect(204);
async function project(title: string, visibility = 'members') {
  const pid = (
    await send(owner, 'post', '/projects', {
      title,
      summary: `${title} summary.`,
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
    }).expect(201)
  ).body.data.id as string;
  await prisma.project.update({
    where: { id: pid },
    data: { status: 'published', visibility: visibility as 'members', publishedAt: clock.now() },
  });
  return pid;
}
const join = (projectId: string, client: Client, data: object = {}) =>
  prisma.projectMember.create({
    data: {
      projectId,
      userId: client.user.id,
      permission: 'member',
      joinedAt: clock.now(),
      ...data,
    },
  });

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('cache:blocks:*')) await container.redis.del(key);
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  mate = await signInAs(app, container, await createVerifiedUser(container));
  other = await signInAs(app, container, await createVerifiedUser(container));
  id = await project('Soil sensors');
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-02, D-d] blocks inside teams', () => {
  it("the owner blocks a requester: the request closes silently and the owner's notice is read", async () => {
    const rid = (
      await send(other, 'post', `/projects/${id}/join-requests`, { roleTitle: 'Engineer' }).expect(
        201,
      )
    ).body.data.id;
    await deliver();
    await block(owner, other);
    await deliver();
    expect(await prisma.projectJoinRequest.findUnique({ where: { id: rid } })).toMatchObject({
      status: 'closed',
      closeReason: 'blocked',
      activeKey: null,
    });
    expect(await notes(other)).toEqual([]);
    expect((await notes(owner)).every((n) => n.readAt !== null)).toBe(true);
  });

  it('invitations and ownership offers between the two end silently; membership stays', async () => {
    await join(id, mate);
    const iid = (
      await send(owner, 'post', `/projects/${id}/invitations`, {
        inviteeId: other.user.id,
        permission: 'member',
      }).expect(201)
    ).body.data.id;
    await prisma.session.update({
      where: { id: owner.sessionId },
      data: { reauthAt: clock.now() },
    });
    const oid = (
      await send(owner, 'post', `/projects/${id}/ownership-offers`, {
        toUserId: mate.user.id,
      }).expect(201)
    ).body.data.id;
    await deliver();
    await block(other, owner);
    await block(mate, owner);
    await deliver();
    expect((await prisma.projectInvitation.findUnique({ where: { id: iid } }))?.status).toBe(
      'revoked',
    );
    expect((await prisma.projectOwnershipOffer.findUnique({ where: { id: oid } }))?.status).toBe(
      'cancelled',
    );
    expect(await notes(other)).toEqual([]); // the invitation notice is taken back
    expect((await notes(mate)).map((n) => n.type)).toEqual([]);
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: id, userId: mate.user.id } },
      }),
    ).not.toBeNull();
  });
});

describe('[D-h, A-8] the platform admin team cap', () => {
  it('admins set it with a reason (audited); others cannot', async () => {
    const admin = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { roles: ['member', 'admin'] }),
    );
    const path = `/admin/projects/${id}/team-cap`;
    await send(owner, 'put', path, { cap: 80, reason: 'Large cohort' }).expect(403);
    await send(admin, 'put', path, { cap: 80 }).expect(422);
    expect(
      (await send(admin, 'put', path, { cap: 80, reason: 'Large cohort' }).expect(200)).body.data,
    ).toEqual({ cap: 80 });
    expect((await prisma.project.findUnique({ where: { id } }))?.teamCapOverride).toBe(80);
    await expectAudited(container, 'project.team_cap.set', id, {
      reason: 'Large cohort',
      metadata: { before: null, after: 80 },
    });
    await send(admin, 'put', path, { cap: null, reason: 'Back to default' }).expect(200);
    await send(admin, 'put', `/admin/projects/${randomUUID()}/team-cap`, {
      cap: 5,
      reason: 'Missing',
    }).expect(404);
  });
});

describe('[ADM-01, D-582] the current team cap for admins (PP1.13-S05b)', () => {
  const DAY = 86_400_000;
  const admin = () =>
    createVerifiedUser(container, { roles: ['member', 'admin'] }).then((u) =>
      signInAs(app, container, u),
    );
  const read = (client: Client, projectId = id) =>
    client.agent.get(`/api/v1/admin/projects/${projectId}/team-cap`);
  const invite = (invitee: Client, daysAgo: number) =>
    prisma.projectInvitation.create({
      data: {
        id: randomUUID(),
        projectId: id,
        inviteeId: invitee.user.id,
        invitedBy: owner.user.id,
        permission: 'member',
        createdAt: new Date(clock.now().getTime() - daysAgo * DAY),
      },
    });

  it('shows the default, then the override, with members and open invitations', async () => {
    const staff = await admin();
    await join(id, mate);
    await invite(other, 1);
    // An invitation older than INVITATION_EXPIRY_DAYS has expired and doesn't count (D-h).
    const stale = await signInAs(app, container, await createVerifiedUser(container));
    await invite(stale, container.config.INVITATION_EXPIRY_DAYS + 1);
    const defaultCap = container.config.TEAM_CAP;

    expect((await read(staff).expect(200)).body.data).toEqual({
      projectId: id,
      title: 'Soil sensors',
      status: 'published',
      override: null,
      defaultCap,
      cap: defaultCap,
      members: 2,
      pendingInvitations: 1,
    });
    const path = `/admin/projects/${id}/team-cap`;
    await send(staff, 'put', path, { cap: 80, reason: 'Large cohort' }).expect(200);
    expect((await read(staff).expect(200)).body.data).toMatchObject({ override: 80, cap: 80 });
    await send(staff, 'put', path, { cap: null, reason: 'Back to default' }).expect(200);
    expect((await read(staff).expect(200)).body.data).toMatchObject({
      override: null,
      cap: defaultCap,
    });
  });

  it('a missing, deleted or malformed project is not found', async () => {
    const staff = await admin();
    await read(staff, randomUUID()).expect(404);
    await read(staff, 'not-an-id').expect(404);
    await prisma.project.update({ where: { id }, data: { deletedAt: clock.now() } });
    const body = (await read(staff).expect(404)).body;
    expect(body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(JSON.stringify(body)).not.toContain('Soil sensors');
  });

  describe('[SEC-01] authorization', () => {
    it('visitors get 401', async () => {
      await asVisitor(app).get(`/api/v1/admin/projects/${id}/team-cap`).expect(401);
    });

    it("members, the project's owner, curators and moderators get 403 with no data", async () => {
      const staff = async (role: string) =>
        signInAs(app, container, await createVerifiedUser(container, { roles: ['member', role] }));
      for (const client of [other, owner, await staff('curator'), await staff('moderator')]) {
        const body = (await read(client).expect(403)).body;
        expect(body.data).toBeUndefined();
        expect(JSON.stringify(body)).not.toContain('Soil sensors');
      }
    });
  });
});

describe('[PRF-03, PRJ-11, D-i] profile projects', () => {
  const list = (viewer: Client | null, of = mate) =>
    (viewer ? viewer.agent : asVisitor(app)).get(`/api/v1/profiles/${of.user.id}/projects`);

  it("a private project is listed for the member, not for others; hidden ones only on the member's view", async () => {
    const closed = await project('Closed', 'private');
    const hidden = await project('Hidden');
    await join(id, mate, { roleTitle: 'Engineer', contribution: 'Firmware' });
    await join(closed, mate);
    await join(hidden, mate, { hiddenOnProfile: true });
    const titles = (body: { data: { project: { title: string } }[] }) =>
      body.data.map((p) => p.project.title).sort();

    const theirs = (await list(other).expect(200)).body;
    expect(titles(theirs)).toEqual(['Soil sensors']);
    expect(theirs.data[0]).toEqual({
      project: { id, title: 'Soil sensors', summary: 'Soil sensors summary.' },
      permission: 'member',
      roleTitle: 'Engineer',
      contribution: 'Firmware',
      archived: false,
    });
    const own = (await list(mate).expect(200)).body;
    expect(titles(own)).toEqual(['Closed', 'Hidden', 'Soil sensors']);
    expect(
      own.data.find((p: { project: { id: string } }) => p.project.id === hidden),
    ).toMatchObject({ hiddenOnProfile: true });
  });

  it('the hide switch is the member\'s own; others are told "not found"', async () => {
    await join(id, mate);
    await send(mate, 'put', `/me/projects/${id}/profile-visibility`, {
      hiddenOnProfile: true,
    }).expect(204);
    expect((await list(other)).body.data).toEqual([]);
    await send(owner, 'put', `/me/projects/${id}/profile-visibility`, {
      hiddenOnProfile: true,
    }).expect(204); // the owner's own row
    await send(other, 'put', `/me/projects/${id}/profile-visibility`, {
      hiddenOnProfile: true,
    }).expect(404);
    await send(mate, 'put', `/me/projects/${id}/profile-visibility`, {
      hiddenOnProfile: false,
    }).expect(204);
    expect((await list(other)).body.data).toHaveLength(1);
  });

  it('a blocked viewer gets "not found", like the profile itself', async () => {
    await join(id, mate);
    await block(mate, other);
    await list(other).expect(404);
    await other.agent.get(`/api/v1/profiles/${mate.user.id}`).expect(404);
  });
});
