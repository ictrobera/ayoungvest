import { describe, expect, it } from 'vitest';

import {
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  resendVerificationRequestSchema,
  reauthenticateRequestSchema,
  resetPasswordRequestSchema,
  sessionResponseSchema,
  signInRequestSchema,
  signUpRequestSchema,
  verifyEmailRequestSchema,
} from './auth.js';

describe('auth schemas (PP1.1-S03)', () => {
  const user = {
    id: 'u1',
    email: 'a@example.com',
    displayName: null,
    emailVerified: true,
    roles: ['member'],
    status: 'active',
    locale: 'en',
    calendar: 'gregorian',
    theme: 'system',
    onboardingCompleted: false,
  };

  it('a session response has a user and a CSRF token, or neither', () => {
    expect(sessionResponseSchema.safeParse({ user, csrfToken: 'x' }).success).toBe(true);
    expect(sessionResponseSchema.safeParse({ user: null, csrfToken: null }).success).toBe(true);
  });

  it('rejects unknown roles and statuses', () => {
    const bad = (patch: object) =>
      sessionResponseSchema.safeParse({ user: { ...user, ...patch }, csrfToken: 'x' }).success;
    expect(bad({ roles: ['owner'] })).toBe(false);
    expect(bad({ status: 'anonymous' })).toBe(false);
  });
});

describe('sign-up request (PP1.1-S04)', () => {
  const valid = {
    name: '  Abebe Kebede ',
    email: ' Abebe@Example.com ',
    password: 'ten chars!',
    acceptedDocuments: [{ type: 'terms', version: '1' }],
    dataHostingConsent: true,
  };
  const errors = (patch: object) => {
    const result = signUpRequestSchema.safeParse({ ...valid, ...patch });
    return result.success ? [] : result.error.issues.map((i) => `${i.path[0]}:${i.message}`);
  };

  it('trims the name and email; the password is kept as typed', () => {
    const parsed = signUpRequestSchema.parse(valid);
    expect(parsed).toMatchObject({ name: 'Abebe Kebede', email: 'Abebe@Example.com' });
    expect(parsed.password).toBe('ten chars!');
  });

  it('counts characters, not UTF-16 units, for the password and name limits', () => {
    expect(errors({ password: 'nine char' })).toEqual(['password:PASSWORD_LENGTH']);
    expect(errors({ password: '😀'.repeat(10) })).toEqual([]);
    expect(errors({ password: 'x'.repeat(129) })).toEqual(['password:PASSWORD_LENGTH']);
    expect(errors({ name: '   ' })).toEqual(['name:NAME_LENGTH']);
    expect(errors({ name: 'n'.repeat(101) })).toEqual(['name:NAME_LENGTH']);
  });

  it('rejects invalid emails and unknown document types', () => {
    expect(errors({ email: 'not-an-email' })).toEqual(['email:EMAIL_INVALID']);
    expect(errors({ acceptedDocuments: [{ type: 'ip_notice', version: '1' }] })).toHaveLength(1);
  });
});

describe('verify and resend requests (PP1.1-S05)', () => {
  it('a token is exactly 43 base64url characters', () => {
    expect(verifyEmailRequestSchema.safeParse({ token: 'a'.repeat(43) }).success).toBe(true);
    expect(verifyEmailRequestSchema.safeParse({ token: 'a'.repeat(42) }).success).toBe(false);
    expect(verifyEmailRequestSchema.safeParse({ token: `${'a'.repeat(42)}=` }).success).toBe(false);
  });

  it('resend takes a trimmed email', () => {
    expect(resendVerificationRequestSchema.parse({ email: ' a@example.com ' })).toEqual({
      email: 'a@example.com',
    });
    expect(resendVerificationRequestSchema.safeParse({ email: 'nope' }).success).toBe(false);
  });
});

describe('sign-in request (PP1.1-S06)', () => {
  it('needs an email and a password, but applies no password length rule', () => {
    const ok = (body: object) => signInRequestSchema.safeParse(body).success;
    expect(ok({ email: 'a@example.com', password: 'x' })).toBe(true);
    expect(ok({ email: 'a@example.com', password: '' })).toBe(false);
    expect(ok({ email: 'nope', password: 'x' })).toBe(false);
    expect(ok({ email: 'a@example.com', password: 'x'.repeat(513) })).toBe(false);
  });
});

describe('forgot and reset requests (PP1.1-S07)', () => {
  it('forgot takes a trimmed email', () => {
    expect(forgotPasswordRequestSchema.parse({ email: ' a@example.com ' })).toEqual({
      email: 'a@example.com',
    });
    expect(forgotPasswordRequestSchema.safeParse({ email: 'nope' }).success).toBe(false);
  });

  it('reset needs a 43-character token and a 10–128 character password', () => {
    const issues = (body: object) => {
      const result = resetPasswordRequestSchema.safeParse(body);
      return result.success ? [] : result.error.issues.map((i) => `${i.path[0]}:${i.message}`);
    };
    const token = 'a'.repeat(43);
    expect(issues({ token, newPassword: 'x'.repeat(10) })).toEqual([]);
    expect(issues({ token, newPassword: '🙂'.repeat(10) })).toEqual([]); // code points, not bytes
    expect(issues({ token, newPassword: 'x'.repeat(9) })).toEqual(['newPassword:PASSWORD_LENGTH']);
    expect(issues({ token, newPassword: 'x'.repeat(129) })).toEqual([
      'newPassword:PASSWORD_LENGTH',
    ]);
    // A malformed link gets the reset's own code (D-241), not the email-confirmation one.
    expect(issues({ token: 'short', newPassword: 'x'.repeat(10) })).toEqual([
      'token:RESET_LINK_INVALID',
    ]);
  });
});

describe('re-authentication and password change requests (PP1.1-S08)', () => {
  it('re-authentication needs a password but applies no length rule, like sign-in', () => {
    const ok = (body: object) => reauthenticateRequestSchema.safeParse(body).success;
    expect(ok({ password: 'x' })).toBe(true);
    expect(ok({ password: '' })).toBe(false);
    expect(ok({ password: 'x'.repeat(513) })).toBe(false);
  });

  it('a new password follows the 10–128 character rule', () => {
    const ok = (newPassword: string) =>
      changePasswordRequestSchema.safeParse({ newPassword }).success;
    expect(ok('x'.repeat(10))).toBe(true);
    expect(ok('x'.repeat(9))).toBe(false);
    expect(ok('x'.repeat(129))).toBe(false);
  });
});
