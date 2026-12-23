import { defineConfig } from 'prisma/config';

// Prisma CLI configuration (PM0.2-S05, D-176). Prisma 7 no longer reads .env by itself, so the
// local apps/api/.env is loaded when present (on Yegara, the app folder's .env); CI provides the
// URLs directly. Migrations run as the database owner (MIGRATION_DATABASE_URL, D-251); without it,
// DATABASE_URL is used.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file (CI): use the process environment.
}

// `prisma generate` doesn't need a database, so a missing URL must not break installs.
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || '';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'npm run db:seed' },
  datasource: { url },
});
