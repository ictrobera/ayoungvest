import { expect, test } from './fixtures';

// Theme and font checks for PM0.3-S01 (D-192), kept as browser tests so they run on every change.

const DARK_BACKGROUND = 'rgb(14, 19, 17)'; // --background in .dark (tokens.css)
const ETHIOPIC = 'ሰላም ዓለም'; // "hello world" in Amharic

test('an English page downloads no Ethiopic font', async ({ page }) => {
  const fontRequests: string[] = [];
  page.on('request', (request) => {
    if (/noto-sans-ethiopic/i.test(request.url())) fontRequests.push(request.url());
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(fontRequests).toEqual([]);
});

test.describe('dark theme before first paint (no flash)', () => {
  // Block the app bundle: only the inline script in index.html can set the theme.
  test.beforeEach(async ({ page }) => {
    await page.route(/\/assets\/.*\.js$/, (route) => route.abort());
  });

  test('a stored "dark" choice wins over a light OS preference', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.addInitScript(() => window.localStorage.setItem('av:theme', 'dark'));
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      DARK_BACKGROUND,
    );
  });

  test('a dark OS preference applies without a stored choice', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test('a stored "light" choice wins over a dark OS preference', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => window.localStorage.setItem('av:theme', 'light'));
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  });
});

test('Ethiopic text renders as real glyphs in Noto Sans Ethiopic', async ({ page }, testInfo) => {
  const fontRequests: string[] = [];
  page.on('requestfinished', (request) => {
    if (/noto-sans-ethiopic-ethiopic-400/i.test(request.url())) fontRequests.push(request.url());
  });
  await page.goto('/');
  const covered = await page.evaluate(async (text) => {
    const sample = document.createElement('p');
    sample.lang = 'am';
    sample.textContent = text;
    sample.style.fontSize = '32px';
    document.querySelector('main')?.append(sample);
    await document.fonts.load('16px "Noto Sans Ethiopic"', text);
    await document.fonts.ready;
    const loaded = [...document.fonts].some(
      (face) =>
        face.family.replaceAll('"', '') === 'Noto Sans Ethiopic' && face.status === 'loaded',
    );
    return loaded && document.fonts.check('16px "Noto Sans Ethiopic"', text);
  }, ETHIOPIC);
  expect(covered).toBe(true);
  expect(fontRequests.length).toBeGreaterThan(0);
  // Ethiopic line height ~1.7 (PM0.4-S45, D-221), also under a text-size class.
  const ratios = await page.evaluate(() => {
    const sample = (className: string) => {
      const el = document.createElement('p');
      el.lang = 'am';
      el.className = className;
      el.textContent = 'ሰላም';
      document.body.append(el);
      const style = getComputedStyle(el);
      return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
    };
    return [sample(''), sample('text-sm')];
  });
  for (const value of ratios) expect(value).toBeCloseTo(1.7, 1);
  // Kept in the Playwright report so a person can read the rendered Amharic.
  await testInfo.attach('ethiopic', {
    body: await page.locator('main').screenshot(),
    contentType: 'image/png',
  });
});
