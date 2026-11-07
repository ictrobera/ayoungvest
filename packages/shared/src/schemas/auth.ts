import { z } from 'zod';

import { limits } from '../constants/limits.js';

// Sessions (PP1.1-S03, ACC-04): GET /api/v1/auth/session. Password contracts follow
// in S07 and S08.

export const userStatuses = [
  'active',
  'suspended',
  'banned',
  'pending_deletion',
  'deleted',
] as const;
export const userRoles = ['member', 'curator', 'moderator', 'admin'] as const;
export const calendars = ['gregorian', 'ethiopian'] as const;

/** The signed-in user as the web app sees it. `displayName` is null until a profile exists. */
export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string().nullable(),
  emailVerified: z.boolean(),
  roles: z.array(z.enum(userRoles)),
  status: z.enum(userStatuses),
  locale: z.string(),
  calendar: z.enum(calendars),
  /** Synced from the server after sign-in (PP1.3-S04, D-h). */
  theme: z.enum(['light', 'dark', 'system']),
  /** False until onboarding is done or skipped through (PP1.3-S04, D-257 A-9). */
  onboardingCompleted: z.boolean(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/** `user` and `csrfToken` are both null for visitors. */
export const sessionResponseSchema = z.object({
  user: sessionUserSchema.nullable(),
  csrfToken: z.string().nullable(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;

// Sign-up (PP1.1-S04, ACC-01, TRS-08, LEG-01). Field errors are codes the web app translates.

const codePoints = (value: string) => [...value].length;

/** The documents a new member accepts; the IP Notice is informational only. */
export const signUpDocumentTypes = ['terms', 'privacy', 'code_of_conduct'] as const;

export const signUpRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .refine((v) => codePoints(v) >= 1 && codePoints(v) <= limits.auth.nameMax, 'NAME_LENGTH'),
  email: z.string().trim().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
  password: z
    .string()
    .refine(
      (v) => codePoints(v) >= limits.auth.passwordMin && codePoints(v) <= limits.auth.passwordMax,
      'PASSWORD_LENGTH',
    ),
  acceptedDocuments: z
    .array(z.object({ type: z.enum(signUpDocumentTypes), version: z.string().min(1).max(20) }))
    .max(signUpDocumentTypes.length),
  dataHostingConsent: z.boolean(),
});
export type SignUpRequest = z.infer<typeof signUpRequestSchema>;

/** Always the same answer, whether or not the email already has an account (no enumeration). */
export const signUpResponseSchema = z.object({ status: z.literal('check_email') });
export type SignUpResponse = z.infer<typeof signUpResponseSchema>;

// Email verification and resend (PP1.1-S05, ACC-02). The token is the 43-character base64url
// value from the email link.

export const verifyEmailRequestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'TOKEN_INVALID'),
});
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

/** The link signs the user in: the response carries the session user, and the cookie is set. */
export const verifyEmailResponseSchema = z.object({
  verified: z.literal(true),
  user: sessionUserSchema,
});
export type VerifyEmailResponse = z.infer<typeof verifyEmailResponseSchema>;

/** Always answered with 202 `check_email`, whether or not the email has an account. */
export const resendVerificationRequestSchema = z.object({
  email: z.string().trim().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
});
export type ResendVerificationRequest = z.infer<typeof resendVerificationRequestSchema>;

// Sign-in (PP1.1-S06, ACC-04). The password's length rule isn't checked here: the form must not
// hint at it, and only the stored hash decides. The cap just bounds the work (4 bytes a character).

export const signInRequestSchema = z.object({
  email: z.string().trim().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
  password: z
    .string()
    .min(1, 'PASSWORD_REQUIRED')
    .max(limits.auth.passwordMax * 4, 'PASSWORD_REQUIRED'),
});
export type SignInRequest = z.infer<typeof signInRequestSchema>;

export const signInResponseSchema = z.object({ user: sessionUserSchema });
export type SignInResponse = z.infer<typeof signInResponseSchema>;

// Password reset (PP1.1-S07, ACC-05). Forgot is always 202 `check_email`, like sign-up; reset is
// 204. A malformed link gets the reset's own code (D-241), not the email-confirmation one.

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
});
export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const forgotPasswordResponseSchema = z.object({ status: z.literal('check_email') });
export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'RESET_LINK_INVALID'),
  newPassword: z
    .string()
    .refine(
      (v) => codePoints(v) >= limits.auth.passwordMin && codePoints(v) <= limits.auth.passwordMax,
      'PASSWORD_LENGTH',
    ),
});
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

// Re-authentication and password change (PP1.1-S08, SEC-03). Like sign-in, re-authentication
// applies no length rule to the password it checks; the new password follows the sign-up rule.

export const reauthenticateRequestSchema = z.object({
  password: z
    .string()
    .min(1, 'PASSWORD_REQUIRED')
    .max(limits.auth.passwordMax * 4, 'PASSWORD_REQUIRED'),
});
export type ReauthenticateRequest = z.infer<typeof reauthenticateRequestSchema>;

export const changePasswordRequestSchema = z.object({
  newPassword: z
    .string()
    .refine(
      (v) => codePoints(v) >= limits.auth.passwordMin && codePoints(v) <= limits.auth.passwordMax,
      'PASSWORD_LENGTH',
    ),
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;
