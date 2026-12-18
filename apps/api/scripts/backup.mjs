// The nightly backup on Yegara (PP1.14-Y6b, D-672, D-673), run by cPanel cron through
// deploy/backup.sh from the app folder (~/ayoungvest-api):
//   1. `mysqldump` of the database as the owner (MIGRATION_DATABASE_URL; the password in a file
//      only this user can read, never on the command line), gzip, encrypted: <name>.db.sql.gz.avb;
//   2. the files folder (STORAGE_DIR: public/, private/, .meta/), tar and gzip, encrypted:
//      <name>.files.tar.gz.avb;
//   3. backups older than BACKUP_KEEP_DAYS (30) deleted;
//   4. the monitor's heartbeat (BACKUP_HEARTBEAT_URL) told the backup's name and size.
// Written as .part and renamed when complete; nothing unencrypted is written to disk. A dump
// without mysqldump's closing line counts as failed. Prints no host, login or password.
//
// Settings (.env): BACKUP_PUBLIC_KEY (one line, from backup-key.mjs), BACKUP_DIR
// (~/ayoungvest-backups), BACKUP_KEEP_DAYS, BACKUP_HEARTBEAT_URL; AV_MYSQLDUMP for a rehearsal.
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { createGzip } from 'node:zlib';

import { encryptStream, publicKeyFrom } from './backup-crypt.mjs';

export const BACKUP_FILE = /^ayoungvest-\d{4}-\d{2}-\d{2}T\d{4}Z\.(db\.sql|files\.tar)\.gz\.avb$/;
const DUMP_END = '-- Dump completed';
const FILE_FOLDERS = ['public', 'private', '.meta'];

/** `ayoungvest-2026-12-14T0215Z`, in UTC. */
export function backupName(now = new Date()) {
  const iso = now.toISOString();
  return `ayoungvest-${iso.slice(0, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}Z`;
}

/** Backup files older than `days`, by the time in their name. */
export function expiredBackups(names, days, now = new Date()) {
  const limit = now.getTime() - days * 86_400_000;
  return names.filter((name) => {
    if (!BACKUP_FILE.test(name)) return false;
    const [, date, hh, mm] = /^ayoungvest-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z/.exec(name);
    return Date.parse(`${date}T${hh}:${mm}:00Z`) < limit;
  });
}

/** mysqldump's option file for a mysql:// URL (the password never on the command line). */
export function optionFile(url) {
  const u = new URL(url);
  const quote = (value) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  return [
    '[client]',
    `user=${quote(decodeURIComponent(u.username))}`,
    `password=${quote(decodeURIComponent(u.password))}`,
    `host=${quote(u.hostname.replace(/^\[|\]$/g, ''))}`,
    `port=${u.port || 3306}`,
    '',
  ].join('\n');
}

/** Passes everything through and remembers whether the text ended with mysqldump's last line. */
function endWatcher() {
  let tail = '';
  const watcher = new Transform({
    transform(chunk, _encoding, done) {
      tail = (tail + chunk.toString('latin1')).slice(-256);
      done(null, chunk);
    },
  });
  watcher.complete = () => tail.includes(DUMP_END);
  return watcher;
}

/** Streams a child's stdout through gzip and encryption into `file`; fails on a non-zero exit. */
async function encryptOutput(child, file, publicKey, watcher) {
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2000)));
  const exited = new Promise((resolve) => child.on('close', resolve));
  const part = `${file}.part`;
  const stages = [child.stdout, ...(watcher ? [watcher] : []), createGzip({ level: 6 })];
  await pipeline(...stages, encryptStream(publicKey), createWriteStream(part, { mode: 0o600 }));
  const code = await exited;
  if (code !== 0) {
    rmSync(part, { force: true });
    throw new Error(`${child.spawnfile} exited with ${code}: ${stderr.trim().split('\n').at(-1)}`);
  }
  renameSync(part, file);
  return statSync(file).size;
}

