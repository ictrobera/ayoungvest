import { describe, expect, it } from 'vitest';

import { ApiError, NetworkError } from './api-error';
import { shouldRetry } from './query-client';

// Query retries (PM0.3-S07; offline rule from PR #63).
describe('shouldRetry', () => {
  it('retries server and network errors up to twice', () => {
    const server = new ApiError('INTERNAL_ERROR', 500, 'x');
    expect([0, 1, 2].map((n) => shouldRetry(n, server))).toEqual([true, true, false]);
    expect(shouldRetry(0, new NetworkError(false))).toBe(true);
  });

  it('never retries client errors or while offline', () => {
    expect(shouldRetry(0, new ApiError('PROFILE_NOT_FOUND', 404, 'x'))).toBe(false);
    expect(shouldRetry(0, new NetworkError(true))).toBe(false);
  });
});
