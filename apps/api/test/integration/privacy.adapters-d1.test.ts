import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  allExporters,
  orderedErasers,
} from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { pseudonymFor } from '../../src/modules/privacy/index.js';
import { registerPrivacyHooks } from '../../src/modules/privacy-hooks.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, type TestUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S02d1 contract tests (PRF-08, PRF-09; D-e, D-516): saved listings go, curator records keep
// the pseudonymous ID; moderation records stay pseudonymized, open cases with the person's words as
// evidence, closed ones without them; restrictions on the account and its appeal links go.
const { container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
registerPrivacyHooks(container);
const now = new Date();
let a: TestUser; // the person who leaves (a curator and moderator too)
let b: TestUser;

const eraser = (model: string) => orderedErasers().find((e) => e.models.includes(model))!;
const exporter = (module: string) => allExporters().find((e) => e.module === module)!;
const pseudonym = () => pseudonymFor(a.id, container.config.PSEUDONYM_SECRET);
const erase = (model: string) =>
  container.tx.run((tx) =>
    eraser(model).erase(tx, a.id, { pseudonym: pseudonym(), selectedUpdateIds: [], now }),
  );

async function listing(by: string) {
  const id = newId();
  await prisma.opportunity.create({
    data: {
      id,
      title: 'Green Seed Grant',
      organizationName: 'Example Foundation',
      type: 'grant',
      sourceUrl: `https://example.org/calls/${id}`,
      sourceUrlNormalized: `https://example.org/calls/${id}`,
      status: 'open',
      isRolling: true,
      verificationStatus: 'verified',
      verifiedBy: by,
      lastCheckedAt: now,
      lastCheckedBy: by,
      createdBy: by,
      updatedBy: by,
      createdAt: now,
    },
  });
  return id;
}

async function kase(status: 'open' | 'resolved', targetOwnerId: string) {
  const id = newId();
  await prisma.moderationCase.create({
    data: {
      id,
      targetType: 'post',
      targetId: newId(),
      targetOwnerId,
      queue: 'moderation',
      status,
      openedAt: now,
      ...(status === 'resolved' ? { resolvedAt: now, resolvedBy: a.id } : {}),
    },
  });
  return id;
}
const report = (caseId: string, reporterId: string, details: string) =>
  prisma.report.create({
    data: {
      id: newId(),
      caseId,
      reporterId,
      targetType: 'post',
      targetId: newId(),
      reason: 'spam',
      details,
      createdAt: now,
    },
  });
async function action(caseId: string, actorId: string, subjectUserId: string) {
  const id = newId();
  await prisma.moderationAction.create({
    data: {
      id,
      caseId,
      actorId,
      actorRole: 'moderator',
      action: 'remove',
      targetType: 'post',
      targetId: newId(),
      subjectUserId,
      reason: 'Spam',
      reasonCode: 'spam',
      createdAt: now,
    },
  });
  return id;
}
const appeal = (actionId: string, status: 'open' | 'upheld', message: string) =>
  prisma.appeal.create({
    data: {
      id: newId(),
      actionId,
      userId: a.id,
      message,
      status,
      reviewDueAt: now,
      createdAt: now,
      ...(status === 'upheld' ? { decidedAt: now, decidedBy: b.id } : {}),
    },
  });

beforeEach(async () => {
  await truncateAll(prisma);
  a = await createVerifiedUser(container, { displayName: 'Abebe', roles: ['member', 'curator'] });
  b = await createVerifiedUser(container, { displayName: 'Bontu', roles: ['member', 'moderator'] });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] S02d1 opportunities eraser', () => {
  it('deletes saved items and pseudonymizes curator records', async () => {
    const mine = await listing(a.id);
    const theirs = await listing(b.id);
    await prisma.savedOpportunity.create({
      data: { userId: a.id, opportunityId: theirs, createdAt: now },
    });
    await prisma.opportunitySource.create({
      data: { id: newId(), name: 'Example', createdBy: a.id, createdAt: now, updatedAt: now },
    });
    await prisma.opportunityVerification.create({
      data: {
        id: newId(),
        opportunityId: theirs,
        curatorId: a.id,
        spotCheckedBy: a.id,
        method: 'source',
        note: 'Checked the call page',
        createdAt: now,
      },
    });
    await erase('Opportunity');
    await erase('Opportunity');
    const p = pseudonym();
    expect(await prisma.savedOpportunity.count()).toBe(0);
    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: mine } })).toMatchObject({
      createdBy: p,
      updatedBy: p,
      lastCheckedBy: p,
      verifiedBy: p,
    });
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: theirs } })).createdBy).toBe(
      b.id,
    );
    expect((await prisma.opportunitySource.findFirstOrThrow()).createdBy).toBe(p);
    expect(await prisma.opportunityVerification.findFirstOrThrow()).toMatchObject({
      curatorId: p,
      spotCheckedBy: p,
      note: 'Checked the call page',
    });
  });

  it('exports saved items and the curator work', async () => {
    const theirs = await listing(b.id);
    await listing(a.id);
    await prisma.savedOpportunity.create({
      data: { userId: a.id, opportunityId: theirs, createdAt: now },
    });
    const part = await exporter('opportunities').export(a.id);
    expect(part.json).toMatchObject({
      saved: [{ title: 'Green Seed Grant' }],
      listingsCreated: [{ title: 'Green Seed Grant', status: 'open' }],
    });
    expect(JSON.stringify(part)).not.toContain(b.id);
  });
});

