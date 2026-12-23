import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { gunzipSync } from 'node:zlib';

import { beforeAll, describe, expect, it } from 'vitest';

import {
  decryptStream,
  encryptStream,
  generateBackupKeys,
  publicKeyFrom,
} from '../scripts/backup-crypt.mjs';
import { openBackup } from '../scripts/backup-keys.mjs';
import {
  backup,
  backupName,
  engineOf,
  expiredBackups,
  optionFile,
  pgDumpArgs,
} from '../scripts/backup.mjs';
import { passLine, pgTarget, withPgConnection } from '../scripts/pg-client.mjs';

// The Yegara backup (PP1.14-Y6b, D-672, D-673; PostgreSQL: Y9, D-681): encryption, names and
// expiry, and runs of the backup with stand-ins for pg_dump and mysqldump.
const PASSPHRASE = 'correct horse battery staple';
let keys: { publicLine: string; privatePem: string };
beforeAll(() => {
  keys = generateBackupKeys(PASSPHRASE);
}, 60_000);

const seal = (data: Buffer, chunk = 1000) =>
  buffer(
    Readable.from(
      Array.from({ length: Math.ceil(data.length / chunk) }, (_, i) =>
        data.subarray(i * chunk, (i + 1) * chunk),
      ),
    ).pipe(encryptStream(publicKeyFrom(keys.publicLine))),
  );
const open = async (sealed: Buffer, passphrase = PASSPHRASE) =>
  buffer(Readable.from([sealed]).pipe(decryptStream(keys.privatePem, passphrase)));

describe('backup encryption (D-672)', () => {
  it('opens what it sealed, in any chunk size, and never shows the plain text', async () => {
    const data = Buffer.from('INSERT INTO users VALUES (1);\n'.repeat(5000));
    const sealed = await seal(data, 777);
    expect(sealed.subarray(0, 4).toString()).toBe('AVB1');
    expect(sealed.includes(Buffer.from('INSERT INTO'))).toBe(false);
    expect((await open(sealed)).equals(data)).toBe(true);
    expect((await open(await seal(Buffer.alloc(0)))).length).toBe(0);
  });

  it('refuses a changed, a cut-short or a foreign file', async () => {
    const sealed = await seal(Buffer.from('audit rows'.repeat(100)));
    const changed = Buffer.from(sealed);
    changed[changed.length - 40] ^= 1;
    await expect(open(changed)).rejects.toThrow('changed or damaged');
    await expect(open(sealed.subarray(0, sealed.length - 20))).rejects.toThrow();
    await expect(open(Buffer.from('PK\u0003\u0004 not ours'))).rejects.toThrow('not a backup file');
  });

  it('needs the passphrase of the private key', async () => {
    const sealed = await seal(Buffer.from('x'));
    await expect(open(sealed, 'wrong passphrase!!')).rejects.toThrow();
  });

  it('takes the public key as a one-line value or PEM; refuses short keys and passphrases', () => {
    expect(publicKeyFrom(keys.publicLine).asymmetricKeyType).toBe('rsa');
    const pem = publicKeyFrom(keys.publicLine).export({ type: 'spki', format: 'pem' }).toString();
    expect(publicKeyFrom(pem).asymmetricKeyDetails?.modulusLength).toBe(4096);
    expect(() => generateBackupKeys('short')).toThrow('at least 16 characters');
  });
});

describe('backup names and expiry', () => {
  const now = new Date('2026-12-14T02:15:42Z');

  it('names a backup by the minute, in UTC', () => {
    expect(backupName(now)).toBe('ayoungvest-2026-12-14T0215Z');
  });

  it('deletes backups older than the kept days, and nothing else', () => {
    const names = [
      'ayoungvest-2026-11-13T0215Z.db.sql.gz.avb',
      'ayoungvest-2026-11-13T0215Z.files.tar.gz.avb',
      'ayoungvest-2026-11-15T0215Z.db.sql.gz.avb',
      'ayoungvest-2026-11-01T0215Z.notes.txt',
      'other.avb',
    ];
    expect(expiredBackups(names, 30, now)).toEqual(names.slice(0, 2));
  });

  it("writes mysqldump's option file with the values quoted", () => {
    const file = optionFile('mysql://ac_owner:p%22a%5Css@localhost:3306/ac_ayoungvest');
    expect(file).toContain('user="ac_owner"');
    expect(file).toContain('password="p\\"a\\\\ss"');
    expect(file).toContain('host="localhost"');
    expect(file).toContain('port=3306');
  });
});

