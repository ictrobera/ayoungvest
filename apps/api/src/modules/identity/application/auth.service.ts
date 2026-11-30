import {
  signUpDocumentTypes,
  type ForgotPasswordResponse,
  type LegalDocumentSummary,
  type SessionUser,
  type SignInRequest,
  type SignUpRequest,
  type SignUpResponse,
} from '@ayoungvest/shared';

import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  BadRequestError,
  ConflictError,
  EmailNotVerifiedError,
  ForbiddenError,
  GoneError,
  LimitExceededError,
  UnauthenticatedError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { evaluateLockout, LOCKOUT } from '../domain/lockout.js';
import { validatePassword } from '../domain/password-policy.js';
import { endsSessions } from '../domain/session.js';
import { hashToken, tokenState } from '../domain/token.js';
import { normalizeEmail, signInEligibility } from '../domain/user.js';

import './events.js';
import type {
  AttemptCounter,
  AuthTokenRepository,
  ConsentRepository,
  LegalDocumentRepository,
  NewConsent,
  PasswordHasher,
  UserRepository,
} from './ports.js';
import type { ClientInfo, SessionService } from './session.service.js';
import { signInDeletion } from './sign-in-deletion.js';
import { signInRestriction } from './sign-in-restriction.js';

// Sign-up (PP1.1-S04, ACC-01, TRS-08, LEG-01). Every valid request gets the same answer, "check
// your email", whether the address is new, unverified or already verified; what differs is the
// email sent afterwards (through the outbox). Each branch hashes the password and writes one
// outbox event in one transaction, so timing and side effects look the same from outside.
// Verification (PP1.1-S05, ACC-02): the link proves the email and signs the user in.
// Sign-in (PP1.1-S06, ACC-04): the account's state is revealed only after the correct password,
// and failures count the same for emails without an account, so nothing shows which ones exist.
// Password reset (PP1.1-S07, ACC-05): forgot answers the same for every email; a link resets once.
// Re-authentication and password change (PP1.1-S08, SEC-03): a re-entered password opens a
// 10-minute window for sensitive actions; wrong guesses count on the sign-in lockout.

const SIGN_UP_LOCALE = 'en';

