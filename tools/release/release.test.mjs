// Tests for the release script's pure parts (PP1.14-Y6, D-670).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  lockedVersions,
  OWNER_COMMANDS,
  SERVER_SCRIPTS,
  serverPackageJson,
  untestedVersions,
} from './release.mjs';

describe('SERVER_SCRIPTS', () => {
  it('ships every script a server script imports (PP1.14-Y9)', () => {
    const dir = resolve(import.meta.dirname, '../../apps/api/scripts');
    for (const name of SERVER_SCRIPTS) {
      const source = readFileSync(join(dir, name), 'utf8');
      for (const [, imported] of source.matchAll(/from '\.\/([\w-]+\.mjs)'/g)) {
        assert.ok(SERVER_SCRIPTS.includes(imported), `${name} imports ${imported}`);
      }
    }
  });
});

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
    for (const [name, command] of Object.entries(pkg.scripts)) {
      if (OWNER_COMMANDS.includes(name)) continue;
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

describe('the owner commands (D-692)', () => {
  const pkg = serverPackageJson(api, 'abc123');
  const scripts = resolve(import.meta.dirname, '../../apps/api/scripts');

  it('load .env.owner, then .env, themselves: no --env-file in front of them', () => {
    for (const name of OWNER_COMMANDS) {
      assert.ok(pkg.scripts[name], name);
      assert.doesNotMatch(pkg.scripts[name], /--env-file/, name);
    }
  });

  it('run scripts that read .env.owner: the backup, restore and grants load it, migrations hand it to Prisma', () => {
    for (const file of ['backup.mjs', 'backup-restore.mjs', 'db-grants.mjs']) {
      assert.match(readFileSync(join(scripts, file), 'utf8'), /loadServerEnv\(\)/, file);
    }
    assert.match(readFileSync(join(scripts, 'start-release.mjs'), 'utf8'), /ownerSettings\(root\)/);
  });

  it('are run by activate.sh before and after the migrations, and by backup.sh after the backup', () => {
    const activate = readFileSync(join(import.meta.dirname, 'server/activate.sh'), 'utf8');
    const before = activate.indexOf('node scripts/db-grants.mjs\n');
    const migrate = activate.indexOf('node scripts/start-release.mjs --migrate-only');
    const after = activate.lastIndexOf('node scripts/db-grants.mjs\n');
    assert.ok(
      before !== -1 && before < migrate && migrate < after,
      `${before} ${migrate} ${after}`,
    );
    const backup = readFileSync(join(import.meta.dirname, 'server/backup.sh'), 'utf8');
    assert.ok(
      backup.indexOf('node scripts/backup.mjs') < backup.indexOf('node scripts/db-grants.mjs'),
    );
    assert.match(backup, /exit "\$status"/);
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
