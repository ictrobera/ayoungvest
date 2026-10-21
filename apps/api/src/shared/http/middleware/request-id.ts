import { randomUUID } from 'node:crypto';

import type { RequestHandler } from 'express';

// Reuses a safe incoming X-Request-Id or generates one; echoed in the response (PM0.2-S02, T11).
const SAFE_ID = /^[A-Za-z0-9._-]{1,128}$/;

export function requestId(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    req.id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  };
}