describe('[PRF-08] S02d1 moderation eraser (D-516)', () => {
  it('keeps open-case evidence, erases closed-case words, pseudonymizes every ID', async () => {
    const open = await kase('open', a.id);
    const closed = await kase('resolved', b.id);
    await report(open, a.id, 'Open details');
    await report(closed, a.id, 'Closed details');
    await report(open, b.id, 'Bontu details');
    const onA = await action(closed, b.id, a.id);
    const byA = await action(open, a.id, b.id);
    await appeal(onA, 'upheld', 'Please reconsider');
    await appeal(byA, 'open', 'Still pending');
    await prisma.appealToken.create({
      data: { id: newId(), actionId: onA, tokenHash: randomUUID(), expiresAt: now },
    });
    await prisma.userSearchRestriction.createMany({
      data: [
        { userId: a.id, until: now, reason: 'Scraping', createdBy: b.id, createdAt: now },
        { userId: b.id, until: now, reason: 'Scraping', createdBy: a.id, createdAt: now },
      ],
    });
    await prisma.ipBlock.create({
      data: {
        ipHash: 'h',
        scope: 'search',
        until: now,
        reason: 'Bots',
        createdBy: a.id,
        createdAt: now,
      },
    });

    await erase('Report');
    await erase('Report');

    const p = pseudonym();
    const reports = await prisma.report.findMany({ orderBy: { details: 'asc' } });
    expect(reports.map((r) => [r.reporterId, r.details])).toEqual(
      expect.arrayContaining([
        [p, 'Open details'],
        [p, null],
        [b.id, 'Bontu details'],
      ]),
    );
    const appeals = await prisma.appeal.findMany();
    expect(appeals.map((x) => [x.userId, x.message]).sort()).toEqual(
      [
        [p, ''],
        [p, 'Still pending'],
      ].sort(),
    );
    expect(await prisma.moderationCase.findUniqueOrThrow({ where: { id: open } })).toMatchObject({
      targetOwnerId: p,
    });
    expect(await prisma.moderationCase.findUniqueOrThrow({ where: { id: closed } })).toMatchObject({
      resolvedBy: p,
      targetOwnerId: b.id,
    });
    expect(await prisma.moderationAction.findUniqueOrThrow({ where: { id: onA } })).toMatchObject({
      subjectUserId: p,
      actorId: b.id,
    });
    expect((await prisma.moderationAction.findUniqueOrThrow({ where: { id: byA } })).actorId).toBe(
      p,
    );
    expect(await prisma.appealToken.count()).toBe(0);
    expect(await prisma.userSearchRestriction.findMany()).toEqual([
      expect.objectContaining({ userId: b.id, createdBy: p }),
    ]);
    expect((await prisma.ipBlock.findFirstOrThrow()).createdBy).toBe(p);
    // Nothing of the person's account ID is left in moderation.
    const text = JSON.stringify([
      await prisma.report.findMany(),
      await prisma.appeal.findMany(),
      await prisma.moderationCase.findMany(),
      await prisma.moderationAction.findMany(),
    ]);
    expect(text).not.toContain(a.id);
  });

  it('exports their reports, appeals and the actions on their account, not who decided', async () => {
    const closed = await kase('resolved', a.id);
    await report(closed, a.id, 'Spam ring');
    const onA = await action(closed, b.id, a.id);
    await appeal(onA, 'upheld', 'Please reconsider');
    const part = await exporter('moderation').export(a.id);
    expect(part.json).toMatchObject({
      reportsFiled: [{ details: 'Spam ring', reason: 'spam' }],
      appeals: [{ message: 'Please reconsider', status: 'upheld' }],
      actionsOnYourAccount: [{ action: 'remove', reasonCode: 'spam' }],
    });
    expect(JSON.stringify(part)).not.toContain(b.id);
  });
});
