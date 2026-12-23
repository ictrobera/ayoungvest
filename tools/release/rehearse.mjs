#!/usr/bin/env node
// Rehearses a Yegara release on this machine (PP1.14-Y6, D-671): a home folder laid out as cPanel
// lays it out (~/ayoungvest-releases, ~/ayoungvest-api with .env, ~/public_html with an `api/`
// folder), a new empty database, and the release's own archive and activate.sh. Then app.cjs
// started as Passenger would, the cron tick, the server commands, the nightly backup (opened
// again with a throwaway key; Y6b, D-672), the restore of that backup into a scratch database with
// `.env.drill` as restore.md A5 does it (Y9, D-681), and a second activation (nothing to install,
// nothing to migrate).
//
// The database is PostgreSQL 13.23 without pg_trgm with one login, as on Yegara (the default,
// D-678, D-681; a throwaway container), or the local Docker MySQL (`--db mysql`, Y6a).
//
//   node tools/release/release.mjs --out .release      (prints the archive's path)
//   node tools/release/rehearse.mjs .release/ayoungvest-<sha>.tar.gz [--db mysql] [--keep]
//
// Needs Docker, Mailpit, apps/api/.env and the npm registry (MySQL: npm run infra:up).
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
import { PG_DUMP_END } from '../../apps/api/scripts/backup.mjs';

import { writeMysqlClients } from './docker-mysql.mjs';
import { startPostgres13, writePgClients } from './docker-postgres.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const DB = 'ayoungvest_rehearsal';
const DRILL_DB = 'ayoungvest_rehearsal_drill';
const PORT = 3190;
const PG_PORT = 5494;
const PG_CONTAINER = 'ayoungvest-rehearsal-pg13';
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

/** The local Docker MySQL (Y6a): a database each for the release and the drill, two logins. */
function mysqlEngine(local, home) {
  const appUrl = new URL(local.MYSQL_DATABASE_URL_TEST);
  const ownerUrl = new URL(local.MYSQL_MIGRATION_DATABASE_URL_TEST);
  for (const db of [DB, DRILL_DB]) {
    mysqlRoot(
      `DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;` +
        ` GRANT ALL PRIVILEGES ON ${db}.* TO '${decodeURIComponent(ownerUrl.username)}'@'%';` +
        ` GRANT SELECT, INSERT, UPDATE, DELETE ON ${db}.* TO '${decodeURIComponent(appUrl.username)}'@'%';`,
    );
  }
  const at = (base, db) => Object.assign(new URL(base.href), { pathname: `/${db}` }).href;
  const { mysqldump, mysql } = writeMysqlClients(join(home, 'bin'));
  return {
    label: 'MySQL',
    urls: (db) => ({ DATABASE_URL: at(appUrl, db), MIGRATION_DATABASE_URL: at(ownerUrl, db) }),
    clientEnv: { AV_MYSQLDUMP: mysqldump, AV_MYSQL: mysql },
    triggers: (out) => /4 audit triggers in place \(4 created\)/.test(out),
    triggersName: 'the triggers are created',
    dumpLooksRight: (sql) =>
      sql.includes('CREATE TABLE `audit_events`') &&
      sql.includes('audit_events_no_update') &&
      sql.includes('-- Dump completed'),
    stop: () => mysqlRoot(`DROP DATABASE IF EXISTS ${DB}; DROP DATABASE IF EXISTS ${DRILL_DB};`),
  };
}

