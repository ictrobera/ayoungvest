import type { CookieOptions, Request, Response } from 'express';

import { SESSION_TTL_MS } from '../application/session.service.js';

// The session cookie (PP1.1-S03, plan cookie spec): `<name>=<value>; HttpOnly; Secure;
// SameSite=Lax; Path=/; Max-Age=2592000`. The name comes from SESSION_COOKIE_NAME (`av_sid`).

const FLAGS: CookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' };

export function setSessionCookie(res: Response, name: string, value: string): void {
  res.cookie(name, value, { ...FLAGS, maxAge: SESSION_TTL_MS });
}

export function clearSessionCookie(res: Response, name: string): void {
  res.clearCookie(name, FLAGS);
}

/** The cookie's value from the Cookie header, or undefined (no cookie-parser dependency). */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1 || part.slice(0, eq).trim() !== name) continue;
    const value = part.slice(eq + 1).trim();
    return value === '' ? undefined : value;
  }
  return undefined;
}
