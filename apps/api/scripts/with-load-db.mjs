// Runs a command against the local load-test database (PP1.14-S08, D-601), like with-test-db.mjs:
// DATABASE_URL and MIGRATION_DATABASE_URL become the test URLs with the database renamed to
// `ayoungvest_load`. Local only: it refuses any host but localhost or 127.0.0.1.
// Usage: node scripts/with-load-db.mjs prisma migrate deploy
import { spawnSync } from 'node:child_process';

try {
  process.loadEnvFile('.env');
} catch {
  // The variables come from the environment.
}

export const LOAD_DATABASE = 'ayoungvest_load';

/** A URL with its database replaced; null when it isn't a local postgres URL. */
export function toLoadUrl(url) {
  if (!url) return null;
  const parsed = new URL(url);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) return null;
  parsed.pathname = `/${LOAD_DATABASE}`;
  return parsed.toString();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = toLoadUrl(process.env.DATABASE_URL_TEST);
  const owner = toLoadUrl(process.env.MIGRATION_DATABASE_URL_TEST || process.env.DATABASE_URL_TEST);
  if (!app || !owner) {
    console.error(
      'with-load-db: DATABASE_URL_TEST must be a local postgres URL (see .env.example).',
    );
    process.exit(1);
  }
  const [command, ...args] = process.argv.slice(2);
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, DATABASE_URL: app, MIGRATION_DATABASE_URL: owner },
  });
  process.exit(result.status ?? 1);
}
