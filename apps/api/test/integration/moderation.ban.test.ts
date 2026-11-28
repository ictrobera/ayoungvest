import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { moderationAct } from '../../src/scripts/moderation-act.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S05b: what a ban does beyond S05a (D-487): shared projects pass to the longest-serving
// admin (or are archived), pending requests and invitations end silently, the teams are told;
// and the server command against the only admin.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function drained() {
  const start = Date.now();
  while ((await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0) {
    if (Date.now() - start > 8_000) throw new Error('outbox not drained');
    await sleep(25);
  }
  await sleep(300);
}
const member = (roles: ('member' | 'moderator' | 'admin')[] = ['member']) =>
  createVerifiedUser(container, { roles });
async function project(
  ownerId: string,
  team: { userId: string; permission: 'admin' | 'editor' }[],
) {
  const id = newId();
  const at = clock.now();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title: 'Solar Kiosk',
      summary: 'A project.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      publishedAt: at,
      lastActivityAt: at,
      createdAt: at,
      members: {
        create: [
          { userId: ownerId, permission: 'owner', joinedAt: new Date(at.getTime() - 9_000) },
          ...team.map((m, i) => ({ ...m, joinedAt: new Date(at.getTime() - 5_000 + i) })),
        ],
      },
    },
  });
  return id;
}
const ban = (c: Client, userId: string) =>
  c.agent
    .post(`/api/v1/moderation/users/${userId}/actions`)
    .set('X-CSRF-Token', c.csrf)
    .send({ action: 'ban_user', reason: 'Fraud ring', reasonCode: 'scam_fraud' })
    .expect(201);
const noticesOf = async (userId: string) =>
  (await prisma.notification.findMany({ where: { userId } })).map((n) => n.type);

beforeAll(() => startJobWorkers(container));
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('a ban (D-487)', () => {
  it('passes shared projects to the longest-serving admin, or archives them; the teams are told', async () => {
    const banned = await member();
    const [heir, laterAdmin, editor] = [await member(), await member(), await member()];
    const shared = await project(banned.id, [
      { userId: heir.id, permission: 'admin' },
      { userId: laterAdmin.id, permission: 'admin' },
    ]);
    const noAdmin = await project(banned.id, [{ userId: editor.id, permission: 'editor' }]);
    const elsewhere = await project(heir.id, [{ userId: banned.id, permission: 'editor' }]);

    await ban(await signInAs(app, container, await member(['member', 'moderator'])), banned.id);
    await drained();
    expect((await prisma.project.findUniqueOrThrow({ where: { id: shared } })).ownerId).toBe(
      heir.id,
    );
    expect((await prisma.project.findUniqueOrThrow({ where: { id: noAdmin } })).status).toBe(
      'archived',
    );
    expect(await noticesOf(heir.id)).toEqual(
      expect.arrayContaining(['project.member_restricted_owner', 'project.member_restricted']),
    );
    expect(await noticesOf(laterAdmin.id)).toContain('project.member_restricted');
    expect(
      await prisma.auditEvent.count({
        where: { action: 'project.ownership.transferred', targetId: shared },
      }),
    ).toBe(1);
    expect(elsewhere).toBeTruthy();
  });

  it('ends pending connection requests, join requests and invitations, silently', async () => {
    const banned = await member();
    const [other, owner] = [await member(), await member()];
    const at = clock.now();
    for (const [requesterId, addresseeId] of [
      [banned.id, other.id],
      [owner.id, banned.id],
    ] as const) {
      await prisma.connection.create({
        data: {
          id: newId(),
          requesterId,
          addresseeId,
          pairKey: [requesterId, addresseeId].sort().join(':'),
          status: 'pending',
          createdAt: at,
        },
      });
    }
    const team = await project(owner.id, []);
    await prisma.projectJoinRequest.create({
      data: {
        id: newId(),
        projectId: team,
        userId: banned.id,
        roleTitle: 'Engineer',
        activeKey: `${team}:${banned.id}`,
        createdAt: at,
      },
    });
    await prisma.projectInvitation.create({
      data: {
        id: newId(),
        projectId: team,
        inviteeId: banned.id,
        invitedBy: owner.id,
        permission: 'editor',
        createdAt: at,
      },
    });
    await ban(await signInAs(app, container, await member(['member', 'moderator'])), banned.id);
    expect((await prisma.connection.findMany()).map((c) => c.status)).toEqual([
      'withdrawn',
      'withdrawn',
    ]);
    expect((await prisma.projectJoinRequest.findFirstOrThrow()).status).toBe('withdrawn');
    expect((await prisma.projectInvitation.findFirstOrThrow()).status).toBe('revoked');
    await drained();
    expect(await noticesOf(other.id)).toEqual([]);
  });
});

describe('the single-admin command (D-487)', () => {
  const args = (target: string, extra: string[] = []) => [
    '--target',
    target,
    '--action',
    'suspend_user',
    '--reason',
    'Abused admin rights',
    '--reason-code',
    'other',
    '--until',
    new Date(clock.now().getTime() + 7 * 86_400_000).toISOString(),
    ...extra,
  ];

  it('acts on the only admin, audited as the system with the operator; refuses anyone else', async () => {
    const admin = await member(['member', 'admin']);
    const someone = await member();
    await expect(moderationAct(container, args(admin.id))).rejects.toThrow('usage');
    await expect(
      moderationAct(container, args(someone.id, ['--operator', 'Founder, server shell'])),
    ).rejects.toThrow();
    await moderationAct(container, args(admin.id, ['--operator', 'Founder, server shell']));
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).status).toBe(
      'suspended',
    );
    const audit = await prisma.auditEvent.findFirstOrThrow({
      where: { action: 'moderation.account.suspend_user' },
    });
    expect(audit).toMatchObject({ actorRole: 'system', reason: 'Abused admin rights' });
    expect(audit.metadata).toMatchObject({ operator: 'Founder, server shell' });
  });
});
