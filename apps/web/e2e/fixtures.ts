import AxeBuilder from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';

// Every test gets an accessibility scan of its final page state (PM0.3-S02, ACC-A-01): WCAG 2.0,
// 2.1 and 2.2 A/AA rules; serious or critical violations fail the test and are listed.
// The preview enforces the web's CSP (PP1.14-S02, D-595), and any violation during a test fails it.
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const cspViolations: string[] = [];
    await page.exposeBinding('__avCspViolation', (_source, violation: string) => {
      cspViolations.push(violation);
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (event) => {
        const report = (window as unknown as { __avCspViolation: (v: string) => void })
          .__avCspViolation;
        report(
          `${event.effectiveDirective} blocked ${event.blockedURI || 'inline'} on ${location.pathname}`,
        );
      });
    });
    await runTest(page);
    await page.waitForLoadState('networkidle');
    // Fades finish first: a half-faded toast measures as low contrast (D-698). Endless animations
    // (spinners) don't count.
    await page.waitForFunction(() =>
      document
        .getAnimations()
        .every(
          (a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity,
        ),
    );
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
    expect(cspViolations, 'CSP violations (the preview enforces the web policy)').toEqual([]);
  },
});

export { expect };
