// The settings files in the app folder on Yegara (D-251, D-692). The API's `.env` holds
// DATABASE_URL, the app's login, which may only read and write rows. The owner's
// MIGRATION_DATABASE_URL sits in `.env.owner` (600) instead, which only the release
// (start-release.mjs, db-grants.mjs), the backup and the restore read: app.cjs and the cron tick
// load `.env` alone, so the API's process never holds the owner login (R1c note, D-688).
//
// Precedence: a value already in the environment (`node --env-file=.env.drill …`, as the drill
// runs the restore) wins over `.env.owner`, which wins over `.env`. With one login for both (the
// layout before D-692), `.env` holds both URLs and there is no `.env.owner`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const OWNER_FILE = '.env.owner';

/** The settings in `dir`/.env.owner, or none when the file isn't there. */
export function ownerSettings(dir = '.') {
  const file = join(dir, OWNER_FILE);
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
}

/**
 * Fills `env` from `dir`/.env.owner, then `dir`/.env, never replacing a value that is already
 * set; files that aren't there are skipped. Returns `env`.
 */
export function loadServerEnv(env = process.env, dir = '.') {
  const files = [OWNER_FILE, '.env'].map((name) => join(dir, name)).filter((f) => existsSync(f));
  for (const file of files) {
    for (const [name, value] of Object.entries(parseEnv(readFileSync(file, 'utf8')))) {
      if (env[name] === undefined) env[name] = value;
    }
  }
  return env;
}

/** True when `dir`/.env itself sets MIGRATION_DATABASE_URL (the owner login in the API's env). */
export function envFileHasOwnerUrl(dir = '.') {
  const file = join(dir, '.env');
  return existsSync(file) && 'MIGRATION_DATABASE_URL' in parseEnv(readFileSync(file, 'utf8'));
}
