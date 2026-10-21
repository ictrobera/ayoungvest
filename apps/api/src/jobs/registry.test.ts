import { describe, expect, it } from 'vitest';

import { JobRegistry } from './registry.js';

declare module '../shared/application/ports.js' {
  interface JobPayloads {
    'test.registry': { id: string };
  }
}

describe('JobRegistry', () => {
  it('lists registered processors and schedules', () => {
    const registry = new JobRegistry();
    const handler = async () => {};
    registry.process('test.registry', handler, { concurrency: 2 });
    registry.schedule('test.registry', { every: 1_000 }, { id: 'x' });

    expect(registry.processors()).toEqual([
      { name: 'test.registry', handler, options: { concurrency: 2 } },
    ]);
    expect(registry.schedules()).toEqual([
      { name: 'test.registry', spec: { every: 1_000 }, payload: { id: 'x' } },
    ]);
  });

  it('rejects registering the same job name twice', () => {
    const registry = new JobRegistry();
    registry.process('test.registry', async () => {});

    expect(() => registry.process('test.registry', async () => {})).toThrow(
      'Job "test.registry" already has a processor',
    );
  });

  it('rejects a schedule for a job without a processor', () => {
    const registry = new JobRegistry();

    expect(() => registry.schedule('test.registry', { every: 1_000 }, { id: 'x' })).toThrow(
      'Job "test.registry" has no processor',
    );
  });
});
