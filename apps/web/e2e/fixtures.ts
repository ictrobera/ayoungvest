import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';

// Every test gets an accessibility scan of its final page state (PM0.3-S02, ACC-A-01): WCAG 2.0,
// 2.1 and 2.2 A/AA rules; serious or critical violations fail the test and are listed.
export const test = base.extend({
  page: async ({ page }, runTest) => {
    await runTest(page);
    await page.waitForLoadState('networkidle');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const blocking = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(
      // The elements too (selector and the start of their HTML), so a CI failure can be fixed
      // from the log alone.
      blocking.map(
        (v) =>
          `${v.id} (${v.impact}): ${v.help} — ${v.nodes.length} element(s): ` +
          v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)}`).join(' | '),
      ),
      'axe: serious or critical accessibility violations',
    ).toEqual([]);
  },
});

export { expect };
