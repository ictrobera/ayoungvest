// Restores our own backup on Yegara (PP1.14-Y7, D-674), from the app folder (~/ayoungvest-api),
// after the two files were opened on Robera's computer (backup-keys.mjs open) and uploaded:
//
//   node --env-file=.env scripts/backup-restore.mjs <name>.db.sql.gz [--files <name>.files.tar.gz]
//
// 1. Into the database of MIGRATION_DATABASE_URL (the owner), which must be new and empty: the dump
//    through the `mysql` client (the password in an option file, never on the command line). The
//    dump's triggers are left out: they carry the old owner's name and need the binary log's
//    permission, so step 3 makes them as a release does.
// 2. The migrations newer than the backup (start-release.mjs --migrate-only).
// 3. The audit triggers (db-audit-triggers.mjs, MYSQL_AUDIT_TRIGGERS).
// 4. With --files: the files folder (STORAGE_DIR) unpacked; folders already there are moved aside
//    to <STORAGE_DIR>.before-restore-<time>, never deleted.
// Prints each step's time, the tables and rows, and the backup's age (the RPO). AV_MYSQL for a
// rehearsal.
import { spawn, spawnSync } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';

import { optionFile } from './backup.mjs';
import { AUDIT_TRIGGERS, connect, ensureAuditTriggers } from './db-audit-triggers.mjs';

/**
 * Drops the trigger blocks mysqldump writes (`DELIMITER ;;` … `DELIMITER ;` around a CREATE
 * TRIGGER), passing every other line through unchanged.
 */
export function withoutTriggers() {
  let rest = '';
  let block = null;
  const take = (line, out) => {
    if (block !== null) {
      block.push(line);
      if (line.trim() === 'DELIMITER ;') {
        if (!block.some((l) => /\bTRIGGER\b/.test(l))) out.push(...block);
        block = null;
      }
    } else if (line.trim() === 'DELIMITER ;;') {
      block = [line];
    } else {
      out.push(line);
    }
  };
  return new Transform({
    transform(chunk, _encoding, done) {
      const lines = (rest + chunk.toString('utf8')).split('\n');
      rest = lines.pop() ?? '';
      const out = [];
      for (const line of lines) take(line, out);
      done(null, out.length ? `${out.join('\n')}\n` : '');
    },
    flush(done) {
      const out = [];
      if (rest) take(rest, out);
      if (block) out.push(...block);
      done(null, out.join('\n'));
    },
  });
}

/** The backup's time from its name (`ayoungvest-2026-12-14T0315Z…`), or null. */
export function backupTime(file) {
  const m = /ayoungvest-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z/.exec(basename(file));
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`) : null;
}

const seconds = (from) => `${((Date.now() - from) / 1000).toFixed(0)} s`;

async function importDump(url, dump, mysql) {
  const secrets = mkdtempSync(join(tmpdir(), 'av-restore-'));
  try {
    const options = join(secrets, 'my.cnf');
    writeFileSync(options, optionFile(url), { mode: 0o600 });
    const database = decodeURIComponent(new URL(url).pathname.slice(1));
    const child = spawn(
      mysql,
      [`--defaults-extra-file=${options}`, '--default-character-set=utf8mb4', database],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    );
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2000)));
    const exited = new Promise((resolve) => child.on('close', resolve));
    await pipeline(createReadStream(dump), createGunzip(), withoutTriggers(), child.stdin);
    const code = await exited;
    if (code !== 0)
      throw new Error(`mysql exited with ${code}: ${stderr.trim().split('\n').at(-1)}`);
  } finally {
    rmSync(secrets, { recursive: true, force: true });
  }
}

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
  const url = env.MIGRATION_DATABASE_URL || '';
  if (!url.startsWith('mysql:')) throw new Error('MIGRATION_DATABASE_URL must be a mysql:// URL');
  const lines = [];
  const started = Date.now();

  const conn = await connect(url);
  try {
    const [{ n }] = await conn.query(
      'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()',
    );
    if (Number(n) > 0) {
      throw new Error(`the database has ${n} tables; restore into a new, empty database`);
    }
  } finally {
    await conn.end();
  }

  let step = Date.now();
  await importDump(url, dump, env.AV_MYSQL || 'mysql');
  lines.push(`database imported in ${seconds(step)}`);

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

  const check = await connect(url);
  try {
    if ((env.MYSQL_AUDIT_TRIGGERS ?? 'on') === 'off') {
      lines.push('audit triggers off (MYSQL_AUDIT_TRIGGERS); the hash chain check guards them');
    } else {
      await ensureAuditTriggers(check);
      lines.push(`${AUDIT_TRIGGERS.length} audit triggers in place`);
    }
    const [counts] = [
      await check.query(
        `SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()) AS tables,
                (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM audit_events) AS audit,
                (SELECT MAX(created_at) FROM audit_events) AS lastAudit`,
      ),
    ];
    const row = counts[0];
    lines.push(`${row.tables} tables, ${row.users} accounts, ${row.audit} audit rows`);
  } finally {
    await check.end();
  }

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
  try {
    process.loadEnvFile('.env');
  } catch {
    // The variables come from the environment.
  }
  restore(process.argv.slice(2)).then(
    (text) => console.log(text),
    (error) => {
      console.error(`restore: failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
