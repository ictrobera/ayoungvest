// A throwaway PostgreSQL 13.23 in Docker, made like Yegara's (PP1.14-Y9, D-681): the same version,
// no pg_trgm (its files are deleted, so CREATE EXTENSION fails as it does there, D-678), and
// stand-ins for `pg_dump` and `psql` that run the container's own clients. For the restore drill
// and the release rehearsal only; the password is a throwaway local one.
//
// The stand-ins read the password file the scripts write (PGPASSFILE) and pass it into the
// container in an environment variable; stdin carries the dump. The host and port the scripts
// give are replaced by the container's own (the last --host and --port win).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export const PG_IMAGE = 'postgres:13.23';
const SUPER_PASSWORD = 'drill-local-only';

function docker(args, input) {
  const run = spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 256 * 1024 * 1024 });
  if (run.status !== 0) {
    throw new Error(`docker ${args.slice(0, 3).join(' ')}: ${(run.stderr || run.stdout).trim()}`);
  }
  return run.stdout;
}

/**
 * Starts the container on `port` (127.0.0.1 only) and waits until it accepts connections.
 * Returns `{ name, port, sql(text, database?), stop() }`; `sql` runs as the superuser.
 */
export async function startPostgres13(name, port) {
  spawnSync('docker', ['rm', '-f', name], { encoding: 'utf8' });
  docker([
    'run',
    '-d',
    '--name',
    name,
    '-e',
    `POSTGRES_PASSWORD=${SUPER_PASSWORD}`,
    '-p',
    `127.0.0.1:${port}:5432`,
    PG_IMAGE,
  ]);
  // Yegara's PostgreSQL has no contrib package: without these files pg_trgm can't be created.
  docker([
    'exec',
    name,
    'sh',
    '-c',
    'rm -f /usr/share/postgresql/13/extension/pg_trgm* /usr/lib/postgresql/13/lib/pg_trgm.so',
  ]);
  const sql = (text, database = 'postgres') =>
    docker(
      [
        'exec',
        '-i',
        name,
        'psql',
        '-X',
        '-q',
        '-tA',
        '-v',
        'ON_ERROR_STOP=1',
        '-U',
        'postgres',
        '-d',
        database,
      ],
      text,
    );
  for (let i = 0; i < 120; i += 1) {
    const ready = spawnSync(
      'docker',
      ['exec', name, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres'],
      { encoding: 'utf8' },
    );
    // The image restarts the server once after initdb; wait for a query to succeed.
    if (ready.status === 0) {
      try {
        sql('SELECT 1');
        break;
      } catch {
        // still starting
      }
    }
    if (i === 119) throw new Error('PostgreSQL 13 did not start in 60 s');
    await sleep(500);
  }
  return {
    name,
    port,
    sql,
    stop: () => spawnSync('docker', ['rm', '-f', name], { encoding: 'utf8' }),
  };
}

/** Writes `<dir>/pg_dump` and `<dir>/psql` for the container `name`; returns their paths. */
export function writePgClients(dir, name) {
  mkdirSync(dir, { recursive: true });
  const paths = {};
  for (const client of ['pg_dump', 'psql']) {
    const file = join(dir, client);
    writeFileSync(
      file,
      [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        `[ "\${1:-}" = "--version" ] && exec docker exec ${name} ${client} --version`,
        'pass=""; [ -n "${PGPASSFILE:-}" ] && pass="$(cat "$PGPASSFILE")"',
        `AV_PGPASS="$pass" exec docker exec -i -e AV_PGPASS ${name} sh -c 'f=$(mktemp); printf "%s\\n" "$AV_PGPASS" > "$f"; chmod 600 "$f"; PGPASSFILE="$f" ${client} "$@" --host=127.0.0.1 --port=5432; s=$?; rm -f "$f"; exit $s' sh "$@"`,
        '',
      ].join('\n'),
      { mode: 0o755 },
    );
    paths[client] = file;
  }
  return paths;
}
