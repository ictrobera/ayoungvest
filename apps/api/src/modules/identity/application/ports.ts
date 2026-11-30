// Identity module ports (PP1.1). Later slices add their own (repositories grow as flows need them).

import type { LegalDocumentSummary, SessionUser } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { TokenPurpose } from '../domain/token.js';

/** Password hashing (SEC-03). The adapter is Argon2id (`infrastructure/argon2.hasher.ts`). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
  /** True when `hash` was made with weaker or different parameters than today's; rehash on sign-in. */
  needsRehash(hash: string): boolean;
  /** Spends the same time as a real verification, for unknown accounts (no timing hint). */
  verifyDummy(password: string): Promise<void>;
}

/** Published legal documents (PP1.1-S01, LEG-04). */
export interface LegalDocumentRepository {
  /** The latest published version of each document type for `locale`, falling back to English. */
  current(locale: string): Promise<LegalDocumentSummary[]>;
}

/** A stored session (PP1.1-S03). The cookie value itself is never stored, only its SHA-256 hash. */
export type SessionRecord = {
  id: string;
  userId: string;
  csrfToken: string;
  lastSeenAt: Date;
  expiresAt: Date;
  /** When the password was last re-entered in this session (S08). */
  reauthAt: Date | null;
};

export type NewSession = SessionRecord & {
  tokenHash: string;
  ipHash: string | null;
  userAgent: string | null;
};

export interface SessionRepository {
  create(session: NewSession, tx?: Tx): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  /** Records a use; a session deleted meanwhile is left deleted (no error). */
  touch(id: string, lastSeenAt: Date, expiresAt: Date): Promise<void>;
  setReauth(id: string, at: Date): Promise<void>;
  /** Idempotent: deleting a missing session is not an error. */
  delete(id: string): Promise<void>;
  deleteAllForUser(userId: string, exceptId?: string, tx?: Tx): Promise<void>;
}

/** An account as sessions see it: who it is, its state, its roles and its name. */
export type AuthUser = {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  status: SessionUser['status'];
  locale: string;
  calendar: SessionUser['calendar'];
  theme: SessionUser['theme'];
  roles: SessionUser['roles'];
  displayName: string | null;
  onboardingCompleted: boolean;
};

export type SignInAccount = AuthUser & {
  passwordHash: string | null;
  suspendedUntil: Date | null;
};

export type NewUser = {
  id: string;
  email: string;
  emailNormalized: string;
  passwordHash: string;
  displayName: string;
  locale: string;
};

export interface UserRepository {
  findById(id: string): Promise<AuthUser | null>;
  findByEmailNormalized(emailNormalized: string): Promise<AuthUser | null>;
  /** Creates the account with the `member` role and its profile. Throws ConflictError when the
   *  normalized email is taken (e.g. a concurrent sign-up won the race). */
  create(user: NewUser, tx: Tx): Promise<void>;
  /** Sets the verification time unless the email is already verified (S05). */
  markVerified(id: string, at: Date, tx: Tx): Promise<void>;
  /** The account with what sign-in needs; the hash is null for accounts without a password. */
  findForSignIn(emailNormalized: string): Promise<SignInAccount | null>;
  updatePasswordHash(id: string, passwordHash: string, tx: Tx): Promise<void>;
  /** Ends a suspension whose date has passed (A-2). */
  reactivate(id: string, tx: Tx): Promise<void>;
  touchLastActive(id: string, at: Date, tx: Tx): Promise<void>;
  /** Language, calendar and theme (PP1.3-S04, L10N-01); only the fields given change. */
  updateSettings(
    id: string,
    settings: { [K in 'locale' | 'calendar' | 'theme']?: AuthUser[K] | undefined },
  ): Promise<void>;
}

/** Failed-attempt counting for lockouts (PP1.1-S06, ACC-04); fails open if the store is down. */
export interface AttemptCounter {
  /** Seconds left on the lock for this key; 0 when not locked. */
  lockedFor(key: string): Promise<number>;
  /** Counts a failure in a window that starts at the first one; returns the count so far. */
  recordFailure(key: string, windowSec: number): Promise<number>;
  lock(key: string, seconds: number): Promise<void>;
  /** Forgets the failures and any lock. */
  clear(key: string): Promise<void>;
}

/** Single-use email tokens (PP1.1-S04): only the hash is stored. */
export type NewAuthToken = {
  id: string;
  userId: string;
  purpose: TokenPurpose;
  tokenHash: string;
  expiresAt: Date;
};

/** A stored token, without its hash. */
export type AuthTokenRecord = {
  id: string;
  userId: string;
  expiresAt: Date;
  usedAt: Date | null;
};

export interface AuthTokenRepository {
  create(token: NewAuthToken): Promise<void>;
  findByHash(tokenHash: string, purpose: NewAuthToken['purpose']): Promise<AuthTokenRecord | null>;
  /** Marks the token used only if it is still unused; false when another request got there first. */
  markUsed(id: string, at: Date, tx: Tx): Promise<boolean>;
  /** Marks every unused token of `purpose` for the user as used at `at`, so older links stop working. */
  invalidateUnused(userId: string, purpose: NewAuthToken['purpose'], at: Date): Promise<void>;
}

/** Consent kinds (TRS-08, LEG-01): the three accepted documents plus data hosting. */
export type ConsentKind = 'terms' | 'privacy' | 'code_of_conduct' | 'data_hosting';

export type NewConsent = {
  id: string;
  userId: string;
  kind: ConsentKind;
  documentVersion: string;
  grantedAt: Date;
};

export interface ConsentRepository {
  createMany(consents: NewConsent[], tx: Tx): Promise<void>;
  /** Records the withdrawal of every current consent of `kind` (an account deletion, PP1.12-S03a). */
  withdraw(userId: string, kind: ConsentKind, at: Date, tx: Tx): Promise<void>;
}

/** An email for the `email.send` job (wired to `enqueueEmail` in the module's index). */
export type AccountEmail = {
  templateId: string;
  userId: string;
  locale: string;
  vars: Record<string, string>;
  idempotencyKey: string;
};

export interface AccountEmailQueue {
  enqueue(email: AccountEmail): Promise<void>;
}

/** Once-a-day flags (S09): true the first time a key is set, false after; null when unavailable. */
export interface DailyFlags {
  setOnce(key: string, ttlSec: number): Promise<boolean | null>;
}

/** Days with activity (S09, ADM-02): recording a day twice keeps one row. */
export interface UserActivityRepository {
  recordDay(
    userId: string,
    day: string,
    first: { firstSeenAt: Date; reportingTz: string },
  ): Promise<void>;
}
