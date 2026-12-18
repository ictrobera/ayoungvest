import { existsSync, readFileSync } from 'node:fs';

import { defineConfig } from 'vitest/config';

// Integration tests against the real test database (PM0.2-S05). Files run one at a time because
// they share the database. On MySQL (PP1.14-Y2, D-654) the files listed in test/mysql-pending.json
// are left out: they need the raw SQL that Y3 brings to MySQL, and Y3 empties the list.
try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
const mysql = (process.env.DATABASE_URL_TEST ?? '').startsWith('mysql:');
const pending = JSON.parse(readFileSync('test/mysql-pending.json', 'utf8')) as {
  file: string;
  needs: string;
}[];
// A listed file that no longer exists fails the run, so the list stays exact.
const missing = pending.filter((p) => !existsSync(p.file)).map((p) => p.file);
if (missing.length > 0)
  throw new Error(`test/mysql-pending.json lists missing files: ${missing.join(', ')}`);

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/integration/**/*.test.ts'],
    exclude: mysql ? pending.map((p) => p.file) : [],
    fileParallelism: false,
    setupFiles: ['test/setup.ts'],
  },
});
