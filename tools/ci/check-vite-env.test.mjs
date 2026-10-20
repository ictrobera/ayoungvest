// Unit tests for the VITE_* secret-name check (PM0.1-S06, C-2).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { findSecretLikeViteNames } from './check-vite-env.mjs';

const src = (file, text) => ({ file, text });

describe('findSecretLikeViteNames', () => {
  it('accepts VITE_API_BASE_URL', () => {
    assert.deepEqual(findSecretLikeViteNames([src('.env.example', 'VITE_API_BASE_URL=x')]), []);
  });

  for (const name of ['VITE_SECRET', 'VITE_ai_key', 'VITE_AUTH_TOKEN', 'VITE_DB_PASSWORD']) {
    it(`flags ${name} with its file and line`, () => {
      const found = findSecretLikeViteNames([src('.env.example', `# c\n${name}=x`)]);
      assert.deepEqual(found, [{ name, file: '.env.example', line: 2 }]);
    });
  }

  it('flags a name used as import.meta.env.VITE_X_KEY in a .tsx file', () => {
    const found = findSecretLikeViteNames([
      src('apps/web/src/App.tsx', 'const k = import.meta.env.VITE_X_KEY;'),
    ]);
    assert.deepEqual(found, [{ name: 'VITE_X_KEY', file: 'apps/web/src/App.tsx', line: 1 }]);
  });

  it('flags VITE_API_TOKEN_URL (rename such variables)', () => {
    assert.equal(findSecretLikeViteNames([src('a', 'VITE_API_TOKEN_URL=x')]).length, 1);
  });

  it('ignores names without the VITE_ prefix', () => {
    assert.deepEqual(findSecretLikeViteNames([src('.env.example', 'SESSION_SECRET=x')]), []);
  });

  it('passes on empty input', () => {
    assert.deepEqual(findSecretLikeViteNames([]), []);
    assert.deepEqual(findSecretLikeViteNames([src('a', '')]), []);
  });
});

describe('check-vite-env CLI', () => {
  function makeRepo(files) {
    const root = mkdtempSync(join(tmpdir(), 'vite-env-'));
    for (const [rel, text] of Object.entries(files)) {
      mkdirSync(join(root, rel, '..'), { recursive: true });
      writeFileSync(join(root, rel), text);
    }
    return root;
  }
  const run = (root) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'check-vite-env.mjs'), root], {
      encoding: 'utf8',
    });

  it('exits 0 on a clean tree and skips missing files without crashing', () => {
    const res = run(makeRepo({ '.env.example': 'VITE_API_BASE_URL=x\n' }));
    assert.equal(res.status, 0, res.stderr);
  });

  it('exits 1 and names the variable and location', () => {
    const res = run(
      makeRepo({
        '.env.example': 'VITE_API_BASE_URL=x\nVITE_PAYMENT_SECRET=x\n',
        'apps/web/.env.local': 'VITE_SENTRY_TOKEN=x\n',
        'apps/web/src/a.ts': 'export const k = import.meta.env.VITE_MAPS_KEY;\n',
        'apps/web/vite.config.ts':
          "export default { envPrefix: 'VITE_', define: { VITE_X_PASSWORD: '1' } };\n",
      }),
    );
    assert.equal(res.status, 1);
    const out = res.stderr.replaceAll('\\', '/');
    assert.match(out, /\.env\.example:2 {2}VITE_PAYMENT_SECRET/);
    assert.match(out, /apps\/web\/\.env\.local:1 {2}VITE_SENTRY_TOKEN/);
    assert.match(out, /apps\/web\/src\/a\.ts:1 {2}VITE_MAPS_KEY/);
    assert.match(out, /apps\/web\/vite\.config\.ts:1 {2}VITE_X_PASSWORD/);
  });
});
