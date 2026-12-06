import type { PrismaClient } from '../../generated/prisma/client.js';

// Short-lived counters and flags in the database (PP1.14-H2, D-618): what Redis held before (rate
// limits, sign-in attempts and locks, once-a-day flags, the email-sent marker). Shared by every
// process of the API. Each change is one conditional statement, so concurrent requests count
// correctly on PostgreSQL and MySQL alike. An expired row counts as absent and is replaced in
// place; `purgeExpired` (the hourly `counters.purge` job) deletes the rest. Times are the real
// clock, as Redis expiries were.

type Db = Pick<PrismaClient, 'counter' | 'cacheEntry' | '$transaction'>;

const prismaCode = (error: unknown) =>
  typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
const isUniqueViolation = (error: unknown) => prismaCode(error) === 'P2002';
const isNotFound = (error: unknown) => prismaCode(error) === 'P2025';

export class DbCounters {
  constructor(
    private readonly prisma: Db,
    private readonly now: () => number = Date.now,
  ) {}

  /** Adds one in a fixed window that starts at the first hit; returns the count and its reset. */
  async hit(key: string, windowMs: number): Promise<{ count: number; resetAt: Date }> {
    for (let attempt = 0; ; attempt += 1) {
      const now = new Date(this.now());
      // The increment returns its own row: inside a transaction the row stays locked until the
      // read (MySQL reads it after the update; PostgreSQL returns it), so each hit sees its count.
      try {
        const row = await this.prisma.$transaction((tx) =>
          tx.counter.update({
            where: { key, expiresAt: { gt: now } },
            data: { count: { increment: 1 } },
          }),
        );
        return { count: row.count, resetAt: row.expiresAt };
      } catch (error) {
        if (!isNotFound(error)) throw error; // none live: start a window below
      }
      const resetAt = new Date(now.getTime() + windowMs);
      const restarted = await this.prisma.counter.updateMany({
        where: { key, expiresAt: { lte: now } },
        data: { count: 1, expiresAt: resetAt },
      });
      if (restarted.count === 1) return { count: 1, resetAt };
      try {
        await this.prisma.counter.create({ data: { key, count: 1, expiresAt: resetAt } });
        return { count: 1, resetAt };
      } catch (error) {
        // Another request created it first: count again (once).
        if (!isUniqueViolation(error) || attempt > 0) throw error;
      }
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
    try {
      await this.prisma.counter.create({ data: { key, count: 1, expiresAt } });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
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
