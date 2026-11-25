import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.11-S03a: POST /reports (TRS-01, TRS-03; D-469 to D-471): limits, cases in the right queue,
// urgency, snapshots of each reported version with evidence copies, and the P1.8 freeze.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let author: Client;
let reporter: Client;
const now = new Date();

async function seedPost(authorId = author.user.id) {
  const id = newId();
  const key = `posts/${id}.webp`;
  await container.storage.put({
    bucket: 'private',
    key,
    body: Buffer.from('image'),
    contentType: 'image/webp',
  });
  await prisma.post.create({
    data: {
      id,
      authorId,
      body: 'Send me money',
      category: 'progress',
      createdAt: now,
      media: {
        create: [
          {
            id: newId(),
            uploaderId: authorId,
            storageKey: key,
            width: 1,
            height: 1,
            createdAt: now,
          },
        ],
      },
    },
  });
  await prisma.contentRevision.create({
    data: { id: newId(), targetType: 'post', targetId: id, body: 'Send me money', createdAt: now },
  });
  return id;
}

const report = (client: Client, body: Record<string, unknown>) =>
  client.agent.post('/api/v1/reports').set('X-CSRF-Token', client.csrf).send(body);

beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  author = await signInAs(app, container, await createVerifiedUser(container));
  reporter = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => container.lifecycle.shutdown());

describe('[TRS-01] reporting', () => {
  it('a report opens a case, keeps a snapshot with evidence copies and freezes the version', async () => {
    const postId = await seedPost();
    const res = await report(reporter, {
      targetType: 'post',
      targetId: postId,
      reason: 'spam',
    }).expect(201);
    const row = await prisma.report.findUniqueOrThrow({ where: { id: res.body.data.id } });
    const opened = await prisma.moderationCase.findUniqueOrThrow({ where: { id: row.caseId } });
    expect(opened).toMatchObject({
      queue: 'moderation',
      status: 'open',
      urgent: false,
      reportCount: 1,
      targetOwnerId: author.user.id,
    });
    const [snapshot] = await prisma.caseSnapshot.findMany({ where: { caseId: opened.id } });
    expect(snapshot).toMatchObject({ text: 'Send me money' });
    const [evidence] = snapshot!.images as string[];
    expect(evidence).toMatch(new RegExp(`^evidence/${opened.id}-`));
    // The copy exists: copying it again succeeds (the storage has no plain "exists").
    await container.storage.copy(
      { bucket: 'private', key: evidence! },
      { bucket: 'private', key: `${evidence}-check` },
    );
    expect(
      await prisma.contentRevision.count({
        where: { targetId: postId, frozenForCaseId: opened.id },
      }),
    ).toBe(1);
    expect(await prisma.outboxEvent.count({ where: { type: 'ReportCreated' } })).toBe(1);
  });

  it('a second reporter joins the case; a new snapshot only when the item changed (D-469)', async () => {
    const postId = await seedPost();
    const third = await signInAs(app, container, await createVerifiedUser(container));
    await report(reporter, { targetType: 'post', targetId: postId, reason: 'spam' }).expect(201);
    await report(third, { targetType: 'post', targetId: postId, reason: 'other' }).expect(201);
    const [only] = await prisma.moderationCase.findMany();
    expect(only).toMatchObject({ reportCount: 2, distinctReporterCount: 2 });
    expect(await prisma.caseSnapshot.count()).toBe(1);

    await prisma.post.update({ where: { id: postId }, data: { body: 'Send me more money' } });
    const fourth = await signInAs(app, container, await createVerifiedUser(container));
    await report(fourth, { targetType: 'post', targetId: postId, reason: 'spam' }).expect(201);
    expect(await prisma.caseSnapshot.count()).toBe(2);
  });

  it('[TRS-03] "scam or fraud" makes the case urgent, due 24 hours after that report', async () => {
    const postId = await seedPost();
    await report(reporter, { targetType: 'post', targetId: postId, reason: 'scam_fraud' }).expect(
      201,
    );
    const [opened] = await prisma.moderationCase.findMany();
    expect(opened!.urgent).toBe(true);
    const due = opened!.reviewDueAt!.getTime() - opened!.openedAt.getTime();
    expect(Math.abs(due - 24 * 3_600_000)).toBeLessThan(5_000);
  });

  it('refusals: not visible 404, own 422, again 409, invalid reason 422, not yet reportable 422', async () => {
    const postId = await seedPost();
    const missing = await report(reporter, {
      targetType: 'post',
      targetId: newId(),
      reason: 'spam',
    }).expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    const own = await report(author, {
      targetType: 'post',
      targetId: postId,
      reason: 'spam',
    }).expect(422);
    expect(own.body.error.code).toBe('CANNOT_REPORT_OWN');
    await report(reporter, { targetType: 'post', targetId: postId, reason: 'spam' }).expect(201);
    // The burst limit (5 a minute, D-470) would answer the sixth request with 429.
    for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
    const again = await report(reporter, {
      targetType: 'post',
      targetId: postId,
      reason: 'other',
    }).expect(409);
    expect(again.body.error.code).toBe('ALREADY_REPORTED');
    await report(reporter, { targetType: 'post', targetId: postId, reason: 'rude' }).expect(422);
    const later = await report(reporter, {
      targetType: 'message',
      targetId: newId(),
      reason: 'spam',
    }).expect(422);
    expect(later.body.error.code).toBe('NOT_REPORTABLE');
  });

  it('at most 10 reports in 24 hours (D-b)', async () => {
    const caseId = newId();
    await prisma.moderationCase.create({
      data: { id: caseId, targetType: 'post', targetId: 'x', queue: 'moderation', openedAt: now },
    });
    await prisma.report.createMany({
      data: Array.from({ length: 10 }, (_, i) => ({
        id: newId(),
        caseId,
        reporterId: reporter.user.id,
        targetType: 'post',
        targetId: `p${i}`,
        reason: 'spam',
        createdAt: now,
      })),
    });
    const postId = await seedPost();
    const limited = await report(reporter, {
      targetType: 'post',
      targetId: postId,
      reason: 'spam',
    }).expect(429);
    expect(limited.body.error.code).toBe('REPORT_DAILY_LIMIT');
  });

  it("routing: a moderator's post goes to the admin queue (D-f)", async () => {
    const moderator = await createVerifiedUser(container, { roles: ['member', 'moderator'] });
    const postId = await seedPost(moderator.id);
    await report(reporter, { targetType: 'post', targetId: postId, reason: 'harassment' }).expect(
      201,
    );
    expect((await prisma.moderationCase.findFirstOrThrow()).queue).toBe('admin');
  });
});
