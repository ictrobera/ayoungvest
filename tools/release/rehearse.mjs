#!/usr/bin/env node
// Rehearses a Yegara release on this machine (PP1.14-Y6, D-671): a home folder laid out as cPanel
// lays it out (~/ayoungvest-releases, ~/ayoungvest-api with .env, ~/public_html with an `api/`
// folder), a new empty database, and the release's own archive and activate.sh. Then app.cjs
// started as Passenger would, the cron tick, the server commands, the nightly backup (opened
// again with a throwaway key; Y6b, D-672), the restore of that backup into a scratch database with
// `.env.drill` as restore.md A5 does it (Y9, D-681), and a second activation (nothing to install,
// nothing to migrate).
//
// The database is PostgreSQL 13.23 without pg_trgm, as on Yegara (D-678, D-681; a throwaway
// container), laid out as cPanel lays it out, with Yegara's two logins (D-251, D-692): the first
// activation runs with one login for everything, as the site did until then; then the switch of
// production-services.md §4h (the owner's URL into .env.owner, `db:grants --login`, .env on the
// app login), and everything after it runs on the app login, which may only read and write rows;
// a function the app login makes stops the next release before its migrations.
//
//   node tools/release/release.mjs --out .release      (prints the archive's path)
//   node tools/release/rehearse.mjs .release/ayoungvest-<sha>.tar.gz [--keep]
//
// Needs Docker, Mailpit, apps/api/.env and the npm registry.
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
  statSync,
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

