import { hash, verify, type Algorithm } from '@node-rs/argon2';

import type { PasswordHasher } from '../application/ports.js';

// Argon2id password hashing (PP1.1-S02, SEC-03; D-228: @node-rs/argon2, prebuilt binaries, no
// install script). Parameters from plan SEC-03: 19 MiB memory, 2 passes, 1 lane. `needsRehash`
// compares the parameters encoded in a stored hash, so raising them later upgrades users as they
// sign in.

// `Algorithm` is a const enum, which isolatedModules can't import as a value: 2 is Argon2id.
const ARGON2ID = 2 as Algorithm;

export const ARGON2_PARAMS = Object.freeze({
  algorithm: ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
});

const ENCODED_PARAMS = `$argon2id$v=19$m=${ARGON2_PARAMS.memoryCost},t=${ARGON2_PARAMS.timeCost},p=${ARGON2_PARAMS.parallelism}$`;

export class Argon2PasswordHasher implements PasswordHasher {
  private dummyHash: Promise<string> | undefined;

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_PARAMS);
  }

  async verify(stored: string, password: string): Promise<boolean> {
    try {
      return await verify(stored, password);
    } catch {
      return false; // a malformed stored hash never verifies
    }
  }

  needsRehash(stored: string): boolean {
    return !stored.startsWith(ENCODED_PARAMS);
  }

  async verifyDummy(password: string): Promise<void> {
    // Made once per process with the same parameters, so the work matches a real verification.
    this.dummyHash ??= hash('not-a-real-password-for-timing-only', ARGON2_PARAMS);
    await this.verify(await this.dummyHash, password);
  }
}
