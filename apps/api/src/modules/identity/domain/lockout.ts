// Sign-in lockout (PP1.1-S02, ACC-04): after 5 failed attempts within 15 minutes, further
// attempts are refused for 15 minutes. Counting happens in the database counters (S06, PP1.14-H2); this is the rule.

export const LOCKOUT = Object.freeze({ maxFailures: 5, windowSec: 900, lockSec: 900 });

export type LockoutState = 'open' | 'locked';

/** `locked` once the failures in the current window reach the maximum (so the 6th attempt is refused). */
export function evaluateLockout(failuresInWindow: number): LockoutState {
  return failuresInWindow >= LOCKOUT.maxFailures ? 'locked' : 'open';
}
