import type { ErrorEnvelope } from '@ayoungvest/shared';

import { ApiError, NetworkError } from './api-error';
import { keys } from './keys';
import { queryClient } from './query-client';

// The API client (PM0.3-S07, plan §1.6/§2.1). The browser always calls `/api/*` on its own origin
// (Vite proxy locally, Vercel middleware when deployed), so session cookies stay first-party.

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export type ApiFetchOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Validates the response in dev and test builds only (e.g. a Zod schema). */
  schema?: { parse: (value: unknown) => T };
};

let onUnauthorized: (() => void) | null = null;

/** The app registers what a 401 does (redirect to sign-in on member routes, PM0.3-S06 router). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Same checks as `errorEnvelopeSchema` (@ayoungvest/shared), without bundling Zod into the first
 * load (D-200 bundle budget); a unit test keeps the two in agreement.
 */
export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (!isRecord(value) || !isRecord(value.error)) return false;
  const { code, message, details, requestId } = value.error;
  return (
    typeof code === 'string' &&
    code.length > 0 &&
    typeof message === 'string' &&
    message.length > 0 &&
    typeof requestId === 'string' &&
    requestId.length > 0 &&
    (details === undefined || isRecord(details))
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function retryAfter(response: Response): number | undefined {
  const seconds = Number(response.headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

function toApiError(response: Response, payload: unknown): ApiError {
  if (!isErrorEnvelope(payload)) {
    const requestId = response.headers.get('X-Request-Id') ?? undefined;
    return new ApiError(
      'INTERNAL_ERROR',
      response.status,
      'Unexpected response',
      undefined,
      requestId,
    );
  }
  const { code, message, details, requestId } = payload.error;
  return new ApiError(code, response.status, message, details, requestId, retryAfter(response));
}

/** Calls the API; resolves with `data` (or the whole list response) and throws `ApiError`. */
export async function apiFetch<T>(path: string, options: ApiFetchOptions<T> = {}): Promise<T> {
  const { method = 'GET', body, signal, schema } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (MUTATING.has(method)) {
    const session = queryClient.getQueryData<{ csrfToken?: string | null }>(keys.session());
    if (session?.csrfToken) headers['X-CSRF-Token'] = session.csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: 'include',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new NetworkError(typeof navigator !== 'undefined' && navigator.onLine === false, {
      cause: error,
    });
  }

  if (response.status === 204) return undefined as T;
  const payload = await readJson(response);
  if (!response.ok) {
    const error = toApiError(response, payload);
    // Only a lost session (UNAUTHENTICATED) signs the user out here. Other 401s are answers about
    // credentials, e.g. a wrong password in the re-authentication dialog (PP1.1-S13).
    if (response.status === 401 && error.code === 'UNAUTHENTICATED') {
      void queryClient.resetQueries({ queryKey: keys.session() });
      onUnauthorized?.();
    }
    throw error;
  }

  // `{ data }` is unwrapped; list responses (`{ data, nextCursor }`) are returned whole.
  const value =
    isRecord(payload) && 'data' in payload && !('nextCursor' in payload) ? payload.data : payload;
  if (schema && import.meta.env.MODE !== 'production') return schema.parse(value);
  return value as T;
}
