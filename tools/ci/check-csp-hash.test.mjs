// Tests for the CSP inline-script hash check (PP1.14-S02, D-595 Q-7).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { compareHashes, inlineScriptHashes } from './check-csp-hash.mjs';

const SCRIPT = join(import.meta.dirname, 'check-csp-hash.mjs');
const sha = (text) => `sha256-${createHash('sha256').update(text).digest('base64')}`;

function dist(html) {
  const dir = mkdtempSync(join(tmpdir(), 'csp-dist-'));
  writeFileSync(join(dir, 'index.html'), html);
  return dir;
}

describe('inlineScriptHashes', () => {
  it('hashes inline scripts exactly, and skips external scripts and data blocks', () => {
    const html = [
      '<script>\n  var a = 1;\n</script>',
      '<script type="module" crossorigin src="/assets/index.js"></script>',
      '<script type="application/ld+json">{"@type":"Thing"}</script>',
      '<script type="module">import "/x.js";</script>',
    ].join('\n');
    assert.deepEqual(inlineScriptHashes(html), [sha('\n  var a = 1;\n'), sha('import "/x.js";')]);
  });
});

describe('compareHashes', () => {
  it('lists hashes missing from the policy and stale ones', () => {
    assert.deepEqual(compareHashes(['a', 'b'], ['b', 'c']), { missing: ['a'], stale: ['c'] });
    assert.deepEqual(compareHashes(['a'], ['a']), { missing: [], stale: [] });
  });
});

describe('check-csp-hash CLI', () => {
  // The theme script as it is in apps/web/index.html; Vite keeps it byte for byte.
  const theme = readFileSync(join(import.meta.dirname, '../../apps/web/index.html'), 'utf8').match(
    /<script>([\s\S]*?)<\/script>/,
  )[0];

  it('passes when the built page has the theme script the policy hashes', () => {
    const run = spawnSync(process.execPath, [SCRIPT, dist(`<head>${theme}</head>`)], {
      encoding: 'utf8',
    });
    assert.equal(run.status, 0, run.stderr);
  });

  it('fails when the theme script changes without its hash', () => {
    const changed = theme.replace("'av:theme'", "'av:theme2'");
    const run = spawnSync(process.execPath, [SCRIPT, dist(`<head>${changed}</head>`)], {
      encoding: 'utf8',
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /in the page, not the policy/);
    assert.match(run.stderr, /in the policy, not the page/);
  });
});
