import { describe, expect, it, vi } from 'vitest';

import { ActivityService } from './activity.service.js';

// Daily activity (PP1.1-S09, ADM-02): one row per member per day; a daily flag keeps the database to one
// write a day, and a flag-store failure falls back to the idempotent upsert. Since PP1.13-S01a (D-559) the
// day is taken in REPORTING_TZ (Addis Ababa, UTC+3 here) and the row keeps the first request's
// instant and the zone.
const TZ = 'Africa/Addis_Ababa';
function setup(setOnce: () => Promise<boolean | null>, now = '2026-01-01T20:59:59.000Z') {
  const flags = { setOnce: vi.fn(setOnce) };
  const activity = { recordDay: vi.fn(async () => {}) };
  const service = new ActivityService({
    flags,
    activity,
    clock: { now: () => new Date(now) },
    reportingTz: TZ,
  });
  return { service, flags, activity };
}

describe('ActivityService (PP1.1-S09, PP1.13-S01a)', () => {
  it('the first request of a reporting day writes the day, its first instant and the zone', async () => {
    const { service, flags, activity } = setup(async () => true);
    await service.record('u1');
    expect(flags.setOnce).toHaveBeenCalledWith('activity:u1:2026-01-01', 172_800);
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-01', {
      firstSeenAt: new Date('2026-01-01T20:59:59.000Z'),
      reportingTz: TZ,
    });
  });

  it('later requests that day skip the database', async () => {
    const { service, activity } = setup(async () => false);
    await service.record('u1');
    expect(activity.recordDay).not.toHaveBeenCalled();
  });

  it('with the flag store unavailable it still writes (the upsert is idempotent)', async () => {
    const { service, activity } = setup(async () => null);
    await service.record('u1');
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-01', expect.anything());
  });

  it('the day follows the reporting zone: 21:00 UTC is already the next day in Addis Ababa', async () => {
    const { service, activity } = setup(async () => true, '2026-01-01T21:00:00.000Z');
    await service.record('u1');
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-02', expect.anything());
  });
});
