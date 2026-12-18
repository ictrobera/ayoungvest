import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { ConflictError } from '../../src/shared/application/errors.js';
import { newId } from '../../src/shared/domain/ids.js';
import { asPrismaTx } from '../../src/shared/infrastructure/prisma.js';
import { buildTestApp } from '../helpers/app.js';
import { isMysql, ownerDb, truncateAll } from '../helpers/db.js';

const { container, clock } = buildTestApp();
const { prisma, tx } = container;

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('TransactionRunner (real PostgreSQL)', () => {
  it('commits rows written inside run()', async () => {
    const id = newId();
    await tx.run((t) =>
      asPrismaTx(t).outboxEvent.create({ data: { id, type: 'test.created', payload: { n: 1 } } }),
    );
    expect(await prisma.outboxEvent.findUnique({ where: { id } })).toMatchObject({
      id,
      attempts: 0,
    });
  });

  it('rolls back on error and keeps the domain error class', async () => {
    const id = newId();
    const failing = tx.run(async (t) => {
      await asPrismaTx(t).outboxEvent.create({ data: { id, type: 'test.created', payload: {} } });
      throw new ConflictError();
    });
    await expect(failing).rejects.toBeInstanceOf(ConflictError);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });
});

describe('truncateAll', () => {
  it('empties outbox_events and keeps _prisma_migrations', async () => {
    await prisma.outboxEvent.create({ data: { id: newId(), type: 't', payload: {} } });
    await truncateAll(prisma);
    expect(await prisma.outboxEvent.count()).toBe(0);
    // The app role can't read the migration history (D-251), so ask as the owner when there is one.
    const sql = isMysql()
      ? 'SELECT COUNT(*) AS count FROM _prisma_migrations'
      : 'SELECT count(*)::bigint AS count FROM _prisma_migrations';
    const owner = ownerDb();
    const count = owner
      ? (await owner.query<{ count: string }>(sql)).rows[0]!.count
      : (await prisma.$queryRawUnsafe<[{ count: bigint }]>(sql))[0].count;
    expect(Number(count)).toBeGreaterThan(0);
  });

  it('keeps the audit chain head and resets it to the genesis (PP1.2-S01)', async () => {
    await prisma.auditChainHead.update({
      where: { id: 1 },
      data: { lastSeq: 9n, lastHash: 'f'.repeat(64) },
    });
    await truncateAll(prisma);
    expect(await prisma.auditChainHead.findUniqueOrThrow({ where: { id: 1 } })).toMatchObject({
      lastSeq: 0n,
      lastHash: '0'.repeat(64),
    });
  });
});

describe('FakeClock', () => {
  it('advances deterministically', () => {
    const start = clock.now().getTime();
    clock.advance(1_500);
    expect(clock.now().getTime() - start).toBe(1_500);
  });
});
