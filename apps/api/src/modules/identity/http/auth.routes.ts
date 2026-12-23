import {
  changePasswordRequestSchema,
  forgotPasswordRequestSchema,
  reauthenticateRequestSchema,
  resendVerificationRequestSchema,
  resetPasswordRequestSchema,
  signInRequestSchema,
  signUpRequestSchema,
  verifyEmailRequestSchema,
  type ChangePasswordRequest,
  type ForgotPasswordRequest,
  type ReauthenticateRequest,
  type ResendVerificationRequest,
  type ResetPasswordRequest,
  type SessionResponse,
  type SignInRequest,
  type SignInResponse,
  type SignUpRequest,
  type VerifyEmailRequest,
  type VerifyEmailResponse,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRecentAuth } from '../../../shared/http/middleware/require-recent-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent } from '../../../shared/http/respond.js';
import type { AuthService } from '../application/auth.service.js';
import type { SessionService } from '../application/session.service.js';

import { clearSessionCookie, setSessionCookie } from './session-cookie.js';

// Auth routes (PP1.1-S03–S08): session, sign-out, sign-up, email verification, resend, sign-in,
// password reset, re-authentication and password change.
export function authRoutes(deps: {
  sessions: SessionService;
  auth: AuthService;
  cookieName: string;
  /** False until legal v1 (A3, D-683): the route answers as if it weren't there. */
  signUpOpen: boolean;
  signUpLimit: RequestHandler[];
  resendLimit: RequestHandler[];
  signInLimit: RequestHandler[];
  forgotLimit: RequestHandler[];
  resetLimit: RequestHandler[];
  clock: { now(): Date };
}): Router {
  const { sessions, auth, cookieName } = deps;
  const router = Router();

  router.get('/auth/session', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = req.session ? await sessions.sessionUser(req.session.userId) : null;
    const data: SessionResponse = {
      user,
      csrfToken: user && req.session ? req.session.csrfToken : null,
    };
    res.json({ data });
  });

  // Idempotent: without a session there is nothing to end, and the answer is the same.
  router.post('/auth/sign-out', async (req, res) => {
    if (req.session) await sessions.revoke(req.session.id);
    clearSessionCookie(res, cookieName);
    noContent(res);
  });

  // Public; CSRF allow-listed (Origin check only). 202 whatever the account state (no enumeration).
  // Closed (SIGN_UP_OPEN=false): a 404 before the rate limit or validation, so nothing is created
  // or sent; the web shows "Coming soon" there anyway (D-229, D-683).
  router.post(
    '/auth/sign-up',
    (_req, _res, next) => next(deps.signUpOpen ? undefined : new NotFoundError()),
    ...deps.signUpLimit,
    validate({ body: signUpRequestSchema }),
    async (req, res) => {
      const data = await auth.signUp(req.valid.body as SignUpRequest);
      res.status(202).json({ data });
    },
  );

  // Public; CSRF allow-listed. A valid link verifies the email and signs the user in (ACC-02).
  router.post(
    '/auth/verify-email',
    validate({ body: verifyEmailRequestSchema }),
    async (req, res) => {
      const { token } = req.valid.body as VerifyEmailRequest;
      const { cookieValue, user } = await auth.verifyEmail(token, {
        ip: req.ip,
        userAgent: req.get('user-agent'),
      });
      // The browser had another session: end it, since its cookie is replaced now.
      if (req.session) await sessions.revoke(req.session.id);
      setSessionCookie(res, cookieName, cookieValue);
      const data: VerifyEmailResponse = { verified: true, user };
      res.json({ data });
    },
  );

  // Public, by email; always 202 (never reveals whether the email has an account).
  router.post(
    '/auth/verification/resend',
    validate({ body: resendVerificationRequestSchema }), // first: the limit keys on the valid email
    ...deps.resendLimit,
    async (req, res) => {
      const { email } = req.valid.body as ResendVerificationRequest;
      res.status(202).json({ data: await auth.resendVerification(email) });
    },
  );

  // Public; CSRF allow-listed. Validation comes first: the limit keys on the valid email (D-235).
  router.post(
    '/auth/sign-in',
    validate({ body: signInRequestSchema }),
    ...deps.signInLimit,
    async (req, res) => {
      const { cookieValue, user } = await auth.signIn(
        req.valid.body as SignInRequest,
        { ip: req.ip, userAgent: req.get('user-agent') },
        req.session?.id,
      );
      setSessionCookie(res, cookieName, cookieValue);
      const data: SignInResponse = { user };
      res.json({ data });
    },
  );

  // Public, by email; CSRF allow-listed. Always 202 (ACC-05): never reveals whether the email has an
  // account. Validation first: the limit keys on the valid email (3/h per email, 20/h per IP).
  router.post(
    '/auth/password/forgot',
    validate({ body: forgotPasswordRequestSchema }),
    ...deps.forgotLimit,
    async (req, res) => {
      const { email } = req.valid.body as ForgotPasswordRequest;
      res.status(202).json({ data: await auth.forgotPassword(email) });
    },
  );

  // Public; CSRF allow-listed. A valid link sets the new password once and ends every session,
  // including this browser's (its cookie is cleared); the user signs in again with the new one.
  router.post(
    '/auth/password/reset',
    validate({ body: resetPasswordRequestSchema }), // first: the limit keys on the valid token
    ...deps.resetLimit,
    async (req, res) => {
      const { token, newPassword } = req.valid.body as ResetPasswordRequest;
      await auth.resetPassword(token, newPassword);
      if (req.session) clearSessionCookie(res, cookieName);
      noContent(res);
    },
  );

  // Signed in, with CSRF (not on the allow-list). Opens the 10-minute window for sensitive actions
  // (SEC-03); failures count on the sign-in lockout (A-4).
  router.post(
    '/auth/reauthenticate',
    requireAuth,
    validate({ body: reauthenticateRequestSchema }),
    async (req, res) => {
      const { password } = req.valid.body as ReauthenticateRequest;
      await auth.reauthenticate(req.session!.id, req.actor.userId!, password);
      noContent(res);
    },
  );

  // Signed in, with CSRF, re-authenticated within 10 minutes. Other sessions end; this one stays.
  router.post(
    '/auth/password/change',
    requireRecentAuth(deps.clock),
    validate({ body: changePasswordRequestSchema }),
    async (req, res) => {
      const { newPassword } = req.valid.body as ChangePasswordRequest;
      await auth.changePassword(req.actor.userId!, req.session!.id, newPassword);
      noContent(res);
    },
  );

  return router;
}