export class AuthService {
  constructor(
    private readonly deps: {
      users: UserRepository;
      consents: ConsentRepository;
      tokens: AuthTokenRepository;
      sessions: SessionService;
      attempts: AttemptCounter;
      legal: LegalDocumentRepository;
      hasher: PasswordHasher;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  async signUp(input: SignUpRequest): Promise<SignUpResponse> {
    validatePassword(input.password);
    const versions = await this.acceptedVersions(input);
    const emailNormalized = normalizeEmail(input.email);
    // In every branch, so the three cost about the same (no timing hint about the account).
    const passwordHash = await this.deps.hasher.hash(input.password);

    const existing = await this.deps.users.findByEmailNormalized(emailNormalized);
    if (!existing) {
      try {
        await this.createAccount(input, emailNormalized, passwordHash, versions);
        return { status: 'check_email' };
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error;
        // A concurrent sign-up created the account first: continue as an existing account.
      }
    }
    const user = existing ?? (await this.deps.users.findByEmailNormalized(emailNormalized));
    if (!user) throw new Error('account missing after a sign-up conflict');
    // The submitted name and password are discarded for existing accounts (founder decision).
    await this.deps.tx.run((tx) =>
      this.deps.events.publish(
        tx,
        user.emailVerifiedAt
          ? { type: 'SignUpAttemptedOnExistingAccount', payload: { userId: user.id } }
          : { type: 'VerificationRequested', payload: { userId: user.id } },
      ),
    );
    return { status: 'check_email' };
  }

  /**
   * Checks the password and starts a session. Locked → 429 SIGN_IN_LOCKED. Wrong password, no such
   * account, or an account being deleted → 401 INVALID_CREDENTIALS, and the failure counts toward
   * the lockout. Only after the correct password: 403 EMAIL_NOT_VERIFIED, ACCOUNT_SUSPENDED,
   * ACCOUNT_BANNED (D-235) or ACCOUNT_DELETION_SCHEDULED with the purge date and a fresh cancel
   * token (PP1.12-S03b, D-537). `currentSessionId` is the browser's old session, ended here (A-6).
   */
  async signIn(
    input: SignInRequest,
    client: ClientInfo,
    currentSessionId?: string,
  ): Promise<{ cookieValue: string; user: SessionUser }> {
    const { attempts, hasher, users, clock } = this.deps;
    const emailNormalized = normalizeEmail(input.email);
    const key = `signin:${emailNormalized}`;
    const lockedSec = await attempts.lockedFor(key);
    if (lockedSec > 0) throw new LimitExceededError(lockedSec, 'SIGN_IN_LOCKED');

    const account = await users.findForSignIn(emailNormalized);
    const passwordHash = account?.passwordHash ?? null;
    let correct = false;
    if (passwordHash) correct = await hasher.verify(passwordHash, input.password);
    else await hasher.verifyDummy(input.password); // no timing hint about the account

    const now = clock.now();
    const eligibility = account && correct ? signInEligibility(account, now) : null;
    if (!account || !passwordHash || !eligibility || eligibility.kind === 'unavailable') {
      await this.recordSignInFailure(key);
      throw new UnauthenticatedError('INVALID_CREDENTIALS');
    }
    if (eligibility.kind === 'deletion_scheduled') {
      const deletion = await signInDeletion(account.id);
      if (!deletion) {
        await this.recordSignInFailure(key);
        throw new UnauthenticatedError('INVALID_CREDENTIALS');
      }
      await attempts.clear(key);
      throw new ForbiddenError('ACCOUNT_DELETION_SCHEDULED', deletion);
    }
    await attempts.clear(key);
    if (eligibility.kind === 'unverified') {
      throw new EmailNotVerifiedError('EMAIL_NOT_VERIFIED', { canResend: true });
    }
    if (eligibility.kind === 'suspended' || eligibility.kind === 'banned') {
      // The reason code and a signed-out appeal link (PP1.11-S05a, D-485), after the password only.
      const restriction = (await signInRestriction(account.id)) ?? {};
      if (eligibility.kind === 'banned') throw new ForbiddenError('ACCOUNT_BANNED', restriction);
      const suspendedUntil = eligibility.until?.toISOString() ?? null;
      throw new ForbiddenError('ACCOUNT_SUSPENDED', { suspendedUntil, ...restriction });
    }

    // Hashing is slow, so it stays outside the transaction.
    const newHash = hasher.needsRehash(passwordHash) ? await hasher.hash(input.password) : null;
    const { cookieValue } = await this.deps.tx.run(async (tx) => {
      if (newHash) await users.updatePasswordHash(account.id, newHash, tx);
      if (account.status === 'suspended') await users.reactivate(account.id, tx); // it has ended (A-2)
      await users.touchLastActive(account.id, now, tx);
      return this.deps.sessions.create(account.id, client, tx);
    });
    if (currentSessionId) await this.deps.sessions.revoke(currentSessionId);
    const user = await this.deps.sessions.sessionUser(account.id);
    if (!user) throw new Error('account missing after sign-in');
    return { cookieValue, user };
  }

  private async recordSignInFailure(key: string): Promise<void> {
    const failures = await this.deps.attempts.recordFailure(key, LOCKOUT.windowSec);
    if (evaluateLockout(failures) === 'locked') {
      await this.deps.attempts.lock(key, LOCKOUT.lockSec);
    }
  }

  /**
   * Verifies the email behind a link and starts a session, in one transaction: the token is marked
   * used (only once, even with two clicks), the email verified, and the session created. Expired
   * links → 410 TOKEN_EXPIRED; unknown, used or unusable ones (banned, deleted) → 400 TOKEN_INVALID.
   */
  async verifyEmail(
    rawToken: string,
    client: ClientInfo,
  ): Promise<{ cookieValue: string; user: SessionUser }> {
    const now = this.deps.clock.now();
    const token = await this.deps.tokens.findByHash(hashToken(rawToken), 'email_verify');
    if (!token) throw new BadRequestError('TOKEN_INVALID');
    const state = tokenState(token, now);
    if (state === 'expired') throw new GoneError('TOKEN_EXPIRED');
    if (state === 'used') throw new BadRequestError('TOKEN_INVALID');
    const account = await this.deps.users.findById(token.userId);
    // Same answer as an unknown link, so the reason isn't revealed (D-233).
    if (!account || endsSessions(account.status)) throw new BadRequestError('TOKEN_INVALID');

    const { cookieValue } = await this.deps.tx.run(async (tx) => {
      if (!(await this.deps.tokens.markUsed(token.id, now, tx))) {
        throw new BadRequestError('TOKEN_INVALID'); // a concurrent request used it first
      }
      await this.deps.users.markVerified(account.id, now, tx);
      await this.deps.events.publish(tx, {
        type: 'EmailVerified',
        payload: { userId: account.id },
      });
      return this.deps.sessions.create(account.id, client, tx);
    });
    const user = await this.deps.sessions.sessionUser(account.id);
    if (!user) throw new Error('account missing after verification');
    return { cookieValue, user };
  }

  /** Always "check your email"; only an existing unverified account gets a new link (S04 handler). */
  async resendVerification(email: string): Promise<SignUpResponse> {
    const user = await this.deps.users.findByEmailNormalized(normalizeEmail(email));
    if (user && !user.emailVerifiedAt && !endsSessions(user.status)) {
      await this.deps.tx.run((tx) =>
        this.deps.events.publish(tx, {
          type: 'VerificationRequested',
          payload: { userId: user.id },
        }),
      );
    }
    return { status: 'check_email' };
  }

  /**
   * Forgot password (ACC-05): always "check your email". Only an existing account that isn't being
   * deleted gets a link (the handler creates and emails it). One indexed lookup and at most one
   * outbox insert, so the answer takes about as long either way.
   */
  async forgotPassword(email: string): Promise<ForgotPasswordResponse> {
    const user = await this.deps.users.findByEmailNormalized(normalizeEmail(email));
    if (user && user.status !== 'deleted' && user.status !== 'pending_deletion') {
      await this.deps.tx.run((tx) =>
        this.deps.events.publish(tx, {
          type: 'PasswordResetRequested',
          payload: { userId: user.id },
        }),
      );
    }
    return { status: 'check_email' };
  }

  /**
   * Sets a new password from a reset link (ACC-05), in one transaction: the link is used up (only
   * once, even with two clicks), the hash replaced, every session ended, an unverified email marked
   * verified, since the link proves the address (A-1), and a "password changed" email queued
   * (D-243). Then the sign-in lockout is cleared.
   * Expired → 410 TOKEN_EXPIRED; unknown, used, or for an account being deleted → 400
   * RESET_LINK_INVALID (D-241). A banned account may reset; sign-in still refuses it (D-235).
   */
  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    validatePassword(newPassword, 'newPassword'); // before the link is touched, so it stays usable
    const now = this.deps.clock.now();
    const token = await this.deps.tokens.findByHash(hashToken(rawToken), 'password_reset');
    if (!token) throw new BadRequestError('RESET_LINK_INVALID');
    const state = tokenState(token, now);
    if (state === 'expired') throw new GoneError('TOKEN_EXPIRED');
    if (state === 'used') throw new BadRequestError('RESET_LINK_INVALID');
    const account = await this.deps.users.findById(token.userId);
    if (!account || account.status === 'deleted' || account.status === 'pending_deletion') {
      throw new BadRequestError('RESET_LINK_INVALID');
    }

    const passwordHash = await this.deps.hasher.hash(newPassword); // slow: outside the transaction
    await this.deps.tx.run(async (tx) => {
      if (!(await this.deps.tokens.markUsed(token.id, now, tx))) {
        throw new BadRequestError('RESET_LINK_INVALID'); // a concurrent request used it first
      }
      await this.deps.users.updatePasswordHash(account.id, passwordHash, tx);
      await this.deps.sessions.revokeAll(account.id, { tx });
      await this.deps.users.markVerified(account.id, now, tx);
      await this.deps.events.publish(tx, {
        type: 'PasswordChanged',
        payload: { userId: account.id },
      });
    });
    await this.deps.attempts.clear(`signin:${normalizeEmail(account.email)}`);
  }

  /**
   * Re-enters the password in a session (SEC-03), stamping its re-authentication time so
   * requireRecentAuth lets sensitive actions through for 10 minutes. Failures count on the sign-in
   * lockout for the account's email (A-4, D-243): locked → 429 SIGN_IN_LOCKED; wrong password, or
   * an account without one → 401 INVALID_CREDENTIALS.
   */
  async reauthenticate(sessionId: string, userId: string, password: string): Promise<void> {
    const { attempts, hasher, users } = this.deps;
    const user = await users.findById(userId);
    if (!user) throw new UnauthenticatedError();
    const emailNormalized = normalizeEmail(user.email);
    const key = `signin:${emailNormalized}`;
    const lockedSec = await attempts.lockedFor(key);
    if (lockedSec > 0) throw new LimitExceededError(lockedSec, 'SIGN_IN_LOCKED');

    const passwordHash = (await users.findForSignIn(emailNormalized))?.passwordHash ?? null;
    let correct = false;
    if (passwordHash) correct = await hasher.verify(passwordHash, password);
    else await hasher.verifyDummy(password); // same cost without a password
    if (!correct) {
      await this.recordSignInFailure(key);
      throw new UnauthenticatedError('INVALID_CREDENTIALS');
    }
    await attempts.clear(key);
    await this.deps.sessions.markReauthenticated(sessionId);
  }

  /**
   * Sets a new password for a signed-in member who re-authenticated recently (requireRecentAuth
   * on the route), in one transaction: the hash, every other session ended (this one stays), and a
   * "password changed" email queued (D-243). Changing to the same password is allowed.
   */
  async changePassword(userId: string, sessionId: string, newPassword: string): Promise<void> {
    validatePassword(newPassword, 'newPassword');
    const passwordHash = await this.deps.hasher.hash(newPassword); // slow: outside the transaction
    await this.deps.tx.run(async (tx) => {
      await this.deps.users.updatePasswordHash(userId, passwordHash, tx);
      await this.deps.sessions.revokeAll(userId, { except: sessionId, tx });
      await this.deps.events.publish(tx, { type: 'PasswordChanged', payload: { userId } });
    });
  }

  /**
   * The accepted version of each required document. All three must be accepted at their current
   * version, and data hosting consented to; otherwise 422 with the current versions.
   */
  private async acceptedVersions(input: SignUpRequest): Promise<Map<string, string>> {
    const current = await this.deps.legal.current(SIGN_UP_LOCALE);
    const required = current.filter((doc) =>
      (signUpDocumentTypes as readonly string[]).includes(doc.type),
    );
    if (required.length !== signUpDocumentTypes.length) {
      throw new Error('a required legal document is not published'); // a deployment fault: 500
    }
    const accepted = new Map<string, string>(
      input.acceptedDocuments.map((d) => [d.type, d.version]),
    );
    const ok =
      input.dataHostingConsent && required.every((doc) => accepted.get(doc.type) === doc.version);
    if (!ok) throw legalAcceptanceRequired(required);
    return accepted;
  }

  private async createAccount(
    input: SignUpRequest,
    emailNormalized: string,
    passwordHash: string,
    versions: Map<string, string>,
  ): Promise<void> {
    const { newId, clock } = this.deps;
    const userId = newId();
    const grantedAt = clock.now();
    const consent = (kind: NewConsent['kind'], documentVersion: string): NewConsent => ({
      id: newId(),
      userId,
      kind,
      documentVersion,
      grantedAt,
    });
    const privacyVersion = versions.get('privacy')!;
    await this.deps.tx.run(async (tx) => {
      await this.deps.users.create(
        {
          id: userId,
          email: input.email,
          emailNormalized,
          passwordHash,
          displayName: input.name,
          locale: SIGN_UP_LOCALE,
        },
        tx,
      );
      await this.deps.consents.createMany(
        [
          consent('terms', versions.get('terms')!),
          consent('privacy', privacyVersion),
          consent('code_of_conduct', versions.get('code_of_conduct')!),
          // Data hosting is consented to under the Privacy Notice's version (A-12).
          consent('data_hosting', privacyVersion),
        ],
        tx,
      );
      await this.deps.events.publish(tx, { type: 'UserSignedUp', payload: { userId } });
    });
  }
}

function legalAcceptanceRequired(current: LegalDocumentSummary[]): ValidationError {
  return new ValidationError(
    { acceptedDocuments: ['LEGAL_ACCEPTANCE_REQUIRED'] },
    'LEGAL_ACCEPTANCE_REQUIRED',
    { current: current.map(({ type, version }) => ({ type, version })) },
  );
}
