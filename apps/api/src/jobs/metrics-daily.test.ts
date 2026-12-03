import { describe, expect, it, vi } from 'vitest';

import { metricsDailyProcessor, metricsDailySchedule } from './metrics-daily.js';

// PP1.13-S02a: the nightly run recomputes the two previous reporting days; a payload range wins.
function setup(now: string) {
  const materializer = { materialize: vi.fn(async () => 42) };
  const run = metricsDailyProcessor({
    materializer,
    clock: { now: () => new Date(now) },
    reportingTz: 'Africa/Addis_Ababa',
    logger: { info: vi.fn() } as never,
  });
  return { materializer, run };
}

describe('metrics.daily (PP1.13-S02a)', () => {
  it('at 02:30 EAT recomputes the two days before, counted in EAT', async () => {
    // 23:30 UTC on 1 December is already 02:30 on 2 December in Addis Ababa.
    const { materializer, run } = setup('2026-12-01T23:30:00Z');
    await run({}, {} as never);
    expect(materializer.materialize).toHaveBeenCalledWith('2026-11-30', '2026-12-01');
  });

  it('a backfill payload recomputes its own range', async () => {
    const { materializer, run } = setup('2026-12-01T23:30:00Z');
    await run({ from: '2026-11-01', to: '2026-11-30' }, {} as never);
    expect(materializer.materialize).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
  });

  it('is scheduled in the reporting zone', () => {
    expect(metricsDailySchedule('Africa/Addis_Ababa')).toEqual({
      pattern: '30 2 * * *',
      tz: 'Africa/Addis_Ababa',
    });
  });
});
