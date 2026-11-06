import type { ErrorCode } from '@ayoungvest/shared';

// Domain errors (plan §1.5, §2.1; PM0.2-S03). Services throw these; the HTTP error handler maps
// each class to a status. Each accepts a more specific code, e.g. new NotFoundError('PROJECT_NOT_FOUND').
type Code = ErrorCode | (string & {});

export class DomainError extends Error {
  constructor(
    readonly code: Code,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = new.target.name;
  }
}

export type FieldErrors = Record<string, string[]>;

export class ValidationError extends DomainError {
  /** `extra` adds details next to fieldErrors, e.g. the current legal versions (PP1.1-S04). */
  constructor(
    readonly fieldErrors: FieldErrors,
    code: Code = 'VALIDATION_FAILED',
    extra: Record<string, unknown> = {},
  ) {
    super(code, { ...extra, fieldErrors });
  }
}

/** A malformed or unusable request that isn't a field problem, e.g. a used link (400). */
export class BadRequestError extends DomainError {
  constructor(code: Code, details?: Record<string, unknown>) {
    super(code, details);
  }
}

/** Something that existed but is gone for good, e.g. an expired link (410, PP1.1-S05). */
export class GoneError extends DomainError {
  constructor(code: Code, details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class UnauthenticatedError extends DomainError {
  constructor(code: Code = 'UNAUTHENTICATED', details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class EmailNotVerifiedError extends DomainError {
  constructor(code: Code = 'EMAIL_NOT_VERIFIED', details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class ForbiddenError extends DomainError {
  constructor(code: Code = 'FORBIDDEN', details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class NotFoundError extends DomainError {
  constructor(code: Code = 'NOT_FOUND', details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class ConflictError extends DomainError {
  constructor(code: Code = 'CONFLICT', details?: Record<string, unknown>) {
    super(code, details);
  }
}

export class LimitExceededError extends DomainError {
  constructor(
    readonly retryAfterSec: number,
    code: Code = 'LIMIT_EXCEEDED',
    details?: Record<string, unknown>,
  ) {
    super(code, details);
  }
}

export class RateLimitedError extends DomainError {
  constructor(
    readonly retryAfterSec: number,
    code: Code = 'RATE_LIMITED',
    details?: Record<string, unknown>,
  ) {
    super(code, details);
  }
}

/** A request body or file over its size limit (413, PP1.3-S06). */
export class PayloadTooLargeError extends DomainError {
  constructor(code: Code = 'PAYLOAD_TOO_LARGE', details?: Record<string, unknown>) {
    super(code, details);
  }
}

/** Content of a kind the endpoint doesn't accept (415, PP1.3-S06), judged by its bytes. */
export class UnsupportedMediaTypeError extends DomainError {
  constructor(code: Code = 'UNSUPPORTED_TYPE', details?: Record<string, unknown>) {
    super(code, details);
  }
}
