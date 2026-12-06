import { reportingDay } from '../../../shared/domain/reporting-time.js';

import type { DailyFlags, UserActivityRepository } from './ports.js';

// Daily activity (PP1.1-S09, ADM-02 data source): one `user_activity_days` row per member per day in
// REPORTING_TZ (PP1.13-S01a; UTC days before), with the first request's instant and the zone. A daily flag (the database counters, PP1.14-H2) lets only the first request of a day reach the database; when Redis is
// unavailable every request writes, which is safe because the write ignores duplicates.

const FLAG_TTL_SEC = 2 * 24 * 60 * 60; // two days, so the flag outlives its UTC day everywhere

export class ActivityService {
  constructor(
    private readonly deps: {
      flags: DailyFlags;
      activity: UserActivityRepository;
      clock: { now(): Date };
      /** REPORTING_TZ (PP1.13-S01a). */
      reportingTz: string;
    },
  ) {}

  async record(userId: string): Promise<void> {
    const now = this.deps.clock.now();
    const day = reportingDay(now, this.deps.reportingTz);
    const first = await this.deps.flags.setOnce(`activity:${userId}:${day}`, FLAG_TTL_SEC);
    if (first === false) return;
    await this.deps.activity.recordDay(userId, day, {
      firstSeenAt: now,
      reportingTz: this.deps.reportingTz,
    });
  }
}
