import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { ConflictError } from '../../src/shared/application/errors.js';
import { newId } from '../../src/shared/domain/ids.js';
import { asPrismaTx } from '../../src/shared/infrastructure/prisma.js';
import { buildTestApp } from '../helpers/app.js';
import { truncateAll } from '../helpers/db.js';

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
    const [{ count }] = await prisma.$queryRawUnsafe<[{ count: bigint }]>(
      'SELECT count(*)::bigint AS count FROM _prisma_migrations',
    );
    expect(Number(count)).toBeGreaterThan(0);
  });
});

describe('FakeClock', () => {
  it('advances deterministically', () => {
    const start = clock.now().getTime();
    clock.advance(1_500);
    expect(clock.now().getTime() - start).toBe(1_500);
  });
});
