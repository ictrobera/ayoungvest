import { limits } from '@ayoungvest/shared';

import { ValidationError } from '../../../shared/domain/errors.js';

// Password rule (PP1.1-S02, ACC-01, D-k): length only, 10–128 Unicode code points (so an emoji
// counts as one character). No composition or breach-list rules.

/** Throws a ValidationError on `field` (code PASSWORD_LENGTH) unless the length is allowed. */
export function validatePassword(password: string, field = 'password'): void {
  const length = [...password].length;
  if (length < limits.auth.passwordMin || length > limits.auth.passwordMax) {
    throw new ValidationError({ [field]: ['PASSWORD_LENGTH'] });
  }
}
