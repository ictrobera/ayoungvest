#!/usr/bin/env node
// A release for Yegara shared hosting (PP1.14-Y6, D-670, D-671). Builds on this machine (Yegara's
// process and memory limits make building there a risk), from a clean checkout of one commit:
//
//   node tools/release/release.mjs [--commit <ref>] [--out <folder>]
//        [--ftp-host <host> --ftp-user <login> [--ftp-dir <path>] [--ftp-cacert <file>]]
//
// 1. a clean worktree of the commit, `npm ci`, the shared package, the API and the web built;
// 2. `release-<sha>/`: `app/` (the API's dist, the scripts it runs on the server, the Prisma
//    schemas and migrations, a package.json of its runtime packages and a lockfile whose every
//    version is the repo's, the shared package as vendor/shared, app.cjs for Passenger), `web/`
//    (public_html), `deploy/` (activate.sh, cron-tick.sh, backup.sh) and RELEASE;
// 3. `ayoungvest-<sha>.tar.gz` and its `.sha256`;
// 4. with --ftp-host: both uploaded over FTPS (TLS required, certificate checked); the FTP
//    password is asked without echo and handed to curl in a file only this user can read;
// 5. the one command to paste into cPanel → Terminal.
// Nothing here reads the server's settings or any secret but the FTP password.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { parseArgs } from 'node:util';

const ROOT = resolve(import.meta.dirname, '../..');
const SERVER = join(import.meta.dirname, 'server');

/** The API scripts the server runs (the rest of apps/api/scripts is for development). */
export const SERVER_SCRIPTS = [
  'start-release.mjs',
  'db-activity.mjs',
  'backup.mjs',
  'backup-crypt.mjs',
  'backup-restore.mjs',
  'pg-client.mjs',
  'db-grants-pg.mjs',
  'db-grants.mjs',
  'server-env.mjs',
  'restore-sql.mjs',
  'start-webapp.mjs',
];

/** Server commands that read .env.owner before .env themselves (server-env.mjs, D-692). */
export const OWNER_COMMANDS = ['db:migrate', 'db:grants', 'backup', 'restore'];

function run(command, args, cwd, env = {}) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}

function git(args, cwd = ROOT) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args[0]}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

/** The server's package.json: the API's runtime packages, the Prisma CLI, the shared package. */
export function serverPackageJson(api, sha, overrides = {}) {
  const dependencies = { ...api.dependencies, prisma: api.devDependencies.prisma };
  dependencies['@ayoungvest/shared'] = 'file:vendor/shared';
  const node = '--env-file=.env';
  return {
    name: 'ayoungvest-api',
    version: '0.0.0',
    private: true,
    type: 'module',
    description: `AyoungVest API, release ${sha}`,
    engines: { node: '>=24' },
    scripts: {
      tick: `node ${node} dist/tick.js`,
      'mail:test': `node ${node} dist/scripts/mail-test.js`,
      'db:smoke': `node ${node} dist/scripts/db-smoke.js`,
      'db:activity': `node ${node} scripts/db-activity.mjs`,
      'db:seed': `node ${node} dist/scripts/db-seed.js`,
      // These read .env.owner, then .env, themselves (OWNER_COMMANDS, D-692).
      'db:migrate': 'node scripts/start-release.mjs --migrate-only',
      'db:grants': 'node scripts/db-grants.mjs',
      backup: 'node scripts/backup.mjs',
      restore: 'node scripts/backup-restore.mjs',
      'admin:create': `node ${node} dist/scripts/create-admin.js`,
      'outbox:status': `node ${node} dist/scripts/outbox-status.js`,
      'privacy:redelete': `node ${node} dist/scripts/privacy-redelete.js`,
      // The cPanel Web App's start command (D-677): cPanel writes .env and also passes the
      // settings to the container itself, so the file is read when it is there.
      'start:webapp': 'node --env-file-if-exists=.env scripts/start-webapp.mjs',
    },
    dependencies: Object.fromEntries(Object.entries(dependencies).sort()),
    // The repo's pinned versions (root `overrides`), so npm resolves what the tests ran with.
    overrides,
  };
}

/** `name@version` of every installed package in a lockfile (workspace links left out). */
export function lockedVersions(lock) {
  const found = new Set();
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (!path.includes('node_modules/') || entry.link || !entry.version) continue;
    found.add(`${path.slice(path.lastIndexOf('node_modules/') + 13)}@${entry.version}`);
  }
  return found;
}

