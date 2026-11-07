// Runs a command with DATABASE_URL pointed at DATABASE_URL_TEST (PM0.2-S05), so Prisma CLI commands
// like `migrate reset` never touch the development database. Works the same on Windows and Linux.
// MIGRATION_DATABASE_URL becomes the test owner (MIGRATION_DATABASE_URL_TEST, D-251), or the test
// URL itself in a one-role setup; it is always replaced, so the dev owner URL never leaks in.
// Usage: node scripts/with-test-db.mjs prisma migrate reset --force
import { spawnSync } from 'node:child_process';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  console.error('DATABASE_URL_TEST is not set (see .env.example).');
  process.exit(1);
}
const [command, ...args] = process.argv.slice(2);
const result = spawnSync(command, args, {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    DATABASE_URL: testUrl,
    MIGRATION_DATABASE_URL: process.env.MIGRATION_DATABASE_URL_TEST || testUrl,
  },
});
process.exit(result.status ?? 1);
