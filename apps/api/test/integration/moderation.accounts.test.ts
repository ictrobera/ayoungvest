import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { moderationService } from '../../src/modules/moderation/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S05a: suspensions and bans (TRS-04, TRS-05, SEC-03; D-484, D-485), end to end through
// the outbox and the email worker (fake mailer).
const { app, container, clock, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const PASSWORD = 'correct horse battery';
const DAY = 86_400_000;
let passwordHash: string;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function settle(emails: number) {
  const start = Date.now();
  while (
    (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0 ||
    mailer.sent.length < emails
  ) {
    if (Date.now() - start > 8_000) {
      const stuck = await prisma.outboxEvent.findMany({
        where: { dispatchedAt: null },
        select: { type: true, lastError: true },
      });
      throw new Error('timed out ' + JSON.stringify(stuck) + ' sent=' + mailer.sent.length);
    }
    await sleep(25);
  }
  await sleep(300);
}
async function staff(role: 'moderator' | 'admin' = 'moderator'): Promise<Client> {
  const user = await createVerifiedUser(container, { roles: ['member', role] });
  return signInAs(app, container, user);
}
async function person(roles: ('member' | 'moderator')[] = ['member']) {
  const user = await createVerifiedUser(container, { passwordHash, roles });
  const postId = newId();
  await prisma.post.create({
    data: {
      id: postId,
      authorId: user.id,
      body: 'Hello',
      category: 'progress',
      createdAt: clock.now(),
    },
  });
  return { user, postId, client: await signInAs(app, container, user) };
}
const actOn = (c: Client, userId: string, body: Record<string, unknown>) =>
  c.agent.post(`/api/v1/moderation/users/${userId}/actions`).set('X-CSRF-Token', c.csrf).send(body);
const suspend = (days: number) => ({
  action: 'suspend_user',
  reason: 'Repeated scams',
  reasonCode: 'scam_fraud',
  until: new Date(clock.now().getTime() + days * DAY).toISOString(),
});
const signIn = (email: string) =>
  request(app)
    .post('/api/v1/auth/sign-in')
    .set('X-Forwarded-For', '203.0.113.50')
    .send({ email, password: PASSWORD });
const statusOf = async (postId: string, userId: string) => ({
  post: await prisma.post.findUniqueOrThrow({ where: { id: postId } }),
  profile: await prisma.profile.findUniqueOrThrow({ where: { userId } }),
});

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  await startJobWorkers(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

describe('[SEC-01] account actions are for moderators and admins (PP1.14-S01, D-594 Q-5)', () => {
  it('a curator gets 403 FORBIDDEN before the body check and the account lookup', async () => {
    const curator = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { roles: ['member', 'curator'] }),
    );
    const { user } = await person();
    for (const [target, body] of [
      [user.id, suspend(3)],
      [user.id, {}],
      [randomUUID(), suspend(3)],
    ] as const) {
      const res = await actOn(curator, target, body).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe('active');
  });
});

describe('[TRS-04] suspension', () => {
  it('ends sessions, hides profile and posts, emails a signed-out appeal link; sign-in shows why', async () => {
    const { user, postId, client } = await person();
    const res = await actOn(await staff(), user.id, suspend(7)).expect(201);
    const [actionId] = res.body.data.actionIds as string[];
    await client.agent.get('/api/v1/notifications').expect(401);
    const hidden = await statusOf(postId, user.id);
    expect(hidden.post).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'account_restriction',
    });
    expect(hidden.profile).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'account_restriction',
    });
    expect(
      await prisma.auditEvent.count({ where: { action: 'moderation.account.suspend_user' } }),
    ).toBe(1);
    await settle(1);
    const [email] = mailer.sent;
    expect(email!.subject).toBe('Your AyoungVest account is suspended');
    expect(email!.text).toContain('because of spam or scams');
    expect(email!.text).toMatch(/\/appeal\?token=[A-Za-z0-9_-]{40,}/);
    expect(await prisma.appealToken.count({ where: { actionId } })).toBe(1);

    clock.set(new Date(clock.now().getTime() + 120_000)); // past the one-a-minute limit
    const blocked = await signIn(user.email).expect(403);
    expect(blocked.body.error.code).toBe('ACCOUNT_SUSPENDED');
    expect(blocked.body.error.details).toMatchObject({
      reasonCode: 'scam_fraud',
      appealUrl: expect.stringContaining('/appeal?token='),
    });
    const again = await signIn(user.email).expect(403);
    expect(again.body.error.details.appealUrl).toBeNull(); // at most one a minute
  });

  it(
    'at most 365 days; the hierarchy; unsuspend brings back only what it hid',
    { timeout: 20_000 },
    async () => {
      const { user, postId } = await person();
      const mod = await staff();
      const tooLong = await actOn(mod, user.id, suspend(400)).expect(422);
      expect(tooLong.body.error.details.fieldErrors).toEqual({ until: ['OUT_OF_RANGE'] });
      const peer = await person(['member', 'moderator']);
      await actOn(mod, peer.user.id, suspend(7)).expect(403);

      const other = newId();
      await prisma.post.create({
        data: {
          id: other,
          authorId: user.id,
          body: 'Spam',
          category: 'progress',
          createdAt: clock.now(),
          moderationStatus: 'hidden',
          hiddenBy: 'moderation',
        },
      });
      await actOn(mod, user.id, suspend(7)).expect(201);
      await actOn(mod, user.id, {
        action: 'unsuspend_user',
        reason: 'Lifted early',
        reasonCode: 'scam_fraud',
      }).expect(201);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe(
        'active',
      );
      expect((await statusOf(postId, user.id)).post.moderationStatus).toBe('visible');
      expect((await prisma.post.findUniqueOrThrow({ where: { id: other } })).hiddenBy).toBe(
        'moderation',
      );
      await actOn(mod, user.id, {
        action: 'unsuspend_user',
        reason: 'Again?',
        reasonCode: 'spam',
      }).expect(409);
      await settle(1);
      const notices = await (
        await signInAs(app, container, user)
      ).agent.get('/api/v1/notifications');
      expect(notices.body.data[0]).toMatchObject({ type: 'moderation.account_reinstated' });
    },
  );

  it('ends by itself, also when the person signed in after the end first (D-484)', async () => {
    const { user, postId } = await person();
    await actOn(await staff(), user.id, suspend(1)).expect(201);
    clock.set(new Date(clock.now().getTime() + 2 * DAY));
    await prisma.user.update({
      where: { id: user.id },
      data: { status: 'active', suspendedUntil: null },
    });
    expect(await moderationService(container).endSuspensions()).toBe(1);
    expect((await statusOf(postId, user.id)).profile.moderationStatus).toBe('visible');
    expect(
      await prisma.moderationAction.findFirstOrThrow({ where: { action: 'unsuspend_user' } }),
    ).toMatchObject({
      actorId: 'system',
    });
    expect(await moderationService(container).endSuspensions()).toBe(0);
  });

  it('from a case: the case closes with "action taken"', async () => {
    const { user, postId } = await person();
    const reporter = await signInAs(app, container, await createVerifiedUser(container));
    await reporter.agent
      .post('/api/v1/reports')
      .set('X-CSRF-Token', reporter.csrf)
      .send({ targetType: 'post', targetId: postId, reason: 'scam_fraud' })
      .expect(201);
    const { id } = await prisma.moderationCase.findFirstOrThrow();
    const mod = await staff();
    await mod.agent
      .post(`/api/v1/moderation/cases/${id}/actions`)
      .set('X-CSRF-Token', mod.csrf)
      .send(suspend(7))
      .expect(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe(
      'suspended',
    );
    expect((await prisma.report.findFirstOrThrow()).status).toBe('actioned');
  });
});

