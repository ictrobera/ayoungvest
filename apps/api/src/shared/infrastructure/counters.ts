import type { PrismaClient } from '../../generated/prisma/client.js';

// Short-lived counters and flags in the database (PP1.14-H2, D-618): what Redis held before (rate
// limits, sign-in attempts and locks, once-a-day flags, the email-sent marker). Shared by every
// process of the API. Each change is one conditional statement, so concurrent requests count
// correctly. An expired row counts as absent and is replaced in place; `purgeExpired` (the hourly
// `counters.purge` job) deletes the rest. Times are the real clock, as Redis expiries were.
// No statement fails on purpose (D-694): a missing row updates none and a taken key inserts none,
// so the log's "prisma error" lines are real failures only.

type Db = Pick<PrismaClient, 'counter' | 'cacheEntry'>;

export class DbCounters {
  constructor(
    private readonly prisma: Db,
    private readonly now: () => number = Date.now,
  ) {}

  /** Adds one in a fixed window that starts at the first hit; returns the count and its reset. */
  async hit(key: string, windowMs: number): Promise<{ count: number; resetAt: Date }> {
    for (let attempt = 0; ; attempt += 1) {
      const now = new Date(this.now());
      // One UPDATE … RETURNING: concurrent hits wait for the row's lock in turn, so each sees its
      // own count; with no live row it returns none.
      const [row] = await this.prisma.counter.updateManyAndReturn({
        where: { key, expiresAt: { gt: now } },
        data: { count: { increment: 1 } },
      });
      if (row) return { count: row.count, resetAt: row.expiresAt };
      const resetAt = new Date(now.getTime() + windowMs);
      const restarted = await this.prisma.counter.updateMany({
        where: { key, expiresAt: { lte: now } },
        data: { count: 1, expiresAt: resetAt },
      });
      if (restarted.count === 1) return { count: 1, resetAt };
      // INSERT … ON CONFLICT DO NOTHING: none when another request created it first.
      const created = await this.prisma.counter.createMany({
        data: { key, count: 1, expiresAt: resetAt },
        skipDuplicates: true,
      });
      if (created.count === 1) return { count: 1, resetAt };
      // Count again, once: the other request's row is live now.
      if (attempt > 0) throw new Error('A counter was created and removed while it was counted');
    }
  }

  /** Takes one back (a refunded request); never below zero. */
  async decrement(key: string): Promise<void> {
    await this.prisma.counter.updateMany({
      where: { key, count: { gt: 0 }, expiresAt: { gt: new Date(this.now()) } },
      data: { count: { decrement: 1 } },
    });
  }

  async clear(...keys: string[]): Promise<void> {
    await this.prisma.counter.deleteMany({ where: { key: { in: keys } } });
  }

  /** Sets a flag for `ttlMs` (replacing an earlier one). */
  async set(key: string, ttlMs: number): Promise<void> {
    const expiresAt = new Date(this.now() + ttlMs);
    await this.prisma.counter.upsert({
      where: { key },
      create: { key, count: 1, expiresAt },
      update: { count: 1, expiresAt },
    });
  }

  /** Sets a flag only if none is live; true when this call set it. */
  async setOnce(key: string, ttlMs: number): Promise<boolean> {
    const now = new Date(this.now());
    const expiresAt = new Date(now.getTime() + ttlMs);
    const replaced = await this.prisma.counter.updateMany({
      where: { key, expiresAt: { lte: now } },
      data: { count: 1, expiresAt },
    });
    if (replaced.count === 1) return true;
    const created = await this.prisma.counter.createMany({
      data: { key, count: 1, expiresAt },
      skipDuplicates: true, // a live flag: none inserted
    });
    return created.count === 1;
  }

  /** Milliseconds until a live key expires, or 0 when there is none. */
  async remainingMs(key: string): Promise<number> {
    const row = await this.prisma.counter.findUnique({ where: { key } });
    return row ? Math.max(0, row.expiresAt.getTime() - this.now()) : 0;
  }

  /** Deletes expired counters and cache entries; returns how many. */
  async purgeExpired(): Promise<number> {
    const now = new Date(this.now());
    const [counters, cache] = await Promise.all([
      this.prisma.counter.deleteMany({ where: { expiresAt: { lte: now } } }),
      this.prisma.cacheEntry.deleteMany({ where: { expiresAt: { lte: now } } }),
    ]);
    return counters.count + cache.count;
  }
}
