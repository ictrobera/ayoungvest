import { describe, expect, it } from 'vitest';

import { cronTickBudgetMs } from './runner.js';

describe('cronTickBudgetMs (D-670)', () => {
  it('runs a cron tick for a minute less than the interval', () => {
    expect(cronTickBudgetMs(5)).toBe(4 * 60_000);
    expect(cronTickBudgetMs(15)).toBe(14 * 60_000);
  });

  it('keeps at least 50 seconds for a tick every minute', () => {
    expect(cronTickBudgetMs(1)).toBe(50_000);
  });
});
