// Start command of the cPanel Web App (PP1.14-Y8, D-677): the API and the site in one container.
// The same steps as the Yegara release's activate.sh, in the container at each start:
//   1. the database URL: cPanel injects DATABASE_URL for a PostgreSQL database (D-678, the
//      socket in /var/run/postgresql);
//   2. the migrations, then the reference data (db-seed);
//   3. the API, serving the site's files from apps/web/dist (WEB_SERVE_FILES).
// A failing step exits 1 before the server listens, so the platform keeps reporting the app as
// errored instead of serving on a half-migrated database. Nothing here prints a URL or password.
//   node apps/api/scripts/start-webapp.mjs   (repository; or scripts/start-webapp.mjs in a release)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const api = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The settings the steps share, filled in only where .env left them unset. */
export function webAppEnv(env, apiDir = api) {
  const out = { ...env };
  // One login owns the app's database here: cPanel creates a single user with every privilege.
  out.MIGRATION_DATABASE_URL ||= out.DATABASE_URL;
  // A release archive (tools/release/release.mjs) has the site in web/ next to dist/; the
  // repository has it in apps/web/dist.
  const release = existsSync(join(apiDir, 'web', 'index.html'));
  out.WEB_DIST_DIR ||= release ? join(apiDir, 'web') : join(apiDir, '..', 'web', 'dist');
  out.WEB_SERVE_FILES ||= 'true';
  // Uploaded files on the container's disk, outside the site's folder (D-677: whether a redeploy
  // keeps them is checked before real members upload anything).
  out.STORAGE_DIR ||= release ? join(apiDir, '.storage') : join(apiDir, '..', '..', '.storage');
  if (!out.DATABASE_URL) delete out.DATABASE_URL;
  if (!out.MIGRATION_DATABASE_URL) delete out.MIGRATION_DATABASE_URL;
  // The release's commit, which /api/v1/health reports (as app.cjs does on Passenger).
  if (!out.APP_VERSION) {
    try {
      const commit = /^commit=(\w+)$/m.exec(readFileSync(join(apiDir, 'RELEASE'), 'utf8'));
      if (commit) out.APP_VERSION = commit[1];
    } catch {
      // No RELEASE (the repository): the version stays "dev".
    }
  }
  return out;
}

function step(label, args) {
  const result = spawnSync(process.execPath, args, {
    cwd: api,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(`start-webapp: ${label} failed (exit ${result.status ?? result.signal})`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  Object.assign(process.env, webAppEnv(process.env));
  step('migrations', ['scripts/start-release.mjs', '--migrate-only']);
  step('reference data', ['dist/scripts/db-seed.js']);
  process.chdir(api);
  await import(pathToFileURL(join(api, 'dist', 'main.js')).href);
}
