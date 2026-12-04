import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createErrorReporting,
  errorReportingConfig,
  shouldReport,
  type Capture,
  type CaptureContext,
  type ErrorReportingConfig,
} from './error-reporting';

import { ApiError, NetworkError } from '@/shared/api/api-error';
import { apiFetch } from '@/shared/api/client';

// PP1.14-S09 (D-602): the switch, which errors are worth a report, and the queue that keeps them
// until the SDK has loaded.

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const CONFIG: ErrorReportingConfig = {
  dsn: 'https://key@o1.ingest.de.sentry.io/2',
  environment: 'preview',
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(config: ErrorReportingConfig | null = CONFIG, load?: () => Promise<Capture>) {
  const captured: [Error, CaptureContext][] = [];
  const capture: Capture = (error, context) => captured.push([error, context]);
  let idle: (() => void) | null = null;
  const loader = vi.fn(load ?? (async () => capture));
  const reporting = createErrorReporting(config, {
    load: loader,
    online: () => true,
    whenIdle: (run) => {
      idle = run;
    },
  });
  const target = new EventTarget();
  /** The page is idle: the SDK loads and gets what was waiting. */
  const loadSdk = async () => {
    idle?.();
    await tick();
  };
  return { reporting, captured, loader, target, loadSdk };
}

const rejection = (reason: unknown) => Object.assign(new Event('unhandledrejection'), { reason });

describe('errorReportingConfig', () => {
  it('is off without a DSN', () => {
    expect(errorReportingConfig({})).toBeNull();
    expect(errorReportingConfig({ VITE_SENTRY_DSN: '  ' })).toBeNull();
  });

  it('reads the DSN, the environment (preview by default) and the release', () => {
    expect(errorReportingConfig({ VITE_SENTRY_DSN: ` ${CONFIG.dsn} ` })).toEqual(CONFIG);
    expect(
      errorReportingConfig({
        VITE_SENTRY_DSN: CONFIG.dsn,
        VITE_APP_ENV: 'production',
        VITE_APP_RELEASE: 'abc123',
      }),
    ).toEqual({ dsn: CONFIG.dsn, environment: 'production', release: 'abc123' });
  });
});

describe('shouldReport', () => {
  it('reports errors in our code', () => {
    expect(shouldReport(new Error('x'), true)).toBe(true);
    expect(
      shouldReport(new TypeError("Cannot read properties of undefined (reading 'id')"), true),
    ).toBe(true);
  });

  it("doesn't report API answers, lost connections, cancelled requests or non-errors", () => {
    expect(shouldReport(new ApiError('INTERNAL_ERROR', 500, 'x', undefined, 'r'), true)).toBe(
      false,
    );
    expect(shouldReport(new NetworkError(true), true)).toBe(false);
    expect(shouldReport(new DOMException('The user aborted a request.', 'AbortError'), true)).toBe(
      false,
    );
    for (const message of [
      'Failed to fetch',
      'NetworkError when attempting to fetch resource.',
      'Load failed',
    ]) {
      expect(shouldReport(new TypeError(message), true)).toBe(false);
    }
    expect(shouldReport({ status: 404, statusText: 'Not Found' }, true)).toBe(false); // a route's 404
    expect(shouldReport('text', true)).toBe(false);
    expect(shouldReport(undefined, true)).toBe(false);
  });

  it('reports a lazy chunk that failed to load only while online', () => {
    for (const message of [
      'Failed to fetch dynamically imported module: https://x.test/assets/lazy/a.js',
      'Importing a module script failed.',
      'Unable to preload CSS for /assets/a.css',
    ]) {
      expect(shouldReport(new TypeError(message), false)).toBe(false);
      expect(shouldReport(new TypeError(message), true)).toBe(true);
    }
  });
});

describe('createErrorReporting', () => {
  it('does nothing while off: no listeners, no SDK, no reports', async () => {
    const { reporting, captured, loader, target, loadSdk } = setup(null);
    expect(reporting.enabled).toBe(false);
    reporting.start(target);
    target.dispatchEvent(new ErrorEvent('error', { error: new Error('a') }));
    reporting.report(new Error('b'), 'route');
    await loadSdk();
    expect(loader).not.toHaveBeenCalled();
    expect(captured).toEqual([]);
  });

  it('keeps errors from the start until the SDK has loaded, then sends them in order', async () => {
    const { reporting, captured, loader, target, loadSdk } = setup();
    reporting.start(target);
    const first = new Error('uncaught');
    const second = new Error('rejected');
    target.dispatchEvent(new ErrorEvent('error', { error: first }));
    target.dispatchEvent(rejection(second));
    expect(loader).not.toHaveBeenCalled();
    expect(captured).toEqual([]);

    await loadSdk();
    expect(loader).toHaveBeenCalledWith(CONFIG);
    expect(captured).toEqual([
      [first, { mechanism: 'onerror', handled: false }],
      [second, { mechanism: 'onunhandledrejection', handled: false }],
    ]);

    const third = new Error('route');
    reporting.report(third, 'route');
    expect(captured[2]).toEqual([third, { mechanism: 'route', handled: true }]);
  });

  it('keeps at most 10 while waiting, reports an error once, and skips what isn’t worth it', async () => {
    const { reporting, captured, target, loadSdk } = setup();
    reporting.start(target);
    reporting.start(target); // a second start adds nothing
    const repeated = new Error('seen twice');
    reporting.report(repeated, 'route');
    reporting.report(repeated, 'route');
    target.dispatchEvent(new ErrorEvent('error', { error: repeated }));
    reporting.report(new ApiError('FORBIDDEN', 403, 'x'), 'route');
    target.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed' }));
    for (let i = 0; i < 12; i += 1) reporting.report(new Error(`e${i}`), 'route');
    await loadSdk();
    expect(captured).toHaveLength(10);
    expect(captured[0]![0]).toBe(repeated);
  });

  it('stays quiet when the SDK chunk fails to load', async () => {
    const { reporting, captured, target, loadSdk } = setup(CONFIG, () =>
      Promise.reject(new TypeError('Failed to fetch dynamically imported module: x')),
    );
    reporting.start(target);
    reporting.report(new Error('a'), 'route');
    await loadSdk();
    expect(captured).toEqual([]);
  });

  it('tags the request ID of an API failure: from the error’s cause, or a call that just failed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'req-1' } }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await expect(apiFetch('/projects')).rejects.toBeInstanceOf(ApiError);

    const { reporting, captured, target, loadSdk } = setup();
    reporting.start(target);
    await loadSdk();
    reporting.report(new Error('render failed'), 'route');
    const cause = new ApiError('INTERNAL_ERROR', 500, 'x', undefined, 'req-2');
    reporting.report(new Error('wrapped', { cause }), 'route');
    vi.setSystemTime(Date.now() + 61_000);
    reporting.report(new Error('a minute later'), 'route');

    expect(captured.map(([, context]) => context.requestId)).toEqual(['req-1', 'req-2', undefined]);
  });
});
