// Runs a command against the MySQL test database (PP1.14-Y2, D-654): DATABASE_URL_TEST and
// MIGRATION_DATABASE_URL_TEST become MYSQL_DATABASE_URL_TEST and MYSQL_MIGRATION_DATABASE_URL_TEST,
// so the same scripts serve both databases while they run side by side (until Y7).
// Usage: node scripts/with-mysql.mjs vitest run -c vitest.integration.config.ts
import { spawnSync } from 'node:child_process';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
const app = process.env.MYSQL_DATABASE_URL_TEST;
const owner = process.env.MYSQL_MIGRATION_DATABASE_URL_TEST;
if (!app?.startsWith('mysql:') || !owner?.startsWith('mysql:')) {
  console.error(
    'MYSQL_DATABASE_URL_TEST and MYSQL_MIGRATION_DATABASE_URL_TEST must be mysql:// URLs (see .env.example).',
  );
  process.exit(1);
}
const [command, ...args] = process.argv.slice(2);
const result = spawnSync(command, args, {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, DATABASE_URL_TEST: app, MIGRATION_DATABASE_URL_TEST: owner },
});
process.exit(result.status ?? 1);
