import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { auditService } from '../../src/modules/audit/index.js';
import {
  SETTINGS_AUDIT_ACTION,
  auditSettingChanges,
} from '../../src/modules/moderation/application/settings-audit.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { isMysql, truncateAll } from '../helpers/db.js';

// PP1.11-S01a: the moderation tables against PostgreSQL — one open case per item (activeKey), one
// report per reporter and item, one appeal per action, IP blocks per hash and scope (D-447) — and
// the audited start-up check of the opportunity report settings (D-447 answers 3 and A).
const { container } = buildTestApp();
const { prisma } = container;
const now = new Date();
let moderator: string;
let reporter: string;

async function seedCase(targetId = newId(), open = true) {
  const id = newId();
  await prisma.moderationCase.create({
    data: {
      id,
      targetType: 'post',
      targetId,
      queue: 'moderation',
      openedAt: now,
      status: open ? 'open' : 'resolved',
      activeKey: open ? `post:${targetId}` : null,
    },
  });
  return id;
}

async function seedAction(caseId: string | null) {
  const id = newId();
  await prisma.moderationAction.create({
    data: {
      id,
      caseId,
      actorId: moderator,
      actorRole: 'moderator',
      action: 'hide_content',
      targetType: 'post',
      targetId: newId(),
      reason: 'Spam links',
      reasonCode: 'spam',
      reasonCategory: 'spam_scams',
      createdAt: now,
    },
  });
  return id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  moderator = (await createVerifiedUser(container)).id;
  reporter = (await createVerifiedUser(container)).id;
});
afterAll(() => container.lifecycle.shutdown());

describe('moderation tables', () => {
  it('defaults: an open, non-urgent case without counts; a pending report', async () => {
    const caseId = await seedCase();
    const opened = await prisma.moderationCase.findUniqueOrThrow({ where: { id: caseId } });
    expect(opened).toMatchObject({
      status: 'open',
      urgent: false,
      reportCount: 0,
      reviewDueAt: null,
    });
    const report = await prisma.report.create({
      data: {
        id: newId(),
        caseId,
        reporterId: reporter,
        targetType: 'post',
        targetId: opened.targetId,
        reason: 'scam_fraud',
        createdAt: now,
      },
    });
    expect(report.status).toBe('pending');
  });

  it('one open case per item; a resolved case frees the item for a new one', async () => {
    const target = newId();
    await seedCase(target, false);
    await seedCase(target);
    await expect(seedCase(target)).rejects.toThrow();
  });

  it('one report per reporter and item', async () => {
    const caseId = await seedCase();
    const data = {
      caseId,
      reporterId: reporter,
      targetType: 'post',
      targetId: 'p1',
      reason: 'spam',
    };
    await prisma.report.create({ data: { id: newId(), createdAt: now, ...data } });
    await expect(
      prisma.report.create({ data: { id: newId(), createdAt: now, ...data, reason: 'other' } }),
    ).rejects.toThrow();
  });

  it('one appeal per action; an action with an appeal cannot be deleted', async () => {
    const actionId = await seedAction(await seedCase());
    const appeal = (id: string) => ({
      id,
      actionId,
      userId: reporter,
      message: 'Please look again.',
      reviewDueAt: now,
      createdAt: now,
    });
    await prisma.appeal.create({ data: appeal(newId()) });
    expect((await prisma.appeal.findFirstOrThrow({ where: { actionId } })).status).toBe('open');
    await expect(prisma.appeal.create({ data: appeal(newId()) })).rejects.toThrow();
    await expect(prisma.moderationAction.delete({ where: { id: actionId } })).rejects.toThrow();
  });

  it('IP blocks are kept per hashed IP and scope', async () => {
    const block = { ipHash: 'a'.repeat(64), scope: 'search' as const, reason: 'abuse' };
    const row = { ...block, until: now, createdBy: moderator, createdAt: now };
    await prisma.ipBlock.create({ data: row });
    await expect(prisma.ipBlock.create({ data: row })).rejects.toThrow();
  });

  it('content rows and profiles have a "hidden by" column (A-7, D-455)', async () => {
    // The enum type on PostgreSQL; on MySQL (Y2) an inline ENUM column of the same values.
    const columns = isMysql()
      ? await prisma.$queryRaw<{ table_name: string }[]>`
          SELECT table_name AS table_name FROM information_schema.columns
          WHERE table_schema = DATABASE() AND column_name = 'hidden_by' AND data_type = 'enum'
          ORDER BY table_name`
      : await prisma.$queryRaw<{ table_name: string }[]>`
          SELECT table_name FROM information_schema.columns
          WHERE column_name = 'hidden_by' AND udt_name = 'ModerationHiddenBy' ORDER BY table_name`;
    // Profiles too since S02b (D-455).
    expect(columns.map((c) => c.table_name)).toEqual([
      'comments',
      'posts',
      'profiles',
      'project_updates',
      'projects',
    ]);
  });
});

describe('the opportunity report settings audit at start (D-447)', () => {
  const run = (current: Record<string, number>) =>
    auditSettingChanges({ audit: auditService(container), tx: container.tx, current });
  const entries = () =>
    prisma.auditEvent.findMany({
      where: { action: SETTINGS_AUDIT_ACTION },
      orderBy: { seq: 'asc' },
    });

  it('records the first values, nothing while they stay the same, then each change', async () => {
    const first = { OPP_UNDER_REVIEW_REPORTERS: 3, OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: 7 };
    expect(await run(first)).toBe(true);
    expect(await run(first)).toBe(false);
    expect(await run({ ...first, OPP_UNDER_REVIEW_REPORTERS: 4 })).toBe(true);

    const rows = await entries();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ actorId: null, actorRole: 'system', targetType: 'config' });
    expect(rows[0]!.metadata).toEqual({ old: null, new: first });
    expect(rows[1]!.metadata).toEqual({
      old: first,
      new: { ...first, OPP_UNDER_REVIEW_REPORTERS: 4 },
    });
  });

  it('two instances starting together write one entry', async () => {
    const values = { OPP_UNDER_REVIEW_REPORTERS: 3, OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: 7 };
    const results = await Promise.all([run(values), run(values)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await entries()).toHaveLength(1);
  });
});
