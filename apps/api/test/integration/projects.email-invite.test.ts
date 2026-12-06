import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { emailInviteLog } from '../../src/modules/projects/index.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.9-S05 (your decision D-d, A-4): invite by exact email. The answer never shows whether the
// address belongs to anyone; only an eligible member gets an invitation; every attempt is logged
// with a hashed email; 20 a day per inviter.
const clock = new FakeClock(new Date());
const { app, container } = buildTestApp({ clock, jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let projectId: string;

const invite = (client: Client, email: string, permission = 'editor') =>
  client.agent
    .post(`/api/v1/projects/${projectId}/invitations/by-email`)
    .set('X-CSRF-Token', client.csrf)
    .send({ email, permission });
const invitations = () => prisma.projectInvitation.count({ where: { projectId } });

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  owner = await signInAs(app, container, await createVerifiedUser(container));
  projectId = randomUUID();
  await prisma.project.create({
    data: {
      id: projectId,
      ownerId: owner.user.id,
      title: 'Soil sensors',
      summary: 'Sensors.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      visibility: 'members',
      publishedAt: new Date(),
      lastActivityAt: new Date(),
      createdAt: new Date(),
      members: { create: { userId: owner.user.id, permission: 'owner', joinedAt: new Date() } },
    },
  });
});
afterAll(() => container.lifecycle.shutdown());

describe('[D-d] invite by exact email', () => {
  it('an eligible member is invited; the answer and the log never show the address', async () => {
    await createVerifiedUser(container, { email: 'hanna@example.com' });
    const res = await invite(owner, 'Hanna@Example.com').expect(202);
    expect(res.body.data).toEqual({ status: 'sent_if_eligible' });
    expect(await invitations()).toBe(1);
    const [attempt] = await prisma.emailInviteAttempt.findMany();
    expect(attempt).toMatchObject({ inviterId: owner.user.id, projectId, matched: true });
    expect(attempt!.emailHash).toMatch(/^[0-9a-f]{32}$/);
    expect(attempt!.emailHash).not.toContain('hanna');
  });

  it('nobody, unverified, blocked, already on the team or yourself: the same answer, no invitation', async () => {
    await createVerifiedUser(container, { email: 'unverified@example.com', verified: false });
    const blocked = await createVerifiedUser(container, { email: 'blocked@example.com' });
    await prisma.block.create({
      data: { blockerId: blocked.id, blockedId: owner.user.id, createdAt: new Date() },
    });
    await container.cache.del(`blocks:${owner.user.id}`);
    const teammate = await createVerifiedUser(container, { email: 'teammate@example.com' });
    await prisma.projectMember.create({
      data: { projectId, userId: teammate.id, permission: 'member', joinedAt: new Date() },
    });
    for (const email of [
      'nobody@example.com',
      'unverified@example.com',
      'blocked@example.com',
      'teammate@example.com',
      owner.user.email,
    ]) {
      const res = await invite(owner, email).expect(202);
      expect(res.body.data).toEqual({ status: 'sent_if_eligible' });
    }
    expect(await invitations()).toBe(0);
    expect(await prisma.emailInviteAttempt.count({ where: { matched: false } })).toBe(5);
  });

  it('only owners and admins, checked before any lookup; 20 a day per inviter', async () => {
    const editor = await signInAs(app, container, await createVerifiedUser(container));
    await prisma.projectMember.create({
      data: { projectId, userId: editor.user.id, permission: 'editor', joinedAt: new Date() },
    });
    await invite(editor, 'anyone@example.com').expect(403);
    expect(await prisma.emailInviteAttempt.count()).toBe(0);
    for (let i = 0; i < 20; i++) await invite(owner, `person${i}@example.com`).expect(202);
    const limited = await invite(owner, 'one-more@example.com').expect(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });

  it('[A-4] attempts are purged after 90 days', async () => {
    const log = emailInviteLog(container);
    clock.set(new Date(Date.now() - 91 * 86_400_000));
    await log.record({
      inviterId: owner.user.id,
      projectId,
      email: 'old@example.com',
      matched: false,
    });
    clock.set(new Date());
    await log.record({
      inviterId: owner.user.id,
      projectId,
      email: 'new@example.com',
      matched: false,
    });
    expect(await log.purgeBefore(new Date(Date.now() - 90 * 86_400_000))).toBe(1);
    expect(await prisma.emailInviteAttempt.count()).toBe(1);
  });
});
