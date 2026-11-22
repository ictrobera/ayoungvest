import { ErrorCode } from '@ayoungvest/shared';
import i18next from 'i18next';
import { beforeAll, describe, expect, it } from 'vitest';

import errors from '../../../../../packages/shared/locales/en/errors.json';

import { ApiError, NetworkError } from './api-error';
import { errorMessage, errorMessageKey } from './error-messages';
import { createQueryClient } from './query-client';

// Error messages and retry policy (PM0.3-S07, UI-03, C-7).

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    resources: { en: { errors } },
    interpolation: { escapeValue: false },
  });
});

describe('error messages', () => {
  it('every M0.2 ErrorCode, NETWORK_ERROR and OFFLINE has an English message', () => {
    const missing = [...Object.values(ErrorCode), 'NETWORK_ERROR', 'OFFLINE'].filter(
      (code) => typeof (errors as Record<string, string>)[code] !== 'string',
    );
    expect(missing).toEqual([]);
  });

  it('maps codes to keys; unknown codes and non-API errors get the general message', () => {
    expect(errorMessageKey(new ApiError('ROUTE_NOT_FOUND', 404, 'x'))).toBe(
      'errors:ROUTE_NOT_FOUND',
    );
    expect(errorMessageKey(new ApiError('UPSTREAM_UNAVAILABLE', 502, 'x'))).toBe(
      'errors:INTERNAL_ERROR',
    );
    // The relay's answer while the API's host can't serve it (D-421).
    expect(
      errorMessageKey(new ApiError('SERVICE_UNAVAILABLE', 503, 'x', { upstreamStatus: 429 })),
    ).toBe('errors:SERVICE_UNAVAILABLE');
    expect(errorMessageKey(new Error('boom'))).toBe('errors:INTERNAL_ERROR');
    expect(errorMessageKey(new NetworkError(false))).toBe('errors:NETWORK_ERROR');
    expect(errorMessageKey(new NetworkError(true))).toBe('errors:OFFLINE');
  });

  it('rate limits say how long to wait when Retry-After is known', () => {
    const message = errorMessage(new ApiError('RATE_LIMITED', 429, 'x', undefined, 'r', 30));
    expect(message).toEqual({ key: 'errors:RATE_LIMITED_RETRY', values: { count: 30 } });
    expect(i18n.t(message.key, message.values ?? {})).toBe(
      'Too many attempts. Please try again in 30 seconds.',
    );
    expect(i18n.t('errors:RATE_LIMITED_RETRY', { count: 1 })).toBe(
      'Too many attempts. Please try again in 1 second.',
    );
    expect(errorMessageKey(new ApiError('RATE_LIMITED', 429, 'x'))).toBe('errors:RATE_LIMITED');
  });

  it('messages never show technical codes or status numbers', () => {
    for (const text of Object.values(errors)) {
      expect(text).not.toMatch(/[A-Z]{3,}_[A-Z_]+|\b\d{3}\b/);
    }
  });
});

describe('query retry policy', () => {
  const retry = createQueryClient().getDefaultOptions().queries!.retry as (
    count: number,
    error: unknown,
  ) => boolean;

  it('never retries 4xx; retries 5xx and network errors up to twice', () => {
    expect(retry(0, new ApiError('NOT_FOUND', 404, 'x'))).toBe(false);
    expect(retry(0, new ApiError('VALIDATION_FAILED', 422, 'x'))).toBe(false);
    expect(retry(0, new ApiError('INTERNAL_ERROR', 503, 'x'))).toBe(true);
    expect(retry(1, new NetworkError(false))).toBe(true);
    expect(retry(2, new ApiError('INTERNAL_ERROR', 503, 'x'))).toBe(false);
  });

  it('mutations never retry', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });
});
