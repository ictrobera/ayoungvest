import { describe, expect, it } from 'vitest';

import {
  ConflictError,
  DomainError,
  EmailNotVerifiedError,
  ForbiddenError,
  LimitExceededError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from './errors.js';

describe('domain errors', () => {
  it.each([
    [new UnauthenticatedError(), 'UNAUTHENTICATED'],
    [new EmailNotVerifiedError(), 'EMAIL_NOT_VERIFIED'],
    [new ForbiddenError(), 'FORBIDDEN'],
    [new NotFoundError(), 'NOT_FOUND'],
    [new ConflictError(), 'CONFLICT'],
    [new LimitExceededError(60), 'LIMIT_EXCEEDED'],
    [new RateLimitedError(30), 'RATE_LIMITED'],
    [new ValidationError({ email: ['Invalid'] }), 'VALIDATION_FAILED'],
  ])('%s has its default code', (error, code) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe(code);
    expect(error.message).toBe(code);
  });

  it('accepts a more specific code', () => {
    expect(new NotFoundError('PROJECT_NOT_FOUND').code).toBe('PROJECT_NOT_FOUND');
    expect(new ConflictError('EMAIL_TAKEN', { field: 'email' }).details).toEqual({
      field: 'email',
    });
  });

  it('keeps retryAfterSec on limit errors', () => {
    expect(new RateLimitedError(30).retryAfterSec).toBe(30);
    expect(new LimitExceededError(5, 'DAILY_LIMIT').retryAfterSec).toBe(5);
  });

  it('keeps field errors and exposes them as details', () => {
    const error = new ValidationError({ 'query.limit': ['Too big'] });
    expect(error.fieldErrors).toEqual({ 'query.limit': ['Too big'] });
    expect(error.details).toEqual({ fieldErrors: { 'query.limit': ['Too big'] } });
  });
});
