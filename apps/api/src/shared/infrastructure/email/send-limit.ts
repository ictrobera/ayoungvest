import type { PrismaClient } from '../../../generated/prisma/client.js';

// The hourly email limit (PP1.14-Y4, D-662). Yegara's mail server sends at most 150 emails an
// hour for the account; we stay at MAIL_HOURLY_LIMIT (120) in any 60 minutes, counted by every
// process together. Each email takes one of `limit` slots, a row in `counters` that stays taken
// for an hour; taking one is a single conditional statement (an expired row moved on, or a new
// row whose key is unique), so two processes can never take the same slot, on PostgreSQL and
// MySQL alike. A sliding hour, not the clock hour: two halves of two clock hours can't add up
// to more than the limit. A sixth of the slots is kept for account-security emails (D-663).

type Db = Pick<PrismaClient, 'counter'>;

const PREFIX = 'mail:slot:';
const HOUR_MS = 60 * 60_000;

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';

export class MailSendLimit {
  /** Slots only account-security emails may take. */
  readonly reserved: number;

  constructor(
    private readonly prisma: Db,
    readonly limit: number,
    private readonly now: () => number = Date.now,
  ) {
    this.reserved = Math.floor(limit / 6);
  }

  /**
   * Takes a slot for one email, or returns false when the hour's are used up (for other emails:
   * when only the reserved ones are left). A taken slot counts even if the send then fails.
   */
  async take(security: boolean): Promise<boolean> {
    const now = new Date(this.now());
    const used = new Set(
      (
        await this.prisma.counter.findMany({
          where: { key: { startsWith: PREFIX }, expiresAt: { gt: now } },
          select: { key: true },
        })
      ).map((row) => row.key),
    );
    const free = Array.from({ length: this.limit }, (_, n) => `${PREFIX}${n}`).filter(
      (key) => !used.has(key),
    );
    // Approximate under concurrency (two processes may both see the last free one beyond the
    // reserve); the limit itself is exact, since each slot is taken by one statement.
    if (free.length <= (security ? 0 : this.reserved)) return false;
    const expiresAt = new Date(now.getTime() + HOUR_MS);
    for (const key of free) {
      const moved = await this.prisma.counter.updateMany({
        where: { key, expiresAt: { lte: now } },
        data: { count: 1, expiresAt },
      });
      if (moved.count === 1) return true;
      try {
        await this.prisma.counter.create({ data: { key, count: 1, expiresAt } });
        return true;
      } catch (error) {
        if (!isUniqueViolation(error)) throw error; // another process took it: try the next
      }
    }
    return false;
  }

  /** Slots in use now (for the smoke check and tests). */
  async used(): Promise<number> {
    return this.prisma.counter.count({
      where: { key: { startsWith: PREFIX }, expiresAt: { gt: new Date(this.now()) } },
    });
  }
}
