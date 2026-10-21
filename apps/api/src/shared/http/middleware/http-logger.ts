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

type SerializedReq = {
  method?: string;
  url?: string;
  remoteAddress?: string;
  headers?: Record<string, unknown>;
};

export function httpLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => (req as Request).id,
    customLogLevel: (req, res, err) =>
      err || res.statusCode >= 500
        ? 'error'
        : res.statusCode >= 400
          ? 'warn'
          : // Platform health checks hit these every few seconds (PM0.2-S07).
            (req as Request).originalUrl.startsWith('/api/v1/health')
            ? 'debug'
            : 'info',
    customProps: (req) => {
      const userId = (req as { actor?: { userId?: string } }).actor?.userId;
      return { reqId: (req as Request).id, ...(userId ? { userId } : {}) };
    },
    serializers: {
      req: (req: SerializedReq) => ({
        method: req.method,
        url: req.url?.split('?')[0],
        remoteAddress: shortenIp(req.remoteAddress),
        headers: req.headers,
      }),
      res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
    },
  });
}
