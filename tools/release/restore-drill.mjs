#!/usr/bin/env node
// The restore drill rehearsed on this machine (PP1.14-Y7, D-675; PostgreSQL: Y9, D-681), timed
// against AVL-02's targets (RPO < 24 h, RTO < 8 h). It runs the real scripts of a Yegara restore:
// on PostgreSQL 13.23 without pg_trgm in a throwaway container, as Yegara runs (the default), or
// on the local Docker MySQL (`--db mysql`):
//
//   1. a source database at the load-test size (scripts/load-seed.ts: 10,000 accounts, 200,000
//      posts, 500,000 likes …) and a files folder (FILES × 200 kB); on MySQL its audit triggers;
//   2. the nightly backup (scripts/backup.mjs; pg_dump or mysqldump through Docker), encrypted;
//   3. both files opened with the private key (backup-keys.mjs, as on Robera's computer);
//   4. the restore into a new, empty database and files folder (backup-restore.mjs);
//   5. every table compared (PostgreSQL: an md5 of the sorted rows; MySQL: CHECKSUM TABLE), the
//      app login's grants (PostgreSQL) or the triggers (MySQL) checked, every file hashed;
//   6. the API started on the restored database as the app login: health must say `db: ok`.
//
//   npm run build -w @ayoungvest/shared -w @ayoungvest/api   (and npm run infra:up for MySQL)
//   node tools/release/restore-drill.mjs [--db postgresql|mysql] [--keep] [--files 500]
//
// What it can't time: the downloads and uploads over Yegara's network, cPanel's pages, people.
// The runbook (restore.md) adds those as estimates.

import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { generateBackupKeys } from '../../apps/api/scripts/backup-crypt.mjs';
import { openBackup } from '../../apps/api/scripts/backup-keys.mjs';
import { appGrantStatements } from '../../apps/api/scripts/db-grants-pg.mjs';

import { writeMysqlClients } from './docker-mysql.mjs';
import { startPostgres13, writePgClients } from './docker-postgres.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const API = join(ROOT, 'apps/api');
const SOURCE = 'ayoungvest_drill';
const TARGET = 'ayoungvest_drill_restored';
const PORT = 3192;
const PG_PORT = 5493;
const PG_CONTAINER = 'ayoungvest-drill-pg13';
const PASSPHRASE = 'drill passphrase, local only';
const times = [];

function sh(command, args, opts = {}) {
  const run = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  const out = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  if (run.status !== 0)
    throw new Error(`${[command, ...args].join(' ').slice(0, 120)}: ${out.trim().slice(-1500)}`);
  return run.stdout ?? '';
}

const mysqlRoot = (sql) =>
  sh(
    'docker',
    ['compose', 'exec', '-T', 'mysql', 'mysql', '-uroot', '-payoungvest-root', '-N', '-e', sql],
    {
      cwd: ROOT,
    },
  );

async function timed(name, work) {
  const started = Date.now();
  const result = await work();
  const s = (Date.now() - started) / 1000;
  times.push([name, s]);
  console.log(`drill: ${name}: ${s.toFixed(1)} s`);
  return result;
}

function localEnv() {
  const env = {};
  for (const line of readFileSync(join(API, '.env'), 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) env[m[1]] = m[2];
  }
  return env;
}

/** A clean environment for the API's scripts: the local settings, then `over`. */
function scriptEnv(local, over) {
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (/^(npm_|INIT_CWD)/.test(name)) delete env[name];
  return {
    ...env,
    ...Object.fromEntries(Object.entries(local).filter(([name]) => !name.includes('_TEST'))),
    ...over,
  };
}

/** Every file under `dir` → its SHA-256. */
function hashes(dir) {
  const found = {};
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name);
      if (entry.isDirectory()) walk(path);
      else
        found[relative(dir, path)] = createHash('sha256').update(readFileSync(path)).digest('hex');
    }
  };
  walk(dir);
  return found;
}

