import { ApiError } from '@/shared/api/api-error';
import { recentFailedRequestId } from '@/shared/api/client';

// Browser error reporting (PP1.14-S09, SI-09, MNT-02, D-602). Off unless the build sets
// VITE_SENTRY_DSN; while off, nothing is listened to, loaded or sent. When on, this small part of
// the first load catches uncaught errors and unhandled rejections from the start and keeps up to
// 10; the Sentry SDK (`sentry.ts`, its own lazy chunk) loads once the page has loaded and the
// browser is idle, and receives them. What a report may carry is in `scrub.ts`.

export type ErrorReportingConfig = { dsn: string; environment: string; release?: string };

/** How an error was caught; Sentry's "mechanism". */
export type Mechanism = 'onerror' | 'onunhandledrejection' | 'route' | 'admin-test';
export type CaptureContext = { mechanism: Mechanism; handled: boolean; requestId?: string };
export type Capture = (error: Error, context: CaptureContext) => void;

export function errorReportingConfig(
  env: Record<string, unknown> = import.meta.env,
): ErrorReportingConfig | null {
  const text = (name: string) => {
    const value = env[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const dsn = text('VITE_SENTRY_DSN');
  if (!dsn) return null;
  const release = text('VITE_APP_RELEASE');
  return { dsn, environment: text('VITE_APP_ENV') || 'preview', ...(release ? { release } : {}) };
}

// fetch's own error when the request never got an answer (Chrome, Firefox, Safari).
const NETWORK_FAILURE =
  /^(?:Failed to fetch|NetworkError when attempting to fetch resource\.|Load failed)$/;
// A lazy chunk that didn't arrive (Chrome and Firefox, Safari, Vite's CSS preload).
const CHUNK_FAILURE =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS/;

/** Whether an error says something about our code, rather than the API or the connection. */
export function shouldReport(error: unknown, online: boolean): error is Error {
  if (!(error instanceof Error)) return false; // a route's 404 answer, a rejection without an error
  if (error instanceof ApiError) return false; // incl. NetworkError; the API reports its own 5xx
  if (error.name === 'AbortError') return false;
  if (error instanceof TypeError && NETWORK_FAILURE.test(error.message)) return false;
  return online || !CHUNK_FAILURE.test(error.message);
}

/** The API request behind an error: an `ApiError` among its causes, or a call that just failed. */
function requestIdFor(error: Error): string | undefined {
  let cause: unknown = error.cause;
  for (let depth = 0; cause instanceof Error && depth < 5; depth += 1) {
    if (cause instanceof ApiError && cause.requestId) return cause.requestId;
    cause = cause.cause;
  }
  return recentFailedRequestId();
}

/** After the page has loaded, when the browser is idle: the SDK never competes with the page. */
function whenPageIdle(run: () => void): void {
  const idle = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5_000 });
    else setTimeout(run, 1_000);
  };
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

const WAITING_MAX = 10;

export function createErrorReporting(
  config: ErrorReportingConfig | null,
  deps: {
    load: (config: ErrorReportingConfig) => Promise<Capture>;
    online?: () => boolean;
    whenIdle?: (run: () => void) => void;
  },
) {
  let capture: Capture | null = null;
  let started = false;
  const waiting: [Error, CaptureContext][] = [];
  // The router's error boundary and RouteError can both see one error (and StrictMode runs
  // effects twice in development); it's reported once.
  const seen = new WeakSet<Error>();

  const report = (error: unknown, mechanism: Mechanism, handled = true) => {
    const online = deps.online?.() ?? navigator.onLine;
    if (!config || !shouldReport(error, online) || seen.has(error)) return;
    seen.add(error);
    const requestId = requestIdFor(error);
    const context: CaptureContext = { mechanism, handled, ...(requestId ? { requestId } : {}) };
    if (capture) capture(error, context);
    else if (waiting.length < WAITING_MAX) waiting.push([error, context]);
  };

  /** Listens on `target` (the window) and loads the SDK once the page is idle. Once. */
  const start = (target: EventTarget = window) => {
    if (!config || started) return;
    started = true;
    target.addEventListener('error', (event) => {
      report((event as ErrorEvent).error, 'onerror', false);
    });
    target.addEventListener('unhandledrejection', (event) => {
      report((event as PromiseRejectionEvent).reason, 'onunhandledrejection', false);
    });
    (deps.whenIdle ?? whenPageIdle)(() => {
      deps.load(config).then(
        (loaded) => {
          capture = loaded;
          for (const [error, context] of waiting.splice(0)) loaded(error, context);
        },
        () => {}, // the chunk didn't arrive (offline): nothing is sent during this visit
      );
    });
  };

  return { enabled: config !== null, start, report };
}

export const errorReporting = createErrorReporting(errorReportingConfig(), {
  // Read directly, so a build without a DSN leaves the SDK out entirely: no chunk is built, so
  // none is precached by the service worker either.
  load: import.meta.env.VITE_SENTRY_DSN
    ? (config) => import('./sentry').then(({ startSentry }) => startSentry(config))
    : () => Promise.reject(new Error('Error reporting is off')),
});
