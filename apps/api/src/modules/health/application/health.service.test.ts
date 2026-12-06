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
  const recovered: string[] = [];
  const health = new HealthService({
    probes,
    version: 'v1.2.3',
    clock,
    onProbeDown: (name, error) => errors.push({ name, error }),
    onProbeRecovered: (name) => recovered.push(name),
  });
  return { health, errors, recovered };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('HealthService', () => {
  it('reports ok with every check ok', async () => {
    const { health } = service([ok('db'), ok('storage')]);
    expect(await health.check()).toEqual({
      status: 'ok',
      version: 'v1.2.3',
      checks: { db: 'ok', storage: 'ok' },
    });
  });

  it('reports degraded with the failing check down and passes the error only to the hook', async () => {
    const { health, errors } = service([ok('db'), failing('storage')]);
    const result = await health.check();
    expect(result).toEqual({
      status: 'degraded',
      version: 'v1.2.3',
      checks: { db: 'ok', storage: 'down' },
    });
    expect(JSON.stringify(result)).not.toMatch(/ECONNREFUSED|10\.0\.0\.5|hunter2/);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.name).toBe('storage');
  });

  it('counts a hanging probe as down after 1 s', async () => {
    vi.useFakeTimers();
    const { health, errors } = service([ok('db'), hanging('storage')]);
    const pending = health.check();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await pending).toMatchObject({ status: 'degraded', checks: { storage: 'down' } });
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

  it('reports a failure only on ok → down or once a minute while down, and reports recovery', async () => {
    let now = 0;
    let up = true;
    const flaky: DependencyProbe = {
      name: 'storage',
      check: async () => {
        if (!up) throw new Error('down');
      },
    };
    const { health, errors, recovered } = service([flaky], { now: () => new Date(now) });
    const at = async (ms: number) => {
      now = ms;
      await health.check();
    };

    await at(0); // ok: nothing reported
    up = false;
    await at(5_000); // ok → down: reported
    await at(10_000); // still down, < 1 min: silent
    await at(60_000); // still down, 55 s since report: silent
    await at(65_000); // still down, 60 s since report: reported again
    up = true;
    await at(70_000); // down → ok: recovery reported
    await at(75_000); // still ok: silent

    expect(errors.map((e) => e.name)).toEqual(['storage', 'storage']);
    expect(recovered).toEqual(['storage']);
  });
});
