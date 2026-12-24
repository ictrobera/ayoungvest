// Applies pending migrations (PM0.2-S12, D-189); on Yegara the release runs it with --migrate-only
// before the new code is swapped in (PP1.14-Y6, activate.sh). A failed migration exits 1 (never
// serve a half-migrated database), and the previous release keeps serving. Migrations must
// therefore be backward-compatible (add first, remove later). Logs carry migration names and the
// Prisma error code only: Prisma's raw output can include the database host.
// The migrations run as the owner, MIGRATION_DATABASE_URL: on Yegara from .env.owner (D-692),
// handed to Prisma's process only, so this process never holds it when it goes on to start the
// API; prisma.config.ts then reads .env for the rest.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ownerSettings } from './server-env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const log = (level, msg, extra = {}) =>
  console.log(
    JSON.stringify({ level, time: new Date().toISOString(), service: 'api', msg, ...extra }),
  );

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

/** The migration's environment: `.env.owner`'s settings, under any value already set (D-692). */
export function migrateEnv(env, owner) {
  return { ...owner, ...env };
}

function runMigrate() {
  const result = spawnSync('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], {
    cwd: root,
    encoding: 'utf8',
    env: migrateEnv(process.env, ownerSettings(root)),
    shell: process.platform === 'win32',
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return {
    result,
    summary: summarizeMigrateOutput(output),
    code: output.match(/\b(P\d{4})\b/)?.[1],
  };
}

/**
 * How a failed run ended, without Prisma's text (it can name the host): the exit status, the
 * signal, or the spawn error's code (EAGAIN when the account's process limit is reached).
 */
export function failureFacts({ result, summary, code }) {
  return {
    failed: summary.failed,
    applied: summary.applied,
    ...(code ? { prismaCode: code } : {}),
    ...(result.status !== null ? { status: result.status } : {}),
    ...(result.signal ? { signal: result.signal } : {}),
    ...(result.error ? { spawnError: result.error.code ?? result.error.name } : {}),
  };
}

function migrate() {
  let run = runMigrate();
  // A failure with no Prisma error and no migration named never reached the database (on
  // 2026-12-23 one such run on Yegara passed when repeated, Y11): try once more. `migrate deploy`
  // is safe to repeat.
  if (run.result.status !== 0 && !run.code && run.summary.failed.length === 0) {
    log(40, 'migration run failed without a Prisma error; trying once more', failureFacts(run));
    run = runMigrate();
  }
  if (run.result.status !== 0) {
    log(60, 'migration failed; not starting the API', failureFacts(run));
    process.exit(1);
  }
  log(30, run.summary.upToDate ? 'migrations up to date' : 'migrations applied', {
    applied: run.summary.applied,
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  migrate();
  // `--migrate-only`: the Yegara release (PP1.14-Y6) migrates, then Passenger starts the API.
  if (!process.argv.includes('--migrate-only')) {
    await import(pathToFileURL(join(root, 'dist', 'main.js')).href);
  }
}
