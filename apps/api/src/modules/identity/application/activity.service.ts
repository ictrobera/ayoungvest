import type { DailyFlags, UserActivityRepository } from './ports.js';

// Daily activity (PP1.1-S09, ADM-02 data source): one `user_activity_days` row per member per UTC
// day (A-7). A Redis flag lets only the first request of a day reach the database; when Redis is
// unavailable every request writes, which is safe because the write ignores duplicates.

const FLAG_TTL_SEC = 2 * 24 * 60 * 60; // two days, so the flag outlives its UTC day everywhere

export class ActivityService {
  constructor(
    private readonly deps: {
      flags: DailyFlags;
      activity: UserActivityRepository;
      clock: { now(): Date };
    },
  ) {}

  async record(userId: string): Promise<void> {
    const day = this.deps.clock.now().toISOString().slice(0, 10); // UTC "YYYY-MM-DD"
    const first = await this.deps.flags.setOnce(`activity:${userId}:${day}`, FLAG_TTL_SEC);
    if (first === false) return;
    await this.deps.activity.recordDay(userId, day);
  }
}
