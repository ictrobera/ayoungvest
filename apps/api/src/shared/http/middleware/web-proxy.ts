import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

import type { RequestHandler } from 'express';

// The visitor's IP from the web app's /api relay (D-196, D-416). Requests through the relay
// (a Cloudflare Pages Function) arrive with more proxy hops than direct ones, so no single
// TRUST_PROXY value is right for both. The relay sends a shared secret and the visitor's IP; when
// the secret matches one of WEB_PROXY_SECRETS (constant-time), that IP becomes req.ip. Otherwise
// Render's own chain (TRUST_PROXY) decides, as before. Both headers are always removed, so nothing
// later (logs, handlers) sees the secret or a client-supplied IP.

export const PROXY_SECRET_HEADER = 'x-av-proxy-secret';
export const CLIENT_IP_HEADER = 'x-av-client-ip';

const matches = (given: string, secrets: readonly string[]) => {
  const a = Buffer.from(given, 'utf8');
  let found = false;
  for (const secret of secrets) {
    const b = Buffer.from(secret, 'utf8');
    // Checks every secret, so the time doesn't tell which one (or whether any) matched.
    if (a.length === b.length && timingSafeEqual(a, b)) found = true;
  }
  return found;
};

export function webProxyClientIp(secrets: readonly string[]): RequestHandler {
  return (req, _res, next) => {
    const secret = req.headers[PROXY_SECRET_HEADER];
    const clientIp = req.headers[CLIENT_IP_HEADER];
    delete req.headers[PROXY_SECRET_HEADER];
    delete req.headers[CLIENT_IP_HEADER];
    if (
      secrets.length > 0 &&
      typeof secret === 'string' &&
      typeof clientIp === 'string' &&
      isIP(clientIp.trim()) !== 0 &&
      matches(secret, secrets)
    ) {
      // An own property shadows Express's req.ip getter for this request only.
      Object.defineProperty(req, 'ip', { value: clientIp.trim(), configurable: true });
    }
    next();
  };
}
