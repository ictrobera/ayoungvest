import { describe, expect, it, vi } from 'vitest';

import { applyServerErrors } from './form-errors';

import { ApiError } from '@/shared/api/api-error';

// Server field errors into forms (PP1.1-S10, UI-05).
function form(values: Record<string, unknown>) {
  return { setError: vi.fn(), getValues: vi.fn(() => values) };
}
const validation = (fieldErrors: unknown) =>
  new ApiError('VALIDATION_FAILED', 422, 'Validation failed', { fieldErrors });

describe('applyServerErrors (PP1.1-S10)', () => {
  it('puts the first code of each known field on that field and reports a match', () => {
    const f = form({ email: 'x', password: '' });
    const matched = applyServerErrors(
      f as never,
      validation({ email: ['EMAIL_INVALID', 'OTHER'], password: ['PASSWORD_REQUIRED'] }),
    );
    expect(matched).toBe(true);
    expect(f.setError).toHaveBeenCalledWith('email', { type: 'server', message: 'EMAIL_INVALID' });
    expect(f.setError).toHaveBeenCalledWith('password', {
      type: 'server',
      message: 'PASSWORD_REQUIRED',
    });
  });

  it('ignores fields the form does not have, and never touches values', () => {
    const f = form({ email: 'kept@example.com' });
    expect(applyServerErrors(f as never, validation({ name: ['NAME_LENGTH'] }))).toBe(false);
    expect(f.setError).not.toHaveBeenCalled();
  });

  it('returns false for errors without field details or non-API errors', () => {
    const f = form({ email: '' });
    expect(applyServerErrors(f as never, new ApiError('INVALID_CREDENTIALS', 401, 'x'))).toBe(
      false,
    );
    expect(applyServerErrors(f as never, new Error('boom'))).toBe(false);
    expect(applyServerErrors(f as never, validation('not an object'))).toBe(false);
  });
});
