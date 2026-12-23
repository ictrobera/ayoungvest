import { expect, test } from './fixtures';

// The prerendered landing (PP1.14-S05b, D-599). The preview doesn't serve `landing.html` for `/` as
// LiteSpeed does on Yegara (PP1.14-Y5), so this test plays that part: `/` arrives with HTML already in #root. The app must wait until it can
// show the page, then render over it: the real landing, no errors, and nothing left of the old HTML.

test.describe('prerendered landing', () => {
  test.skip(({ isMobile }) => isMobile, 'one run: the take-over is the same on every viewport');

  test('the app renders over the prerendered HTML once it is ready', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route('http://localhost:4173/', async (route) => {
      const shell = await (await route.fetch()).text();
      await route.fulfill({
        contentType: 'text/html',
        body: shell.replace(
          '<div id="root"></div>',
          '<div id="root" data-prerendered="landing"><main><h1 id="prerendered">Prerendered</h1></main></div>',
        ),
      });
    });

    await page.goto('/');
    // Before the app is ready, the prerendered HTML is what a visitor (or a crawler) sees.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: /The future isn.t just something you find/ }),
    ).toBeVisible();
    await expect(page.locator('#prerendered')).toHaveCount(0);
    await expect(page.getByRole('banner').getByRole('link', { name: 'AyoungVest' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
