import { defineConfig } from 'prisma/config';

// Prisma CLI configuration (PM0.2-S05, D-176). Prisma 7 no longer reads .env by itself, so the
// local apps/api/.env is loaded when present; CI and Render provide the URLs directly. Migrations run
// as the database owner (MIGRATION_DATABASE_URL, D-251); without it, DATABASE_URL is used.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file (CI, Render): use the process environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'npm run db:seed' },
  // `prisma generate` doesn't need a database, so a missing URL must not break installs.
  datasource: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || '' },
});