function mysqlChecksums(database) {
  const tables = mysqlRoot(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = '${database}' ORDER BY 1`,
  )
    .trim()
    .split('\n')
    .filter(Boolean);
  const sums = mysqlRoot(
    `CHECKSUM TABLE ${tables.map((t) => `\`${database}\`.\`${t}\``).join(', ')}`,
  );
  return Object.fromEntries(
    sums
      .trim()
      .split('\n')
      .map((line) => line.split('\t'))
      .map(([name, sum]) => [name.slice(database.length + 1), sum]),
  );
}

/** The local Docker MySQL (Y7): the test logins from apps/api/.env. */
async function mysqlEngine(local, work) {
  const app = new URL(local.MYSQL_DATABASE_URL_TEST);
  const owner = new URL(local.MYSQL_MIGRATION_DATABASE_URL_TEST);
  const url = (base, database) =>
    Object.assign(new URL(base.href), { pathname: `/${database}` }).href;
  const clients = writeMysqlClients(join(work, 'bin'));
  for (const db of [SOURCE, TARGET]) {
    mysqlRoot(
      `DROP DATABASE IF EXISTS ${db}; CREATE DATABASE ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;` +
        ` GRANT ALL PRIVILEGES ON ${db}.* TO '${decodeURIComponent(owner.username)}'@'%';` +
        ` GRANT SELECT, INSERT, UPDATE, DELETE ON ${db}.* TO '${decodeURIComponent(app.username)}'@'%';`,
    );
  }
  return {
    label: 'MySQL 8.0 (local Docker)',
    urls: (db) => ({ DATABASE_URL: url(app, db), MIGRATION_DATABASE_URL: url(owner, db) }),
    afterMigrations: (env) => sh('node', ['scripts/db-audit-triggers.mjs'], { cwd: API, env }),
    clientEnv: { AV_MYSQLDUMP: clients.mysqldump, AV_MYSQL: clients.mysql },
    checksums: mysqlChecksums,
    checksumName: 'CHECKSUM TABLE',
    guard: () => {
      const n = Number(
        mysqlRoot(
          `SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = '${TARGET}'`,
        ).trim(),
      );
      return ['4 audit triggers on the restored database', n === 4, String(n)];
    },
    stop: () => mysqlRoot(`DROP DATABASE IF EXISTS ${SOURCE}; DROP DATABASE IF EXISTS ${TARGET};`),
  };
}

/**
 * PostgreSQL 13.23 without pg_trgm (Yegara, D-678): an owner login that owns both databases, as
 * cPanel makes them, and a separate app login, so the restore has to make the grants again.
 */
async function postgresEngine(_local, work) {
  const pg = await startPostgres13(PG_CONTAINER, PG_PORT);
  // A password with the characters a password file must escape.
  const ownerPassword = 'drill:owner\\pw';
  const appPassword = 'drill-app-pw';
  pg.sql(
    `CREATE ROLE av_owner LOGIN PASSWORD '${ownerPassword}';` +
      ` CREATE ROLE app_user LOGIN PASSWORD '${appPassword}';`,
  );
  for (const db of [SOURCE, TARGET]) pg.sql(`CREATE DATABASE ${db} OWNER av_owner;`);
  const clients = writePgClients(join(work, 'bin'), PG_CONTAINER);
  const at = (user, password, db) =>
    `postgresql://${user}:${encodeURIComponent(password)}@127.0.0.1:${PG_PORT}/${db}`;
  const checksums = (db) => {
    const tables = pg
      .sql("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1;", db)
      .trim()
      .split('\n')
      .filter(Boolean);
    const query = tables
      .map(
        (t) =>
          `SELECT '${t}', md5(coalesce(string_agg(md5(r::text), '' ORDER BY md5(r::text)), '')) FROM "${t}" r`,
      )
      .join(' UNION ALL ');
    return Object.fromEntries(
      pg
        .sql(`${query};`, db)
        .trim()
        .split('\n')
        .map((line) => line.split('|')),
    );
  };
  return {
    label: `PostgreSQL ${pg.sql('SHOW server_version;').trim()} without pg_trgm (Docker)`,
    urls: (db) => ({
      DATABASE_URL: at('app_user', appPassword, db),
      MIGRATION_DATABASE_URL: at('av_owner', ownerPassword, db),
    }),
    afterMigrations: () => {
      // The source's grants, as db:roles makes them (the drill's setup, not the restore).
      const present = new Set(
        pg.sql("SELECT tablename FROM pg_tables WHERE schemaname = 'public';", SOURCE).split('\n'),
      );
      const grants = appGrantStatements({
        appRole: 'app_user',
        ownerRole: 'av_owner',
        database: SOURCE,
        present,
      });
      pg.sql(`${grants.join(';\n')};`, SOURCE);
    },
    clientEnv: { AV_PG_DUMP: clients.pg_dump, AV_PSQL: clients.psql },
    checksums,
    checksumName: 'md5 of the sorted rows',
    guard: () => {
      const [ok, refused, trgm] = pg
        .sql(
          `SELECT has_table_privilege('app_user', 'users', 'INSERT, UPDATE, DELETE'),` +
            ` NOT has_table_privilege('app_user', 'audit_events', 'UPDATE')` +
            ` AND NOT has_table_privilege('app_user', 'audit_events', 'DELETE'),` +
            ` (SELECT COUNT(*) FROM pg_extension WHERE extname = 'pg_trgm');`,
          TARGET,
        )
        .trim()
        .split('|');
      return [
        "the app login's grants made again (audit rows protected); no pg_trgm",
        ok === 't' && refused === 't' && trgm === '0',
        `app writes ${ok}, audit protected ${refused}, pg_trgm ${trgm}`,
      ];
    },
    stop: () => pg.stop(),
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      keep: { type: 'boolean' },
      files: { type: 'string', default: '500' },
      db: { type: 'string', default: 'postgresql' },
    },
  });
  if (!['postgresql', 'mysql'].includes(values.db)) throw new Error('--db postgresql or mysql');
  const work = mkdtempSync(join(tmpdir(), 'av-drill-'));
  const local = localEnv();
  const engine = await (values.db === 'mysql' ? mysqlEngine : postgresEngine)(local, work);
  console.log(`drill: on ${engine.label}`);
  const keys = generateBackupKeys(PASSPHRASE);
  const sourceFiles = join(work, 'files');
  const restoredFiles = join(work, 'files-restored');
  let api = null;
  const sourceEnv = scriptEnv(local, engine.urls(SOURCE));
  try {
    await timed('setup: migrations, grants or triggers (not part of the RTO)', () => {
      sh('node', ['scripts/start-release.mjs', '--migrate-only'], { cwd: API, env: sourceEnv });
      engine.afterMigrations(sourceEnv);
    });
    await timed('setup: the load-test data (not part of the RTO)', () =>
      sh('npx', ['tsx', '--conditions=development', 'scripts/load-seed.ts'], {
        cwd: API,
        env: sourceEnv,
      }),
    );
    await timed('setup: the files folder (not part of the RTO)', () => {
      const count = Number(values.files);
      for (let i = 0; i < count; i += 1) {
        const area = i % 3 === 0 ? 'private' : 'public';
        const dir = join(sourceFiles, area, i.toString(16).padStart(4, '0').slice(0, 2));
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, `${i}.webp`), randomBytes(200_000));
        mkdirSync(join(sourceFiles, '.meta', area), { recursive: true });
        writeFileSync(
          join(sourceFiles, '.meta', area, `${i}.json`),
          '{"contentType":"image/webp"}',
        );
      }
    });

    const backups = join(work, 'backups');
    const line = await timed('the nightly backup (on the server, at night)', () =>
      sh('node', ['scripts/backup.mjs'], {
        cwd: API,
        env: {
          ...sourceEnv,
          BACKUP_PUBLIC_KEY: keys.publicLine,
          BACKUP_DIR: backups,
          STORAGE_DIR: sourceFiles,
          ...engine.clientEnv,
        },
      }),
    );
    console.log(`  ${line.trim()}`);
    const backupDone = Date.now();
    const stem = /backup: (ayoungvest-\S+) in/.exec(line)?.[1];
    const sizes = readdirSync(backups).map(
      (f) => `${f}: ${(statSync(join(backups, f)).size / 1e6).toFixed(1)} MB`,
    );

    const restoreStart = Date.now();
    const dump = join(work, `${stem}.db.sql.gz`);
    const archive = join(work, `${stem}.files.tar.gz`);
    await timed('open both files with the private key (Robera, own computer)', async () => {
      const key = keys.privatePem;
      await openBackup(join(backups, `${stem}.db.sql.gz.avb`), dump, key, PASSPHRASE);
      await openBackup(join(backups, `${stem}.files.tar.gz.avb`), archive, key, PASSPHRASE);
    });
    const restored = await timed('restore: database, migrations, grants or triggers, files', () =>
      sh('node', ['scripts/backup-restore.mjs', dump, '--files', archive], {
        cwd: API,
        env: scriptEnv(local, {
          ...engine.urls(TARGET),
          STORAGE_DIR: restoredFiles,
          ...engine.clientEnv,
        }),
      }),
    );
    console.log(restored.trim().replace(/^/gm, '  '));

    const compared = await timed('compare every table and file', () => {
      const before = engine.checksums(SOURCE);
      const after = engine.checksums(TARGET);
      const tables = Object.keys(before);
      const differ = tables.filter((t) => before[t] !== after[t]);
      const a = hashes(sourceFiles);
      const b = hashes(restoredFiles);
      const files = Object.keys(a);
      const missing = files.filter((f) => a[f] !== b[f]);
      return { tables: tables.length, differ, guard: engine.guard(), files: files.length, missing };
    });

    const health = await timed('the API on the restored database: health', async () => {
      api = spawn(process.execPath, ['dist/main.js'], {
        cwd: API,
        env: scriptEnv(local, {
          NODE_ENV: 'development',
          ...engine.urls(TARGET),
          STORAGE_DRIVER: 'disk',
          STORAGE_DIR: restoredFiles,
          STORAGE_URL_SECRET: randomBytes(24).toString('hex'),
          JOB_TICK: 'off',
          PORT: String(PORT),
        }),
        stdio: 'ignore',
      });
      for (let i = 0; i < 60; i += 1) {
        try {
          const res = await fetch(`http://127.0.0.1:${PORT}/api/v1/health`);
          const body = await res.json();
          if (body?.data?.checks?.db === 'ok') return 'db: ok';
        } catch {
          // not up yet
        }
        await sleep(500);
      }
      return 'no healthy answer in 30 s';
    });
    const rto = (Date.now() - restoreStart) / 1000;
    const rpo = (restoreStart - backupDone) / 1000;

    console.log('\nBackup files:');
    for (const size of sizes) console.log(`  ${size}`);
    console.log('\nResults:');
    const results = [
      [
        `${compared.tables} tables identical (${engine.checksumName})`,
        compared.tables > 0 && compared.differ.length === 0,
        compared.differ.join(', '),
      ],
      compared.guard,
      [
        `${compared.files} files identical (SHA-256)`,
        compared.missing.length === 0,
        compared.missing.slice(0, 5).join(', '),
      ],
      ['the API answers health with db: ok', health === 'db: ok', health],
    ];
    for (const [name, ok, detail] of results) {
      console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`);
    }
    console.log(
      `\nMeasured restore, from the opened backup to a healthy API: ${(rto / 60).toFixed(1)} minutes ` +
        `(RTO target 8 hours). Backup age at the restore: ${rpo.toFixed(0)} s here; on Yegara at most ` +
        '24 hours, the nightly schedule (RPO target 24 hours).',
    );
    process.exitCode = results.every(([, ok]) => ok) ? 0 : 1;
  } finally {
    api?.kill('SIGTERM');
    if (!values.keep) {
      engine.stop();
      rmSync(work, { recursive: true, force: true });
    } else {
      console.log(`kept: ${work} and the databases ${SOURCE}, ${TARGET}`);
    }
  }
}

main().catch((error) => {
  console.error(`restore-drill: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
