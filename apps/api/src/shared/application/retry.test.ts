import { describe, expect, it, vi } from 'vitest';

import { isConnectionError, withRetries } from './retry.js';

// D-566: start-up tasks retry when the database connection was too slow, and only then.
const p2028 = Object.assign(new Error('Unable to start a transaction in the given time'), {
  code: 'P2028',
});
const options = (overrides = {}) => ({
  attempts: 3,
  delayMs: 15_000,
  retryable: isConnectionError,
  sleep: vi.fn(async () => {}),
  onRetry: vi.fn(),
  ...overrides,
});

describe('withRetries', () => {
  it('retries a connection timeout and returns the later success', async () => {
    const task = vi.fn().mockRejectedValueOnce(p2028).mockResolvedValueOnce('ok');
    const o = options();
    await expect(withRetries(task, o)).resolves.toBe('ok');
    expect(task).toHaveBeenCalledTimes(2);
    expect(o.sleep).toHaveBeenCalledWith(15_000);
    expect(o.onRetry).toHaveBeenCalledWith(p2028, 1);
  });

  it('gives up after the last attempt with the last error', async () => {
    const task = vi.fn().mockRejectedValue(p2028);
    await expect(withRetries(task, options())).rejects.toBe(p2028);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('does not retry other errors', async () => {
    const other = Object.assign(new Error('unique'), { code: 'P2002' });
    const task = vi.fn().mockRejectedValue(other);
    await expect(withRetries(task, options())).rejects.toBe(other);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('knows the connection error codes', () => {
    expect(isConnectionError(p2028)).toBe(true);
    expect(isConnectionError({ code: 'P2024' })).toBe(true);
    expect(isConnectionError(new Error('x'))).toBe(false);
    expect(isConnectionError(null)).toBe(false);
  });
});
