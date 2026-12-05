import type { Page } from '@playwright/test';

// Keyboard-only helpers for the accessibility runs (P1.14 R4, ACC-A-01; D-608): controls are
// reached with Tab and Shift+Tab only, never clicked or filled. Each stop is recorded with its
// accessible name and whether its focus is visible (an outline or a box shadow while focused).

export type Stop = { name: string; tag: string; visibleFocus: boolean; onScreen: boolean };

/** The focused element: a short name (label, text or aria-label) and how its focus looks. */
export function focused(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const labelled = el.getAttribute('aria-labelledby');
    const byId = labelled
      ? labelled
          .split(' ')
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
      : '';
    const input = el as HTMLInputElement;
    const label = input.labels?.[0]?.textContent ?? '';
    const name = (
      el.getAttribute('aria-label') ||
      byId ||
      label ||
      el.textContent ||
      el.getAttribute('title') ||
      el.getAttribute('placeholder') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    const style = getComputedStyle(el);
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
    const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
    const box = el.getBoundingClientRect();
    const onScreen =
      box.width > 0 &&
      box.height > 0 &&
      box.bottom > 0 &&
      box.right > 0 &&
      box.top < innerHeight &&
      box.left < innerWidth;
    return {
      name: name.slice(0, 80),
      tag: el.tagName.toLowerCase(),
      visibleFocus: outline || shadow,
      onScreen,
    };
  });
}

/**
 * Presses Tab (or Shift+Tab) until the focused element's name matches, at most `max` times.
 * Returns the stops on the way (the last one is the target); throws when it isn't reached.
 */
export async function tabTo(
  page: Page,
  target: string | RegExp,
  { max = 80, back = false }: { max?: number | undefined; back?: boolean } = {},
): Promise<Stop[]> {
  const stops: Stop[] = [];
  const matches = (name: string) =>
    typeof target === 'string' ? name === target : target.test(name);
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    const stop = await focused(page);
    if (!stop) continue;
    stops.push(stop);
    if (matches(stop.name)) return stops;
  }
  throw new Error(
    `keyboard: "${String(target)}" not reached in ${max} presses; last stops: ` +
      stops
        .slice(-5)
        .map((s) => s.name)
        .join(' | '),
  );
}

/** Every Tab stop of the page from the top, until focus comes back round (or `max`). */
export async function allStops(page: Page, max = 200): Promise<Stop[]> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const stops: Stop[] = [];
  let first: string | null = null;
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press('Tab');
    const stop = await focused(page);
    if (!stop) {
      if (stops.length > 0) break; // left the page (to the browser's address bar)
      continue;
    }
    const key = `${stop.tag}:${stop.name}`;
    if (first === key && stops.length > 1) break;
    first ??= key;
    stops.push(stop);
  }
  return stops;
}

/** Types into the focused field, keyboard only. */
export async function typeText(page: Page, text: string) {
  await page.keyboard.type(text);
}
