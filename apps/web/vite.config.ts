/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: {
    // Dev serves @ayoungvest/shared from its TS sources; the production build uses its dist.
    conditions:
      command === 'serve'
        ? ['development', ...defaultClientConditions]
        : [...defaultClientConditions],
  },
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        // Lazy routes go to assets/lazy/, so the size budget (.size-limit.json, PERF-04) measures
        // only what the first page load needs (PM0.3-S02).
        chunkFileNames: (chunk) =>
          chunk.isDynamicEntry ? 'assets/lazy/[name]-[hash].js' : 'assets/[name]-[hash].js',
      },
    },
  },
  // Unit tests only; Playwright owns e2e/.
  test: { exclude: ['e2e/**', 'node_modules/**', 'dist/**'] },
}));
