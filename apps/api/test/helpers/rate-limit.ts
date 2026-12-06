import type { PrismaClient } from '../../src/generated/prisma/client.js';

// Counters and cache entries live in the database since PP1.14-H2 (they were in Redis).

/** Deletes the counters whose keys start with any of the prefixes. */
export async function clearCounters(prisma: PrismaClient, ...prefixes: string[]): Promise<void> {
  await prisma.counter.deleteMany({
    where: { OR: prefixes.map((prefix) => ({ key: { startsWith: prefix } })) },
  });
}

/** Deletes the cache entries whose keys start with any of the prefixes. */
export async function clearCacheEntries(
  prisma: PrismaClient,
  ...prefixes: string[]
): Promise<void> {
  await prisma.cacheEntry.deleteMany({
    where: { OR: prefixes.map((prefix) => ({ key: { startsWith: prefix } })) },
  });
}

/** Deletes every rate-limit counter (`rl:`, `rlc:`) so one test file's requests don't carry over. */
export async function clearRateLimitKeys(prisma: PrismaClient): Promise<void> {
  await clearCounters(prisma, 'rl:', 'rlc:');
}
