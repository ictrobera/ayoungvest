import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PrismaUserActivityRepository } from '../../src/modules/identity/infrastructure/prisma-user-activity.repository.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.1-S09: daily activity (ADM-02 data source). The middleware records after the response is
// sent, so the tests wait for the row instead of expecting it at once.
const { app, container, clock } = buildTestApp();
const { prisma, redis } = container;
const t0 = new Date('2026-01-01T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function rows(userId: string, expected: number, timeoutMs = 5_000) {
  const start = Date.now();
  let found = await prisma.userActivityDay.findMany({ where: { userId }, orderBy: { day: 'asc' } });
  while (found.length < expected && Date.now() - start < timeoutMs) {
    await sleep(25);
    found = await prisma.userActivityDay.findMany({ where: { userId }, orderBy: { day: 'asc' } });
  }
  await sleep(200); // nothing more arrives
  return prisma.userActivityDay.findMany({ where: { userId }, orderBy: { day: 'asc' } });
}

async function clearFlags() {
  const keys = await redis.keys('activity:*');
  if (keys.length > 0) await redis.del(...keys);
}

beforeEach(async () => {
  await truncateAll(prisma);
  await clearFlags();
  clock.set(t0);
});
afterAll(async () => {
  await clearFlags();
  await prisma.$disconnect();
  redis.disconnect();
});

describe('daily activity (PP1.1-S09)', () => {
  it('[ADM-02] three requests on one day → one row; the next UTC day → a second row', async () => {
    const user = await createVerifiedUser(container);
    const client = await signInAs(app, container, user);
    for (let i = 0; i < 3; i += 1) await client.agent.get('/api/v1/auth/session').expect(200);
    expect((await rows(user.id, 1)).map((r) => r.day)).toEqual(['2026-01-01']);

    clock.set(new Date(t0.getTime() + DAY));
    await client.agent.get('/api/v1/auth/session').expect(200);
    expect((await rows(user.id, 2)).map((r) => r.day)).toEqual(['2026-01-01', '2026-01-02']);
  });

  it('visitors and health checks record nothing', async () => {
    const user = await createVerifiedUser(container);
    const client = await signInAs(app, container, user);
    await request(app).get('/api/v1/auth/session').expect(200);
    await client.agent.get('/api/v1/health/live');
    await sleep(300);
    expect(await prisma.userActivityDay.count()).toBe(0);
  });

  it('a lost Redis flag still leaves one row: the write is idempotent', async () => {
    const user = await createVerifiedUser(container);
    const client = await signInAs(app, container, user);
    await client.agent.get('/api/v1/auth/session').expect(200);
    expect(await rows(user.id, 1)).toHaveLength(1);
    await clearFlags(); // as if Redis had restarted
    await client.agent.get('/api/v1/auth/session').expect(200);
    await sleep(300);
    expect(await rows(user.id, 1)).toHaveLength(1);
  });

  it('two writes of the same day, in parallel, leave one row', async () => {
    const user = await createVerifiedUser(container);
    const repo = new PrismaUserActivityRepository(prisma);
    await Promise.all([
      repo.recordDay(user.id, '2026-01-01'),
      repo.recordDay(user.id, '2026-01-01'),
    ]);
    expect(await prisma.userActivityDay.count({ where: { userId: user.id } })).toBe(1);
  });

  it('an account deleted before the write leaves nothing and raises nothing', async () => {
    const repo = new PrismaUserActivityRepository(prisma);
    await expect(
      repo.recordDay('01890000-0000-7000-8000-000000000000', '2026-01-01'),
    ).resolves.toBeUndefined();
    expect(await prisma.userActivityDay.count()).toBe(0);
  });
});
