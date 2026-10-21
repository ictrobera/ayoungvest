import { defineConfig } from 'vitest/config';

// Unit tests (PM0.2-S01). Integration tests get their own config in PM0.2-S05.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
