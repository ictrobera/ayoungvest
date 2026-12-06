import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.11-S06b: reviewing appeals (TRS-05, TRS-06; D-491, D-493): reviewer separation, self-review
// by an admin only, overturns that reverse the effect, and the outcome told in-app and by email.
const { app, container, clock, mailer } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
type Role = 'member' | 'moderator' | 'admin';
const DAY = 86_400_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function settle() {
  const start = Date.now();
  while ((await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0) {
    if (Date.now() - start > 8_000) throw new Error('outbox not drained');
    await sleep(25);
  }
  await sleep(300);
}
const client = async (...roles: Role[]) =>
  signInAs(app, container, await createVerifiedUser(container, { roles: ['member', ...roles] }));
const send = (c: Client, url: string, body: object) =>
  c.agent.post(url).set('X-CSRF-Token', c.csrf).send(body);
const message = 'Please look again, this was a mistake.';

/** A post by `owner`, reported and hidden by `mod`, then appealed. */
async function hiddenAndAppealed(owner: Client, mod: Client) {
  const postId = newId();
  await prisma.post.create({
    data: {
      id: postId,
      authorId: owner.user.id,
      body: 'Buy now',
      category: 'progress',
      createdAt: clock.now(),
    },
  });
  const reporter = await client();
  await send(reporter, '/api/v1/reports', {
    targetType: 'post',
    targetId: postId,
    reason: 'spam',
  }).expect(201);
  const { id } = await prisma.moderationCase.findFirstOrThrow({ where: { targetId: postId } });
  const res = await send(mod, `/api/v1/moderation/cases/${id}/actions`, {
    action: 'hide_content',
    reason: 'Spam links',
    reasonCode: 'spam',
  }).expect(201);
  const actionId = res.body.data.actionIds[0] as string;
  const appeal = await send(owner, '/api/v1/appeals', { actionId, message }).expect(201);
  return { postId, actionId, appealId: appeal.body.data.id as string };
}
const decide = (c: Client, appealId: string, decision: 'upheld' | 'overturned') =>
  send(c, `/api/v1/moderation/appeals/${appealId}/decide`, { decision, reason: 'Looked again' });

beforeAll(() => void startJobs(container));
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-05] reviewing an appeal', () => {
  it('another moderator overturns: content visible again, action reversed, outcome told', async () => {
    const [owner, mod, other] = [
      await client(),
      await client('moderator'),
      await client('moderator'),
    ];
    const { postId, actionId, appealId } = await hiddenAndAppealed(owner, mod);
    expect((await mod.agent.get('/api/v1/moderation/appeals').expect(200)).body.data).toEqual([]);
    const list = await other.agent.get('/api/v1/moderation/appeals').expect(200);
    expect(list.body.data).toMatchObject([
      { id: appealId, message, action: { action: 'hide_content' } },
    ]);
    await decide(mod, appealId, 'overturned').expect(403); // never the actor
    await (await client()).agent.get('/api/v1/moderation/appeals').expect(403);

    await decide(other, appealId, 'overturned').expect(200);
    expect((await prisma.post.findUniqueOrThrow({ where: { id: postId } })).moderationStatus).toBe(
      'visible',
    );
    expect(
      (await prisma.moderationAction.findUniqueOrThrow({ where: { id: actionId } }))
        .reversedByAppealId,
    ).toBe(appealId);
    await decide(other, appealId, 'upheld').expect(409);
    await settle();
    const notices = await owner.agent.get('/api/v1/notifications').expect(200);
    expect(notices.body.data.map((n: { type: string }) => n.type)).toContain(
      'moderation.appeal_overturned',
    );
    const email = mailer.sent.find((m) => m.subject === 'Your appeal was accepted');
    expect(email!.text).toContain('about spam or scams and reversed the decision');
    expect(email!.text).not.toContain('Looked again'); // the reviewer's reason stays internal
    const decided = await other.agent.get('/api/v1/moderation/appeals?status=decided').expect(200);
    expect(decided.body.data).toMatchObject([{ id: appealId, status: 'overturned' }]);
  });

  it('upheld: nothing changes; a lone admin reviews their own as a self-review, a lone moderator never', async () => {
    const owner = await client();
    const admin = await client('admin');
    const { postId, appealId } = await hiddenAndAppealed(owner, admin);
    const res = await decide(admin, appealId, 'upheld').expect(200);
    expect(res.body.data).toEqual({ selfReview: true });
    expect((await prisma.post.findUniqueOrThrow({ where: { id: postId } })).moderationStatus).toBe(
      'hidden',
    );
    expect(
      await prisma.auditEvent.findFirstOrThrow({ where: { action: 'moderation.appeal.upheld' } }),
    ).toMatchObject({
      metadata: expect.objectContaining({ selfReview: true }),
    });
    const selfReviews = await admin.agent.get('/api/v1/admin/appeals/self-reviews').expect(200);
    expect(selfReviews.body.data).toMatchObject([{ id: appealId, selfReview: true }]);

    await prisma.userRole.deleteMany({ where: { role: 'admin' } });
    const mod = await client('moderator');
    const second = await hiddenAndAppealed(await client(), mod);
    await decide(mod, second.appealId, 'upheld').expect(403);
  });
});

describe('[TRS-05] overturning account actions', () => {
  it('a suspension in force lifts; an overturned ban with passed-on projects adds the line', async () => {
    const [person, mod, other] = [
      await client(),
      await client('moderator'),
      await client('moderator'),
    ];
    const act = (body: object) =>
      send(mod, `/api/v1/moderation/users/${person.user.id}/actions`, body).expect(201);
    const suspended = await act({
      action: 'suspend_user',
      reason: 'Scams',
      reasonCode: 'scam_fraud',
      until: new Date(clock.now().getTime() + 7 * DAY).toISOString(),
    });
    const actionId = suspended.body.data.actionIds[0] as string;
    const appeal = await prisma.appeal.create({
      data: {
        id: newId(),
        actionId,
        userId: person.user.id,
        message,
        reviewDueAt: clock.now(),
        createdAt: clock.now(),
      },
    });
    await decide(other, appeal.id, 'overturned').expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: person.user.id } })).status).toBe(
      'active',
    );

    const at = clock.now();
    await prisma.project.create({
      data: {
        id: newId(),
        ownerId: person.user.id,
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
            { userId: person.user.id, permission: 'owner', joinedAt: at },
            { userId: other.user.id, permission: 'admin', joinedAt: at },
          ],
        },
      },
    });
    const banned = await act({
      action: 'ban_user',
      reason: 'Fraud ring',
      reasonCode: 'scam_fraud',
    });
    const banId = banned.body.data.actionIds[0] as string;
    await settle(); // the shared project passes to its admin
    const banAppeal = await prisma.appeal.create({
      data: {
        id: newId(),
        actionId: banId,
        userId: person.user.id,
        message,
        reviewDueAt: clock.now(),
        createdAt: clock.now(),
      },
    });
    mailer.clear();
    await decide(other, banAppeal.id, 'overturned').expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: person.user.id } })).status).toBe(
      'active',
    );
    await settle();
    const email = mailer.sent.find((m) => m.subject === 'Your appeal was accepted');
    expect(email!.text).toContain('Projects that passed to another team admin stay with them');
  });
});
