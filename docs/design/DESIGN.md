---
title: AyoungVest Design System
status: PM0.4-S45 (D-221); palette PM0.4-S44 (D-219); icons PM0.4-S50 (D-218); voice PM0.4-S47 (D-215)
code: apps/web/src/styles/tokens.css (colours), apps/web/src/styles/index.css (type, radius, theme), apps/web/src/shared/ui (components)
---

# AyoungVest Design System

**Character.** Premium and trustworthy; ambitious but practical; youthful but professional. African in confidence, global in standards. The look comes from **colour, weight, spacing and restraint**, not decoration.

**Rule of thumb.** Every visual choice must stay readable on a mid-range Android phone over a slow connection, in light and dark mode, in English and in Ethiopic script.

## 1. Colour

Tokens live in `tokens.css`; components use the token names, never raw hex values. Full table and contrast ratios: `docs/design/palette-proposal.md`.

| Role | Token | Light | Dark | Use |
|---|---|---|---|---|
| Page | `background` | `#fbfaf7` warm white | `#0e1311` | Page background |
| Text | `foreground` | `#1c211e` charcoal | `#e9eeea` | Body text and headings |
| Secondary text | `muted-foreground` | `#555c57` | `#a5afa8` | Dates, help text, icons |
| Surface | `card` / `muted` | `#ffffff` / `#f0eee8` | `#151c18` / `#1e2622` | Cards; quiet areas |
| Brand | `primary` | `#17643f` forest green | `#4cc48a` emerald | Buttons, links, active nav, focus ring |
| Hover / selected | `accent` | `#e4f0e8` | `#1f3329` | A tint, not a strong colour |
| Highlight | `highlight` | `#a8741a` gold | `#e2b34e` | Decorative only: lines, icons, large text |
| Status | `success`, `warning`, `danger` | green, amber, red | lighter variants | Always with an icon or text |

**Rules:**
- WCAG 2.2 AA in both themes: 4.5:1 for text, 3:1 for large text and UI parts. `tokens.test.ts` checks every pair.
- The primary must be readable **as text** in dark mode (SRS v0.3 UI-04).
- **Gold only on page and card surfaces, never on green fills** (D-219).
- Status colour never stands alone: pair it with an icon or words.

## 2. Typography

- **Latin text: the system font stack** (`system-ui`, Segoe UI, Roboto, Helvetica Neue, Arial). Nothing to download; familiar on every device (D-221). Revisit when the final logo arrives (S08).
- **Ethiopic text: Noto Sans Ethiopic** (regular 400, semibold 600), loaded only when Ethiopic characters appear on a page.
- **Weights:** 400 for text, 600 for headings and buttons. No light weights (they thin out on low-end screens).

| Token | Size | Line height | Use |
|---|---|---|---|
| `text-xs` | 12 px | 16 px | Captions, badges |
| `text-sm` | 14 px | 20 px | Secondary text, buttons, form labels |
| `text-base` | 16 px | 24 px | Body text (never smaller on mobile) |
| `text-lg` | 18 px | 28 px | Lead paragraphs, wordmark |
| `text-xl` | 20 px | 28 px | Section headings |
| `text-2xl` | 24 px | 32 px | Page headings |
| `text-3xl` | 30 px | 36 px | Large headings |
| `text-4xl` | 36 px | 40 px | Hero headings (mobile) |
| `text-5xl` | **48 px** | 56 px | **Display:** landing headlines only (D-221) |

- **Ethiopic line height ~1.7** (D-221): any element marked `lang="am"` or `lang="ti"` gets it automatically, also under text-size classes. A browser test checks it.
- Room to grow: layouts tolerate text up to 40% longer than English (UI-06); never fix a button's width to its English label.
- No italics for emphasis in Ethiopic text: our Ethiopic font has no italic style (voice-and-tone §8).

## 3. Spacing, radius and layout