async function dumpDatabase(env, file, publicKey) {
  const url = env.MIGRATION_DATABASE_URL || '';
  if (!url.startsWith('mysql:')) throw new Error('MIGRATION_DATABASE_URL must be a mysql:// URL');
  const mysqldump = env.AV_MYSQLDUMP || 'mysqldump';
  const help = spawnSync(mysqldump, ['--help'], { encoding: 'utf8' });
  if (help.error) throw new Error(`${mysqldump} not found`);
  const secrets = mkdtempSync(join(tmpdir(), 'av-backup-'));
  try {
    const options = join(secrets, 'my.cnf');
    writeFileSync(options, optionFile(url), { mode: 0o600 });
    const database = decodeURIComponent(new URL(url).pathname.slice(1));
    const args = [
      `--defaults-extra-file=${options}`,
      '--single-transaction',
      '--quick',
      '--triggers',
      '--no-tablespaces',
      '--hex-blob',
      '--default-character-set=utf8mb4',
      // MySQL's mysqldump only: without it a server with GTIDs writes a line that needs SUPER.
      ...(help.stdout.includes('set-gtid-purged') ? ['--set-gtid-purged=OFF'] : []),
      database,
    ];
    const watcher = endWatcher();
    const child = spawn(mysqldump, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const bytes = await encryptOutput(child, file, publicKey, watcher);
    if (!watcher.complete()) {
      rmSync(file, { force: true });
      throw new Error('the dump has no closing line (cut short)');
    }
    return bytes;
  } finally {
    rmSync(secrets, { recursive: true, force: true });
  }
}

async function archiveFiles(env, file, publicKey) {
  const dir = env.STORAGE_DIR;
  const folders = dir ? FILE_FOLDERS.filter((name) => existsSync(join(dir, name))) : [];
  if (folders.length === 0) return null;
  const child = spawn('tar', ['-cf', '-', '-C', dir, ...folders], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return encryptOutput(child, file, publicKey);
}

/** Tells the monitor; a failure is reported, since the monitor then alerts within 24 hours. */
async function heartbeat(url, name, bytes) {
  if (!url) return 'no heartbeat address set';
  const target = new URL(url);
  target.searchParams.set('name', name);
  target.searchParams.set('bytes', String(bytes));
  try {
    const res = await fetch(target, { method: 'POST', signal: AbortSignal.timeout(30_000) });
    return res.ok ? 'heartbeat sent' : `heartbeat refused (HTTP ${res.status})`;
  } catch {
    return 'heartbeat unreachable';
  }
}

export async function backup(env = process.env, now = new Date()) {
  if (!env.BACKUP_PUBLIC_KEY) throw new Error('BACKUP_PUBLIC_KEY is not set (backup-key.mjs)');
  const publicKey = publicKeyFrom(env.BACKUP_PUBLIC_KEY);
  const dir = env.BACKUP_DIR || join(homedir(), 'ayoungvest-backups');
  const keepDays = Number(env.BACKUP_KEEP_DAYS || 30);
  if (!Number.isInteger(keepDays) || keepDays < 1) throw new Error('BACKUP_KEEP_DAYS: 1 or more');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = backupName(now);
  const started = Date.now();
  const dbBytes = await dumpDatabase(env, join(dir, `${name}.db.sql.gz.avb`), publicKey);
  const filesBytes = await archiveFiles(env, join(dir, `${name}.files.tar.gz.avb`), publicKey);
  const listed = readdirSync(dir);
  for (const old of listed.filter((entry) => entry.endsWith('.part'))) {
    rmSync(join(dir, old), { force: true });
  }
  const expired = expiredBackups(listed, keepDays, now);
  for (const old of expired) rmSync(join(dir, old), { force: true });
  const total = dbBytes + (filesBytes ?? 0);
  const sent = await heartbeat(env.BACKUP_HEARTBEAT_URL, name, total);
  const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;
  return (
    `backup: ${name} in ${((Date.now() - started) / 1000).toFixed(0)} s: database ${mb(dbBytes)}, ` +
    `files ${filesBytes === null ? 'none (no STORAGE_DIR folders)' : mb(filesBytes)}; ` +
    `${expired.length} old file(s) deleted; ${sent}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.loadEnvFile('.env');
  } catch {
    // The variables come from the environment.
  }
  backup().then(
    (line) => console.log(`${new Date().toISOString()} ${line}`),
    (error) => {
      console.error(`${new Date().toISOString()} backup: failed: ${error.message}`);
      process.exitCode = 1;
    },
  );
}
