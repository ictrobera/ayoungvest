import { errorEnvelopeSchema } from '@ayoungvest/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, NetworkError } from './api-error';
import { apiFetch, isErrorEnvelope, setUnauthorizedHandler } from './client';
import { keys } from './keys';
import { queryClient } from './query-client';

// The API client (PM0.3-S07) against a stubbed fetch.

type Call = { url: string; init: RequestInit };
let calls: Call[];

function respond(status: number, body?: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const text =
        body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
      return new Response(text, { status, headers });
    }),
  );
}

const envelope = (code: string, extra: Record<string, unknown> = {}) => ({
  error: { code, message: 'server text', requestId: 'req-1', ...extra },
});

beforeEach(() => {
  calls = [];
  queryClient.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe('apiFetch requests', () => {
  it('always sends cookies and asks for JSON, under /api/v1', async () => {
    respond(200, { data: { status: 'ok' } });
    await apiFetch('/health');
    expect(calls[0]!.url).toBe('/api/v1/health');
    expect(calls[0]!.init.credentials).toBe('include');
    expect(calls[0]!.init.headers).toMatchObject({ Accept: 'application/json' });
  });

  it('adds X-CSRF-Token on mutations when the session has one, never on GET', async () => {
    queryClient.setQueryData(keys.session(), { user: null, csrfToken: 'tok-1' });
    respond(200, { data: {} });
    await apiFetch('/things', { method: 'POST', body: { a: 1 } });
    await apiFetch('/things');
    expect(calls[0]!.init.headers).toMatchObject({
      'X-CSRF-Token': 'tok-1',
      'Content-Type': 'application/json',
    });
    expect(calls[0]!.init.body).toBe('{"a":1}');
    expect(calls[1]!.init.headers).not.toHaveProperty('X-CSRF-Token');
  });

  it('sends no CSRF header when the session has no token', async () => {
    queryClient.setQueryData(keys.session(), { user: null, csrfToken: null });
    respond(204);
    await apiFetch('/things/1', { method: 'DELETE' });
    expect(calls[0]!.init.headers).not.toHaveProperty('X-CSRF-Token');
  });
});

describe('apiFetch responses', () => {
  it('unwraps { data }, keeps list responses whole, and returns undefined for 204', async () => {
    respond(200, { data: { status: 'ok' } });
    expect(await apiFetch('/health')).toEqual({ status: 'ok' });
    respond(200, { data: [1, 2], nextCursor: 'c2' });
    expect(await apiFetch('/list')).toEqual({ data: [1, 2], nextCursor: 'c2' });
    respond(204);
    expect(await apiFetch('/x', { method: 'DELETE' })).toBeUndefined();
  });

  it('validates with a schema in dev/test builds', async () => {
    respond(200, { data: { n: 'x' } });
    const schema = { parse: vi.fn((value: unknown) => value as { n: string }) };
    await apiFetch('/x', { schema });
    expect(schema.parse).toHaveBeenCalledWith({ n: 'x' });
  });

  it('turns an error envelope into ApiError with code, status, details and requestId', async () => {
    respond(404, envelope('ROUTE_NOT_FOUND', { details: { path: '/x' } }));
    const error = await apiFetch('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'ROUTE_NOT_FOUND',
      status: 404,
      requestId: 'req-1',
      details: { path: '/x' },
    });
  });

  it('reads Retry-After on 429', async () => {
    respond(429, envelope('RATE_LIMITED'), { 'Retry-After': '42' });
    await expect(apiFetch('/x')).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSec: 42 });
  });

  it('maps a non-JSON or malformed error body to INTERNAL_ERROR with the status', async () => {
    respond(502, '<html>Bad gateway</html>', { 'X-Request-Id': 'edge-1' });
    await expect(apiFetch('/x')).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 502,
      requestId: 'edge-1',
    });
    respond(500, { error: { code: 'X' } });
    await expect(apiFetch('/x')).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 500 });
  });

  it('turns a rejected fetch into NetworkError and rethrows aborts', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiFetch('/x')).rejects.toBeInstanceOf(NetworkError);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')));
    await expect(apiFetch('/x')).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('401 handling', () => {
  it('clears the session and calls the registered handler', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    queryClient.setQueryData(keys.session(), { user: { id: 'u1' }, csrfToken: 't' });
    respond(401, envelope('UNAUTHENTICATED'));
    await expect(apiFetch('/me')).rejects.toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    expect(handler).toHaveBeenCalledOnce();
    expect(queryClient.getQueryData(keys.session())).toBeUndefined();
  });

  it('a credentials 401 (INVALID_CREDENTIALS) keeps the session (PP1.1-S13)', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    const session = { user: { id: 'u1' }, csrfToken: 't' };
    queryClient.setQueryData(keys.session(), session);
    respond(401, envelope('INVALID_CREDENTIALS'));
    await expect(apiFetch('/auth/reauthenticate', { method: 'POST' })).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(handler).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(keys.session())).toEqual(session);
  });
});

describe('isErrorEnvelope agrees with errorEnvelopeSchema (@ayoungvest/shared)', () => {
  const samples: unknown[] = [
    envelope('NOT_FOUND'),
    envelope('VALIDATION_FAILED', { details: { fields: [] } }),
    { error: { code: '', message: 'm', requestId: 'r' } },
    { error: { code: 'X', message: 'm' } },
    { error: { code: 'X', message: 'm', requestId: 'r', details: [] } },
    { error: 'nope' },
    { data: {} },
    null,
    'text',
  ];
  it.each(samples.map((sample) => [JSON.stringify(sample), sample]))('%s', (_, sample) => {
    expect(isErrorEnvelope(sample)).toBe(errorEnvelopeSchema.safeParse(sample).success);
  });
});
