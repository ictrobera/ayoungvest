import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';

import type { Config } from '../../config/env.js';
import type { ErrorReporter } from '../application/ports.js';

// Error tracking (PM0.2-S03; SI-09, MNT-02, D-168, D-172). Sentry only when SENTRY_DSN is set;
// events never carry cookies, headers, bodies, query strings, emails or IP addresses.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
// Empty groups too, so compressed addresses (`fe80::1`) are caught whole (R1-F1, D-604).
const IPV6 = /\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\b/gi;

const scrubText = (text: string) =>
  text.replace(EMAIL, '[email]').replace(IPV4, '[ip]').replace(IPV6, '[ip]');

const scrubDeep = (value: unknown): unknown => {
  if (typeof value === 'string') return scrubText(value);
  if (Array.isArray(value)) return value.map(scrubDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubDeep(v)]));
  }
  return value;
};

/** Removes request details and personal data from an event before it is sent (exported for tests). */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    const url = event.request.url?.split('?')[0];
    event.request = url ? { url: scrubText(url) } : {};
  }
  if (event.user) {
    event.user = event.user.id !== undefined ? { id: event.user.id } : {};
  }
  if (event.message) event.message = scrubText(event.message);
  // Covers exception messages and stack-frame source lines (ContextLines integration).
  if (event.exception) {
    event.exception = scrubDeep(event.exception) as NonNullable<ErrorEvent['exception']>;
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = scrubDeep(event.breadcrumbs) as NonNullable<ErrorEvent['breadcrumbs']>;
  }
  if (event.extra) event.extra = scrubDeep(event.extra) as NonNullable<ErrorEvent['extra']>;
  return event;
}

const noopReporter: ErrorReporter = {
  captureException: () => {},
  flush: async () => {},
};

export function createErrorReporter(
  config: Pick<Config, 'APP_ENV' | 'APP_VERSION'> & { SENTRY_DSN?: string | undefined },
): ErrorReporter {
  if (!config.SENTRY_DSN) return noopReporter;
  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.APP_ENV,
    release: config.APP_VERSION,
    // Sentry 11 replaced `sendDefaultPii` with `dataCollection`; everything personal is off.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    includeLocalVariables: false, // local variables could hold personal data
    beforeSend: scrubEvent,
  });
  return {
    captureException(error, context) {
      Sentry.withScope((scope) => {
        if (context.requestId) scope.setTag('request_id', context.requestId);
        if (context.userId) scope.setUser({ id: context.userId });
        Sentry.captureException(error);
      });
    },
    async flush(timeoutMs) {
      await Sentry.close(timeoutMs);
    },
  };
}
