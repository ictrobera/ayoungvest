import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S04a: case actions on content and warnings (TRS-04, TRS-06; D-475 to D-477).
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
type Role = 'member' | 'curator' | 'moderator' | 'admin';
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

async function client(...roles: Role[]): Promise<Client> {
  const user = await createVerifiedUser(container, { roles: ['member', ...roles] });
  return signInAs(app, container, user);
}

async function seedPost(authorId: string) {
  const id = newId();
  await prisma.post.create({
    data: { id, authorId, body: 'Buy now', category: 'progress', createdAt: clock.now() },
  });
  return id;
}

async function seedListing() {
  const id = newId();
  const curator = (await createVerifiedUser(container)).id;
  await prisma.opportunity.create({
    data: {
      id,
      title: 'Green Seed Grant',
      organizationName: 'Example Foundation',
      type: 'grant',
      sourceUrl: 'https://example.org/calls/green',
      sourceUrlNormalized: 'https://example.org/calls/green',
      status: 'open',
      isRolling: true,
      verificationStatus: 'verified',
      lastCheckedAt: clock.now(),
      lastCheckedBy: curator,
      createdBy: curator,
      updatedBy: curator,
      createdAt: clock.now(),
    },
  });
  return id;
}

const report = async (targetType: string, targetId: string, reason = 'spam') => {
  const c = await client();
  await c.agent
    .post('/api/v1/reports')
    .set('X-CSRF-Token', c.csrf)
    .send({ targetType, targetId, reason })
    .expect(201);
  return c;
};
const act = (c: Client, caseId: string, body: Record<string, unknown>) =>
  c.agent.post(`/api/v1/moderation/cases/${caseId}/actions`).set('X-CSRF-Token', c.csrf).send(body);
const hide = { action: 'hide_content', reason: 'Spam links', reasonCode: 'spam' };

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-04] who may act', () => {
  it('members get 403; an action without a reason → 422', async () => {
    const owner = await createVerifiedUser(container);
    await report('post', await seedPost(owner.id));
    const { id } = await prisma.moderationCase.findFirstOrThrow();
    const member = await client();
    await act(member, id, hide).expect(403);
    const mod = await client('moderator');
    await act(mod, id, { action: 'hide_content', reasonCode: 'spam' }).expect(422);
  });

  it('a moderator cannot act on a moderator’s item (admin queue); nor a curator', async () => {
    const peer = await createVerifiedUser(container, { roles: ['member', 'moderator'] });
    await report('post', await seedPost(peer.id));
    const adminCase = await prisma.moderationCase.findFirstOrThrow();
    expect(adminCase.queue).toBe('admin');
    await act(await client('moderator'), adminCase.id, hide).expect(403);
    await act(await client('curator'), adminCase.id, hide).expect(403);
    await act(await client('admin'), adminCase.id, hide).expect(201);
  });
});

