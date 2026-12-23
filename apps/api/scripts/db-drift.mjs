// Compares the database with the schema it should match (PM0.2-S05). Exit code 2 means a
// difference.
// Usage: node scripts/db-drift.mjs   (npm run db:drift)
import { spawnSync } from 'node:child_process';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
const args = [
  'migrate',
  'diff',
  '--from-config-datasource',
  '--to-schema',
  'prisma/schema.prisma',
  '--exit-code',
];
const result = spawnSync('prisma', args, { stdio: 'inherit', shell: true });
process.exit(result.status ?? 1);
