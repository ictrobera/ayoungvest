import { defineConfig } from 'prisma/config';

// Prisma CLI configuration (PM0.2-S05, D-176). Prisma 7 no longer reads .env by itself, so the
// local apps/api/.env is loaded when present; CI and Render provide DATABASE_URL directly.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env file (CI, Render): use the process environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'npm run db:seed' },
  // `prisma generate` doesn't need a database, so a missing URL must not break installs.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
