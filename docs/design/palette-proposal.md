---
title: Final Palette Proposal (M0.4 T3)
status: Approved and applied (D-219, 2026-10-26); code committed locally on slice/pm0.4-s44, PR after S10 and S11
slice: PM0.4-S44 (D-203, D-212 SCP-01, D-218)
srs: clean SRS v0.3 UI-04 (green primary; charcoal text; warm white and neutral greys; sparing gold or sunrise-orange accent; status with icon or text; WCAG 2.2 AA in both themes, including the primary used as text in dark mode)
swatches: docs/design/palette-swatches-proposal.png (light and dark, with sample UI)
---

# Final Palette Proposal

**Scope.** New values for the existing tokens in `apps/web/src/styles/tokens.css`. Token names and structure stay (design-references §4); only values change. Nothing is changed until you approve.

**Roles.**
- **primary** (forest green): buttons, links, active navigation, focus ring.
- **accent** (light green tint): the hover and selected surface shadcn uses in menus, ghost buttons and navigation (`bg-accent`, 19 uses). It's a surface, not a strong colour.
- **highlight** (gold): decorative only (lines, icons, large text).
- **success, warning, danger:** always with an icon or text.

## 1. Proposed values

| Token | Light | Dark | Now (placeholder) light / dark |
|---|---|---|---|
| `--background` | `#fbfaf7` warm white | `#0e1311` | `#ffffff` / `#0b1220` |
| `--foreground` | `#1c211e` deep charcoal | `#e9eeea` | `#0f1b2d` / `#e6edf6` |
| `--card` | `#ffffff` | `#151c18` | `#ffffff` / `#111a2e` |
| `--card-foreground` | `#1c211e` | `#e9eeea` | |
| `--muted` | `#f0eee8` warm grey | `#1e2622` | `#f1f4f8` / `#1a2438` |
| `--muted-foreground` | `#555c57` | `#a5afa8` | `#4a5568` / `#a3b1c6` |
| `--primary` | `#17643f` forest green | `#4cc48a` emerald | `#13294b` / `#1e3a6e` (navy) |
| `--primary-foreground` | `#ffffff` | `#0e1311` | |
| `--accent` | `#e4f0e8` green tint | `#1f3329` | `#0f766e` / `#2dd4bf` (teal) |
| `--accent-foreground` | `#163d29` | `#dcefe3` | |
| `--highlight` | `#a8741a` gold | `#e2b34e` | `#b8862b` / `#e3b341` |
| `--success` | `#15803d` | `#4ade80` | unchanged |
| `--warning` | `#b45309` | `#fbbf24` | unchanged |
| `--danger` | `#b91c1c` | `#f87171` | unchanged |
| `--border`, `--input` | `#8b918c` | `#6d7871` | `#7b8494` / `#66758f` |
| `--ring` | `#17643f` (= primary) | `#4cc48a` (= primary) | teal |

The theme colours elsewhere follow: the `index.html` browser theme colour, the PWA manifest's `theme_color`, and the placeholder icons (navy until the M0.4 logo, S08).

## 2. Contrast table (WCAG 2.2 AA)

Normal text needs 4.5:1; large text and UI parts (borders, inputs, focus ring, icons) need 3:1. **NEW** marks pairs added by this proposal.

