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
// Uploaded files go to a fresh folder for each test file (disk storage, PP1.14-Y1; the only
// adapter since Y11, D-684), never to the development folder.
const { mkdtempSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
const { join } = await import('node:path');
process.env.STORAGE_DIR = mkdtempSync(join(tmpdir(), 'av-int-files-'));
process.env.STORAGE_URL_SECRET ||= 'integration-test-files-link-secret';

// The owner connection used by truncateAll (PP1.2-S01) is closed after each test file.
const { afterAll } = await import('vitest');
const { closeOwnerDb } = await import('./helpers/db.js');
afterAll(closeOwnerDb);
