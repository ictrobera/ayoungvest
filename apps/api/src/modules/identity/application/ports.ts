// Identity module ports (PP1.1). Later slices add their own (repositories grow as flows need them).

import type { LegalDocumentSummary, SessionUser } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';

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
  deleteAllForUser(userId: string, exceptId?: string): Promise<void>;
}

/** An account as sessions see it: who it is, its state, its roles and its name. */
export type AuthUser = {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  status: SessionUser['status'];
  locale: string;
  calendar: SessionUser['calendar'];
  roles: SessionUser['roles'];
  displayName: string | null;
};

export interface UserRepository {
  findById(id: string): Promise<AuthUser | null>;
}
