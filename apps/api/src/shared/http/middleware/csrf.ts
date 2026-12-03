import { timingSafeEqual } from 'node:crypto';

import type { RequestHandler } from 'express';

import { ForbiddenError } from '../../application/errors.js';

// CSRF protection for state-changing requests (PP1.1-S03, plan §2.1). Two checks:
// - an Origin header, when present, must be the web app's or the API's own origin;
// - with a session, X-CSRF-Token must equal the session's token (constant-time compare).
// The auth forms on the allow-list run before a session exists, so only the Origin check applies.
// Without a session there is no signed-in authority to misuse; guards answer 401 where needed.

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const CSRF_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/auth/sign-in',
  '/auth/sign-up',
  '/auth/password/forgot',
  '/auth/password/reset',
  '/auth/verify-email',
  '/auth/verification/resend',
  '/account/delete-confirm', // PP1.12-S03a: the email link, as the password reset
  '/account/delete-cancel', // PP1.12-S03b: the cancel link (email or sign-in answer)
  '/csp-reports', // PP1.14-S02: browsers send these on their own; they change nothing
]);

/** Constant-time equality; different lengths are unequal (timingSafeEqual throws on them). */
export function tokensMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function csrf(options: { allowedOrigins: readonly string[] }): RequestHandler {
  const allowed = new Set(options.allowedOrigins.map((origin) => new URL(origin).origin));
  return (req, _res, next) => {
    if (!MUTATING.has(req.method)) return next();
    const origin = req.get('origin');
    if (origin !== undefined && !allowed.has(origin)) throw new ForbiddenError('CSRF_INVALID');
    if (CSRF_EXEMPT_PATHS.has(req.path) || !req.session) return next();
    const given = req.get('x-csrf-token');
    if (!given || !tokensMatch(given, req.session.csrfToken)) {
      throw new ForbiddenError('CSRF_INVALID');
    }
    next();
  };
}
