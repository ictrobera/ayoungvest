import type { RequestHandler } from 'express';

import { NotFoundError } from '../../application/errors.js';

// JSON 404 for unknown routes (PM0.2-S03); must stay after every router in createApp.
export function notFound(): RequestHandler {
  return () => {
    throw new NotFoundError('ROUTE_NOT_FOUND');
  };
}
