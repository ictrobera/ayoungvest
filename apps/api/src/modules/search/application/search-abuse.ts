// The search abuse log (PP1.9-S02, D-e, D-i): each time someone hits a search limit, the row for
// that account (or hashed IP) and hour gains a hit. Admins list them; P1.11 acts on them (an
// expiring IP block, an account search restriction). Raw IPs are never stored. Rows older than
// SEARCH_ABUSE_RETENTION_DAYS are purged daily.

export type AbuseSubject = { userId: string; ipHash?: never } | { ipHash: string; userId?: never };
export type AbuseRow = {
  id: string;
  userId: string | null;
  displayName: string | null;
  ipHash: string | null;
  tier: string;
  hits: number;
  windowStart: Date;
  lastHitAt: Date;
};

export interface AbuseRepository {
  /** Adds one hit to the subject's row for the hour (creating it). */
  hit(input: {
    id: string;
    subjectKey: string;
    userId: string | null;
    ipHash: string | null;
    tier: string;
    windowStart: Date;
    at: Date;
  }): Promise<void>;
  /** Newest last hit first, after the cursor. */
  list(after: { at: Date; id: string } | null, limit: number): Promise<AbuseRow[]>;
  /** Deletes up to `limit` rows whose hour started before `before`; returns how many. */
  purgeBefore(before: Date, limit: number): Promise<number>;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const BATCH = 500;

export class SearchAbuseLog {
  constructor(
    private readonly deps: {
      repository: AbuseRepository;
      clock: { now(): Date };
      newId: () => string;
      retentionDays: number;
    },
  ) {}

  async record(subject: AbuseSubject, tier: string): Promise<void> {
    const at = this.deps.clock.now();
    const windowStart = new Date(Math.floor(at.getTime() / HOUR_MS) * HOUR_MS);
    await this.deps.repository.hit({
      id: this.deps.newId(),
      subjectKey: subject.userId ? `user:${subject.userId}` : `ip:${subject.ipHash}`,
      userId: subject.userId ?? null,
      ipHash: subject.ipHash ?? null,
      tier,
      windowStart,
      at,
    });
  }

  list(after: { at: Date; id: string } | null, limit: number) {
    return this.deps.repository.list(after, limit);
  }

  /** The daily purge; returns how many rows went. */
  async purge(): Promise<number> {
    const before = new Date(this.deps.clock.now().getTime() - this.deps.retentionDays * DAY_MS);
    let removed = 0;
    for (;;) {
      const count = await this.deps.repository.purgeBefore(before, BATCH);
      removed += count;
      if (count < BATCH) return removed;
    }
  }
}
