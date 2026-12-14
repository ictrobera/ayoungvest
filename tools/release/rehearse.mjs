#!/usr/bin/env node
// Rehearses a Yegara release on this machine (PP1.14-Y6, D-671): a home folder laid out as cPanel
// lays it out (~/ayoungvest-releases, ~/ayoungvest-api with .env, ~/public_html with the `api/`
// folder Setup Node.js App makes), a new empty MySQL database in the local Docker MySQL, and the
// release's own archive and activate.sh. Then app.cjs started as Passenger would, the cron tick,
// the server commands, the nightly backup (opened again with a throwaway key; Y6b, D-672), and a
// second activation (nothing to install, nothing to migrate).
//
//   node tools/release/release.mjs --out .release      (prints the archive's path)
//   node tools/release/rehearse.mjs .release/ayoungvest-<sha>.tar.gz [--keep]
//
// Needs Docker's MySQL (npm run infra:up), Mailpit, apps/api/.env and the npm registry.
// What it can't show: Passenger and LiteSpeed themselves, Setup Node.js App's environment, the
// FTPS upload, Yegara's limits.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

import { generateBackupKeys } from '../../apps/api/scripts/backup-crypt.mjs';
import { openBackup } from '../../apps/api/scripts/backup-keys.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const DB = 'ayoungvest_rehearsal';
const PORT = 3190;
const results = [];
const check = (name, ok, detail = '') => results.push([name, ok, detail]);

function sh(command, args, opts = {}) {
  const started = Date.now();
  const run = spawnSync(command, args, { encoding: 'utf8', ...opts });
  return {
    ...run,
    seconds: (Date.now() - started) / 1000,
    out: `${run.stdout ?? ''}${run.stderr ?? ''}`,
  };
}

function mysqlRoot(sql) {
  const run = sh(
    'docker',
    ['compose', 'exec', '-T', 'mysql', 'mysql', '-uroot', '-payoungvest-root', '-e', sql],
    {
      cwd: ROOT,
    },
  );
  if (run.status !== 0) throw new Error(`mysql: ${run.out.trim()}`);
}

