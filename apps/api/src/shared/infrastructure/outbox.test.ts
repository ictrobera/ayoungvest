import { describe, expect, it } from 'vitest';

import { OutboxHandlerRegistry, retryDelayMs, truncateError } from './outbox.js';

declare module '../application/events.js' {
  interface DomainEventMap {
    'unit.happened': { n: number };
  }
}

describe('OutboxHandlerRegistry', () => {
  it('keeps several handlers per type in registration order', () => {
    const registry = new OutboxHandlerRegistry();
    const first = async () => {};
    const second = async () => {};
    registry.on('unit.happened', first);
    registry.on('unit.happened', second);

    expect(registry.handlersFor('unit.happened')).toEqual([first, second]);
    expect(registry.handlersFor('other')).toEqual([]);
  });
});

describe('truncateError', () => {
  it('keeps the message and cuts it at 2,000 characters', () => {
    expect(truncateError(new Error('boom'))).toBe('boom');
    expect(truncateError('x'.repeat(2_500))).toHaveLength(2_000);
  });
});

describe('retryDelayMs', () => {
  it('doubles per attempt, caps at 10 minutes and applies ±20 % jitter', () => {
    const exact = () => 0.5;
    expect([1, 2, 3, 9, 10, 20].map((n) => retryDelayMs(n, exact))).toEqual([
      2_000, 4_000, 8_000, 512_000, 600_000, 600_000,
    ]);
    expect(retryDelayMs(1, () => 0)).toBe(1_600);
    expect(retryDelayMs(1, () => 1)).toBe(2_400);
  });
});
