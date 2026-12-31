import { defineConfig, devices } from '@playwright/test';

// Browser tests (PM0.3-S02, plan M0.3 T10): a phone and a desktop Chromium project against a
// test-mode production build served by `vite preview`. Full stack since PP1.1-S10 (D-244): the
// preview proxies /api to the real API (which runs the jobs too) on the test database; a setup project seeds it
// and saves signed-in sessions first. Emails go to Mailpit.

// Specs that change platform-wide state (the announcement banner shows on every page): they run
// alone, after the phone and desktop projects, so no other spec sees what they set (PP1.13-S05b,
// D-584 answer 7).
const PLATFORM_WIDE = /admin\/settings\.spec\.ts$/;

// Firefox and WebKit run the critical specs weekly (PP1.14-S06, D-597; SRS 2.3): sign-up and
// sign-in, onboarding (UC-01), projects and publishing (UC-04), opportunity save and the feed. The
// projects exist only with OTHER_BROWSERS=1 (.github/workflows/browsers.yml), so pull requests stay
// on Chromium.
const CRITICAL = /(auth\/sign-(up|in)|onboarding|projects|opportunity-save|feed)\.spec\.ts$/;

// The test web server's origin. browsers.yml serves it over https (E2E_APP_ORIGIN, with the
// certificate in E2E_TLS_KEY and E2E_TLS_CERT, read by vite.config.ts): WebKit keeps no Secure
// cookie on http://localhost, and the session cookie is always Secure (D-698). The certificate is
// a throwaway self-signed one, so https errors are ignored; start-api.mjs reads the same variable.
const ORIGIN = process.env.E2E_APP_ORIGIN ?? 'http://localhost:4173';
const HTTPS = ORIGIN.startsWith('https:');
const otherBrowsers =
  process.env.OTHER_BROWSERS === '1'
    ? [
        {
          name: 'firefox',
          dependencies: ['setup'],
          testMatch: CRITICAL,
          use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
        },
        {
          name: 'webkit',
          dependencies: ['setup'],
          testMatch: CRITICAL,
          use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
        },
      ]
    : [];

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: ORIGIN,
    ignoreHTTPSErrors: HTTPS,
    trace: 'on-first-retry',
    // Local runs may use an installed browser instead of Playwright's (PW_CHANNEL=chrome); CI
    // runs in the Playwright image and leaves this unset.
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'mobile-chromium',
      dependencies: ['setup'],
      testIgnore: PLATFORM_WIDE,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 740 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: 'desktop-chromium',
      dependencies: ['setup'],
      testIgnore: PLATFORM_WIDE,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'platform-wide',
      dependencies: ['mobile-chromium', 'desktop-chromium'],
      testMatch: PLATFORM_WIDE,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    ...otherBrowsers,
  ],
  webServer: [
    {
      // The API (and its job ticks) on the test database. Never reused: an API already on port 3000 would be
      // the development one, on the development database.
      name: 'api',
      command: 'node e2e/support/start-api.mjs',
      url: 'http://localhost:3000/api/v1/health/live',
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      // The test build includes the en-XA pseudo-locale (generated first, never in production).
      name: 'web',
      command:
        'npm run pseudo && npx vite build --mode test && npx vite preview --port 4173 --strictPort',
      url: ORIGIN,
      ignoreHTTPSErrors: HTTPS,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
