// Compares the database with the schema it should match (PM0.2-S05; PP1.14-Y2, D-648): the
// MySQL schema for a mysql:// URL, the PostgreSQL one otherwise. Exit code 2 means a difference.
// Usage: node scripts/db-drift.mjs   (npm run db:drift)
import { spawnSync } from 'node:child_process';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || '';
const schema = url.startsWith('mysql:') ? 'prisma/mysql/schema.prisma' : 'prisma/schema.prisma';
const args = ['migrate', 'diff', '--from-config-datasource', '--to-schema', schema, '--exit-code'];
const result = spawnSync('prisma', args, { stdio: 'inherit', shell: true });
process.exit(result.status ?? 1);
