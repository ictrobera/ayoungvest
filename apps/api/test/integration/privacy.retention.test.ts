import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { retentionService } from '../../src/modules/privacy/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S05c (SRS §5.2; D-i, D-549): the nightly retention removes what is past each rule's
// cutoff and keeps what isn't, or what an open moderation case holds; a deleted comment with
// others' replies stays as an empty placeholder; expired sessions go (R2-F1); the run is audited
// with the counts.
const { container, clock } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const DAY = 86_400_000;
const ago = (days: number) => new Date(clock.now().getTime() - days * DAY);
let a: TestUser;
let b: TestUser;

const post = async (deletedDaysAgo: number | null) => {
  const id = newId();
  await prisma.post.create({
    data: {
      id,
      authorId: a.id,
      body: 'Hi',
      category: 'progress',
      createdAt: ago(100),
      deletedAt: deletedDaysAgo === null ? null : ago(deletedDaysAgo),
    },
  });
  return id;
};
const comment = async (
  postId: string,
  authorId: string,
  extra: { deletedAt?: Date; parentId?: string } = {},
) => {
  const id = newId();
  await prisma.comment.create({
    data: {
      id,
      authorId,
      targetType: 'post',
      targetId: postId,
      body: 'Text',
      createdAt: ago(100),
      ...extra,
    },
  });
  return id;
};
async function listing(closedDaysAgo: number) {
  const id = newId();
  await prisma.opportunity.create({
    data: {
      id,
      title: 'Old grant',
      organizationName: 'Example',
      type: 'grant',
      sourceUrl: `https://example.org/${id}`,
      sourceUrlNormalized: `https://example.org/${id}`,
      status: 'closed',
      closedAt: ago(closedDaysAgo),
      isRolling: false,
      verificationStatus: 'verified',
      lastCheckedAt: ago(closedDaysAgo),
      lastCheckedBy: b.id,
      createdBy: b.id,
      updatedBy: b.id,
      createdAt: ago(closedDaysAgo + 30),
    },
  });
  return id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-12-10T03:40:00Z'));
  a = await createVerifiedUser(container, { displayName: 'Abebe' });
  b = await createVerifiedUser(container, { displayName: 'Bontu' });
});
afterAll(() => container.lifecycle.shutdown());

describe('[SRS §5.2] nightly retention', () => {
  it('removes what is past each cutoff and keeps the rest', async () => {
    // Sign-in links: 30 days.
    for (const days of [31, 29]) {
      await prisma.authToken.create({
        data: {
          id: newId(),
          userId: a.id,
          purpose: 'password_reset',
          tokenHash: randomUUID(),
          expiresAt: ago(days),
          createdAt: ago(days),
        },
      });
    }
    // Sent outbox events: 30 days after sending; unsent ones always stay.
    for (const [created, sent] of [
      [40, 31],
      [40, 29],
      [40, null],
    ] as const) {
      await prisma.outboxEvent.create({
        data: {
          id: newId(),
          type: 'Test',
          payload: {},
          createdAt: ago(created),
          dispatchedAt: sent === null ? null : ago(sent),
        },
      });
    }
    // Deleted content: 30 days, unless held.
    const oldPost = await post(31);
    const onOld = await comment(oldPost, b.id);
    const recentPost = await post(29);
    const heldPost = await post(31);
    await prisma.moderationCase.create({
      data: {
        id: newId(),
        targetType: 'post',
        targetId: heldPost,
        queue: 'moderation',
        openedAt: ago(5),
      },
    });
    const livePost = await post(null);
    const withReply = await comment(livePost, a.id, { deletedAt: ago(31) });
    const reply = await comment(livePost, b.id, { parentId: withReply });
    const alone = await comment(livePost, a.id, { deletedAt: ago(31) });
    // Sessions: deleted once expired, even if the cookie never comes back (R2-F1, D-607).
    for (const [id, expires] of [
      ['expired', -60_000],
      ['valid', 60_000],
    ] as const) {
      await prisma.session.create({
        data: {
          id: `${id}-${newId()}`,
          tokenHash: randomUUID(),
          userId: a.id,
          csrfToken: randomUUID(),
          lastSeenAt: ago(30),
          expiresAt: new Date(clock.now().getTime() + expires),
          ipHash: 'hash',
          userAgent: 'Browser',
        },
      });
    }
    // Exports: 7 days after they ended.
    for (const days of [8, 3]) {
      const id = newId();
      await prisma.dataExport.create({
        data: {
          id,
          userId: a.id,
          status: 'expired',
          requestedAt: ago(days + 7),
          expiresAt: ago(days),
        },
      });
      await prisma.dataExportDownload.create({
        data: { id: newId(), exportId: id, userId: a.id, createdAt: ago(days + 6) },
      });
    }
    // Closed listings: 3 years (1,095 days).
    const oldListing = await listing(1096);
    const recentListing = await listing(700);
    await prisma.savedOpportunity.create({
      data: { userId: a.id, opportunityId: oldListing, createdAt: ago(1100) },
    });

    const counts = await retentionService(container).run();
    expect(counts).toEqual({
      exports: 1,
      authTokens: 1,
      sessions: 1,
      outboxEvents: 1,
      posts: 1,
      updates: 0,
      comments: 2,
      listings: 1,
    });

    expect(await prisma.authToken.count()).toBe(1);
    expect((await prisma.session.findMany()).map((r) => r.id.split('-')[0])).toEqual(['valid']);
    expect(await prisma.outboxEvent.count()).toBe(2);
    expect((await prisma.post.findMany({ select: { id: true } })).map((p) => p.id).sort()).toEqual(
      [recentPost, heldPost, livePost].sort(),
    );
    expect(await prisma.comment.count({ where: { id: { in: [onOld, alone] } } })).toBe(0);
    expect(await prisma.comment.findUniqueOrThrow({ where: { id: withReply } })).toMatchObject({
      body: '',
    });
    expect(await prisma.comment.count({ where: { id: reply } })).toBe(1);
    expect(await prisma.dataExport.count()).toBe(1);
    expect(await prisma.dataExportDownload.count()).toBe(1);
    expect((await prisma.opportunity.findMany()).map((o) => o.id)).toEqual([recentListing]);
    expect(await prisma.savedOpportunity.count()).toBe(0);
    const audit = await prisma.auditEvent.findFirstOrThrow({
      where: { action: 'privacy.retention.run' },
    });
    expect(audit.metadata).toMatchObject({ counts });

    // A second run finds nothing more (the emptied placeholder is not picked again).
    expect(Object.values(await retentionService(container).run()).every((n) => n === 0)).toBe(true);
  });
});
