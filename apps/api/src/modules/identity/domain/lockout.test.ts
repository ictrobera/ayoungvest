import { describe, expect, it } from 'vitest';

import { evaluateLockout, LOCKOUT } from './lockout.js';

describe('lockout (PP1.1-S02, ACC-04)', () => {
  it('5 failures in 15 minutes lock sign-in for 15 minutes', () => {
    expect(LOCKOUT).toEqual({ maxFailures: 5, windowSec: 900, lockSec: 900 });
  });

  it('4 failures: still open; 5 failures: locked, so the 6th attempt is the first refused', () => {
    expect(evaluateLockout(0)).toBe('open');
    expect(evaluateLockout(4)).toBe('open');
    expect(evaluateLockout(5)).toBe('locked');
    expect(evaluateLockout(6)).toBe('locked');
  });
});
