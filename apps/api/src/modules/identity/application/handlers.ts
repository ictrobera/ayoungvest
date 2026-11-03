import type { DomainEvent } from '../../../shared/application/events.js';
import type { RateLimiter } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { generateToken, tokenExpiresAt } from '../domain/token.js';

import './events.js';
import type { AccountEmailQueue, AuthTokenRepository, UserRepository } from './ports.js';

// Outbox handlers for sign-up (PP1.1-S04) and password reset (PP1.1-S07). Tokens are created here,
// in the worker, so a raw token exists only in the email and never in a database row (design note).
// Delivery is at least once: a rerun creates a fresh token and a new email whose idempotency key
// is that token's ID, so the link that arrives last always works.

export const VERIFY_EMAIL_TEMPLATE = 'verify-email';
export const SIGNUP_EXISTING_TEMPLATE = 'signup-existing-account';
export const RESET_PASSWORD_TEMPLATE = 'reset-password';
export const PASSWORD_CHANGED_TEMPLATE = 'password-changed';
const NOTICE_WINDOW_SEC = 60 * 60; // at most one "someone tried to sign up" email an hour (A-5)

type Deps = {
  users: UserRepository;
  tokens: AuthTokenRepository;
  emails: AccountEmailQueue;
  rateLimiter: RateLimiter;
  clock: Clock;
  newId: () => string;
  appOrigin: string;
};

export function identityHandlers(deps: Deps) {
  /** Replaces any unused verification link with a new one and emails it. */
  async function sendVerification(userId: string): Promise<void> {
    const user = await deps.users.findById(userId);
    if (!user || user.emailVerifiedAt) return; // gone, or verified in the meantime
    const now = deps.clock.now();
    await deps.tokens.invalidateUnused(userId, 'email_verify', now);
    const { raw, hash } = generateToken();
    const tokenId = deps.newId();
    await deps.tokens.create({
      id: tokenId,
      userId,
      purpose: 'email_verify',
      tokenHash: hash,
      expiresAt: tokenExpiresAt('email_verify', now),
    });
    await deps.emails.enqueue({
      templateId: VERIFY_EMAIL_TEMPLATE,
      userId,
      locale: user.locale,
      vars: { verifyUrl: `${deps.appOrigin}/verify-email?token=${raw}` },
      idempotencyKey: `verify-${tokenId}`,
    });
  }

  /** Replaces any unused reset link with a new one and emails it (ACC-05); the newest link wins. */
  async function sendPasswordReset(userId: string): Promise<void> {
    const user = await deps.users.findById(userId);
    if (!user || user.status === 'deleted' || user.status === 'pending_deletion') return;
    const now = deps.clock.now();
    await deps.tokens.invalidateUnused(userId, 'password_reset', now);
    const { raw, hash } = generateToken();
    const tokenId = deps.newId();
    await deps.tokens.create({
      id: tokenId,
      userId,
      purpose: 'password_reset',
      tokenHash: hash,
      expiresAt: tokenExpiresAt('password_reset', now),
    });
    await deps.emails.enqueue({
      templateId: RESET_PASSWORD_TEMPLATE,
      userId,
      locale: user.locale,
      vars: { resetUrl: `${deps.appOrigin}/reset-password?token=${raw}` },
      idempotencyKey: `reset-${tokenId}`,
    });
  }

  /** "Your password was changed" (D-243): a takeover gets noticed; the button leads to a reset. */
  async function sendPasswordChanged(eventId: string, userId: string): Promise<void> {
    const user = await deps.users.findById(userId);
    if (!user || user.status === 'deleted' || user.status === 'pending_deletion') return;
    await deps.emails.enqueue({
      templateId: PASSWORD_CHANGED_TEMPLATE,
      userId,
      locale: user.locale,
      vars: { forgotUrl: `${deps.appOrigin}/forgot-password` },
      idempotencyKey: `password-changed-${eventId}`,
    });
  }

  return {
    PasswordChanged: (event: DomainEvent<'PasswordChanged'>) =>
      sendPasswordChanged(event.id, event.payload.userId),
    PasswordResetRequested: (event: DomainEvent<'PasswordResetRequested'>) =>
      sendPasswordReset(event.payload.userId),
    UserSignedUp: (event: DomainEvent<'UserSignedUp'>) => sendVerification(event.payload.userId),
    VerificationRequested: (event: DomainEvent<'VerificationRequested'>) =>
      sendVerification(event.payload.userId),
    SignUpAttemptedOnExistingAccount: async (
      event: DomainEvent<'SignUpAttemptedOnExistingAccount'>,
    ) => {
      const { userId } = event.payload;
      const user = await deps.users.findById(userId);
      if (!user) return;
      const { allowed } = await deps.rateLimiter.hit(
        `signup-notice:${userId}`,
        NOTICE_WINDOW_SEC,
        1,
      );
      if (!allowed) return;
      await deps.emails.enqueue({
        templateId: SIGNUP_EXISTING_TEMPLATE,
        userId,
        locale: user.locale,
        vars: { signInUrl: `${deps.appOrigin}/sign-in` },
        idempotencyKey: `signup-notice-${event.id}`,
      });
    },
  };
}
