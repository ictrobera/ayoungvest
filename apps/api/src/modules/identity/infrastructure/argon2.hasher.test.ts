import { describe, expect, it } from 'vitest';

import { Argon2PasswordHasher } from './argon2.hasher.js';

const hasher = new Argon2PasswordHasher();

describe('Argon2PasswordHasher (PP1.1-S02, SEC-03)', () => {
  it('hashes with Argon2id and the plan parameters, salted (two hashes differ)', async () => {
    const one = await hasher.hash('correct horse battery');
    const two = await hasher.hash('correct horse battery');
    expect(one).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(one).not.toBe(two);
  });

  it('verifies the right password and rejects a wrong one or a malformed hash', async () => {
    const stored = await hasher.hash('correct horse battery');
    expect(await hasher.verify(stored, 'correct horse battery')).toBe(true);
    expect(await hasher.verify(stored, 'wrong password!')).toBe(false);
    expect(await hasher.verify('not-a-hash', 'correct horse battery')).toBe(false);
  });

  it('needsRehash: false for current parameters, true for older or different ones', async () => {
    expect(hasher.needsRehash(await hasher.hash('correct horse battery'))).toBe(false);
    expect(hasher.needsRehash('$argon2id$v=19$m=4096,t=3,p=1$c2FsdHNhbHQ$aGFzaA')).toBe(true);
    expect(hasher.needsRehash('$argon2i$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaA')).toBe(true);
  });

  it('verifyDummy does a real Argon2 verification (similar time to a real one)', async () => {
    const stored = await hasher.hash('correct horse battery');
    await hasher.verifyDummy('warm-up'); // the dummy hash is made once per process
    const time = async (run: () => Promise<unknown>) => {
      const start = performance.now();
      for (let i = 0; i < 5; i++) await run();
      return performance.now() - start;
    };
    const real = await time(() => hasher.verify(stored, 'wrong password!'));
    const dummy = await time(() => hasher.verifyDummy('wrong password!'));
    // Same parameters, so the same order of work: within a factor of 3 either way.
    expect(dummy).toBeGreaterThan(real / 3);
    expect(dummy).toBeLessThan(real * 3);
  });
});
