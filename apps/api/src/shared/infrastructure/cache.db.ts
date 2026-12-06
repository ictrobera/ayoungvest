import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Cache } from '../application/ports.js';

// The Cache port on the database (PP1.14-H2, D-618; before: Redis, PP1.3-S07). Shared by every
// process, so a `del` after a change (a block, a setting) is seen by all of them. An error is a
// miss, so the cache never breaks a page. Expired rows count as misses; the hourly
// `counters.purge` job deletes them. Times are the real clock, as Redis expiries were.
export class DbCache implements Cache {
  constructor(
    private readonly prisma: Pick<PrismaClient, 'cacheEntry'>,
    private readonly now: () => number = Date.now,
  ) {}

  async get<T>(key: string): Promise<T | null> {
    try {
      const row = await this.prisma.cacheEntry.findUnique({ where: { key } });
      return row && row.expiresAt.getTime() > this.now() ? (row.value as T) : null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    const expiresAt = new Date(this.now() + ttlSec * 1000);
    // JSON round trip: the stored value is what a reader gets back (no Dates or undefined).
    const json = JSON.parse(JSON.stringify(value ?? null)) as object;
    try {
      await this.prisma.cacheEntry.upsert({
        where: { key },
        create: { key, value: json, expiresAt },
        update: { value: json, expiresAt },
      });
    } catch {
      // fail open
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.prisma.cacheEntry.deleteMany({ where: { key } });
    } catch {
      // fail open
    }
  }
}
