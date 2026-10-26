import type { ErrorCode } from '@ayoungvest/shared';

// API errors (PM0.3-S07): the plan §2.1 envelope as an Error, plus network failures.

export class ApiError extends Error {
  override readonly name: string = 'ApiError';

  constructor(
    readonly code: ErrorCode | string,
    readonly status: number,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly requestId?: string,
    /** From `Retry-After` on 429 responses. */
    readonly retryAfterSec?: number,
  ) {
    super(message);
  }
}

/** The request never got a response: offline, DNS, connection refused (status 0). */
export class NetworkError extends ApiError {
  override readonly name: string = 'NetworkError';

  constructor(offline: boolean, options?: { cause?: unknown }) {
    super(offline ? 'OFFLINE' : 'NETWORK_ERROR', 0, offline ? 'Offline' : 'Network error');
    if (options?.cause !== undefined) this.cause = options.cause;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;
