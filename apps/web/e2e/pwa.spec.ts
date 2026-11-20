import { expect, test } from './fixtures';

// Installable PWA (PM0.3-S09, D-205). The test build registers the service worker only when the
// page asks with `?sw=1` (src/app/pwa/sw-policy.ts), so other specs never see a cached shell.
// Lighthouse runs once web hosting is decided; this checks installability locally instead.

test.describe('service worker and install', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?sw=1');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
  });

  test('Chromium reports the app as installable, with the approved name and icons', async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    expect(installabilityErrors).toEqual([]);

    const manifest = (await (await page.request.get('/manifest.webmanifest')).json()) as {
      name: string;
      display: string;
      start_url: string;
      icons: { sizes: string; purpose?: string }[];
    };
    expect(manifest.name).toBe('AyoungVest');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  test('offline, the cached shell opens with the offline notice; /api is never cached', async ({
    page,
    context,
  }) => {
    // The first page wasn't controlled yet; a reload puts it under the service worker.
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);

    await context.setOffline(true);
    await page.goto('/projects');
    await expect(page.locator('#main')).toBeVisible();
    // The offline notice; the Marketplace (PP1.9-S10) has its own "Try again" for its results.
    const notice = page.getByRole('status').filter({ hasText: "You're offline." });
    await expect(notice).toBeVisible();
    await expect(notice.getByRole('button', { name: 'Try again' })).toBeVisible();

    const api = await page.evaluate(async () => {
      try {
        return (await fetch('/api/v1/health')).status;
      } catch {
        return 'network-error';
      }
    });
    expect(api).toBe('network-error');

    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
      }
      return urls.map((url) => new URL(url).pathname);
    });
    expect(cached).toContain('/index.html');
    expect(cached.filter((path) => path.startsWith('/api'))).toEqual([]);
    // The Ethiopic font stays on demand (plan M0.3 T4), so installing doesn't download it.
    expect(cached.filter((path) => /noto-sans-ethiopic/i.test(path))).toEqual([]);
    await context.setOffline(false);
  });
});

test('without ?sw=1 the test build registers no service worker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const registrations = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistrations()).length,
  );
  expect(registrations).toBe(0);
});
