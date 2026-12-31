/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

import { htaccessFile, WEB_HEADERS_FILE, webHeadersJson } from './edge/htaccess';
import { checkErrorReportingSource, securityHeaders } from './edge/security-headers';

// The release on browser error reports: the commit Cloudflare Pages builds (PP1.14-S09, D-602 Q-5).
if (!process.env.VITE_APP_RELEASE && process.env.CF_PAGES_COMMIT_SHA) {
  process.env.VITE_APP_RELEASE = process.env.CF_PAGES_COMMIT_SHA;
}

// The approved default description (D-199) doubles as the install description, so it can't drift.
const common = JSON.parse(
  readFileSync(new URL('../../packages/shared/locales/en/common.json', import.meta.url), 'utf8'),
) as { appName: string; meta: { description: string } };

// The browser tests' preview over https when browsers.yml hands it a throwaway certificate
// (E2E_TLS_KEY, E2E_TLS_CERT): WebKit keeps no Secure cookie on http://localhost (D-698).
const previewTls =
  process.env.E2E_TLS_KEY && process.env.E2E_TLS_CERT
    ? { key: readFileSync(process.env.E2E_TLS_KEY), cert: readFileSync(process.env.E2E_TLS_CERT) }
    : undefined;

export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // The security headers (PP1.14-S02, D-595 Q-1) for LiteSpeed and the API's own pages on Yegara
    // (PP1.14-Y5, D-666).
    {
      name: 'av-security-headers',
      apply: 'build',
      // Error reporting needs its Sentry origin in connect-src first (PP1.14-S09, D-602 Q-4).
      configResolved(config) {
        checkErrorReportingSource(config.env.VITE_SENTRY_DSN as string | undefined);
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: '.htaccess', source: htaccessFile() });
        this.emitFile({ type: 'asset', fileName: WEB_HEADERS_FILE, source: webHeadersJson() });
      },
    },
    // Installable PWA (PM0.3-S09, D-205). The service worker caches only the static app shell:
    // never `/api/*` and no runtime caching, so no user data is ever cached. It registers only in
    // production builds (and in test builds when a test asks, `src/app/pwa/sw-policy.ts`); dev
    // builds have none. Kill switch: PWA_KILL_SWITCH=true at build time ships a self-unregistering
    // worker that clears its caches (docs/runbooks/deploy.md §4).
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      selfDestroying: process.env.PWA_KILL_SWITCH === 'true',
      devOptions: { enabled: false },
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: common.appName,
        short_name: common.appName,
        description: common.meta.description,
        start_url: '/',
        scope: '/',
        display: 'standalone',
        lang: 'en',
        // The M0.4 palette (PM0.4-S44, D-219): primary green and the light page background.
        theme_color: '#17643f',
        background_color: '#fbfaf7',
        // Placeholder wordmark icons, replaced with the M0.4 logo (S08); `npm run pwa-icons`.
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // The Ethiopic font stays on demand (plan M0.3 T4): installing the app doesn't download it.
        globIgnores: ['**/noto-sans-ethiopic-*'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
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
  // The preview (and so every browser test) runs under the enforced policy (D-595 Q-1). Files come
  // from the API on the same origin, as on Yegara (PP1.14-Y1).
  preview: {
    proxy: { '/api': 'http://localhost:3000' },
    headers: securityHeaders({ mode: 'enforce' }),
    ...(previewTls ? { https: previewTls } : {}),
  },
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
