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
