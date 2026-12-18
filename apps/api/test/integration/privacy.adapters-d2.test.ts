import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { pairKey } from '../../src/modules/network/domain/pair.js';
import {
  allExporters,
  orderedErasers,
} from '../../src/modules/privacy/application/deletion-plan.registry.js';
import { pseudonymFor } from '../../src/modules/privacy/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs, type TestUser } from '../helpers/auth.js';
import { isMysql, truncateAll } from '../helpers/db.js';

// PP1.12-S02d2 (PRF-08, PRF-09; D-532): the API registers every module's eraser and exporter (no
// test registers them here); the privacy tables; and the whole-database check of the inherited
// acceptance "no PII rows remain": after the full purge, the person's account ID is found only in
// the records kept on purpose (the emptied account, consents, the deletion record, audit events).
const { app, container } = buildTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
const now = new Date();
const MODULES = [
  'projects',
  'content',
  'network',
  'notifications',
  'search',
  'profiles',
  'opportunities',
  'moderation',
  'privacy',
  'identity',
  'admin', // PP1.13-S01a
];
let a: TestUser; // the person who leaves
let b: TestUser;

const pseudonym = () => pseudonymFor(a.id, container.config.PSEUDONYM_SECRET);
async function purge() {
  for (const eraser of orderedErasers()) {
    await container.tx.run((tx) =>
      eraser.erase(tx, a.id, { pseudonym: pseudonym(), selectedUpdateIds: [], now }),
    );
  }
}

/** Every text column of every table where the value is the person's account ID. */
async function whereIdRemains(id: string): Promise<string[]> {
  // PostgreSQL's schema is `public`; MySQL's is the database itself, quoted with backticks (Y2).
  const mysql = isMysql();
  const columns = mysql
    ? await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
        SELECT table_name AS table_name, column_name AS column_name FROM information_schema.columns
        WHERE table_schema = DATABASE() AND data_type IN ('text', 'varchar')
          AND table_name NOT LIKE '\\_prisma%'`
    : await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND data_type IN ('text', 'character varying')
          AND table_name NOT LIKE '\\_prisma%'`;
  const found: string[] = [];
  const q = mysql ? '`' : '"';
  for (const { table_name: t, column_name: c } of columns) {
    const rows = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM ${q}${t}${q} WHERE ${q}${c}${q} = ${mysql ? '?' : '$1'}`,
      id,
    );
    if (Number(rows[0]?.n ?? 0) > 0) found.push(`${t}.${c}`);
  }
  return found.sort();
}

async function seedEverywhere() {
  await signInAs(app, container, a);
  await prisma.consent.create({
    data: { id: newId(), userId: a.id, kind: 'terms', documentVersion: '1', grantedAt: now },
  });
  await prisma.connection.create({
    data: {
      id: newId(),
      requesterId: a.id,
      addresseeId: b.id,
      pairKey: pairKey(a.id, b.id),
      status: 'accepted',
      createdAt: now,
    },
  });
  const post = newId();
  await prisma.post.create({
    data: { id: post, authorId: b.id, body: 'Hello', category: 'general', createdAt: now },
  });
  await prisma.comment.create({
    data: {
      id: newId(),
      authorId: a.id,
      targetType: 'post',
      targetId: post,
      body: 'Hi',
      createdAt: now,
    },
  });
  await prisma.like.create({
    data: { userId: a.id, targetType: 'post', targetId: post, createdAt: now },
  });
  await prisma.notification.create({
    data: {
      id: newId(),
      userId: b.id,
      type: 'post.liked',
      actorId: a.id,
      createdAt: now,
      lastActivityAt: now,
    },
  });
  await prisma.dataExport.create({
    data: {
      id: newId(),
      userId: a.id,
      status: 'ready',
      storageKey: `exports/${a.id}.zip`,
      requestedAt: now,
      readyAt: now,
      expiresAt: now,
    },
  });
  await prisma.dataSubjectRequest.create({
    data: {
      id: newId(),
      userId: a.id,
      type: 'access',
      details: 'Please send me my data',
      dueAt: now,
      createdAt: now,
    },
  });
  await prisma.userProcessingRestriction.create({
    data: { userId: a.id, reason: 'Objection', appliedBy: b.id, appliedAt: now },
  });
  await prisma.accountDeletion.create({
    data: {
      id: newId(),
      userId: a.id,
      status: 'scheduled',
      requestedAt: now,
      confirmedAt: now,
      purgeAfter: now,
      cancelTokenHash: randomUUID(),
    },
  });
}

beforeEach(async () => {
  await truncateAll(prisma);
  a = await createVerifiedUser(container, { displayName: 'Abebe' });
  b = await createVerifiedUser(container, { displayName: 'Bontu' });
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] the full purge (S02d2)', () => {
  it('the API registers every module in order: projects first, identity last', () => {
    expect(
      allExporters()
        .map((e) => e.module)
        .sort(),
    ).toEqual([...MODULES].sort());
    const order = orderedErasers().map((e) => e.order);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(orderedErasers()).toHaveLength(MODULES.length);
    expect(orderedErasers()[0]!.models).toContain('Project');
    expect(orderedErasers().at(-1)!.models).toContain('User');
  });

  it('removes exports and processing restrictions, keeps requests and the deletion record', async () => {
    await seedEverywhere();
    await purge();
    expect(await prisma.dataExport.count()).toBe(0);
    expect(await prisma.userProcessingRestriction.count()).toBe(0);
    expect(await prisma.dataSubjectRequest.findFirstOrThrow()).toMatchObject({
      userId: pseudonym(),
      details: 'Please send me my data',
    });
    expect(await prisma.accountDeletion.findFirstOrThrow()).toMatchObject({
      userId: a.id,
      cancelTokenHash: null,
    });
  });

  it('leaves the account ID only in the records kept on purpose', async () => {
    await seedEverywhere();
    expect((await whereIdRemains(a.id)).length).toBeGreaterThan(8); // the check sees the data
    await purge();
    expect(await whereIdRemains(a.id)).toEqual([
      'account_deletions.user_id',
      'consents.user_id',
      'users.id',
    ]);
    expect(await whereIdRemains(b.id)).toEqual(
      expect.arrayContaining(['profiles.user_id', 'users.id']),
    );
  });

  it('exports the privacy section: their exports, requests and restriction', async () => {
    await seedEverywhere();
    const part = await allExporters()
      .find((e) => e.module === 'privacy')!
      .export(a.id);
    expect(part.json).toMatchObject({
      dataExports: [{ status: 'ready' }],
      requests: [{ type: 'access', details: 'Please send me my data' }],
      processingRestriction: { reason: 'Objection' },
    });
    expect(JSON.stringify(part)).not.toContain(b.id);
  });
});
