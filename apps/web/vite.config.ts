/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Dev serves @ayoungvest/shared from its TS sources; the production build uses its dist.
    conditions:
      command === 'serve'
        ? ['development', ...defaultClientConditions]
        : [...defaultClientConditions],
  },
  // Same-origin `/api/*` (PM0.3-S07): the dev and preview servers forward it to the local API.
  server: { port: 5173, strictPort: true, proxy: { '/api': 'http://localhost:3000' } },
  preview: { proxy: { '/api': 'http://localhost:3000' } },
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
  test: {
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    environment: 'jsdom',
    // tokens.test.ts reads tokens.css as text (?raw); other CSS stays unprocessed in unit tests.
    css: { include: [/tokens\.css/] },
  },
}));
