import { describe, expect, it } from 'vitest';

import { ValidationError } from '../../../shared/domain/errors.js';

import { validatePassword } from './password-policy.js';

describe('validatePassword (PP1.1-S02, ACC-01)', () => {
  it.each([
    [9, false],
    [10, true],
    [128, true],
    [129, false],
  ])('%i characters → allowed: %s', (length, allowed) => {
    const run = () => validatePassword('a'.repeat(length));
    if (allowed) expect(run).not.toThrow();
    else expect(run).toThrow(ValidationError);
  });

  it('counts Unicode code points, so 10 emoji are 10 characters (not 20 code units)', () => {
    expect(() => validatePassword('🔒'.repeat(10))).not.toThrow();
    expect(() => validatePassword('🔒'.repeat(9))).toThrow(ValidationError);
  });

  it('reports the field and a stable code the web form translates', () => {
    try {
      validatePassword('short');
      expect.unreachable();
    } catch (error) {
      expect((error as ValidationError).fieldErrors).toEqual({ password: ['PASSWORD_LENGTH'] });
    }
  });
});
