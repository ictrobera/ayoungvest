import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { projectMembershipQuery } from '../../src/modules/projects/index.js';
import { anonymousActor, type Actor } from '../../src/shared/domain/actor.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.7-S01 (PRJ-06, PRJ-10–12, PRF-03, D-i, A-2): the team tables, invitee access and the
// membership query.
const DAY = 86_400_000;
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let invitee: Client;
let other: Client;

const actor = (client: Client): Actor => ({
  userId: client.user.id,
  roles: [],
  emailVerified: true,
  status: 'active',
});
async function project(
  title: string,
  data: { status?: 'draft' | 'published' | 'archived'; visibility?: string } = {},
) {
  const id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title,
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id as string;
  await prisma.project.update({
    where: { id },
    data: { status: 'published', visibility: 'members', publishedAt: new Date(), ...data } as never,
  });
  return id;
}
const invite = (projectId: string, inviteeId: string, createdAt = clock.now()) =>
  prisma.projectInvitation.create({
    data: {
      id: newId(),
      projectId,
      inviteeId,
      invitedBy: owner.user.id,
      permission: 'member',
      activeKey: `${projectId}:${inviteeId}`,
      createdAt,
    },
  });
const join = (projectId: string, userId: string, data: object = {}) =>
  prisma.projectMember.create({
    data: { projectId, userId, permission: 'member', joinedAt: clock.now(), ...data },
  });

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(container.prisma, 'blocks:');
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  invitee = await signInAs(app, container, await createVerifiedUser(container));
  other = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[A-2] one pending item per key', () => {
  it('a second pending request, invitation or offer with the same key is refused', async () => {
    const id = await project('Soil sensors');
    const request = (activeKey: string | null) =>
      prisma.projectJoinRequest.create({
        data: {
          id: newId(),
          projectId: id,
          userId: other.user.id,
          roleTitle: 'Engineer',
          activeKey,
          createdAt: clock.now(),
        },
      });
    await request(`${id}:${other.user.id}`);
    await expect(request(`${id}:${other.user.id}`)).rejects.toMatchObject({ code: 'P2002' });
    // Answered rows give their key up, so any number of them may exist.
    await request(null);
    await request(null);

    await invite(id, invitee.user.id);
    await expect(invite(id, invitee.user.id)).rejects.toMatchObject({ code: 'P2002' });

    const offer = () =>
      prisma.projectOwnershipOffer.create({
        data: {
          id: newId(),
          projectId: id,
          fromUserId: owner.user.id,
          toUserId: invitee.user.id,
          activeKey: id,
          createdAt: clock.now(),
        },
      });
    await offer();
    await expect(offer()).rejects.toMatchObject({ code: 'P2002' });
  });

  it('new columns have their defaults: accepting on, no cap override, shown on profile', async () => {
    const id = await project('Soil sensors');
    expect(await prisma.project.findUnique({ where: { id } })).toMatchObject({
      acceptingJoinRequests: true,
      teamCapOverride: null,
    });
    expect(
      await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: id, userId: owner.user.id } },
      }),
    ).toMatchObject({ permission: 'owner', hiddenOnProfile: false });
  });
});

describe('[PRJ-06] an invitation opens an "Invited people" project', () => {
  const read = (client: Client, id: string) => client.agent.get(`/api/v1/projects/${id}`);

  it('while pending and not expired; never a private project', async () => {
    const id = await project('Soil sensors', { visibility: 'invited' });
    const hidden = await project('Water pumps', { visibility: 'private' });
    await read(invitee, id).expect(403);
    await invite(id, invitee.user.id);
    await invite(hidden, invitee.user.id);
    expect((await read(invitee, id).expect(200)).body.data).toMatchObject({ id, access: 'full' });
    await read(invitee, hidden).expect(403);
    await read(other, id).expect(403);

    clock.advance(31 * DAY);
    invitee = await signInAs(app, container, invitee.user);
    await read(invitee, id).expect(403); // expired (D-e)
  });

  it('a declined or revoked invitation gives nothing', async () => {
    const id = await project('Soil sensors', { visibility: 'invited' });
    const row = await invite(id, invitee.user.id);
    await prisma.projectInvitation.update({
      where: { id: row.id },
      data: { status: 'revoked', activeKey: null },
    });
    await read(invitee, id).expect(403);
  });
});

describe('[PRF-03, D-i] ProjectMembershipQuery', () => {
  const query = () => projectMembershipQuery(container);

  it('membership and member IDs, owner first', async () => {
    const id = await project('Soil sensors');
    await join(id, invitee.user.id, { permission: 'editor' });
    expect(await query().membership(invitee.user.id, id)).toBe('editor');
    expect(await query().membership(other.user.id, id)).toBeNull();
    expect(await query().memberIds(id)).toEqual([owner.user.id, invitee.user.id]);
  });

  it("a profile lists what the viewer may see; hidden ones only on the member's own view", async () => {
    const shown = await project('Shown', { visibility: 'members' });
    const archived = await project('Old', { visibility: 'members', status: 'archived' });
    const hidden = await project('Hidden', { visibility: 'members' });
    const closed = await project('Closed', { visibility: 'private' });
    const draft = await project('Draft', { status: 'draft' });
    for (const id of [shown, archived, closed, draft]) await join(id, invitee.user.id);
    await join(hidden, invitee.user.id, { hiddenOnProfile: true, contribution: 'Firmware' });

    const titles = async (viewer: Actor) =>
      (await query().projectsOf(invitee.user.id, viewer)).map((p) => p.title).sort();
    expect(await titles(actor(other))).toEqual(['Old', 'Shown']);
    expect(await titles(anonymousActor)).toEqual([]);
    expect(await titles(actor(invitee))).toEqual(['Closed', 'Hidden', 'Old', 'Shown']);
    const mine = await query().projectsOf(invitee.user.id, actor(invitee));
    expect(mine.find((p) => p.title === 'Hidden')).toMatchObject({
      hiddenOnProfile: true,
      contribution: 'Firmware',
      permission: 'member',
    });
    expect(mine.find((p) => p.title === 'Old')).toMatchObject({ archived: true });

    await prisma.project.update({ where: { id: shown }, data: { deletedAt: clock.now() } });
    expect(await titles(actor(other))).toEqual(['Old']);
  });
});
