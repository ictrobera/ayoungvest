// Builds the local load-test database from scratch (PP1.14-S08, D-601): drop, create and migrate
// `ayoungvest_load`, seed the full data set (apps/api/scripts/load-seed.ts), then build the search
// index. Takes several minutes. The test and development databases are never touched.
// Usage: npm run load:setup
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'apps/api');
const run = (command) => {
  const result = spawnSync(command, { cwd: apiDir, stdio: 'inherit', shell: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
};
run('node scripts/load-db.mjs drop');
run('node scripts/load-db.mjs create');
run('node scripts/with-load-db.mjs npx tsx --conditions=development scripts/load-seed.ts');
run('node scripts/with-load-db.mjs npm run search:reindex');
