import { defineConfig } from 'vitest/config';

// Integration tests against the real test database (PM0.2-S05). Files run one at a time because
// they share the database.
try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/integration/**/*.test.ts'],
    fileParallelism: false,
    setupFiles: ['test/setup.ts'],
  },
});
