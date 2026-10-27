// Identity module ports (PP1.1). Later slices add their own (legal documents in S01, sessions in
// S03, repositories as they are needed).

/** Password hashing (SEC-03). The adapter is Argon2id (`infrastructure/argon2.hasher.ts`). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
  /** True when `hash` was made with weaker or different parameters than today's; rehash on sign-in. */
  needsRehash(hash: string): boolean;
  /** Spends the same time as a real verification, for unknown accounts (no timing hint). */
  verifyDummy(password: string): Promise<void>;
}
