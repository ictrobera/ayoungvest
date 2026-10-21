import { describe, expect, it } from 'vitest';

import { Lifecycle } from './lifecycle.js';

describe('Lifecycle', () => {
  it('runs shutdown hooks in reverse registration order', async () => {
    const calls: string[] = [];
    const lifecycle = new Lifecycle();
    lifecycle.onShutdown('db', () => void calls.push('db'));
    lifecycle.onShutdown('http', async () => void calls.push('http'));
    await lifecycle.shutdown();
    expect(calls).toEqual(['http', 'db']);
  });

  it('keeps running the other hooks when one throws, and reports the failure', async () => {
    const calls: string[] = [];
    const lifecycle = new Lifecycle();
    lifecycle.onShutdown('a', () => void calls.push('a'));
    lifecycle.onShutdown('b', () => {
      throw new Error('boom');
    });
    lifecycle.onShutdown('c', () => void calls.push('c'));
    const result = await lifecycle.shutdown();
    expect(calls).toEqual(['c', 'a']);
    expect(result.failed).toEqual(['b']);
  });

  it('rejects when the hooks take longer than the timeout', async () => {
    const lifecycle = new Lifecycle();
    lifecycle.onShutdown('slow', () => new Promise((resolve) => setTimeout(resolve, 1_000)));
    await expect(lifecycle.shutdown(20)).rejects.toThrow(/timed out/);
  });

  it('runs the hooks only once even if shutdown is called twice', async () => {
    let count = 0;
    const lifecycle = new Lifecycle();
    lifecycle.onShutdown('once', () => void count++);
    await Promise.all([lifecycle.shutdown(), lifecycle.shutdown()]);
    expect(count).toBe(1);
  });
});
