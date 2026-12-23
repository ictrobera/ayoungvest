import { expect, test as plain } from '@playwright/test';

import { test } from './fixtures';

// The web's security headers (PP1.14-S02, SEC-04, D-595). The preview sends them as
// apps/web/edge/security-headers.ts defines them, with the policy enforced; production gets the
// same set from the generated `.htaccess` and the API's own pages (report-only until A6).

test.describe('security headers', () => {
  test.skip(({ isMobile }) => isMobile, 'headers are the same on every viewport');

  test('every page has the policy and the other headers', async ({ page }) => {
    for (const path of ['/', '/sign-in', '/opportunities']) {
      const response = await page.goto(path);
      const headers = response?.headers() ?? {};
      expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'");
      expect(headers['content-security-policy'], path).toContain("object-src 'none'");
      expect(headers['x-content-type-options'], path).toBe('nosniff');
      expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
      expect(headers['x-frame-options'], path).toBe('DENY');
      expect(headers['cross-origin-opener-policy'], path).toBe('same-origin');
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

// Without the shared fixture: this test causes a violation on purpose.
plain.describe('CSP violation reports', () => {
  plain.skip(({ isMobile }) => isMobile, 'one browser is enough');

  plain('an injected inline script is blocked and reported to the API', async ({ page }) => {
    await page.goto('/');
    // report-uri: the browser posts the report right away (security-headers.ts).
    const reported = page.waitForResponse((response) =>
      response.url().endsWith('/api/v1/csp-reports'),
    );
    const ran = await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'window.__avInjected = true;';
      document.head.append(script);
      return (window as unknown as { __avInjected?: boolean }).__avInjected === true;
    });
    expect(ran).toBe(false);
    expect((await reported).status()).toBe(204);
  });
});
