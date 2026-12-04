import type { Breadcrumb, ErrorEvent } from '@sentry/browser';

import { cleanPath } from '@/features/analytics/paths';

// What a browser error report may carry (PP1.14-S09, D-602 Q-2): the API's rules (D-172) for the
// browser. No cookies, headers, bodies, query strings or fragments; emails and IP addresses
// replaced; the member's ID only; pages and API calls as paths with IDs as `:id`; breadcrumbs only
// for navigations and our own API calls.

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
// Empty groups too, so compressed addresses (`fe80::1`) are caught whole.
const IPV6 = /\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\b/gi;
// A URL's query string and fragment: verification and reset links carry tokens there.
const URL_TAIL = /(https?:\/\/[^\s?#'"]+)[?#][^\s'"]*/g;
// Long hex IDs, e.g. the IP hash in the admin's IP-block paths.
const HEX_ID = /^[0-9a-f]{16,}$/i;

export const scrubText = (text: string) =>
  text
    .replace(URL_TAIL, '$1')
    .replace(EMAIL, '[email]')
    .replace(IPV4, '[ip]')
    .replace(IPV6, '[ip]');

const scrubDeep = (value: unknown): unknown => {
  if (typeof value === 'string') return scrubText(value);
  if (Array.isArray(value)) return value.map(scrubDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubDeep(v)]));
  }
  return value;
};

/** A path with IDs as `:id`: analytics' rules, plus long hex IDs. */
export const cleanErrorPath = (pathname: string) =>
  cleanPath(pathname)
    .split('/')
    .map((part) => (HEX_ID.test(part) ? ':id' : part))
    .join('/');

/** The page's address in a report: its origin and clean path. */
export const pageUrl = (location: { origin: string; pathname: string }) =>
  `${location.origin}${cleanErrorPath(location.pathname)}`;

/** Removes everything personal from an event before it's sent. */
export function scrubEvent(
  event: ErrorEvent,
  page: { url: string; userId?: string | undefined },
): ErrorEvent {
  event.request = { url: page.url };
  if (page.userId) event.user = { id: page.userId };
  else delete event.user;
  if (event.message) event.message = scrubText(event.message);
  if (event.exception) {
    event.exception = scrubDeep(event.exception) as NonNullable<ErrorEvent['exception']>;
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = scrubDeep(event.breadcrumbs) as NonNullable<ErrorEvent['breadcrumbs']>;
  }
  if (event.extra) event.extra = scrubDeep(event.extra) as NonNullable<ErrorEvent['extra']>;
  return event;
}

const parse = (value: unknown, origin: string): URL | null => {
  if (typeof value !== 'string') return null;
  try {
    return new URL(value, origin);
  } catch {
    return null;
  }
};

/** Keeps navigations and calls to our own API, as clean paths; drops every other breadcrumb. */
export function scrubBreadcrumb(crumb: Breadcrumb, origin: string): Breadcrumb | null {
  const { category, data } = crumb;
  const kept: Breadcrumb = {
    ...(crumb.timestamp !== undefined ? { timestamp: crumb.timestamp } : {}),
    ...(crumb.type ? { type: crumb.type } : {}),
    ...(crumb.level ? { level: crumb.level } : {}),
    ...(category ? { category } : {}),
  };
  if (category === 'navigation') {
    const from = parse(data?.from, origin);
    const to = parse(data?.to, origin);
    return {
      ...kept,
      data: {
        ...(from ? { from: cleanErrorPath(from.pathname) } : {}),
        ...(to ? { to: cleanErrorPath(to.pathname) } : {}),
      },
    };
  }
  if (category === 'fetch' || category === 'xhr') {
    const url = parse(data?.url, origin);
    if (!url || url.origin !== origin || !url.pathname.startsWith('/api/')) return null;
    return {
      ...kept,
      data: {
        method: typeof data?.method === 'string' ? data.method : undefined,
        url: cleanErrorPath(url.pathname),
        status_code: typeof data?.status_code === 'number' ? data.status_code : undefined,
      },
    };
  }
  return null;
}
