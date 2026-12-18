// Stand-ins for the `mysql` and `mysqldump` clients that run them inside the local Docker MySQL
// (PP1.14-Y6b, Y7), for the release rehearsal and the restore drill. The option file the scripts
// write is passed in an environment variable (stdin carries the dump), and the host and port are
// set to the container's own. Local only: the password is the throwaway local one.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');

/** Writes `<dir>/mysql` and `<dir>/mysqldump`; returns their paths. */
export function writeMysqlClients(dir) {
  mkdirSync(dir, { recursive: true });
  const paths = {};
  for (const client of ['mysql', 'mysqldump']) {
    const file = join(dir, client);
    writeFileSync(
      file,
      [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        'opts=""; rest=()',
        'for a in "$@"; do case "$a" in --defaults-extra-file=*) opts="${a#*=}";; *) rest+=("$a");; esac; done',
        `cd '${ROOT}'`,
        `[ -z "$opts" ] && exec docker compose exec -T mysql ${client} "\${rest[@]}"`,
        `AV_CNF="$(cat "$opts")" exec docker compose exec -T -e AV_CNF mysql sh -c 'f=$(mktemp); printf "%s\\n" "$AV_CNF" > "$f"; ${client} --defaults-extra-file="$f" --host=127.0.0.1 --port=3306 "$@"; s=$?; rm -f "$f"; exit $s' sh "\${rest[@]}"`,
        '',
      ].join('\n'),
      { mode: 0o755 },
    );
    paths[client] = file;
  }
  return paths;
}
