// Restores our own backup on Yegara (PP1.14-Y7, D-674; PostgreSQL: Y9, D-681), from the app folder
// (~/ayoungvest-api), after the two files were opened on Robera's computer (backup-keys.mjs open)
// and uploaded:
//
//   node --env-file=.env scripts/backup-restore.mjs <name>.db.sql.gz [--files <name>.files.tar.gz]
//
// 1. Into the database of MIGRATION_DATABASE_URL (the owner; .env.owner on Yegara since D-692,
//    under a value already set, as the drill's .env.drill sets it), which must be new and empty: the
//    dump through `psql` in one transaction that stops at the first error (all or nothing), with
//    restore-sql.mjs making the schema's CREATE safe (the password in a file, never on the command
//    line).
// 2. The migrations newer than the backup (start-release.mjs --migrate-only).
// 3. The app login's grants when DATABASE_URL uses a login other than the owner (the dump has
//    none).
// 4. With --files: the files folder (STORAGE_DIR) unpacked; folders already there are moved aside
//    to <STORAGE_DIR>.before-restore-<time>, never deleted.
// Prints each step's time, the tables and rows, and the backup's age (the RPO). AV_PSQL for a
// rehearsal.
import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';

import { ownerUrl } from './backup.mjs';
import { appGrantStatements, listed, ownedSql, SAFE_SEARCH_PATH } from './db-grants-pg.mjs';
import { withPgConnection } from './pg-client.mjs';
import { cleanStream } from './restore-sql.mjs';
import { loadServerEnv } from './server-env.mjs';

/** The backup's time from its name (`ayoungvest-2026-12-14T0315Z…`), or null. */
export function backupTime(file) {
  const m = /ayoungvest-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z/.exec(basename(file));
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`) : null;
}

const seconds = (from) => `${((Date.now() - from) / 1000).toFixed(0)} s`;

/**
 * Runs `sql` through psql as the URL's login, the owner's, with only pg_catalog on the search
 * path (SAFE_SEARCH_PATH, D-692); returns psql's unaligned output.
 */
function psqlQuery(url, sql, psql, env) {
  return withPgConnection(
    url,
    async (connection) => {
      const run = spawnSync(
        psql,
        [
          ...connection.args,
          '-X',
          '-q',
          '-tA',
          '-v',
          'ON_ERROR_STOP=1',
          `--dbname=${connection.database}`,
        ],
        { input: `${SAFE_SEARCH_PATH};\n${sql}`, encoding: 'utf8', env: connection.env },
      );
      if (run.error) throw new Error(`${psql} not found`);
      if (run.status !== 0) {
        throw new Error(`psql exited with ${run.status}: ${run.stderr.trim().split('\n').at(-1)}`);
      }
      return run.stdout.trim();
    },
    env,
  );
}

async function importPostgres(url, dump, psql, env) {
  await withPgConnection(
    url,
    async (connection) => {
      const child = spawn(
        psql,
        [
          ...connection.args,
          '-X',
          '-q',
          '-v',
          'ON_ERROR_STOP=1',
          '--single-transaction',
          `--dbname=${connection.database}`,
          '-f',
          '-',
        ],
        { stdio: ['pipe', 'ignore', 'pipe'], env: connection.env },
      );
      let stderr = '';
      child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2000)));
      const exited = new Promise((resolve) => child.on('close', resolve));
      await pipeline(createReadStream(dump), createGunzip(), cleanStream(), child.stdin);
      const code = await exited;
      if (code !== 0) {
        throw new Error(`psql exited with ${code}: ${stderr.trim().split('\n').at(-1)}`);
      }
    },
    env,
  );
}

const PG_TABLES = "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public'";
const loginOf = (url) => decodeURIComponent(new URL(url).username);

/** Steps 0, 1 and 3 of a restore, with their lines. */
const postgres = {
  async tableCount(url, env) {
    return Number(await psqlQuery(url, `${PG_TABLES};`, env.AV_PSQL || 'psql', env));
  },
  async importDump(url, dump, env) {
    await importPostgres(url, dump, env.AV_PSQL || 'psql', env);
  },
  /** What the app login owns in the imported database (db-grants-pg.mjs, ownedSql). */
  async ownedByApp(url, env) {
    const app = loginOf(env.DATABASE_URL || url);
    if (app === loginOf(url)) return [];
    const literal = `'${app.replace(/'/g, "''")}'::name`;
    const out = await psqlQuery(url, `${ownedSql(literal)};`, env.AV_PSQL || 'psql', env);
    return out ? out.split('\n') : [];
  },
  async afterMigrations(url, env) {
    const psql = env.AV_PSQL || 'psql';
    const lines = [];
    const owner = loginOf(url);
    const appUrl = env.DATABASE_URL || url;
    const app = loginOf(appUrl);
    if (app === owner) {
      lines.push('one login for the app and migrations: no grants to make');
    } else {
      const present = new Set(
        (
          await psqlQuery(
            url,
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';",
            psql,
            env,
          )
        ).split('\n'),
      );
      const statements = appGrantStatements({
        appRole: app,
        ownerRole: owner,
        database: decodeURIComponent(new URL(url).pathname.slice(1)),
        present,
      });
      await psqlQuery(url, `${statements.join(';\n')};`, psql, env);
      lines.push(`grants for ${app} made again (${statements.length} statements)`);
    }
    const [tables, users, audit] = (
      await psqlQuery(
        url,
        `SELECT (${PG_TABLES}), (SELECT COUNT(*) FROM public.users), (SELECT COUNT(*) FROM public.audit_events);`,
        psql,
        env,
      )
    ).split('|');
    lines.push(`${tables} tables, ${users} accounts, ${audit} audit rows`);
    return lines;
  },
};

