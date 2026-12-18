// Tests for the release script's pure parts (PP1.14-Y6, D-670).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lockedVersions, serverPackageJson, untestedVersions } from './release.mjs';

const api = {
  dependencies: { fastify: '5.0.0', '@ayoungvest/shared': '*' },
  devDependencies: { prisma: '7.10.1', vitest: '4.0.0' },
};

describe('serverPackageJson', () => {
  const pkg = serverPackageJson(api, 'abc123', { effect: '3.22.2' });

  it('keeps the runtime packages and prisma, the shared package vendored, no dev tools', () => {
    assert.deepEqual(pkg.dependencies, {
      '@ayoungvest/shared': 'file:vendor/shared',
      fastify: '5.0.0',
      prisma: '7.10.1',
    });
  });

  it("carries the repo's overrides, so npm resolves the tested versions", () => {
    assert.deepEqual(pkg.overrides, { effect: '3.22.2' });
  });

  it('names the release and runs every server command with .env', () => {
    assert.match(pkg.description, /abc123/);
    for (const command of Object.values(pkg.scripts)) {
      assert.match(command, /--env-file(-if-exists)?=\.env/);
    }
    // Only the Web App's start may run without the file: its container passes the settings.
    const optional = Object.entries(pkg.scripts).filter(([, c]) => c.includes('if-exists'));
    assert.deepEqual(
      optional.map(([name]) => name),
      ['start:webapp'],
    );
  });
});

describe('untestedVersions', () => {
  const lock = (entries) => ({ packages: { '': {}, ...entries } });
  const repo = lock({
    'node_modules/effect': { version: '3.22.2' },
    'node_modules/a/node_modules/b': { version: '1.0.0' },
    'node_modules/@ayoungvest/shared': { link: true },
  });

  it('lists installed packages by name and version, links left out', () => {
    assert.deepEqual([...lockedVersions(repo)].sort(), ['b@1.0.0', 'effect@3.22.2']);
  });

  it('flags only versions the repo never installed', () => {
    const server = lock({
      'node_modules/effect': { version: '3.20.0' },
      'node_modules/b': { version: '1.0.0' },
    });
    assert.deepEqual(untestedVersions(server, repo), ['effect@3.20.0']);
    assert.deepEqual(untestedVersions(repo, repo), []);
  });
});
