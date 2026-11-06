import type { ErrorRequestHandler, Request } from 'express';
import type { Logger } from 'pino';

import {
  BadRequestError,
  ConflictError,
  DomainError,
  EmailNotVerifiedError,
  ForbiddenError,
  GoneError,
  LimitExceededError,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitedError,
  UnauthenticatedError,
  UnsupportedMediaTypeError,
  ValidationError,
} from '../../application/errors.js';
import type { ErrorReporter } from '../../application/ports.js';

// Maps every error to the plan §2.1 envelope (PM0.2-S03). Unknown errors become 500 with no
// internal details; only those are logged with the stack and reported (D-172).
type Mapped = {
  status: number;
  code: string;
  details?: Record<string, unknown>;
  retryAfterSec?: number;
};

const STATUS: [new (...args: never[]) => DomainError, number][] = [
  [ValidationError, 422],
  [BadRequestError, 400],
  [UnauthenticatedError, 401],
  [EmailNotVerifiedError, 403],
  [ForbiddenError, 403],
  [NotFoundError, 404],
  [ConflictError, 409],
  [GoneError, 410],
  [PayloadTooLargeError, 413],
  [UnsupportedMediaTypeError, 415],
  [LimitExceededError, 429],
  [RateLimitedError, 429],
];

function map(error: unknown): Mapped {
  if (error instanceof DomainError) {
    const status = STATUS.find(([type]) => error instanceof type)?.[1];
    if (status !== undefined) {
      const retryAfterSec =
        error instanceof LimitExceededError || error instanceof RateLimitedError
          ? error.retryAfterSec
          : undefined;
      return {
        status,
        code: error.code,
        ...(error.details ? { details: error.details } : {}),
        ...(retryAfterSec !== undefined ? { retryAfterSec } : {}),
      };
    }
  }
  const type = (error as { type?: unknown } | null)?.type;
  if (type === 'entity.parse.failed') return { status: 400, code: 'INVALID_JSON' };
  if (type === 'entity.too.large') return { status: 413, code: 'PAYLOAD_TOO_LARGE' };
  // Compressed request bodies are refused (D-183, `inflate: false`).
  if (type === 'encoding.unsupported') return { status: 415, code: 'UNSUPPORTED_TYPE' };
  return { status: 500, code: 'INTERNAL_ERROR' };
}

const userIdOf = (req: Request) =>
  (req as { actor?: { userId?: string | null } }).actor?.userId ?? undefined;

export function errorHandler(deps: {
  logger: Logger;
  errorReporter: ErrorReporter;
}): ErrorRequestHandler {
  return (error, req, res, next) => {
    // pino-http also types req.id (as string | number | object); ours is always a string.
    const requestId = String(req.id);
    if (res.headersSent) {
      deps.logger.error({ err: error, reqId: requestId }, 'error after the response started');
      next(error);
      return;
    }
    const mapped = map(error);
    if (mapped.status >= 500) {
      deps.logger.error({ err: error, reqId: requestId }, 'unhandled error');
      const userId = userIdOf(req);
      deps.errorReporter.captureException(error, {
        requestId,
        ...(userId ? { userId } : {}),
      });
    }
    if (mapped.retryAfterSec !== undefined) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil(mapped.retryAfterSec))));
    }
    res.status(mapped.status).json({
      error: {
        code: mapped.code,
        message: `errors:${mapped.code}`,
        ...(mapped.details ? { details: mapped.details } : {}),
        requestId,
      },
    });
  };
}
