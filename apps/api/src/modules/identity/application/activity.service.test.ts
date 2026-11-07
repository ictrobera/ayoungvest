import { describe, expect, it, vi } from 'vitest';

import { ActivityService } from './activity.service.js';

// Daily activity (PP1.1-S09, ADM-02, A-7): one row per member per UTC day; Redis keeps the
// database to one write a day, and a Redis outage falls back to the idempotent upsert.
function setup(setOnce: () => Promise<boolean | null>, now = '2026-01-01T23:59:59.000Z') {
  const flags = { setOnce: vi.fn(setOnce) };
  const activity = { recordDay: vi.fn(async () => {}) };
  const service = new ActivityService({ flags, activity, clock: { now: () => new Date(now) } });
  return { service, flags, activity };
}

describe('ActivityService (PP1.1-S09)', () => {
  it('the first request of a UTC day writes the day', async () => {
    const { service, flags, activity } = setup(async () => true);
    await service.record('u1');
    expect(flags.setOnce).toHaveBeenCalledWith('activity:u1:2026-01-01', 172_800);
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-01');
  });

  it('later requests that day skip the database', async () => {
    const { service, activity } = setup(async () => false);
    await service.record('u1');
    expect(activity.recordDay).not.toHaveBeenCalled();
  });

  it('with Redis unavailable it still writes (the upsert is idempotent)', async () => {
    const { service, activity } = setup(async () => null);
    await service.record('u1');
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-01');
  });

  it('the day is the UTC date, whatever the local time zone (A-7)', async () => {
    const { service, activity } = setup(async () => true, '2026-01-02T00:00:00.000Z');
    await service.record('u1');
    expect(activity.recordDay).toHaveBeenCalledWith('u1', '2026-01-02');
  });
});
