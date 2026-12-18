// Tests for the .htaccess check (PP1.14-Y5, D-666).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { checkHtaccess } from './check-htaccess.mjs';

const SCRIPT = join(import.meta.dirname, 'check-htaccess.mjs');
const headers = { 'X-Content-Type-Options': 'nosniff', 'X-Test': 'a "quoted" value' };
const rewrites = [['^robots\\.txt$', '/api/v1/web/robots.txt']];
const good = [
  'Header always set X-Content-Type-Options "nosniff" env=!AV_API',
  '  Header always set X-Test "a \\"quoted\\" value" env=!AV_API',
  'RewriteRule ^api(/|$) - [L]',
  'RewriteRule ^robots\\.txt$ /api/v1/web/robots.txt [L]',
].join('\n');
const json = JSON.stringify(headers);

describe('checkHtaccess', () => {
  it('passes when the headers, the JSON and the API rewrites match', () => {
    assert.deepEqual(checkHtaccess(good, json, { headers, rewrites }), []);
  });

  it('finds a changed, missing or extra header', () => {
    const changed = good.replace('nosniff', 'sniff');
    assert.match(checkHtaccess(changed, json, { headers, rewrites }).join('\n'), /X-Content-Type/);
    const extra = `${good}\nHeader always set X-Other "1" env=!AV_API`;
    assert.match(checkHtaccess(extra, json, { headers, rewrites })[0], /sends X-Other/);
  });

  it('finds a rewrite into the API that the API does not answer, and a missing one', () => {
    const extra = `${good}\nRewriteRule ^feed$ /api/v1/feed [L]`;
    assert.match(checkHtaccess(extra, json, { headers, rewrites })[0], /\^feed\$/);
    const missing = good.replace(/RewriteRule \^robots.*\n?/, '');
    assert.match(checkHtaccess(missing, json, { headers, rewrites })[0], /lacks the API's rewrite/);
  });

  it('finds web-headers.json out of step', () => {
    const stale = JSON.stringify({ ...headers, 'X-Test': 'old' });
    assert.match(checkHtaccess(good, stale, { headers, rewrites })[0], /web-headers\.json differs/);
    assert.match(checkHtaccess(good, '{', { headers, rewrites })[0], /not JSON/);
  });
});

describe('check-htaccess CLI', () => {
  it('fails on a dist folder without the files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'htaccess-dist-'));
    writeFileSync(join(dir, 'index.html'), '<html></html>');
    const run = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /not found/);
  });

  it('fails when the built file has headers the source does not send', () => {
    const dir = mkdtempSync(join(tmpdir(), 'htaccess-dist-'));
    writeFileSync(join(dir, '.htaccess'), good);
    writeFileSync(join(dir, 'web-headers.json'), json);
    const run = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /sends X-Test, which the source doesn't/);
  });
});