function restoreFiles(dir, archive, now) {
  mkdirSync(dir, { recursive: true });
  const existing = readdirSync(dir).filter((name) => ['public', 'private', '.meta'].includes(name));
  let aside = null;
  if (existing.length) {
    aside = `${dir}.before-restore-${now.toISOString().replace(/[:.]/g, '-')}`;
    mkdirSync(aside);
    for (const name of existing) renameSync(join(dir, name), join(aside, name));
  }
  const tar = spawnSync('tar', ['-xzf', archive, '-C', dir], { encoding: 'utf8' });
  if (tar.status !== 0) throw new Error(`tar: ${tar.stderr.trim()}`);
  return aside;
}

export async function restore(args, env = process.env, now = new Date()) {
  const dump = args.find((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--files');
  const filesAt = args.indexOf('--files');
  const files = filesAt === -1 ? null : args[filesAt + 1];
  if (!dump || !dump.endsWith('.sql.gz') || !existsSync(dump)) {
    throw new Error('give the opened database file (<name>.db.sql.gz)');
  }
  if (files !== null && (!files?.endsWith('.tar.gz') || !existsSync(files))) {
    throw new Error('--files needs the opened files archive (<name>.files.tar.gz)');
  }
  const url = ownerUrl(env);
  const engine = postgres;
  const lines = [];
  const started = Date.now();

  const tables = await engine.tableCount(url, env);
  if (tables > 0) {
    throw new Error(`the database has ${tables} tables; restore into a new, empty database`);
  }

  let step = Date.now();
  await engine.importDump(url, dump, env);
  lines.push(`database imported in ${seconds(step)}`);
  // The migrations run as the owner, so not beside anything the app login made (D-692).
  const owned = await engine.ownedByApp(url, env);
  if (owned.length) {
    throw new Error(
      `the backup holds what ${loginOf(env.DATABASE_URL)} owns (${listed(owned)}): look at it and ` +
        `drop it as the owner in the new database, then run npm run db:migrate and npm run ` +
        `db:grants (restore.md, A3)`,
    );
  }

  step = Date.now();
  const migrate = spawnSync(process.execPath, ['scripts/start-release.mjs', '--migrate-only'], {
    encoding: 'utf8',
    env: { ...env, DATABASE_URL: env.DATABASE_URL || url },
  });
  if (migrate.status !== 0) {
    throw new Error(
      `migrations failed: ${(migrate.stdout + migrate.stderr).trim().split('\n').at(-1)}`,
    );
  }
  lines.push(`migrations checked in ${seconds(step)}`);
  lines.push(...(await engine.afterMigrations(url, env)));

  if (files) {
    step = Date.now();
    if (!env.STORAGE_DIR) throw new Error('STORAGE_DIR is not set');
    const aside = restoreFiles(env.STORAGE_DIR, files, now);
    lines.push(
      `files unpacked in ${seconds(step)}${aside ? ` (the folders there before: ${aside})` : ''}`,
    );
  }
  const taken = backupTime(dump);
  const age = taken
    ? `${((now.getTime() - taken.getTime()) / 3_600_000).toFixed(1)} hours`
    : 'unknown';
  lines.push(`done in ${seconds(started)}; the backup is ${age} old (RPO)`);
  return lines.map((line) => `restore: ${line}`).join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // .env.owner, then .env; without either the variables come from the environment.
  loadServerEnv();
  restore(process.argv.slice(2)).then(
    (text) => console.log(text),
    (error) => {
      console.error(`restore: failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
