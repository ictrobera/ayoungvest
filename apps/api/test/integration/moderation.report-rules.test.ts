import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S03b: the opportunity report rules exactly (P1.10, OPP-07; D-470, D-473), the dormant
// auto-hide once switched on (D-473), report abuse (D-469), My reports and the reporters' notices.
// This file's app switches auto-hide on for posts (3 reporters); the setting is read at start.
process.env.AUTO_HIDE_THRESHOLDS = 'post=3';
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
delete process.env.AUTO_HIDE_THRESHOLDS;
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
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
const MONTH_AGO = new Date(Date.now() - 30 * 86_400_000);

async function reporterClient(old = true): Promise<Client> {
  const user = await createVerifiedUser(container);
  if (old) await prisma.user.update({ where: { id: user.id }, data: { createdAt: MONTH_AGO } });
  return signInAs(app, container, user);
}

async function seedListing(verified = false) {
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
      verificationStatus: verified ? 'verified' : 'unverified',
      lastCheckedAt: clock.now(),
      lastCheckedBy: curator,
      createdBy: curator,
      updatedBy: curator,
      createdAt: clock.now(),
    },
  });
  return id;
}

const report = (
  client: Client,
  targetType: string,
  targetId: string,
  reason = 'false_information',
) =>
  client.agent
    .post('/api/v1/reports')
    .set('X-CSRF-Token', client.csrf)
    .send({ targetType, targetId, reason })
    .expect(201);

async function resolve(caseId: string, outcome: 'action_taken' | 'no_violation', status: string) {
  const row = await prisma.moderationCase.update({
    where: { id: caseId },
    data: { status: 'resolved', resolvedAt: clock.now(), activeKey: null },
  });
  await prisma.report.updateMany({
    where: { caseId },
    data: { status: status as 'actioned', resolvedAt: clock.now() },
  });
  await container.tx.run((tx) =>
    container.events.publish(tx, {
      type: 'CaseResolved',
      payload: { caseId, targetType: row.targetType as 'post', targetId: row.targetId, outcome },
    }),
  );
  await deliver();
}

beforeAll(() => registerOutboxHandlers(registry, container));
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
});
afterAll(() => container.lifecycle.shutdown());

describe('[OPP-07] the opportunity report rules (P1.10, exact)', () => {
  it('2 reports → normal; the 3rd distinct reporter → "Under review"; the case is in curation', async () => {
    const id = await seedListing();
    await report(await reporterClient(), 'opportunity', id);
    await report(await reporterClient(), 'opportunity', id);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id } })).reviewState).toBe(
      'normal',
    );
    await report(await reporterClient(), 'opportunity', id);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id } })).reviewState).toBe(
      'under_review',
    );
    expect((await prisma.moderationCase.findFirstOrThrow()).queue).toBe('curation');
    expect(
      await prisma.auditEvent.count({ where: { action: 'opportunity.report.received' } }),
    ).toBe(3);
    expect(
      await prisma.auditEvent.count({ where: { action: 'opportunity.listing.under_review' } }),
    ).toBe(1);
  });

  it('a single scam report by an eligible reporter hides an unverified listing at once', async () => {
    const id = await seedListing();
    await report(await reporterClient(), 'opportunity', id, 'scam_fraud');
    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id } })).toMatchObject({
      hidden: true,
      hiddenReason: 'auto_scam_report',
      hiddenBy: 'system',
    });
    expect((await prisma.moderationCase.findFirstOrThrow()).urgent).toBe(true);
  });

  it('never a verified listing, and never on a too-young or restricted reporter', async () => {
    const verified = await seedListing(true);
    await report(await reporterClient(), 'opportunity', verified, 'scam_fraud');
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: verified } })).hidden).toBe(
      false,
    );

    const young = await seedListing();
    await report(await reporterClient(false), 'opportunity', young, 'scam_fraud');
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: young } })).hidden).toBe(
      false,
    );

    const restricted = await reporterClient();
    await prisma.userSearchRestriction.create({
      data: {
        userId: restricted.user.id,
        until: new Date(Date.now() + 86_400_000),
        reason: 'abuse',
        createdBy: 'admin',
        createdAt: new Date(),
      },
    });
    const third = await seedListing();
    await report(restricted, 'opportunity', third, 'scam_fraud');
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: third } })).hidden).toBe(
      false,
    );
  });

  it('the badge clears when the case closes with no violation (D-473)', async () => {
    const id = await seedListing();
    for (let i = 0; i < 3; i++) await report(await reporterClient(), 'opportunity', id);
    const opened = await prisma.moderationCase.findFirstOrThrow();
    await resolve(opened.id, 'no_violation', 'no_violation');
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id } })).reviewState).toBe(
      'normal',
    );
  });
});