function localEnv() {
  const env = {};
  for (const line of readFileSync(join(ROOT, 'apps/api/.env'), 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/**
 * PostgreSQL 13.23 without pg_trgm (D-678) laid out as cPanel does it (seen on Yegara, D-692): a
 * role without login, named like the database, owns each database, and "Grant all privileges"
 * makes a login a member of that role (D-687). youngvng_api runs the migrations, so it owns the
 * tables; youngvng_app gets its rights on them from db:grants.
 */
async function postgresEngine(_local, home) {
  const pg = await startPostgres13(PG_CONTAINER, PG_PORT);
  const password = 'rehearsal:pw\\only';
  const appPassword = 'rehearsal/app@pw only';
  pg.sql(`CREATE ROLE youngvng_api LOGIN PASSWORD '${password}';`);
  pg.sql(`CREATE ROLE youngvng_app LOGIN PASSWORD '${appPassword}';`);
  for (const db of [DB, DRILL_DB]) {
    pg.sql(`CREATE ROLE ${db} NOLOGIN;`);
    pg.sql(`CREATE DATABASE ${db} OWNER ${db};`);
    pg.sql(`GRANT ${db} TO youngvng_api, youngvng_app;`);
  }
  const at = (user, pw, db) =>
    `postgresql://${user}:${encodeURIComponent(pw)}@127.0.0.1:${PG_PORT}/${db}`;
  const clients = writePgClients(join(home, 'bin'), PG_CONTAINER);
  return {
    label: `PostgreSQL ${pg.sql('SHOW server_version;').trim().split(' ')[0]}`,
    /** One login for both, as the site ran until D-692. */
    urls: (db) => ({
      DATABASE_URL: at('youngvng_api', password, db),
      MIGRATION_DATABASE_URL: at('youngvng_api', password, db),
    }),
    ownerUrl: (db) => at('youngvng_api', password, db),
    appUrl: (db) => at('youngvng_app', appPassword, db),
    /** Runs `statement` as youngvng_app in a transaction that is rolled back: refused or not. */
    asApp: (statement, db = DB) => {
      try {
        pg.sql(`BEGIN; SET LOCAL ROLE youngvng_app; ${statement}; ROLLBACK;`, db);
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: String(error.message)
            .split('\n')
            .find((l) => /ERROR/.test(l)),
        };
      }
    },
    /** SQL as the superuser on `db`. */
    sql: (text, db = DB) => pg.sql(text, db),
    /** What cPanel does to every database of the account when one of them, or a login, is deleted. */
    handOver: (db = DB) => pg.sql(`REASSIGN OWNED BY youngvng_api, youngvng_app TO ${db};`, db),
    /** What youngvng_app may do on `db`, read as the superuser. */
    appRights: (db) =>
      pg
        .sql(
          `SELECT has_table_privilege('youngvng_app', 'users', 'SELECT, INSERT, UPDATE, DELETE'),` +
            ` has_table_privilege('youngvng_app', 'audit_events', 'UPDATE')` +
            ` OR has_table_privilege('youngvng_app', 'audit_events', 'DELETE');`,
          db,
        )
        .trim(),
    clientEnv: { AV_PG_DUMP: clients.pg_dump, AV_PSQL: clients.psql },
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

  // A fresh database and its logins, as cPanel's database pages make them.
  const local = localEnv();
  const engine = await postgresEngine(local, home);
  console.log(`rehearse: on ${engine.label}`);
  const origin = `http://127.0.0.1:${PORT}`;
  const backupKeys = generateBackupKeys('rehearsal passphrase only');
  const settings = {
    ...Object.fromEntries(Object.entries(local).filter(([name]) => !name.includes('_TEST'))),
    NODE_ENV: 'production',
    ...engine.urls(DB),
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
  const npmRun = (script, ...args) =>
    sh('npm', ['run', '--silent', script, ...(args.length ? ['--', ...args] : [])], {
      cwd: app,
      env: serverEnv,
    });
  let server = null;
  try {
    const first = sh('bash', ['-c', command], { env: serverEnv });
    check(
      'first activation (install, migrate, seed, site)',
      first.status === 0,
      `${first.seconds.toFixed(0)} s`,
    );
    if (first.status !== 0) console.log(first.out.slice(-4000));
    check(
      'the cron line is printed on the first release',
      first.out.includes('deploy/cron-tick.sh'),
    );
    check(
      "the site is in public_html, cPanel's api/ folder kept",
      ['.htaccess', 'index.html', 'landing.html', 'web-headers.json'].every((f) =>
        existsSync(join(web, f)),
      ) && readFileSync(join(web, 'api/.htaccess'), 'utf8').includes('Setup Node.js App'),
    );
    check(
      'one login (as until D-692): the release has nothing to grant',
      first.out.split(
        'db:grants: one login (youngvng_api) for the app and the migrations: nothing to grant',
      ).length === 3,
    );
    const oneLogin = npmRun('db:smoke');
    check(
      'one login: db:smoke refuses it by name',
      oneLogin.status !== 0 &&
        oneLogin.out.includes('connected as "youngvng_api", expected app_user'),
    );

    // The switch (production-services.md §4h, D-692): cPanel's grant is made above; the owner's
    // URL into .env.owner, the app login's grants, then .env on the app login.
    writeFileSync(join(app, '.env.owner'), `MIGRATION_DATABASE_URL=${engine.ownerUrl(DB)}\n`, {
      mode: 0o600,
    });
    const grants = npmRun('db:grants', '--login', 'youngvng_app');
    check(
      'the switch: db:grants --login youngvng_app as the owner',
      grants.status === 0 &&
        /db:grants: youngvng_app may read and write the \d+ tables/.test(grants.out),
      grants.out.trim().split('\n')[0],
    );
    const appSettings = { ...settings, DATABASE_URL: engine.appUrl(DB) };
    delete appSettings.MIGRATION_DATABASE_URL;
    writeFileSync(
      join(app, '.env'),
      Object.entries(appSettings)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n') + '\n',
      { mode: 0o600 },
    );
    check(
      "the API's .env holds no owner URL; .env.owner is 600",
      !readFileSync(join(app, '.env'), 'utf8').includes('MIGRATION_DATABASE_URL') &&
        (statSync(join(app, '.env.owner')).mode & 0o777) === 0o600,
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
      `app.cjs starts the API on the app login: health ok on ${engine.label}, the release commit as version`,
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
    const smoke = npmRun('db:smoke');
    check(
      'npm run db:smoke on the server: the app login, rows only',
      smoke.status === 0 &&
        smoke.out.includes('ok: youngvng_app on this machine') &&
        smoke.out.includes('rows only'),
      smoke.out.trim().split('\n').at(-1),
    );
    const activity = npmRun('db:activity');
    check(
      'npm run db:activity: the API connects as youngvng_app',
      activity.status === 0 && /^\s+youngvng_app\s/m.test(activity.out),
      activity.out.trim().split('\n').slice(-3).join(' | '),
    );
    // As the app login on the live database, each in a transaction rolled back.
    const rows = engine.asApp(
      'SELECT 1 FROM users LIMIT 0; UPDATE users SET id = id WHERE false; ' +
        'DELETE FROM sessions WHERE false; INSERT INTO sessions SELECT * FROM sessions WHERE false',
    );
    const refused = [
      'ALTER TABLE users ADD COLUMN rehearsal int',
      'DROP TABLE sessions',
      'TRUNCATE sessions',
      'UPDATE audit_events SET reason = reason',
      'DELETE FROM audit_events',
      'SELECT count(*) FROM _prisma_migrations',
      'CREATE ROLE rehearsal_x',
    ].filter((statement) => engine.asApp(statement).ok);
    check(
      'the app login reads and writes rows; changing tables, audit rows, roles or the migration history is refused',
      rows.ok && refused.length === 0,
      rows.ok ? refused.join('; ') || '7 statements refused' : rows.error,
    );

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
      'the nightly backup: dump and files encrypted, opened with the private key; then db:grants as the owner',
      opened && backupLog.includes('db:grants: youngvng_app may read and write'),
      backupLog
        .split('\n')
        .find((line) => line.includes('backup: '))
        ?.replace(/^\S+ /, ''),
    );

    // restore.md A5: a scratch database and folder through .env.drill, production untouched; both
    // logins, as production has them (D-692).
    const drillFiles = join(home, 'ayoungvest-drill-files');
    writeFileSync(
      join(app, '.env.drill'),
      Object.entries({
        DATABASE_URL: engine.appUrl(DRILL_DB),
        MIGRATION_DATABASE_URL: engine.ownerUrl(DRILL_DB),
        STORAGE_DIR: drillFiles,
      })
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
      'the backup restored into a scratch database with .env.drill, the app login granted again (restore.md A5)',
      drill.status === 0 &&
        /restore: \d+ tables, \d+ accounts/.test(drill.out) &&
        drill.out.includes('grants for youngvng_app made again') &&
        engine.appRights(DRILL_DB) === 't|f' &&
        existsSync(join(drillFiles, 'public/re/hearsal.webp')),
      drill.out
        .trim()
        .split('\n')
        .filter((l) => /imported|grants|tables|done|failed/.test(l))
        .join(' | '),
    );

    // cPanel hands the owner's tables to the database's role whenever a database or login of the
    // account is deleted (seen on Yegara, D-692): the app login then owns them through that role,
    // until db:grants takes them back.
    engine.handOver();
    const handedSmoke = npmRun('db:smoke');
    const takenBack = npmRun('db:grants');
    const backSmoke = npmRun('db:smoke');
    check(
      'cPanel hands the tables to the database role: db:smoke names them, db:grants takes them back',
      handedSmoke.status !== 0 &&
        handedSmoke.out.includes('youngvng_app owns table public.') &&
        takenBack.status === 0 &&
        /the owner took back \d+ tables and types from ayoungvest_rehearsal/.test(takenBack.out) &&
        backSmoke.status === 0 &&
        backSmoke.out.includes('rows only'),
      takenBack.out.trim().split('\n').at(-1).slice(0, 100),
    );

    // While it holds them, the app login makes a function and a rule on one of our tables, which
    // cPanel hands to the role as well: db:grants keeps both away from the owner and stops the
    // release before its migrations, which run as the owner (D-692).
    engine.handOver();
    engine.sql(
      "SET ROLE youngvng_app; CREATE FUNCTION public.av_planted() RETURNS int LANGUAGE sql AS 'SELECT 1'; " +
        'CREATE RULE av_rule AS ON INSERT TO sessions DO ALSO NOTHING;',
    );
    engine.handOver();
    const plantedGrants = npmRun('db:grants');
    const planted = sh('bash', ['-c', command], { env: serverEnv });
    const stillHanded = engine
      .sql(
        "SELECT pg_get_userbyid(relowner) FROM pg_class WHERE relname = 'sessions' AND relnamespace = 'public'::regnamespace;",
      )
      .trim();
    engine.sql('DROP RULE av_rule ON sessions; DROP FUNCTION public.av_planted();');
    const cleaned = npmRun('db:grants');
    check(
      'a function and a rule the app login made: db:grants names them and stops the release before its migrations',
      plantedGrants.status !== 0 &&
        plantedGrants.out.includes('youngvng_app owns function public.av_planted') &&
        plantedGrants.out.includes('rule av_rule on public.sessions') &&
        stillHanded === DB &&
        planted.status !== 0 &&
        planted.out.includes('youngvng_app owns function public.av_planted') &&
        !planted.out.includes('migrations up to date') &&
        !planted.out.includes('3/5 API code') &&
        cleaned.status === 0,
      plantedGrants.out.trim().split('\n').at(-1).slice(0, 100),
    );

    const second = sh('bash', ['-c', command], { env: serverEnv });
    check(
      'a second activation on the app login: nothing to install or migrate, the grants kept',
      second.status === 0 &&
        second.out.includes('unchanged') &&
        second.out.includes('migrations up to date') &&
        second.out.includes('db:grants: youngvng_app may read and write') &&
        second.out.includes('seed: legal documents ok'),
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
