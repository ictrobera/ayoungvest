// Tests for the production-bundle dev-marker scan (PM0.3-S06, D-199).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { DEV_MARKERS, findDevMarkers } from './check-web-prod-bundle.mjs';

const SCRIPT = join(import.meta.dirname, 'check-web-prod-bundle.mjs');

function fixture(files) {
  const dist = mkdtempSync(join(tmpdir(), 'web-dist-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dist, name, '..'), { recursive: true });
    writeFileSync(join(dist, name), text);
  }
  return dist;
}

describe('findDevMarkers', () => {
  it('accepts a clean build, including the en-XA name constant', () => {
    const dist = fixture({
      'assets/index.js': 'const PSEUDO="en-XA";',
      'index.html': 'av:dev-session',
    });
    assert.deepEqual(findDevMarkers(dist), []);
  });

  it('finds every marker, naming the file', () => {
    for (const marker of DEV_MARKERS) {
      const dist = fixture({ 'assets/lazy/chunk.js': `x("${marker}")` });
      assert.deepEqual(findDevMarkers(dist), [{ file: 'assets/lazy/chunk.js', marker }]);
    }
  });
});

describe('check-web-prod-bundle CLI', () => {
  it('exits 1 and names the file when a marker is present', () => {
    const dist = fixture({ 'assets/a.js': 'localStorage.getItem("av:dev-session")' });
    const run = spawnSync(process.execPath, [SCRIPT, dist], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /assets\/a\.js {2}av:dev-session/);
  });

  it('exits 0 for a clean build', () => {
    const dist = fixture({ 'assets/a.js': 'console.log(1)' });
    const run = spawnSync(process.execPath, [SCRIPT, dist], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });
});
