// Tests for the web build secret check (PP1.14-S02, SEC-02, D-595 Q-6).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { findSecrets, watchedValues } from './check-build-secrets.mjs';

const SCRIPT = join(import.meta.dirname, 'check-build-secrets.mjs');
const CANARY = 'canary-0f3a9c2e-not-a-real-secret';

function fixture(files) {
  const dist = mkdtempSync(join(tmpdir(), 'web-dist-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dist, name, '..'), { recursive: true });
    writeFileSync(join(dist, name), text);
  }
  return dist;
}

describe('watchedValues', () => {
  it('watches the canary and secret-looking variables, never VITE_ ones or short values', () => {
    assert.deepEqual(
      watchedValues({
        AV_BUILD_CANARY: CANARY,
        SENTRY_DSN: 'https://abc123@o1.ingest.example/1',
        RESEND_API_KEY: 'fake-resend-key-for-tests',
        VITE_PUBLIC_KEY: 'public-by-design-0123',
        SESSION_SECRET: 'short',
        PATH: '/usr/bin:/bin:/usr/local/bin',
      }),
      {
        AV_BUILD_CANARY: CANARY,
        SENTRY_DSN: 'https://abc123@o1.ingest.example/1',
        RESEND_API_KEY: 'fake-resend-key-for-tests',
      },
    );
  });
});

describe('findSecrets', () => {
  it('names the file and variable, never the value', () => {
    const dist = fixture({
      'assets/index.js': `const x = "${CANARY}";`,
      'index.html': '<html></html>',
    });
    assert.deepEqual(findSecrets(dist, { AV_BUILD_CANARY: CANARY }), [
      { file: 'assets/index.js', variable: 'AV_BUILD_CANARY' },
    ]);
  });
});

describe('check-build-secrets CLI', () => {
  const run = (dist, env) =>
    spawnSync(process.execPath, [SCRIPT, dist], {
      encoding: 'utf8',
      env: { PATH: process.env.PATH, ...env },
    });

  it('passes a clean build', () => {
    const result = run(fixture({ 'assets/index.js': 'ok' }), { AV_BUILD_CANARY: CANARY });
    assert.equal(result.status, 0, result.stderr);
  });

  it('fails on a planted canary without printing it', () => {
    const result = run(fixture({ 'assets/lazy/a.js': `"${CANARY}"` }), { AV_BUILD_CANARY: CANARY });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /assets\/lazy\/a\.js {2}AV_BUILD_CANARY/);
    assert.doesNotMatch(result.stderr, new RegExp(CANARY));
  });

  it('fails without a canary, so the check can’t pass by accident', () => {
    const result = run(fixture({ 'assets/index.js': 'ok' }), {});
    assert.equal(result.status, 1);
    assert.match(result.stderr, /AV_BUILD_CANARY must be set/);
  });
});
