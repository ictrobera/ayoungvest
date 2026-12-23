// How the backup and the restore call PostgreSQL's own clients (pg_dump, psql) for a
// postgresql:// URL (PP1.14-Y9, D-681). The password never goes on the command line or into the
// child's environment as a value: it goes into a password file (PGPASSFILE) only this user can
// read, in a private temporary folder deleted afterwards. Host, port, login and database become
// arguments; sslmode and sslrootcert from the URL become PGSSLMODE and PGSSLROOTCERT; a `host`
// query parameter (a Unix socket folder) wins over the URL's host, as in libpq.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** One line of a .pgpass file for `user` (any host, port and database): `:` and `\` escaped. */
export function passLine(user, password) {
  const esc = (value) => value.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
  return `*:*:*:${esc(user)}:${esc(password)}\n`;
}

/** The parts of a postgresql:// URL the clients need. */
export function pgTarget(url) {
  const u = new URL(url);
  if (u.protocol !== 'postgresql:' && u.protocol !== 'postgres:') {
    throw new Error('not a postgresql:// URL');
  }
  return {
    host: u.searchParams.get('host') || u.hostname.replace(/^\[|\]$/g, '') || 'localhost',
    port: u.port || '5432',
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)),
    sslmode: u.searchParams.get('sslmode'),
    sslrootcert: u.searchParams.get('sslrootcert'),
  };
}

/**
 * Runs `work({ args, env })` with the connection arguments and an environment that points at a
 * password file; the file and its folder are gone when `work` settles. `base` is the environment
 * to start from (PGPASSWORD and friends are removed from it, so only the file is used).
 */
export async function withPgConnection(url, work, base = process.env) {
  const target = pgTarget(url);
  const dir = mkdtempSync(join(tmpdir(), 'av-pg-'));
  try {
    const passfile = join(dir, 'pgpass');
    writeFileSync(passfile, passLine(target.user, target.password), { mode: 0o600 });
    const env = { ...base, PGPASSFILE: passfile };
    for (const name of ['PGPASSWORD', 'PGSERVICE', 'PGSERVICEFILE', 'DATABASE_URL']) {
      delete env[name];
    }
    if (target.sslmode) env.PGSSLMODE = target.sslmode;
    if (target.sslrootcert) env.PGSSLROOTCERT = target.sslrootcert;
    const args = [
      `--host=${target.host}`,
      `--port=${target.port}`,
      `--username=${target.user}`,
      '--no-password',
    ];
    return await work({ args, env, database: target.database, user: target.user });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