| Pair (what it's for) | Min | Light | Dark |
|---|---|---|---|
| foreground on background (body text) | 4.5 | 15.65 | 15.97 |
| card-foreground on card | 4.5 | 16.33 | 14.76 |
| muted-foreground on background (secondary text) | 4.5 | 6.59 | 8.30 |
| muted-foreground on muted | 4.5 | 5.93 | 6.86 |
| primary-foreground on primary (buttons) | 4.5 | 7.16 | 8.55 |
| accent-foreground on accent (hover, selected) | 4.5 | 10.34 | 11.19 |
| success / warning / danger fills with their foreground | 4.5 | 5.02 / 5.02 / 6.47 | 10.76 / 11.23 / 6.78 |
| success / warning / danger text on background | 4.5 | 4.81 / 4.81 / 6.20 | 10.76 / 11.23 / 6.78 |
| **NEW** primary as text on background (links; UI-04 dark-mode rule) | 4.5 | 6.86 | **8.55** |
| **NEW** primary as text on card | 4.5 | 7.16 | 7.90 |
| **NEW** foreground on accent (text on hover surfaces) | 4.5 | 13.94 | 11.44 |
| highlight on background (gold icons, accents) | 3 | 3.89 | 9.64 |
| border / input on background (WCAG 1.4.11) | 3 | 3.08 | 4.09 |
| ring on background (focus) | 3 | 6.86 | 8.55 |
| muted-foreground on card (icons) | 3 | 6.87 | 7.68 |
| ~~highlight on primary (gold on green)~~ | 3 | **1.77 fails** | **1.13 fails** |

## 3. Decisions for you

| # | Decision | Options | Recommendation |
|---|---|---|---|
| P1 | The values in §1 | Approve, or ask for changes (e.g. a lighter or darker green) | Approve |
| P2 | **Gold on green fails** (gold and green have similar brightness; no single gold works on both warm white and green) | (a) gold only on page and card surfaces, never on a green fill; the test checks that no "gold on primary" pair exists; (b) a second, pale gold just for green fills (another token) | **(a):** keeps gold rare and decorative, as UI-04 says; no new token |
| P3 | Success green is close to the primary green | (a) keep; status always comes with an icon or text, so it's never colour alone; (b) shift success toward teal to separate it | **(a):** green for success is widely understood, and the icon and text rule already removes ambiguity |
| P4 | The dark-mode fallbacks from S10 and S11 (`dark:text-foreground` on the landing heading and link buttons) | (a) remove them: the dark primary is now readable as text (8.55:1); (b) keep | **(a):** the S44 requirement says to remove them once no longer needed |

## 4. What S44 changes after approval (one code PR)

- `tokens.css`: the new values (both themes).
- `tokens.test.ts`: add the three **NEW** pairs; replace "gold on primary" with a rule that gold is checked only on background and card (P2).
- `index.html` theme-color metas; the PWA manifest `theme_color`.
- Remove the S10/S11 dark fallbacks (P4) and check that the dark-mode accessibility scans (landing, gallery) still pass.
- Screenshots: the gallery (S11) and main pages, light and dark, mobile and desktop.

## 5. Implementation notes (2026-10-26)

- **Founder decisions (D-219):** values approved as proposed; **P2** gold only on page and card surfaces, never on green fills; **P3** success green kept (always with icon or text); **P4** the dark-mode workarounds removed.
- **Changed:**
  - `tokens.css`: both themes; header comment states the gold rule.
  - `tokens.test.ts`: new pairs (primary on background and card, foreground on accent, gold on card); the gold-on-primary pair is replaced by a check that gold is only paired with background or card.
  - Browser theme colours: `index.html` and `ThemeProvider` (`#fbfaf7` / `#0e1311`).
  - PWA: manifest `theme_color` `#17643f`, `background_color` `#fbfaf7`; placeholder icons regenerated on the primary green (D-205: navy replaced by the S44 palette; the wordmark stays until the S08 logo).
  - Dark workarounds removed: link button, and the wordmark in the public header and the top bar (all used `dark:text-foreground`).
  - The e2e dark-background check (`rgb(14, 19, 17)`).
- **Checks (local):** lint (0 errors), typecheck, format, unit tests (145, incl. the token contrast test in both themes), Playwright 61 passed + 7 skipped (incl. the dark-mode axe scans of the landing and gallery, now without workarounds), build, prod-bundle scan; first load 175.88 kB.
- **Screenshots:** landing and Marketplace (mobile and desktop) and the gallery (desktop, full page), light and dark, sent to the founder.
- **Branch note:** built on `slice/pm0.3-s11` (stacked on S10). Rebase onto main after S10 and S11 merge.

