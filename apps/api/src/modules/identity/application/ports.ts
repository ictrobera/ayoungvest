// Identity module ports (PP1.1). Later slices add their own (sessions in S03, repositories as
// they are needed).

import type { LegalDocumentSummary } from '@ayoungvest/shared';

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
