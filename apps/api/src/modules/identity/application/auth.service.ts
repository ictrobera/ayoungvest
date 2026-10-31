import {
  signUpDocumentTypes,
  type LegalDocumentSummary,
  type SessionUser,
  type SignUpRequest,
  type SignUpResponse,
} from '@ayoungvest/shared';

import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  BadRequestError,
  ConflictError,
  GoneError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import { validatePassword } from '../domain/password-policy.js';
import { endsSessions } from '../domain/session.js';
import { hashToken, tokenState } from '../domain/token.js';
import { normalizeEmail } from '../domain/user.js';

import './events.js';
import type {
  AuthTokenRepository,
  ConsentRepository,
  LegalDocumentRepository,
  NewConsent,
  PasswordHasher,
  UserRepository,
} from './ports.js';
import type { ClientInfo, SessionService } from './session.service.js';

// Sign-up (PP1.1-S04, ACC-01, TRS-08, LEG-01). Every valid request gets the same answer, "check
// your email", whether the address is new, unverified or already verified; what differs is the
// email sent afterwards (through the outbox). Each branch hashes the password and writes one
// outbox event in one transaction, so timing and side effects look the same from outside.
// Verification (PP1.1-S05, ACC-02): the link proves the email and signs the user in.

const SIGN_UP_LOCALE = 'en';

export class AuthService {
  constructor(
    private readonly deps: {
      users: UserRepository;
      consents: ConsentRepository;
      tokens: AuthTokenRepository;
      sessions: SessionService;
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