describe('a backup run', () => {
  /** A stand-in for mysqldump that records its arguments; `complete` adds the closing line. */
  function fakeDump(dir: string, complete = true) {
    const bin = join(dir, 'mysqldump');
    writeFileSync(
      bin,
      [
        '#!/bin/sh',
        'if [ "$1" = "--help" ]; then echo "  --set-gtid-purged=name"; exit 0; fi',
        `printf '%s\\n' "$@" > "${dir}/args"`,
        'echo "CREATE TABLE users (id CHAR(36));"',
        'echo "INSERT INTO users VALUES (\'a\');"',
        complete ? 'echo "-- Dump completed on 2026-12-14  2:15:43"' : 'exit 0',
      ].join('\n'),
    );
    chmodSync(bin, 0o755);
    return bin;
  }

  function setUp(complete = true) {
    const dir = mkdtempSync(join(tmpdir(), 'av-backup-test-'));
    const storage = join(dir, 'files');
    mkdirSync(join(storage, 'public/ab'), { recursive: true });
    writeFileSync(join(storage, 'public/ab/photo.webp'), 'a photo');
    const env = {
      BACKUP_PUBLIC_KEY: keys.publicLine,
      BACKUP_DIR: join(dir, 'backups'),
      MIGRATION_DATABASE_URL: 'mysql://ac_owner:s3cret@localhost:3306/ac_ayoungvest',
      STORAGE_DIR: storage,
      AV_MYSQLDUMP: fakeDump(dir, complete),
    };
    return { dir, env };
  }

  it('writes the encrypted dump and files, deletes old ones and tells the heartbeat', async () => {
    const { dir, env } = setUp();
    mkdirSync(env.BACKUP_DIR);
    writeFileSync(join(env.BACKUP_DIR, 'ayoungvest-2026-10-01T0215Z.db.sql.gz.avb'), 'old');
    const calls: string[] = [];
    const server = createServer((req, res) => {
      calls.push(req.url ?? '');
      res.writeHead(204).end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as { port: number };
    try {
      const line = await backup(
        { ...env, BACKUP_HEARTBEAT_URL: `http://127.0.0.1:${port}/heartbeat/backup?key=k` },
        new Date('2026-12-14T02:15:00Z'),
      );
      expect(line).toMatch(/^backup: ayoungvest-2026-12-14T0215Z in \d+ s: database .* MB, files/);
      expect(line).toContain('1 old file(s) deleted; heartbeat sent.');
    } finally {
      server.close();
    }
    expect(readdirSync(env.BACKUP_DIR).sort()).toEqual([
      'ayoungvest-2026-12-14T0215Z.db.sql.gz.avb',
      'ayoungvest-2026-12-14T0215Z.files.tar.gz.avb',
    ]);
    expect(calls[0]).toMatch(/name=ayoungvest-2026-12-14T0215Z&bytes=\d+$/);

    const sql = join(dir, 'dump.sql.gz');
    await openBackup(
      join(env.BACKUP_DIR, 'ayoungvest-2026-12-14T0215Z.db.sql.gz.avb'),
      sql,
      keys.privatePem,
      PASSPHRASE,
    );
    expect(gunzipSync(readFileSync(sql)).toString()).toContain("INSERT INTO users VALUES ('a');");
    const args = readFileSync(join(dir, 'args'), 'utf8');
    expect(args).toContain('--single-transaction\n');
    expect(args).toContain('--set-gtid-purged=OFF\n');
    expect(args).toMatch(/ac_ayoungvest\n$/);
    expect(args).not.toContain('s3cret');

    const tar = join(dir, 'files.tar.gz');
    await openBackup(
      join(env.BACKUP_DIR, 'ayoungvest-2026-12-14T0215Z.files.tar.gz.avb'),
      tar,
      keys.privatePem,
      PASSPHRASE,
    );
    expect(gunzipSync(readFileSync(tar)).includes(Buffer.from('public/ab/photo.webp'))).toBe(true);
  });

  it('fails on a dump without its closing line and keeps nothing of it', async () => {
    const { env } = setUp(false);
    await expect(backup(env)).rejects.toThrow('no closing line');
    expect(readdirSync(env.BACKUP_DIR)).toEqual([]);
  });

  it('needs the public key and a PostgreSQL or MySQL owner URL', async () => {
    const { env } = setUp();
    await expect(backup({ ...env, BACKUP_PUBLIC_KEY: '' })).rejects.toThrow('BACKUP_PUBLIC_KEY');
    await expect(backup({ ...env, MIGRATION_DATABASE_URL: 'sqlite:///tmp/db' })).rejects.toThrow(
      'postgresql:// or mysql://',
    );
  });
});

describe('PostgreSQL connection for pg_dump and psql (D-681)', () => {
  it('picks the engine from the URL as the app does', () => {
    expect(engineOf('postgresql://o@localhost/db')).toBe('postgresql');
    expect(engineOf('postgres://o@localhost/db')).toBe('postgresql');
    expect(engineOf('mysql://o@localhost/db')).toBe('mysql');
    expect(() => engineOf('')).toThrow('postgresql:// or mysql://');
  });

  it('escapes the password file and reads the socket and TLS settings from the URL', () => {
    expect(passLine('ac:owner', 'p:a\\ss')).toBe('*:*:*:ac\\:owner:p\\:a\\\\ss\n');
    const t = pgTarget(
      'postgresql://youngvng_api:p%3Aw@localhost:5432/youngvng_ayoungvest?sslmode=verify-full',
    );
    expect(t).toMatchObject({
      host: 'localhost',
      port: '5432',
      user: 'youngvng_api',
      password: 'p:w',
      database: 'youngvng_ayoungvest',
      sslmode: 'verify-full',
    });
    expect(pgTarget('postgresql://u:p@localhost/db?host=/var/run/postgresql').host).toBe(
      '/var/run/postgresql',
    );
    expect(() => pgTarget('mysql://u:p@localhost/db')).toThrow('postgresql://');
  });

  it('gives no password as an argument or variable, and deletes the file afterwards', async () => {
    let seen = '';
    let passfile = '';
    const args = await withPgConnection(
      'postgresql://ac_owner:s3cret@localhost:5432/ac_db?sslmode=require',
      async (c: { args: string[]; env: Record<string, string>; database: string }) => {
        passfile = c.env.PGPASSFILE!;
        seen = readFileSync(passfile, 'utf8');
        expect(c.env.PGPASSWORD).toBeUndefined();
        expect(c.env.PGSSLMODE).toBe('require');
        return pgDumpArgs(c);
      },
      { PGPASSWORD: 'leaked', DATABASE_URL: 'postgresql://x:leaked@h/d' },
    );
    expect(seen).toBe('*:*:*:ac_owner:s3cret\n');
    expect(() => readFileSync(passfile)).toThrow();
    expect(args.join(' ')).not.toContain('s3cret');
    expect(args).toEqual(
      expect.arrayContaining([
        '--host=localhost',
        '--username=ac_owner',
        '--no-password',
        '--schema=public',
        '--no-owner',
        '--no-privileges',
        '--dbname=ac_db',
      ]),
    );
  });
});

describe('a backup run on PostgreSQL', () => {
  /** A stand-in for pg_dump that records its arguments and password file. */
  function fakePgDump(dir: string, complete = true) {
    const bin = join(dir, 'pg_dump');
    writeFileSync(
      bin,
      [
        '#!/bin/sh',
        'if [ "$1" = "--version" ]; then echo "pg_dump (PostgreSQL) 13.23"; exit 0; fi',
        `printf '%s\\n' "$@" > "${dir}/args"`,
        `cat "$PGPASSFILE" > "${dir}/pass"`,
        'echo "CREATE SCHEMA public;"',
        'echo "CREATE TABLE public.users (id uuid);"',
        complete
          ? 'printf -- "--\\n-- PostgreSQL database dump complete\\n--\\n\\n\\\\unrestrict abc\\n"'
          : 'exit 0',
      ].join('\n'),
    );
    chmodSync(bin, 0o755);
    return bin;
  }

  function setUp(complete = true) {
    const dir = mkdtempSync(join(tmpdir(), 'av-pg-backup-test-'));
    const env = {
      BACKUP_PUBLIC_KEY: keys.publicLine,
      BACKUP_DIR: join(dir, 'backups'),
      MIGRATION_DATABASE_URL: 'postgresql://youngvng_api:s3cret@localhost:5432/youngvng_ayoungvest',
      AV_PG_DUMP: fakePgDump(dir, complete),
    };
    return { dir, env };
  }

  it('dumps through pg_dump with the password in a file only', async () => {
    const { dir, env } = setUp();
    const line = await backup(env, new Date('2026-12-21T03:15:00Z'));
    expect(line).toMatch(
      /^backup: ayoungvest-2026-12-21T0315Z in \d+ s: database .* MB, files none/,
    );
    const sql = join(dir, 'dump.sql.gz');
    await openBackup(
      join(env.BACKUP_DIR, 'ayoungvest-2026-12-21T0315Z.db.sql.gz.avb'),
      sql,
      keys.privatePem,
      PASSPHRASE,
    );
    expect(gunzipSync(readFileSync(sql)).toString()).toContain('CREATE TABLE public.users');
    const args = readFileSync(join(dir, 'args'), 'utf8');
    expect(args).toContain('--dbname=youngvng_ayoungvest\n');
    expect(args).not.toContain('s3cret');
    expect(readFileSync(join(dir, 'pass'), 'utf8')).toBe('*:*:*:youngvng_api:s3cret\n');
  });

  it('fails on a dump without "dump complete" and keeps nothing of it', async () => {
    const { env } = setUp(false);
    await expect(backup(env)).rejects.toThrow('no closing line');
    expect(readdirSync(env.BACKUP_DIR)).toEqual([]);
  });
});