describe('the dormant auto-hide, switched on for posts (D-473)', () => {
  it('the 3rd distinct reporter hides the post as a system action; the case stays open', async () => {
    const author = (await createVerifiedUser(container)).id;
    const postId = newId();
    await prisma.post.create({
      data: {
        id: postId,
        authorId: author,
        body: 'Spam',
        category: 'progress',
        createdAt: clock.now(),
      },
    });
    for (let i = 0; i < 3; i++) await report(await reporterClient(), 'post', postId, 'spam');
    expect(await prisma.post.findUniqueOrThrow({ where: { id: postId } })).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'moderation',
    });
    expect(await prisma.moderationAction.findFirstOrThrow()).toMatchObject({
      actorId: 'system',
      action: 'hide_content',
      subjectUserId: author,
    });
    expect((await prisma.moderationCase.findFirstOrThrow()).status).toBe('open');
  });
});

describe("reporters' notices, My reports and report abuse", () => {
  it('each reporter gets the generic notice; abusive reports get "no violation" (A-5)', async () => {
    const id = await seedListing();
    const a = await reporterClient();
    await report(a, 'opportunity', id);
    const opened = await prisma.moderationCase.findFirstOrThrow();
    await resolve(opened.id, 'no_violation', 'rejected_abusive');
    const notices = await a.agent.get('/api/v1/notifications').expect(200);
    expect(notices.body.data[0]).toMatchObject({
      type: 'report.reviewed_no_violation',
      target: { href: '/me/reports' },
    });
  });

  it('My reports: type, reason, status and the link while visible; nothing older than 90 days', async () => {
    const id = await seedListing();
    const a = await reporterClient();
    await report(a, 'opportunity', id, 'scam_fraud'); // hides it: no link any more
    const other = await seedListing(true);
    await report(a, 'opportunity', other);
    const mine = await a.agent.get('/api/v1/me/reports').expect(200);
    expect(mine.body.data).toEqual([
      expect.objectContaining({
        targetType: 'opportunity',
        reason: 'false_information',
        status: 'open',
        href: `/opportunities/${other}`,
      }),
      expect.objectContaining({ reason: 'scam_fraud', href: null }),
    ]);
    await prisma.report.updateMany({ data: { createdAt: new Date(Date.now() - 91 * 86_400_000) } });
    expect((await a.agent.get('/api/v1/me/reports').expect(200)).body.data).toEqual([]);
  });

  it('3 reports rejected as abusive within 90 days put the reporter on the abuse list (D-469)', async () => {
    const a = await reporterClient();
    for (let i = 0; i < 3; i++) {
      const id = await seedListing(true);
      await report(a, 'opportunity', id);
      const opened = await prisma.moderationCase.findFirstOrThrow({ where: { targetId: id } });
      await resolve(opened.id, 'no_violation', 'rejected_abusive');
    }
    const entry = await prisma.searchAbuseEvent.findFirstOrThrow({ where: { userId: a.user.id } });
    expect(entry).toMatchObject({ tier: 'report_abuse', hits: 3 });
  });
});