function localEnv() {
  const env = {};
  for (const line of readFileSync(join(ROOT, 'apps/api/.env'), 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { keep: { type: 'boolean' } },
  });
  const archive = resolve(positionals[0] ?? '');
  if (!existsSync(archive) || !existsSync(`${archive}.sha256`)) {
    throw new Error('give the release archive (with its .sha256 next to it)');
  }
  const home = mkdtempSync(join(tmpdir(), 'av-yegara-home-'));
  const releases = join(home, 'ayoungvest-releases');
  const app = join(home, 'ayoungvest-api');
  const web = join(home, 'public_html');
  for (const dir of [releases, app, join(web, 'api')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(web, 'api/.htaccess'), '# Setup Node.js App (cPanel)\n');
  copyFileSync(archive, join(releases, basename(archive)));
  copyFileSync(`${archive}.sha256`, join(releases, `${basename(archive)}.sha256`));

  // A fresh database, an owner and the app login, as cPanel's MySQL Databases page makes them.
  const local = localEnv();
  const appUrl = new URL(local.MYSQL_DATABASE_URL_TEST);
  const ownerUrl = new URL(local.MYSQL_MIGRATION_DATABASE_URL_TEST);
  mysqlRoot(
    `DROP DATABASE IF EXISTS ${DB}; CREATE DATABASE ${DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;` +
      ` GRANT ALL PRIVILEGES ON ${DB}.* TO '${decodeURIComponent(ownerUrl.username)}'@'%';` +
      ` GRANT SELECT, INSERT, UPDATE, DELETE ON ${DB}.* TO '${decodeURIComponent(appUrl.username)}'@'%';`,
  );
  appUrl.pathname = `/${DB}`;
  ownerUrl.pathname = `/${DB}`;
  const origin = `http://127.0.0.1:${PORT}`;
  const backupKeys = generateBackupKeys('rehearsal passphrase only');
  // mysqldump runs inside the Docker MySQL; its option file goes in on stdin, never as an argument.
  const mysqldump = join(home, 'bin/mysqldump');
  mkdirSync(join(home, 'bin'));
  writeFileSync(
    mysqldump,
    [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'opts=""; rest=()',
      'for a in "$@"; do case "$a" in --defaults-extra-file=*) opts="${a#*=}";; *) rest+=("$a");; esac; done',
      `cd '${ROOT}'`,
      '[ -z "$opts" ] && exec docker compose exec -T mysql mysqldump "${rest[@]}"',
      `exec docker compose exec -T mysql sh -c 'f=$(mktemp); cat > "$f"; mysqldump --defaults-extra-file="$f" --host=127.0.0.1 --port=3306 "$@"; s=$?; rm -f "$f"; exit $s' sh "\${rest[@]}" < "$opts"`,
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  const settings = {
    ...Object.fromEntries(Object.entries(local).filter(([name]) => !name.includes('_TEST'))),
    NODE_ENV: 'production',
    DATABASE_URL: appUrl.href,
    MIGRATION_DATABASE_URL: ownerUrl.href,
    STORAGE_DRIVER: 'disk',
    STORAGE_DIR: join(home, 'ayoungvest-files'),
    STORAGE_URL_SECRET: randomBytes(24).toString('hex'),
    APP_ORIGIN: origin,
    API_ORIGIN: origin,
    WEB_DIST_DIR: web,
    TRUST_PROXY: '1',
    JOB_TICK: 'cron',
    PORT: String(PORT),
    BACKUP_PUBLIC_KEY: backupKeys.publicLine,
  };
  writeFileSync(
    join(app, '.env'),
    Object.entries(settings)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') + '\n',
    { mode: 0o600 },
  );

  const name = basename(archive);
  const short = name.replace(/^ayoungvest-|\.tar\.gz$/g, '');
  const command = `cd ~/ayoungvest-releases && sha256sum -c ${name}.sha256 && tar -xzf ${name} && bash release-${short}/deploy/activate.sh`;
  const serverEnv = { ...process.env, HOME: home, AV_NODE_ENV_ACTIVATE: '', AV_SKIP_HEALTH: '1' };
  for (const name of Object.keys(serverEnv)) {
    if (/^(npm_|INIT_CWD|DATABASE_URL|MIGRATION_DATABASE_URL)/.test(name)) delete serverEnv[name];
  }
  let server = null;
  try {
    const first = sh('bash', ['-c', command], { env: serverEnv });
    check(
      'first activation (install, migrate, triggers, seed, site)',
      first.status === 0,
      `${first.seconds.toFixed(0)} s`,
    );
    if (first.status !== 0) console.log(first.out.slice(-4000));
    check(
      'the cron line is printed on the first release',
      first.out.includes('deploy/cron-tick.sh'),
    );
    check('the triggers are created', /4 audit triggers in place \(4 created\)/.test(first.out));
    check(
      "the site is in public_html, cPanel's api/ folder kept",
      ['.htaccess', 'index.html', 'landing.html', 'web-headers.json'].every((f) =>
        existsSync(join(web, f)),
      ) && readFileSync(join(web, 'api/.htaccess'), 'utf8').includes('Setup Node.js App'),
    );

    server = spawn(process.execPath, ['app.cjs'], {
      cwd: app,
      env: serverEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let health = null;
    for (let i = 0; i < 60 && !health; i++) {
      await sleep(500);
      health = await fetch(`${origin}/api/v1/health`)
        .then((r) => r.json())
        .catch(() => null);
    }
    const release = readFileSync(join(app, 'RELEASE'), 'utf8');
    const sha = /^commit=(\w+)/m.exec(release)?.[1];
    check(
      'app.cjs starts the API: health ok on MySQL, the release commit as version',
      health?.data?.checks?.db === 'ok' && health?.data?.version === sha,
      `${health?.data?.version ?? 'no answer'}`,
    );
    const preview = await fetch(`${origin}/u/00000000-0000-4000-8000-000000000000`).catch(
      () => null,
    );
    check(
      'the API renders the site pages from public_html',
      preview?.status === 200 && (await preview.text()).includes('id="root"'),
    );

    const tick = sh('bash', [join(app, 'deploy/cron-tick.sh')], { env: serverEnv });
    check(
      'the cron tick runs',
      tick.status === 0 && existsSync(join(home, 'logs/ayoungvest-tick.log')),
      `${tick.seconds.toFixed(0)} s`,
    );
    for (const script of ['db:smoke', 'db:activity']) {
      const run = sh('npm', ['run', '--silent', script], { cwd: app, env: serverEnv });
      // Docker's port forwarding shows MySQL the client as the bridge gateway, never localhost,
      // so the smoke check stops at its locality test here (after the login test passed); on
      // Yegara the client is localhost (D-653). The steps after it run in
      // test/integration/db-smoke.test.ts on MySQL.
      const dockerOnly =
        script === 'db:smoke' && run.out.includes('the connection is neither encrypted nor local');
      check(
        `npm run ${script} on the server`,
        run.status === 0 || dockerOnly,
        dockerOnly
          ? 'login ok; stops at the locality test, as expected through Docker (not on Yegara)'
          : run.out.trim().split('\n').slice(-3).join(' | '),
      );
    }

    mkdirSync(join(settings.STORAGE_DIR, 'public/re'), { recursive: true });
    writeFileSync(join(settings.STORAGE_DIR, 'public/re/hearsal.webp'), 'a photo');
    const nightly = sh('bash', [join(app, 'deploy/backup.sh')], {
      env: { ...serverEnv, AV_MYSQLDUMP: mysqldump },
    });
    const backupLog = readFileSync(join(home, 'logs/ayoungvest-backup.log'), 'utf8').trim();
    const backups = join(home, 'ayoungvest-backups');
    const stem = /backup: (ayoungvest-\S+) in/.exec(backupLog)?.[1];
    let opened = false;
    if (nightly.status === 0 && stem) {
      await openBackup(
        join(backups, `${stem}.db.sql.gz.avb`),
        join(home, 'db.sql.gz'),
        backupKeys.privatePem,
        'rehearsal passphrase only',
      );
      await openBackup(
        join(backups, `${stem}.files.tar.gz.avb`),
        join(home, 'files.tar.gz'),
        backupKeys.privatePem,
        'rehearsal passphrase only',
      );
      const sql = gunzipSync(readFileSync(join(home, 'db.sql.gz'))).toString();
      const tar = gunzipSync(readFileSync(join(home, 'files.tar.gz')));
      opened =
        sql.includes('CREATE TABLE `audit_events`') &&
        sql.includes('audit_events_no_update') &&
        sql.includes('-- Dump completed') &&
        tar.includes(Buffer.from('public/re/hearsal.webp'));
    }
    check(
      'the nightly backup: dump and files encrypted, opened with the private key',
      opened,
      backupLog.split('\n').at(-1)?.replace(/^\S+ /, ''),
    );

    const second = sh('bash', ['-c', command], { env: serverEnv });
    check(
      'a second activation: nothing to install or migrate',
      second.status === 0 &&
        second.out.includes('unchanged') &&
        second.out.includes('migrations up to date'),
      `${second.seconds.toFixed(0)} s`,
    );
    const rollback = sh('bash', [join(releases, `release-${short}/deploy/activate.sh`)], {
      env: { ...serverEnv, AV_SKIP_MIGRATIONS: '1' },
    });
    check(
      'a rollback run (AV_SKIP_MIGRATIONS=1)',
      rollback.status === 0 && rollback.out.includes('migrations skipped'),
    );
  } finally {
    server?.kill('SIGTERM');
    mysqlRoot(`DROP DATABASE IF EXISTS ${DB};`);
    if (!values.keep) rmSync(home, { recursive: true, force: true });
    else console.log(`kept: ${home}`);
  }
  for (const [name, ok, detail] of results) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  }
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed.`);
  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(`rehearse: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
