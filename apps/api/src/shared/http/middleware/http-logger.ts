import type { IncomingMessage, ServerResponse } from 'node:http';
import { isIPv4, isIPv6 } from 'node:net';

import type { Request } from 'express';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';

// Request logging (PM0.2-S02, MNT-02, D-168): no bodies, no query strings, shortened IPs, the
// user ID (never the email) once P1.1 sets req.actor. Header redaction comes from the logger.

/** IPv4 → last octet zeroed; IPv6 → first 48 bits (D-168). */
export function shortenIp(ip: string | undefined): string | undefined {
  if (!ip) return undefined;
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIPv4(v4)) return `${v4.split('.').slice(0, 3).join('.')}.0`;
  if (!isIPv6(ip)) return undefined;
  const [head = '', tail = ''] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right]
    : left;
  return `${groups
    .slice(0, 3)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':')}::`;
}

// Request headers that may be logged (privacy incident D-191): an allowlist, so a new header —
// proxy IP headers, cookies, tokens — can never leak by default. Never add IP-bearing or
// credential headers (X-Forwarded-For, X-Real-IP, CF-Connecting-IP, Forwarded, Cookie,
// Authorization) here.
export const LOGGED_HEADERS: ReadonlySet<string> = new Set([
  'user-agent',
  'content-type',
  'content-length',
  'accept',
  'accept-language',
  'origin',
  'host',
  'x-request-id',
]);

const allowedHeaders = (headers: Record<string, unknown> | undefined) =>
  headers &&
  Object.fromEntries(
    Object.entries(headers).filter(([name]) => LOGGED_HEADERS.has(name.toLowerCase())),
  );

type SerializedReq = {
  method?: string;
  url?: string;
  remoteAddress?: string;
  headers?: Record<string, unknown>;
};

// Platform and uptime checks hit health every few seconds (PM0.2-S07): success logs at debug,
// a degraded 503 at warn (it is a status report, not a server error).
const isHealth = (req: IncomingMessage) =>
  (req as Request).originalUrl.startsWith('/api/v1/health');
const isDegradedHealthReport = (req: IncomingMessage, res: ServerResponse, error: Error) =>
  isHealth(req) &&
  res.statusCode === 503 &&
  !(res as { err?: Error }).err &&
  error.message === `failed with status code ${res.statusCode}`;

export function httpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => (req as Request).id,
    customLogLevel: (req, res, err) => {
      if (isHealth(req) && !err) {
        if (res.statusCode < 400) return 'debug';
        if (res.statusCode === 503) return 'warn';
      }
      if (err || res.statusCode >= 500) return 'error';
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    // pino-http attaches a generated "failed with status code" error to every 5xx; a degraded
    // health report isn't one, so it gets a plain line without an error object or stack.
    customErrorObject: (req, res, error, val: Record<string, unknown>) =>
      isDegradedHealthReport(req, res, error) ? { ...val, err: undefined } : val,
    customErrorMessage: (req, res, error) =>
      isDegradedHealthReport(req, res, error) ? 'request completed' : 'request errored',
    customProps: (req) => {
      const userId = (req as { actor?: { userId?: string } }).actor?.userId;
      // Proxy check (D-190): the client IP the app derives (shortened) and how many proxies
      // appended to X-Forwarded-For; never the header's raw content.
      const forwarded = req.headers['x-forwarded-for'];
      const xffCount = (Array.isArray(forwarded) ? forwarded.join(',') : (forwarded ?? ''))
        .split(',')
        .filter((part) => part.trim() !== '').length;
      return {
        reqId: (req as Request).id,
        clientIp: shortenIp((req as Request).ip),
        xffCount,
        ...(userId ? { userId } : {}),
      };
    },
    serializers: {
      req: (req: SerializedReq) => ({
        method: req.method,
        url: req.url?.split('?')[0],
        remoteAddress: shortenIp(req.remoteAddress),
        headers: allowedHeaders(req.headers),
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
    },
  });
}
