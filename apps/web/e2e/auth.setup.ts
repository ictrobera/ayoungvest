import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test as setup } from '@playwright/test';

import { E2E_EMAIL, E2E_PASSWORD, STORAGE_STATE } from './support/accounts';

// Runs before the browser projects (PP1.1-S10, D-244): seeds the test database and saves a
// signed-in session for the member and the admin, which the specs load as cookies. Each role
// signs in from its own context: signing in with an old session cookie would end it (A-6).
const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../api');

setup(
  'seed the test database and sign in the member and the admin',
  async ({ playwright, baseURL }) => {
    const seed = spawnSync(
      'node scripts/with-test-db.mjs npx tsx --conditions=development --env-file-if-exists=.env test/e2e-seed.ts',
      { cwd: apiDir, shell: true, encoding: 'utf8', env: { ...process.env, E2E_PASSWORD } },
    );
    expect(seed.status, seed.stderr || seed.stdout).toBe(0);

    for (const role of ['member', 'admin'] as const) {
      const context = await playwright.request.newContext(baseURL ? { baseURL } : {});
      const res = await context.post('/api/v1/auth/sign-in', {
        data: { email: E2E_EMAIL[role], password: E2E_PASSWORD },
      });
      expect(res.status(), await res.text()).toBe(200);
      mkdirSync(dirname(STORAGE_STATE[role]), { recursive: true });
      await context.storageState({ path: STORAGE_STATE[role] });
      await context.dispose();
    }
  },
);