- **Spacing:** 4 px steps (Tailwind's scale): 4, 8, 12, 16, 24, 32, 48… Prefer 16 and 24 for gaps between blocks, 8 and 12 inside components.
- **Radius:** **8 px** base (`--radius`), with 4, 6, 8 and 12 px variants (`rounded-sm` … `rounded-xl`). No fully rounded "pills" except small badges and avatars.
- **Touch targets:** at least **44 px** (`h-11`, `size-11`) for anything you tap (ACC-A-01).
- **Layout:** mobile first at **360 px**. From **768 px**, the side navigation replaces the bottom tab bar (UI-01, UI-02). Content width is capped for reading comfort.

## 4. Components

- **Primitives:** shadcn components in `apps/web/src/shared/ui` (button, input, select, dialog, sheet, tabs, toast and others), restyled to these tokens (S46). The dev gallery at `/dev/components` shows them all (dev and test builds only).
- **States (UI-03):** `LoadingSkeleton`, `EmptyState`, `ErrorState` and `QueryBoundary`. Every list and page uses them.
- **Heights (D-222):** buttons, inputs, selects, tabs and icon buttons are **44 px by default**; button sizes differ only in padding and text size (`lg` is 48 px). No manual height overrides on these components.
- **Focus (D-222):** **one indicator everywhere:** the global 2 px outline in the ring colour, offset 2 px. Components never turn it off or add a second ring.
- **Flat controls (D-222):** no shadows on buttons and inputs; borders carry the shape. The selected tab keeps its subtle shadow.
- **Buttons:** one primary button per view; secondary actions use outline or ghost styles. Labels follow `docs/product/action-labels.md`.

## 5. Icons

lucide only, 2 px stroke, one meaning per icon, icons support words rather than replace them. Full mapping: `docs/product/icon-mapping.md` (D-218).

## 6. Motion

Subtle and meaningful: progress, loading, opening and closing. Nothing moves for decoration. **Everything stops when the system asks for reduced motion** (`motion-reduce:animate-none`; the toast spinner is fixed in S46).

## 6a. Illustrations (PM0.4-S51, D-225)

- **Three landing motifs,** in `apps/web/src/features/landing/illustrations/Illustrations.tsx`: **seed to tree** (growth), **sketch to prototype** (building) and **connected nodes** (collaboration).
- **Style:** abstract line drawings, no human figures. Lines are 2 px at any size, like the icons.
- **Colours (Logo A):** charcoal lines (`--foreground`), green highlights (`--primary`, emerald in dark mode), gold (`--highlight`) **only for milestone dots**, always on the page surface. Taken from the tokens, so dark mode is automatic.
- **Decorative:** hidden from screen readers; no information only in a picture.
- **Weight:** all three together are about 1.7 kB compressed; they load with the landing page only.
- **Review:** the dev gallery's Illustrations section (`/dev/components#illustrations`).

## 7. Writing

Sentence case, US English, specific verbs, honest claims. Full guide: `docs/product/voice-and-tone.md`; approved labels and empty states: `docs/product/action-labels.md`, `docs/product/empty-states.md`.

## 8. Do and don't

| Do | Don't |
|---|---|
| Generous whitespace, clear hierarchy, consistent radii and borders | Excessive gradients, glassmorphism, neon effects |
| Light SVG or CSS illustrations, only where they help (S51) | Random floating shapes, stock-photo clichés, decorative animation |
| Real data, real states, honest empty screens | Fake statistics, invented progress, "verified" without a process |
| One icon set, one stroke | Emoji as icons; mixed icon styles |
| Test both themes and Ethiopic text | Colour as the only signal |

## 9. Logo

**Logo A** ("refined original", D-223): a charcoal mark whose **V's rising arm is forest green** `#17643f` (emerald `#4cc48a` on dark backgrounds), with the wordmark set in **Jost 500, converted to outlines** (Jost is licensed under the SIL Open Font License). **Logo A is used in every application:** header, app and install icons, dark icon, favicon and social avatar. **Wiring into the app happens in S08, after the trademark search** (approved).

| File (`docs/design/logo/`) | Use | Colours |
|---|---|---|
| `ayoungvest-logo.svg` | Full logo (mark + wordmark) on light backgrounds | Charcoal `#1c211e`, arm `#17643f` |
| `ayoungvest-logo-white.svg` | Full logo on dark backgrounds | Warm white `#fbfaf7`, arm `#4cc48a` |
| `ayoungvest-mark.svg` | Mark alone, light backgrounds (header) | Charcoal, arm `#17643f` |
| `ayoungvest-mark-white.svg` | Mark alone, dark backgrounds (header in dark mode) | Warm white, arm `#4cc48a` |
| `ayoungvest-app-icon.svg` | App icon with rounded corners (store and marketing use) | White mark on `#17643f` |
| `ayoungvest-app-icon-square.svg` | Full-bleed square master for install icons (PWA, maskable, Apple touch) and the favicon | White mark on `#17643f` |
| `ayoungvest-icon-dark.svg` | Icon for dark contexts | White mark, emerald arm, on charcoal |
| `ayoungvest-avatar.svg` | Round social avatar | Charcoal mark, green arm, on warm white |

**Placement (Logo A everywhere, approved; wired in S08). Header layout approved (D-224):**
- **Header (approved, D-224):** the mark (about 28 px) plus "AyoungVest" as live text. At header size the full logo's lettering would be under 10 px, which is too small to read.
- **Favicon:** from the square app icon (16, 32, 48 px). It stays readable on light and dark browser tabs.
- **Install icons:** generated from `ayoungvest-app-icon-square.svg` (the OS adds its own mask and rounding).
- **Larger uses** (landing page, link previews, emails): the full logo.

**Checked (2026-10-27):** all eight files are plain vector shapes with fill colours (one stroked line for the wordmark's first "A"); no scripts, links, embedded images or styles.

**Done in this set** (previously S08 items): clean vector wordmark, white mark, square app icon. **Still for S08:** the trademark search; wiring into the app; **converting the wordmark's stroked "A" to an outline** (approved, D-224) so it scales identically everywhere.