/** Packages in the server's lockfile at a version the repo's lockfile doesn't have. */
export function untestedVersions(serverLock, repoLock) {
  const known = lockedVersions(repoLock);
  return [...lockedVersions(serverLock)].filter((item) => !known.has(item)).sort();
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** Builds the release folder from a built checkout; returns its path. */
export function stage(checkout, out, sha) {
  const short = sha.slice(0, 7);
  const dir = join(out, `release-${short}`);
  rmSync(dir, { recursive: true, force: true });
  const app = join(dir, 'app');
  const api = join(checkout, 'apps/api');
  mkdirSync(join(app, 'scripts'), { recursive: true });
  cpSync(join(api, 'dist'), join(app, 'dist'), {
    recursive: true,
    filter: (src) =>
      !src.endsWith('.map') && !src.endsWith('.d.ts') && !src.endsWith('.tsbuildinfo'),
  });
  for (const name of SERVER_SCRIPTS) {
    copyFileSync(join(api, 'scripts', name), join(app, 'scripts', name));
  }
  cpSync(join(api, 'prisma'), join(app, 'prisma'), {
    recursive: true,
    filter: (src) => !src.includes(`${join(api, 'prisma', 'seed')}`),
  });
  copyFileSync(join(api, 'prisma.config.ts'), join(app, 'prisma.config.ts'));
  const shared = join(checkout, 'packages/shared');
  const vendor = join(app, 'vendor/shared');
  mkdirSync(vendor, { recursive: true });
  copyFileSync(join(shared, 'package.json'), join(vendor, 'package.json'));
  cpSync(join(shared, 'dist'), join(vendor, 'dist'), {
    recursive: true,
    filter: (src) => !src.endsWith('.map') && !src.endsWith('.tsbuildinfo'),
  });
  cpSync(join(shared, 'locales'), join(vendor, 'locales'), { recursive: true });
  copyFileSync(join(SERVER, 'app.cjs'), join(app, 'app.cjs'));
  const rootPkg = JSON.parse(readFileSync(join(checkout, 'package.json'), 'utf8'));
  const apiPkg = JSON.parse(readFileSync(join(api, 'package.json'), 'utf8'));
  const pkg = serverPackageJson(apiPkg, sha, rootPkg.overrides);
  writeFileSync(join(app, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  // The lockfile: npm resolves the server's packages starting from the repo's lockfile, so it
  // keeps the versions the tests ran with; anything else stops the release.
  const repoLock = JSON.parse(readFileSync(join(checkout, 'package-lock.json'), 'utf8'));
  copyFileSync(join(checkout, 'package-lock.json'), join(app, 'package-lock.json'));
  run(
    'npm',
    ['install', '--package-lock-only', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
    app,
  );
  const serverLock = JSON.parse(readFileSync(join(app, 'package-lock.json'), 'utf8'));
  const untested = untestedVersions(serverLock, repoLock);
  if (untested.length > 0) {
    throw new Error(`packages at versions the repo doesn't use:\n  ${untested.join('\n  ')}`);
  }
  cpSync(join(checkout, 'apps/web/dist'), join(dir, 'web'), { recursive: true });
  mkdirSync(join(dir, 'deploy'));
  // install-node.sh and api.htaccess: our own Node.js 24 behind LiteSpeed (D-679).
  for (const name of ['activate.sh', 'cron-tick.sh', 'backup.sh', 'install-node.sh']) {
    copyFileSync(join(SERVER, name), join(dir, 'deploy', name));
    chmodSync(join(dir, 'deploy', name), 0o755);
  }
  copyFileSync(join(SERVER, 'api.htaccess'), join(dir, 'deploy', 'api.htaccess'));
  writeFileSync(
    join(dir, 'RELEASE'),
    `commit=${sha}\nbuilt=${new Date().toISOString()}\nnode=${process.versions.node}\n`,
  );
  return dir;
}

/** The archive and its checksum file, next to the folder. */
export function pack(dir) {
  const out = resolve(dir, '..');
  const name = `ayoungvest-${basename(dir).slice('release-'.length)}.tar.gz`;
  run('tar', ['-czf', name, basename(dir)], out);
  const archive = join(out, name);
  writeFileSync(`${archive}.sha256`, `${sha256(archive)}  ${name}\n`);
  return archive;
}

/**
 * The cPanel Web App's archive (PP1.14-Y8, D-677): the release's app folder at the top, the site
 * under web/ (start-webapp.mjs serves it from there). Uploaded to the account and registered
 * with WebApp::stage (source_type zip); the container installs the runtime packages only.
 */
export function packWebApp(dir) {
  const out = resolve(dir, '..');
  const name = `ayoungvest-webapp-${basename(dir).slice('release-'.length)}.tar.gz`;
  run('tar', ['-czf', name, '-C', join(dir, 'app'), '.', '-C', dir, 'web', 'RELEASE'], out);
  const archive = join(out, name);
  writeFileSync(`${archive}.sha256`, `${sha256(archive)}  ${name}\n`);
  return archive;
}

async function askPassword(question) {
  const { createLineReader } = await import('../../apps/api/scripts/terminal-input.mjs');
  const reader = createLineReader({
    input: stdin,
    output: stdout,
    onCancel: () => process.exit(130),
  });
  try {
    return await reader.read(question);
  } finally {
    reader.close();
  }
}

/** Uploads over FTPS with curl: TLS required, the server's certificate checked. */
async function upload(files, { host, user, dir = '/', cacert }) {
  const password = await askPassword(`FTP password for ${user}@${host} (not shown): `);
  const secrets = mkdtempSync(join(tmpdir(), 'av-release-'));
  const netrc = join(secrets, 'netrc');
  writeFileSync(netrc, `machine ${host} login ${user} password ${password}\n`, { mode: 0o600 });
  try {
    for (const file of files) {
      const target = `ftp://${host}/${dir.replace(/^\/+|\/+$/g, '')}/`.replace(/\/+$/, '/');
      run('curl', [
        '--ssl-reqd',
        '--ftp-create-dirs',
        '--retry',
        '3',
        '--netrc-file',
        netrc,
        ...(cacert ? ['--cacert', cacert] : []),
        '-T',
        file,
        target,
      ]);
    }
  } finally {
    rmSync(secrets, { recursive: true, force: true });
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      commit: { type: 'string', default: 'HEAD' },
      out: { type: 'string' },
      'ftp-host': { type: 'string' },
      'ftp-user': { type: 'string' },
      'ftp-dir': { type: 'string', default: '/' },
      'ftp-cacert': { type: 'string' },
    },
  });
  const sha = git(['rev-parse', '--verify', `${values.commit}^{commit}`]);
  const short = sha.slice(0, 7);
  const out = resolve(values.out ?? join(ROOT, '.release'));
  mkdirSync(out, { recursive: true });
  const checkout = join(out, `src-${short}`);
  rmSync(checkout, { recursive: true, force: true });
  git(['worktree', 'add', '--detach', checkout, sha]);
  try {
    run('npm', ['ci', '--no-audit', '--no-fund'], checkout);
    run('npm', ['run', 'build', '-w', '@ayoungvest/shared', '-w', '@ayoungvest/api'], checkout);
    run('npm', ['run', 'build', '-w', '@ayoungvest/web'], checkout, { VITE_APP_RELEASE: sha });
    run('node', ['tools/ci/check-htaccess.mjs', 'apps/web/dist'], checkout);
    run('node', ['tools/ci/check-csp-hash.mjs', 'apps/web/dist'], checkout);
    const dir = stage(checkout, out, sha);
    const archive = pack(dir);
    console.log(`\nrelease: ${archive} (${(readFileSync(archive).length / 1e6).toFixed(1)} MB)`);
    const webApp = packWebApp(dir);
    console.log(`web app: ${webApp} (${(readFileSync(webApp).length / 1e6).toFixed(1)} MB)`);
    if (values['ftp-host']) {
      if (!values['ftp-user']) throw new Error('--ftp-user is needed with --ftp-host');
      await upload([archive, `${archive}.sha256`], {
        host: values['ftp-host'],
        user: values['ftp-user'],
        dir: values['ftp-dir'],
        cacert: values['ftp-cacert'],
      });
      console.log('release: uploaded.');
    }
    const name = basename(archive);
    console.log(
      '\nIn cPanel → Terminal, paste:\n\n' +
        `  cd ~/ayoungvest-releases && sha256sum -c ${name}.sha256 && ` +
        `tar -xzf ${name} && bash release-${short}/deploy/activate.sh\n`,
    );
  } finally {
    git(['worktree', 'remove', '--force', checkout]);
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error) => {
    console.error(`release: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