/** PostgreSQL 13.23 without pg_trgm (D-678), one login owning both databases, as on Yegara. */
async function postgresEngine(_local, home) {
  const pg = await startPostgres13(PG_CONTAINER, PG_PORT);
  const password = 'rehearsal:pw\\only';
  pg.sql(`CREATE ROLE youngvng_api LOGIN PASSWORD '${password}';`);
  for (const db of [DB, DRILL_DB]) pg.sql(`CREATE DATABASE ${db} OWNER youngvng_api;`);
  const at = (db) =>
    `postgresql://youngvng_api:${encodeURIComponent(password)}@127.0.0.1:${PG_PORT}/${db}`;
  const clients = writePgClients(join(home, 'bin'), PG_CONTAINER);
  return {
    label: `PostgreSQL ${pg.sql('SHOW server_version;').trim().split(' ')[0]}`,
    urls: (db) => ({ DATABASE_URL: at(db), MIGRATION_DATABASE_URL: at(db) }),
    clientEnv: { AV_PG_DUMP: clients.pg_dump, AV_PSQL: clients.psql },
    triggers: (out) => out.includes('db-audit-triggers: not a MySQL database'),
    triggersName: 'no MySQL triggers on PostgreSQL (the grants guard the audit log)',
    dumpLooksRight: (sql) =>
      sql.includes('CREATE TABLE public.audit_events') &&
      !sql.includes('OWNER TO') &&
      !sql.includes('GRANT ') &&
      sql.includes(PG_DUMP_END),
    stop: () => pg.stop(),
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { keep: { type: 'boolean' }, db: { type: 'string', default: 'postgresql' } },
  });
  if (!['postgresql', 'mysql'].includes(values.db)) throw new Error('--db postgresql or mysql');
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

  // A fresh database and its logins, as cPanel's database pages make them.
  const local = localEnv();
  const engine = await (values.db === 'mysql' ? mysqlEngine : postgresEngine)(local, home);
  console.log(`rehearse: on ${engine.label}`);
  const origin = `http://127.0.0.1:${PORT}`;
  const backupKeys = generateBackupKeys('rehearsal passphrase only');
  const settings = {
    ...Object.fromEntries(Object.entries(local).filter(([name]) => !name.includes('_TEST'))),
    NODE_ENV: 'production',
    ...engine.urls(DB),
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
    check(engine.triggersName, engine.triggers(first.out));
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
      `app.cjs starts the API: health ok on ${engine.label}, the release commit as version`,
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
      // PostgreSQL with one login, as on Yegara today: db:smoke refuses it by name, as it does
      // there (D-251 open, production-services.md §4h), so that refusal is the expected answer.
      const oneLogin =
        script === 'db:smoke' &&
        values.db === 'postgresql' &&
        run.out.includes('connected as "youngvng_api", expected app_user');
      check(
        `npm run ${script} on the server`,
        run.status === 0 || dockerOnly || oneLogin,
        dockerOnly
          ? 'login ok; stops at the locality test, as expected through Docker (not on Yegara)'
          : oneLogin
            ? 'refuses the single login by name, as on Yegara (D-251 open)'
            : run.out.trim().split('\n').slice(-3).join(' | '),
      );
    }

    mkdirSync(join(settings.STORAGE_DIR, 'public/re'), { recursive: true });
    writeFileSync(join(settings.STORAGE_DIR, 'public/re/hearsal.webp'), 'a photo');
    const nightly = sh('bash', [join(app, 'deploy/backup.sh')], {
      env: { ...serverEnv, ...engine.clientEnv },
    });
    const backupLog = readFileSync(join(home, 'logs/ayoungvest-backup.log'), 'utf8').trim();
    const backups = join(home, 'ayoungvest-backups');
    const stem = /backup: (ayoungvest-\S+) in/.exec(backupLog)?.[1];
    let opened = false;
    if (nightly.status === 0 && stem) {
      await openBackup(
        join(backups, `${stem}.db.sql.gz.avb`),
        join(home, `${stem}.db.sql.gz`),
        backupKeys.privatePem,
        'rehearsal passphrase only',
      );
      await openBackup(
        join(backups, `${stem}.files.tar.gz.avb`),
        join(home, `${stem}.files.tar.gz`),
        backupKeys.privatePem,
        'rehearsal passphrase only',
      );
      const sql = gunzipSync(readFileSync(join(home, `${stem}.db.sql.gz`))).toString();
      const tar = gunzipSync(readFileSync(join(home, `${stem}.files.tar.gz`)));
      opened = engine.dumpLooksRight(sql) && tar.includes(Buffer.from('public/re/hearsal.webp'));
    }
    check(
      'the nightly backup: dump and files encrypted, opened with the private key',
      opened,
      backupLog.split('\n').at(-1)?.replace(/^\S+ /, ''),
    );

    // restore.md A5: a scratch database and folder through .env.drill, production untouched.
    const drillFiles = join(home, 'ayoungvest-drill-files');
    writeFileSync(
      join(app, '.env.drill'),
      Object.entries({ ...engine.urls(DRILL_DB), STORAGE_DIR: drillFiles })
        .map(([k, v]) => `${k}=${v}`)
        .join('\n') + '\n',
      { mode: 0o600 },
    );
    const drill = opened
      ? sh(
          'node',
          [
            '--env-file=.env.drill',
            'scripts/backup-restore.mjs',
            join(home, `${stem}.db.sql.gz`),
            '--files',
            join(home, `${stem}.files.tar.gz`),
          ],
          { cwd: app, env: { ...serverEnv, ...engine.clientEnv } },
        )
      : { status: 1, out: 'no backup to restore' };
    check(
      'the backup restored into a scratch database with .env.drill (restore.md A5)',
      drill.status === 0 &&
        /restore: \d+ tables, \d+ accounts/.test(drill.out) &&
        existsSync(join(drillFiles, 'public/re/hearsal.webp')),
      drill.out
        .trim()
        .split('\n')
        .filter((l) => /imported|tables|done|failed/.test(l))
        .join(' | '),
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
    if (!values.keep) engine.stop();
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