describe('[TRS-04] ban', () => {
  it('hides projects owned alone, not shared ones; emails the appeal link', async () => {
    const { user } = await person();
    const teammate = await createVerifiedUser(container);
    const project = async (shared: boolean) => {
      const id = newId();
      await prisma.project.create({
        data: {
          id,
          ownerId: user.id,
          title: shared ? 'Shared' : 'Alone',
          summary: 'A project.',
          type: 'startup',
          stage: 'idea',
          primarySector: 'agritech',
          lastActivityAt: clock.now(),
          createdAt: clock.now(),
          members: {
            create: [
              { userId: user.id, permission: 'owner', joinedAt: clock.now() },
              ...(shared
                ? [{ userId: teammate.id, permission: 'editor' as const, joinedAt: clock.now() }]
                : []),
            ],
          },
        },
      });
      return id;
    };
    const alone = await project(false);
    const shared = await project(true);
    await actOn(await staff(), user.id, {
      action: 'ban_user',
      reason: 'Fraud ring',
      reasonCode: 'scam_fraud',
    }).expect(201);
    const status = async (id: string) =>
      (await prisma.project.findUniqueOrThrow({ where: { id } })).moderationStatus;
    expect(await status(alone)).toBe('hidden');
    expect(await status(shared)).toBe('visible');
    await settle(1);
    expect(mailer.sent[0]!.subject).toBe('Your AyoungVest account is banned');
    clock.set(new Date(clock.now().getTime() + 120_000));
    const blocked = await signIn(user.email).expect(403);
    expect(blocked.body.error).toMatchObject({
      code: 'ACCOUNT_BANNED',
      details: { reasonCode: 'scam_fraud' },
    });
  });
});
