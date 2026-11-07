import { describe, expect, it } from 'vitest';

import tokensCss from './tokens.css?raw';

// Token contrast (PM0.3-S01, ACC-A-01, D-192): WCAG AA — 4.5:1 for normal text, 3:1 for large text
// and UI elements (borders, inputs, focus ring, icons). Every declared pair is checked in both
// themes. Gold (`highlight`) is decorative or large text only, so it never appears as normal text.

type Theme = Record<string, string>;
type Pair = { fg: string; bg: string; min: 4.5 | 3; why: string };

const NORMAL = 4.5;
const LARGE_OR_UI = 3;

const PAIRS: Pair[] = [
  { fg: 'foreground', bg: 'background', min: NORMAL, why: 'body text' },
  { fg: 'card-foreground', bg: 'card', min: NORMAL, why: 'text on cards' },
  { fg: 'muted-foreground', bg: 'background', min: NORMAL, why: 'secondary text' },
  { fg: 'muted-foreground', bg: 'muted', min: NORMAL, why: 'secondary text on muted' },
  { fg: 'primary-foreground', bg: 'primary', min: NORMAL, why: 'primary buttons' },
  { fg: 'accent-foreground', bg: 'accent', min: NORMAL, why: 'hover and selected surfaces' },
  { fg: 'foreground', bg: 'accent', min: NORMAL, why: 'text on hover surfaces' },
  { fg: 'success-foreground', bg: 'success', min: NORMAL, why: 'success fill' },
  { fg: 'warning-foreground', bg: 'warning', min: NORMAL, why: 'warning fill' },
  { fg: 'danger-foreground', bg: 'danger', min: NORMAL, why: 'danger fill' },
  { fg: 'success', bg: 'background', min: NORMAL, why: 'success text' },
  { fg: 'warning', bg: 'background', min: NORMAL, why: 'warning text' },
  { fg: 'danger', bg: 'background', min: NORMAL, why: 'danger text' },
  {
    fg: 'primary',
    bg: 'background',
    min: NORMAL,
    why: 'links and primary text (UI-04, both themes)',
  },
  { fg: 'primary', bg: 'card', min: NORMAL, why: 'primary text on cards' },
  { fg: 'highlight', bg: 'card', min: LARGE_OR_UI, why: 'gold accents on cards' },
  { fg: 'highlight', bg: 'background', min: LARGE_OR_UI, why: 'gold icons and accents' },
  { fg: 'border', bg: 'background', min: LARGE_OR_UI, why: 'borders (WCAG 1.4.11)' },
  { fg: 'input', bg: 'background', min: LARGE_OR_UI, why: 'input borders' },
  { fg: 'ring', bg: 'background', min: LARGE_OR_UI, why: 'focus ring' },
  { fg: 'muted-foreground', bg: 'card', min: LARGE_OR_UI, why: 'icons on cards' },
];

export function parseThemes(css: string): { light: Theme; dark: Theme } {
  const block = (selector: string) => {
    const match = css.match(new RegExp(`${selector}\\s*\\{([^}]*)\\}`));
    if (!match) throw new Error(`No ${selector} block in tokens.css`);
    const theme: Theme = {};
    for (const [, name, value] of match[1]!.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
      theme[name!] = value!;
    }
    return theme;
  };
  return { light: block(':root'), dark: block('\\.dark') };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

function failures(theme: Theme, pairs: Pair[]): string[] {
  return pairs.flatMap(({ fg, bg, min, why }) => {
    const [f, b] = [theme[fg], theme[bg]];
    if (!f || !b) return [`--${fg} on --${bg}: token missing`];
    const ratio = contrast(f, b);
    return ratio >= min ? [] : [`--${fg} on --${bg} (${why}): ${ratio.toFixed(2)} < ${min}`];
  });
}

const themes = parseThemes(tokensCss);

describe('design tokens contrast (WCAG AA)', () => {
  it.each(['light', 'dark'] as const)('every pair passes in the %s theme', (name) => {
    expect(failures(themes[name], PAIRS)).toEqual([]);
  });

  it('never uses gold as a normal-text foreground', () => {
    expect(PAIRS.filter((p) => p.fg === 'highlight' && p.min === NORMAL)).toEqual([]);
    // Gold sits only on page and card surfaces, never on green fills (D-219).
    expect(
      PAIRS.filter((p) => p.fg === 'highlight' && !['background', 'card'].includes(p.bg)),
    ).toEqual([]);
  });

  it('guards the parser: a deliberately low-contrast pair fails', () => {
    const broken = { ...themes.light, foreground: '#bbbbbb' };
    expect(failures(broken, PAIRS)).toContainEqual(
      expect.stringContaining('--foreground on --background'),
    );
  });

  it('computes the WCAG ratio correctly', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});
