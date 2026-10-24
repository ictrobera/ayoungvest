import { limits } from '@ayoungvest/shared';
import cors from 'cors';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';

// HTTP security baseline (PM0.2-S04; COM-01, SEC-04): HSTS and an API-only CSP, CORS limited to
// the web app's origin with credentials, and a bounded JSON body. Compressed request bodies are
// refused with 415 and never inflated (D-183, GHSA-27r3-jxmh-p828); keep this even after
// upgrading body-parser.
export function securityMiddleware(config: { APP_ORIGIN: string }): RequestHandler[] {
  return [
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
    cors({
      // Answer only the web app's exact origin; other origins get no Allow-Origin header, and
      // requests without an Origin (curl, health checks, server-to-server) are not blocked.
      origin: (origin, callback) => callback(null, !origin || origin === config.APP_ORIGIN),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Retry-After'],
      maxAge: 600,
    }),
    express.json({ limit: limits.http.jsonBodyLimitBytes, inflate: false }),
  ];
}
