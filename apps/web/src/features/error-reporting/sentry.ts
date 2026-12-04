import {
  BrowserClient,
  breadcrumbsIntegration,
  captureException,
  dedupeIntegration,
  defaultStackParser,
  eventFiltersIntegration,
  getCurrentScope,
  linkedErrorsIntegration,
  makeFetchTransport,
  withScope,
} from '@sentry/browser';
import type { BrowserOptions } from '@sentry/browser';

import type { Capture, ErrorReportingConfig } from './error-reporting';
import { pageUrl, scrubBreadcrumb, scrubEvent } from './scrub';

import type { Session } from '@/features/auth/useSession';
import { keys } from '@/shared/api/keys';
import { queryClient } from '@/shared/api/query-client';

// The Sentry SDK in the browser (PP1.14-S09, D-602), its own lazy chunk. A BrowserClient with only
// the integrations used, not `init`: no session tracking (a request on every page load), no global
// handlers (error-reporting.ts listens from the start), no tracing (no `tracesSampleRate`, since
// even 0 turns span recording on), no replay and no feedback widget. 28 kB gzip instead of 34.

/** At most this many events per page load (D-602 Q-3). */
export const MAX_EVENTS = 10;

const currentUserId = () => queryClient.getQueryData<Session>(keys.session())?.user?.id;

export function startSentry(
  config: ErrorReportingConfig,
  transport: NonNullable<BrowserOptions['transport']> = makeFetchTransport,
): Capture {
  const origin = window.location.origin;
  let sent = 0;
  const client = new BrowserClient({
    dsn: config.dsn,
    environment: config.environment,
    ...(config.release ? { release: config.release } : {}),
    transport,
    stackParser: defaultStackParser,
    integrations: [
      eventFiltersIntegration(),
      dedupeIntegration(),
      linkedErrorsIntegration(),
      // Console breadcrumbs are a separate integration in Sentry 11, not added; no clicks or input.
      breadcrumbsIntegration({
        dom: false,
        sentry: false,
        fetch: true,
        xhr: true,
        history: true,
      }),
    ],
    // Only errors thrown in our own scripts; a browser extension's errors are dropped.
    allowUrls: [origin],
    sampleRate: 1,
    maxBreadcrumbs: 30,
    // Nothing personal is collected; scrub.ts removes the rest.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    // The app's own fetch errors keep their messages; no extra reports about dropped events.
    enhanceFetchErrorMessages: false,
    sendClientReports: false,
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb, origin),
    beforeSend: (event) => {
      if (sent >= MAX_EVENTS) return null;
      sent += 1;
      return scrubEvent(event, { url: pageUrl(window.location), userId: currentUserId() });
    },
  });
  getCurrentScope().setClient(client);
  client.init();

  return (error, context) => {
    withScope((scope) => {
      if (context.requestId) scope.setTag('request_id', context.requestId);
      captureException(error, {
        mechanism: { type: context.mechanism, handled: context.handled },
      });
    });
  };
}
