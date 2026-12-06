import type { DbCounters } from '../../../shared/infrastructure/counters.js';
import type { DailyFlags } from '../application/ports.js';

// Once-a-day flags on the database counters (PP1.14-H2; before: Redis, PP1.1-S09). Any error
// answers null, so the caller falls back to its idempotent database write.
export class DbDailyFlags implements DailyFlags {
  constructor(private readonly counters: DbCounters) {}

  async setOnce(key: string, ttlSec: number): Promise<boolean | null> {
    try {
      return await this.counters.setOnce(key, ttlSec * 1000);
    } catch {
      return null;
    }
  }
}