describe('[TRS-04, TRS-06] actions', () => {
  it('hide + warn in one step: two audited actions, reports actioned, reporters told, then 409', async () => {
    const owner = await createVerifiedUser(container);
    const postId = await seedPost(owner.id);
    const reporter = await report('post', postId);
    const { id } = await prisma.moderationCase.findFirstOrThrow();
    const mod = await client('moderator');
    const res = await act(mod, id, { ...hide, alsoWarn: true }).expect(201);
    expect(res.body.data.actionIds).toHaveLength(2);
    expect(await prisma.post.findUniqueOrThrow({ where: { id: postId } })).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'moderation',
    });
    const actions = await prisma.moderationAction.findMany({ orderBy: { action: 'asc' } });
    expect(actions.map((a) => [a.action, a.actorRole, a.subjectRole, a.reasonCategory])).toEqual([
      ['hide_content', 'moderator', 'member', 'spam_scams'],
      ['warn_user', 'moderator', 'member', 'spam_scams'],
    ]);
    const audits = await prisma.auditEvent.findMany({
      where: { action: { startsWith: 'moderation.case.' } },
    });
    expect(audits.map((a) => a.reason)).toEqual(['Spam links', 'Spam links']);
    expect(await prisma.moderationCase.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: 'resolved',
      activeKey: null,
      resolvedBy: mod.user.id,
    });
    expect((await prisma.report.findFirstOrThrow()).status).toBe('actioned');
    await deliver();
    const notices = await reporter.agent.get('/api/v1/notifications').expect(200);
    expect(notices.body.data[0].type).toBe('report.reviewed_action_taken');
    await act(mod, id, hide).expect(409);
  });

  it('a dismissal marks single reports abusive; the rest "no violation" (D-475)', async () => {
    const postId = await seedPost((await createVerifiedUser(container)).id);
    await report('post', postId);
    await report('post', postId);
    const { id } = await prisma.moderationCase.findFirstOrThrow();
    const [first, second] = await prisma.report.findMany({ orderBy: { createdAt: 'asc' } });
    await act(await client('moderator'), id, {
      action: 'dismiss',
      reason: 'Not a violation',
      abusiveReportIds: [first!.id],
    }).expect(201);
    const statuses = await prisma.report.findMany({ select: { id: true, status: true } });
    expect(new Map(statuses.map((r) => [r.id, r.status]))).toEqual(
      new Map([
        [first!.id, 'rejected_abusive'],
        [second!.id, 'no_violation'],
      ]),
    );
  });

  it('restore makes a hidden item visible and closes reports as "no violation"', async () => {
    const postId = await seedPost((await createVerifiedUser(container)).id);
    await report('post', postId); // then hidden, e.g. by the automatic hide
    await prisma.post.update({
      where: { id: postId },
      data: { moderationStatus: 'hidden', hiddenBy: 'moderation' },
    });
    const { id } = await prisma.moderationCase.findFirstOrThrow();
    await act(await client('moderator'), id, {
      action: 'restore_content',
      reason: 'Was fine after all',
      reasonCode: 'spam',
    }).expect(201);
    expect(await prisma.post.findUniqueOrThrow({ where: { id: postId } })).toMatchObject({
      moderationStatus: 'visible',
      hiddenBy: null,
    });
    expect((await prisma.report.findFirstOrThrow()).status).toBe('no_violation');
  });

  it('at 3 warnings the suspension suggestion must be declined with a reason, kept on the action', async () => {
    const owner = await createVerifiedUser(container);
    const mod = await client('moderator');
    for (let i = 0; i < 3; i++) {
      await report('post', await seedPost(owner.id));
      const open = await prisma.moderationCase.findFirstOrThrow({ where: { status: 'open' } });
      await act(mod, open.id, {
        action: 'warn_user',
        reason: 'Spam again',
        reasonCode: 'spam',
      }).expect(201);
    }
    await report('post', await seedPost(owner.id));
    const open = await prisma.moderationCase.findFirstOrThrow({ where: { status: 'open' } });
    const res = await act(mod, open.id, hide).expect(422);
    expect(res.body.error.details.fieldErrors).toEqual({ suggestionOverrideReason: ['REQUIRED'] });
    const override = 'First hide, not yet a suspension';
    await act(mod, open.id, { ...hide, suggestionOverrideReason: override }).expect(201);
    expect(
      (await prisma.moderationAction.findFirstOrThrow({ where: { action: 'hide_content' } }))
        .suggestionOverrideReason,
    ).toBe(override);
  });
});

describe('P1.10 curator steps close the listing’s case (D-475, D-477)', () => {
  it('hide → "action taken" by that curator; mark checked → "no violation"', async () => {
    const curator = await client('curator');
    const hidden = await seedListing();
    await report('opportunity', hidden);
    await curator.agent
      .post(`/api/v1/curation/opportunities/${hidden}/hide`)
      .set('X-CSRF-Token', curator.csrf)
      .send({ reason: 'Fake funder' })
      .expect(200);
    expect(await prisma.moderationAction.findFirstOrThrow()).toMatchObject({
      action: 'hide_content',
      actorId: curator.user.id,
      actorRole: 'curator',
      reason: 'Fake funder',
    });
    expect((await prisma.report.findFirstOrThrow()).status).toBe('actioned');
    expect(await prisma.auditEvent.count({ where: { action: 'opportunity.listing.hide' } })).toBe(
      1,
    );

    const checked = await seedListing();
    await report('opportunity', checked);
    await curator.agent
      .post(`/api/v1/curation/opportunities/${checked}/mark-checked`)
      .set('X-CSRF-Token', curator.csrf)
      .expect((res) => expect(res.status).toBeLessThan(300));
    const closed = await prisma.moderationCase.findFirstOrThrow({ where: { targetId: checked } });
    expect(closed.status).toBe('resolved');
    expect(
      await prisma.moderationAction.findFirstOrThrow({ where: { caseId: closed.id } }),
    ).toMatchObject({ action: 'mark_checked' });
    expect((await prisma.report.findFirstOrThrow({ where: { caseId: closed.id } })).status).toBe(
      'no_violation',
    );
  });
});
