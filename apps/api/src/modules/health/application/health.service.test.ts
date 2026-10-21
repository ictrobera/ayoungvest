import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Clock } from '../../../shared/domain/clock.js';

import { HealthService } from './health.service.js';
import type { DependencyProbe } from './ports.js';

const ok = (name: DependencyProbe['name']): DependencyProbe => ({ name, check: async () => {} });
const failing = (name: DependencyProbe['name']): DependencyProbe => ({
  name,
  check: async () => {
    throw new Error('connect ECONNREFUSED 10.0.0.5:6379 password=hunter2');
  },
});
const hanging = (name: DependencyProbe['name']): DependencyProbe => ({
  name,
  check: () => new Promise(() => {}),
});

function service(probes: DependencyProbe[], clock: Clock = { now: () => new Date(0) }) {
  const errors: { name: string; error: unknown }[] = [];
  const health = new HealthService({
    probes,
    version: 'v1.2.3',
    clock,
    onProbeError: (name, error) => errors.push({ name, error }),
  });
  return { health, errors };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('HealthService', () => {
  it('reports ok with every check ok', async () => {
    const { health } = service([ok('db'), ok('redis')]);
    expect(await health.check()).toEqual({
      status: 'ok',
      version: 'v1.2.3',
      checks: { db: 'ok', redis: 'ok' },
    });
  });

  it('reports degraded with the failing check down and passes the error only to the hook', async () => {
    const { health, errors } = service([ok('db'), failing('redis')]);
    const result = await health.check();
    expect(result).toEqual({
      status: 'degraded',
      version: 'v1.2.3',
      checks: { db: 'ok', redis: 'down' },
    });
    expect(JSON.stringify(result)).not.toMatch(/ECONNREFUSED|10\.0\.0\.5|hunter2/);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.name).toBe('redis');
  });

  it('counts a hanging probe as down after 1 s', async () => {
    vi.useFakeTimers();
    const { health, errors } = service([ok('db'), hanging('redis')]);
    const pending = health.check();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await pending).toMatchObject({ status: 'degraded', checks: { redis: 'down' } });
    expect(String(errors[0]?.error)).toContain('timed out');
  });

  it('caches the result for 5 s and shares one in-flight check', async () => {
    let now = 0;
    let calls = 0;
    const counting: DependencyProbe = {
      name: 'db',
      check: async () => {
        calls += 1;
      },
    };
    const { health } = service([counting], { now: () => new Date(now) });

    await Promise.all([health.check(), health.check()]);
    expect(calls).toBe(1);
    now = 4_999;
    await health.check();
    expect(calls).toBe(1);
    now = 5_000;
    await health.check();
    expect(calls).toBe(2);
  });
});
