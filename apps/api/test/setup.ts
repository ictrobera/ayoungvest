// Integration test environment (PM0.2-S05): always the test database, never the dev database.
try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
if (!process.env.DATABASE_URL_TEST)
  throw new Error('DATABASE_URL_TEST must be set for integration tests');
process.env.NODE_ENV = 'test';
process.env.APP_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

// The owner connection used by truncateAll (PP1.2-S01) is closed after each test file.
const { afterAll } = await import('vitest');
const { closeOwnerDb } = await import('./helpers/db.js');
afterAll(closeOwnerDb);
