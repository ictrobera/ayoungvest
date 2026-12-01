import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { retentionReviewService } from '../../src/modules/privacy/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S05d (SRS §5.2; D-i): the monthly review counts moderation records older than 3 years,
// stores and audits the run and deletes nothing; admins read the runs and the oldest records.
const { app, container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const DAY = 86_400_000;
const ago = (days: number) => new Date(clock.now().getTime() - days * DAY);

async function caseWithReport(days: number, reporterId: string) {
  const caseId = newId();
  await prisma.moderationCase.create({
    data: {
      id: caseId,
      targetType: 'post',
      targetId: newId(),
      queue: 'moderation',
      status: 'resolved',
      openedAt: ago(days),
    },
  });
  await prisma.report.create({
    data: {
      id: newId(),
      caseId,
      reporterId,
      targetType: 'post',
      targetId: newId(),
      reason: 'spam',
      createdAt: ago(days),
    },
  });
}

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-12-01T04:00:00Z'));
});
afterAll(() => container.lifecycle.shutdown());

describe('[SRS §5.2] monthly retention review', () => {
  it('counts what is older than 3 years, keeps it, and shows the runs to admins only', async () => {
    const member = await createVerifiedUser(container, {});
    await caseWithReport(1100, member.id); // older than 3 years: counted
    await caseWithReport(1000, member.id); // not yet

    expect(await retentionReviewService(container).run()).toEqual({ moderation: 2, audit: 0 });
    expect(await prisma.moderationCase.count()).toBe(2); // nothing deleted
    expect(await prisma.report.count()).toBe(2);
    expect(await prisma.retentionReviewRun.count()).toBe(1);
    expect(await prisma.auditEvent.count({ where: { action: 'privacy.retention.review' } })).toBe(
      1,
    );

    const memberClient = await signInAs(app, container, member);
    await memberClient.agent.get('/api/v1/admin/retention-review').expect(403);
    const admin = await signInAs(
      app,
      container,
      await createVerifiedUser(container, { roles: ['member', 'admin'] }),
    );
    const res = await admin.agent.get('/api/v1/admin/retention-review').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toMatchObject({
      reviewDays: 1095,
      oldestModerationAt: ago(1100).toISOString(),
      runs: [{ moderationCount: 2, auditCount: 0 }],
    });
  });
});
