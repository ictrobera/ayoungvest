// Hosted start (PM0.2-S12, D-189): apply pending migrations, then start the API in this process.
// Render's free plan has no pre-deploy step, so migrations run here, before the server listens.
// A failed migration exits 1 (never serve a half-migrated database); Render then keeps the
// previous version serving. Migrations must therefore be backward-compatible (add first, remove
// later). Previews (IS_PULL_REQUEST=true) have no database and skip this step entirely.
// Logs carry migration names only: Prisma's raw output can include the database host.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const log = (level, msg, extra = {}) =>
  console.log(
    JSON.stringify({ level, time: new Date().toISOString(), service: 'api', msg, ...extra }),
  );

/** Previews never keep the owner login (D-386); the live service keeps it for migrations. */
export function dropOwnerLoginInPreview(env = process.env) {
  if (env.IS_PULL_REQUEST === 'true') delete env.MIGRATION_DATABASE_URL;
}

export function summarizeMigrateOutput(output) {
  const names = (pattern) => [...new Set([...output.matchAll(pattern)].map((m) => m[1]))];
  return {
    applied: names(/Applying migration `([^`]+)`/g),
    failed: [
      ...new Set(
        [
          ...output.matchAll(/Migration name: (\S+)|The `([^`]+)` migration started at .* failed/g),
        ].map((m) => m[1] ?? m[2]),
      ),
    ],
    upToDate: /No pending migrations to apply/.test(output),
  };
}

function migrate() {
  if (process.env.IS_PULL_REQUEST === 'true') {
    // Previews copy every variable of the live service. The owner login must never reach preview
    // code: the database is reachable from the internet since the move to Supabase (D-386).
    dropOwnerLoginInPreview();
    log(30, 'migrations skipped: preview mode (no database)');
    return;
  }
  const result = spawnSync('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const summary = summarizeMigrateOutput(output);
  if (result.status !== 0) {
    const code = output.match(/\b(P\d{4})\b/)?.[1];
    log(60, 'migration failed; not starting the API', {
      failed: summary.failed,
      applied: summary.applied,
      ...(code ? { prismaCode: code } : {}),
    });
    process.exit(1);
  }
  log(30, summary.upToDate ? 'migrations up to date' : 'migrations applied', {
    applied: summary.applied,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  migrate();
  // `--migrate-only`: the Yegara release (PP1.14-Y6) migrates, then Passenger starts the API.
  if (!process.argv.includes('--migrate-only')) {
    await import(pathToFileURL(join(root, 'dist', 'main.js')).href);
  }
}
