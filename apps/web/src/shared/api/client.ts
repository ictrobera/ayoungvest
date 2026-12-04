import type { ErrorEnvelope } from '@ayoungvest/shared';

import { ApiError, NetworkError } from './api-error';
import { keys } from './keys';
import { queryClient } from './query-client';

// The API client (PM0.3-S07, plan §1.6/§2.1). The browser always calls `/api/*` on its own origin
// (Vite proxy locally, the Cloudflare Pages Function when deployed, D-416), so session cookies stay first-party.

const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

/** The full address of an API path, for links the browser follows itself (a download). */
export const apiUrl = (path: string): string => `${BASE_URL}${path}`;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export type ApiFetchOptions<T> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Lets the request finish after the page is closed (autosave on leaving, PP1.6-S11). */
  keepalive?: boolean;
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

type HeaderSource = { get: (name: string) => string | null };

function retryAfter(headers: HeaderSource): number | undefined {
  const seconds = Number(headers.get('Retry-After'));
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

function toApiError(status: number, headers: HeaderSource, payload: unknown): ApiError {
  if (!isErrorEnvelope(payload)) {
    const requestId = headers.get('X-Request-Id') ?? undefined;
    return new ApiError('INTERNAL_ERROR', status, 'Unexpected response', undefined, requestId);
  }
  const { code, message, details, requestId } = payload.error;
  return new ApiError(code, status, message, details, requestId, retryAfter(headers));
}

/** The latest failed call's request ID, for browser error reports (PP1.14-S09, D-602 Q-3). */
let lastFailure: { requestId: string; at: number } | null = null;

/** The request ID of an API call that failed within the last minute, if any. */
export function recentFailedRequestId(now: number = Date.now()): string | undefined {
  return lastFailure && now - lastFailure.at < 60_000 ? lastFailure.requestId : undefined;
}

/** The error for a failed response. Only a lost session (UNAUTHENTICATED) signs the user out. */
function failure(status: number, headers: HeaderSource, payload: unknown): ApiError {
  const error = toApiError(status, headers, payload);
  if (error.requestId) lastFailure = { requestId: error.requestId, at: Date.now() };
  // Other 401s are answers about credentials, e.g. a wrong password in the re-authentication
  // dialog (PP1.1-S13).
  if (status === 401 && error.code === 'UNAUTHENTICATED') {
    void queryClient.resetQueries({ queryKey: keys.session() });
    onUnauthorized?.();
  }
  return error;
}

const csrfToken = () =>
  queryClient.getQueryData<{ csrfToken?: string | null }>(keys.session())?.csrfToken ?? null;

/** `{ data }` is unwrapped; list responses (`{ data, nextCursor }`) are returned whole. */
const unwrap = (payload: unknown) =>
  isRecord(payload) && 'data' in payload && !('nextCursor' in payload) ? payload.data : payload;

/** Calls the API; resolves with `data` (or the whole list response) and throws `ApiError`. */
export async function apiFetch<T>(path: string, options: ApiFetchOptions<T> = {}): Promise<T> {
  const { method = 'GET', body, signal, schema, keepalive } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const csrf = MUTATING.has(method) ? csrfToken() : null;
  if (csrf) headers['X-CSRF-Token'] = csrf;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: 'include',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(signal ? { signal } : {}),
      ...(keepalive ? { keepalive } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new NetworkError(typeof navigator !== 'undefined' && navigator.onLine === false, {
      cause: error,
    });
  }

  if (response.status === 204) return undefined as T;
  const payload = await readJson(response);
  if (!response.ok) throw failure(response.status, response.headers, payload);
  const value = unwrap(payload);
  if (schema && import.meta.env.MODE !== 'production') return schema.parse(value);
  return value as T;
}

/**
 * Uploads one file as the multipart field `file` and reports progress from 0 to 1 (PP1.3-S15,
 * A-11). XMLHttpRequest, because fetch has no upload progress; the errors match apiFetch.
 */
export function uploadFile<T>(
  path: string,
  file: Blob,
  onProgress: (fraction: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}${path}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    const csrf = csrfToken();
    if (csrf) xhr.setRequestHeader('X-CSRF-Token', csrf);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onerror = () =>
      reject(new NetworkError(typeof navigator !== 'undefined' && navigator.onLine === false));
    xhr.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(xhr.responseText) as unknown;
      } catch {
        payload = undefined;
      }
      const headers = { get: (name: string) => xhr.getResponseHeader(name) };
      if (xhr.status >= 200 && xhr.status < 300) resolve(unwrap(payload) as T);
      else reject(failure(xhr.status, headers, payload));
    };
    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}
