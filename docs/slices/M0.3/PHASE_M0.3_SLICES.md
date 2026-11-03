# Phase M0.3 — Web foundation, design system, PWA shell: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §4 "M0.3 — Web foundation, design system, PWA shell" (tasks T1–T10), with §1.2, §1.3, §1.6, §2.1, §2.3, §2.5, §2.6, §2.7, §11 and §12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/PHASE_M0.1_SLICES.md` and `docs/slices/M0.2/PHASE_M0.2_SLICES.md`. M0.1 and M0.2 are planned but **not built**; their slice specs are treated as the delivered baseline.
**Slice ID format:** `PM0.3-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase M0.3 scope summary

**Objective (from the plan):** the app shell every later page plugs into: routing, layouts, responsive navigation (desktop side nav, bottom tab bar under 768 px), theme tokens (navy, emerald/teal, gold; light and dark), i18n loading, the API client with CSRF and error mapping, standard loading, empty and error components, a PWA manifest and service worker, the public landing page and the Ethiopian-calendar date formatting utility.

**Current codebase:** there is none. Every path below is a **proposed new file**, or a file created by an earlier slice (marked *existing (PM0.x-Sxx)* or *existing (Sxx)* for this phase).

**What M0.3 inherits:**

- From M0.1: npm workspaces and root scripts; strict TS; ESLint with `i18next/no-literal-string` (mode `jsx-text-only`) on `apps/web/src`; Vitest (PM0.1-S01). The `apps/web` Vite React skeleton with a placeholder `App.tsx` (PM0.1-S02). `.env.example` with `VITE_API_BASE_URL` (PM0.1-S03). CI jobs `e2e` (empty-pass until now) and `build` (PM0.1-S05), the `vite-env` secret-name check (PM0.1-S06), and `apps/web/vercel.json` with Vercel PR previews and the SPA fallback (PM0.1-S07).
- From M0.2 (runs in parallel; only one contract is needed): the error envelope and `ErrorCode` list in `@ayoungvest/shared` (PM0.2-S03), needed by S07. M0.2 also creates `packages/shared/locales/en/email.json` and the `./locales/*` export (PM0.2-S10); whichever phase lands first creates the folder.

**Requirements in scope** (Edited SRS IDs only, the M0.1 rule):

| SRS ID | Text (Edited SRS) | M0.3 part |
|---|---|---|
| UI-01 | "Main navigation: Home (feed), Network, Marketplace, Opportunities, Messages, Notifications, Profile, plus a prominent 'Post a project' action. Lab, Mentors and Challenges appear as they are released." | Nav items, release gating, "Post a project" action, routes behind every item |
| UI-02 | "On screens narrower than 768 px, navigation uses a bottom tab bar of at most 5 items; other items go under 'More'." | Bottom tab bar and More sheet |
| UI-03 | "Every list and page has designed empty, loading (skeleton) and error states with a retry action." | State components and `QueryBoundary` |
| UI-04 | "Visual style: deep navy base, emerald or teal accents, sparing gold; consistent spacing and type scale; light and dark themes." | Tokens, themes, theme toggle |
| UI-06 | "All text comes from translation files; layouts tolerate text up to 40% longer than English and Ethiopic (Ge'ez) script." | Translation files, pseudo-locale `en-XA`, Ethiopic font, layout checks |
| C-7 | "Every interface text lives in translation files from the first release." | i18n setup and a stricter literal-string lint |
| L10N-01 | "English at R1; Amharic at R2; Afaan Oromoo at R3; users switch language at any time; dates, numbers and the Ethiopian calendar display correctly where chosen." | R1 part: language switcher, detection, Ethiopian calendar converter, date and number formatting |
| PERF-04 | "The initial JavaScript bundle is under 250 KB compressed; images are served compressed and lazy-loaded." | size-limit budget in CI, route-level code splitting |
| ACC-A-01 | "Web and apps meet WCAG 2.2 level AA: contrast, keyboard use, screen-reader labels, focus states, text resizing to 200%." | Token contrast test, axe gate in E2E, skip link, focus ring, keyboard nav (plan matrix: M0.3 T1, T10) |
| MNT-01 | "… documented components …" | TSDoc and a dev component gallery (your decision; closes M0.1 gap G-1) |
| SRS 2.3 | "Web: … Installable as a PWA." "Networks: must work on slow 3G-class connections and tolerate dropped connections." | Manifest, service worker, offline shell, update prompt, installability check |
| SRS 2.2 | Visitor: "Landing page, public project summaries, public opportunity listings." | Landing page; public routes for projects and opportunities ("Coming soon" until P1.6/P1.10) |

**Your scope decisions for this phase (2026-10-17):**

- Routes that later phases implement are **registered now** and render one shared, translated **"Coming soon"** page.
- `useSession()` stays a visitor stub until P1.1, with a **dev/test-only session override** (`VITE_DEV_SESSION=member|admin`) that is stripped from production builds and checked in CI.
- MNT-01 "documented components" = **TSDoc on shared components + a dev-only `/dev/components` gallery**, excluded from production.
- The Vercel `/api/*` proxy and the Vite dev proxy are **built in M0.3**, as **Vercel Edge Middleware that routes each web preview to the matching Render PR preview API** (main → production API).
- `lighthouse.yml` is **built in M0.3**. Installability is checked with **Playwright + Chrome's `Page.getInstallabilityErrors`**, because Lighthouse 12+ no longer has the installable audit. Lighthouse scores are reported for P1.14.
- Theme defaults to the **system preference**, with a light/dark/system **toggle in the TopBar and the public header**, stored in `localStorage`.
- Brand assets are **replaceable placeholders**: generated wordmark icons, a system font stack plus self-hosted **Noto Sans Ethiopic**, and landing copy drafted from SRS §1.4/§2.2 for your review.
- The service worker **prompts to reload** when a new version is available.
- The language switcher shows **English active, አማርኛ and Afaan Oromoo disabled ("coming soon")**.

**Phase dependants (not decomposed here):** P1.1 needs M0.3 (and M0.2). Every later UI phase adds routes, nav items and translation namespaces through the contracts in §8.

**Out of scope for M0.3 (belongs to later phases):**

- A real session, sign-in/sign-up pages, CSRF token issuance (P1.1).
- Feature pages behind the registered routes (P1.3–P1.13).
- The preferences page with language, calendar and theme stored on the server (P1.3).
- Feature flags for nav items (P2.1 adds `flag` to `nav-items.ts`).
- Amharic and Afaan Oromoo translations (P2.11, P3.9).
- API response caching in the service worker and offline data (P3.1; plan marks API caching "off in R1").
- Lighthouse performance thresholds (PERF-01) and the full-site `en-XA` run (P1.14 T2, T17).
- Final visual design (M0.4 T3; tokens are adjustable without structural change).

---

## 2. Decomposition principles and LOC methodology

**Principles applied:**

1. **One feature per slice.** Each slice delivers one capability that can be checked on its own, for example "the app is themeable and accessible by contrast", "users can switch language", "the signed-in shell navigates on mobile and desktop", or "the app installs and works offline as a shell".
2. **Group by feature, not by layer.** A feature's component, hook, strings, route and tests stay together.
3. **Test gates first.** Playwright, axe and size-limit are set up in S02, early, so every later slice writes its E2E checks first (TDD) and is held to the bundle budget from the start.
4. **No artificial padding.** Slices below 300 LOC are justified in §9.
5. **TDD.** Unit tests use Vitest and Testing Library; E2E tests use Playwright on the `mobile-chromium` (360×740) and `desktop-chromium` projects, with an axe scan on every visited page (plan §2.6).

**LOC counting methodology** (same as M0.1 and M0.2):

- **Counted as production LOC:**
  - TypeScript/TSX under `apps/web/src/**`, `apps/web/middleware.ts` and `packages/shared/src/**`,
  - CSS under `apps/web/src/styles/**`,
  - runtime and build configuration that is the slice's deliverable: `vite.config.ts` changes, `components.json`, `vercel.json`, `index.html`, `.size-limit.json`, `lighthouserc.json`, CI workflow YAML, `package.json` changes, CI gate scripts under `tools/ci/`,
  - translation JSON under `packages/shared/locales/en/**` (runtime content).
- **Excluded:**
  - tests (`*.test.ts(x)`, `apps/web/e2e/**`), `playwright.config.ts` and test fixtures,
  - generated code: shadcn/ui primitives copied by the shadcn CLI into `src/shared/ui/*`, the generated pseudo-locale, the service worker emitted by Workbox,
  - dev and test tooling scripts (`apps/web/scripts/pseudo-locale.ts`),
  - binary assets (icons, fonts),
  - Markdown docs, comments (including TSDoc) and blank lines,
  - lockfiles.
- **All numbers are estimates.** Actual LOC is measured at implementation time with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=e2e,ui <changed paths>` (`ui` excludes the generated shadcn folder) or `git diff --numstat` for modified files, and recorded in each slice's "Actual LOC" field.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PM0.3-S01 | Design tokens, themes and UI primitives | — (M0.1 baseline) | ~265 | Tailwind v4 + shadcn/ui; navy/teal/gold tokens for light and dark; `ThemeProvider` (system default, stored choice, no flash); Ethiopic font; contrast unit test. |
| PM0.3-S02 | Web test and bundle-budget gates | — (M0.1 baseline) | ~65 | Playwright (mobile and desktop) with an axe fixture, size-limit ≤ 250 KB initial JS, both in CI. |
| PM0.3-S03 | Internationalization and language switcher | S01 | ~200 | i18next with lazy namespaces from `@ayoungvest/shared/locales`, detection order, `<html lang>`, `LanguageSwitcher` (en active, am/om disabled), `en-XA` pseudo-locale, stricter literal-string lint. |
| PM0.3-S04 | Ethiopian calendar and locale formatting | S03 | ~190 | `toEthiopian`/`fromEthiopian` in `packages/shared`, `formatDate`/`formatNumber`/`formatRelative` and `useFormat()` in the web app. |
| PM0.3-S05 | App navigation and layouts | S01, S03 | ~460 | `PublicLayout`, `AppLayout`, `AdminLayout`, TopBar, SideNav, BottomTabBar (≤ 5), MoreSheet, "Post a project" button/FAB, `nav-items.ts` with release gating, theme toggle, skip link. |
| PM0.3-S06 | Routing, access guards and route placeholders | S05 | ~350 | Route tree with `RequireAuth`/`RequireRole`, `useSession()` stub with the dev/test override, shared "Coming soon" and NotFound pages, lazy admin chunk, `PageMeta`, production-bundle check. |
| PM0.3-S07 | API client and same-site API proxy | S06, PM0.2-S03 | ~265 | `apiFetch` (cookies, CSRF header, envelope → `ApiError`, 401 handling), error-code → message mapping, query client defaults, Vite dev proxy, Vercel Edge Middleware routing previews to the matching API. |
| PM0.3-S08 | Loading, empty and error states | S07 | ~165 | `LoadingSkeleton`, `EmptyState`, `ErrorState` (with retry), `QueryBoundary`. |
| PM0.3-S09 | Installable PWA with offline shell | S02, S05 | ~215 | Manifest, placeholder icons, Workbox precache, offline notice, reload prompt, `lighthouse.yml` with the installability check on previews. |
| PM0.3-S10 | Public landing page and page metadata | S06 | ~195 | Visitor landing (pitch, four pillars, links to public projects and opportunities, sign-up/sign-in), per-route title and description. |
| PM0.3-S11 | Component documentation and dev gallery | S05, S06, S08 | ~260 | TSDoc rule on shared components; dev-only `/dev/components` gallery with themes, `en-XA` and Ethiopic samples. |
| | **Total** | | **~2,630** | |

---

## 4. Detailed slice specifications

### PM0.3-S01 — Design tokens, themes and UI primitives

**1. Identity**
- **Feature:** the web app has a design system: Tailwind CSS v4 and shadcn/ui primitives driven by CSS-variable tokens for the AyoungVest palette (deep navy base, emerald/teal accent, sparing gold, success/warning/danger, neutral scale), a spacing and type scale, and light and dark themes from the same tokens. A `ThemeProvider` follows the system preference by default, remembers an explicit choice, and applies it before first paint. Ethiopic script renders with a self-hosted Noto Sans Ethiopic. A unit test proves that every text/background token pair meets WCAG contrast.
- **Value:** UI-04 visual style and themes; ACC-A-01 contrast; UI-06 Ethiopic rendering. Every later component uses these tokens and primitives.

**2. Traceability**
- **SRS:** UI-04, ACC-A-01 (contrast), UI-06 (Ethiopic script).
- **Plan tasks:** M0.3 T1. File table rows `tailwind.config.ts` (or Tailwind v4 CSS config), `src/styles/tokens.css`, `components.json`, `src/shared/ui/*`, `src/app/providers.tsx` (ThemeProvider, Toaster).
- **Inherited acceptance:**
  - T1: "Check contrast ratios of token pairs ≥ 4.5:1 with a small unit test (`tokens.test.ts`)."
  - Plan tests: "Unit: … token contrast."

**3. Scope**
- **Included:**
  - Tailwind v4 via `@tailwindcss/vite`; `src/styles/index.css` with `@import "tailwindcss"`, an `@theme` block mapping tokens to utilities, base styles (body font, visible focus ring `outline: 2px solid var(--ring)` with offset, `prefers-reduced-motion`), and the font stack.
  - `src/styles/tokens.css`: tokens as hex values on `:root` (light) and `.dark`: `--background`, `--foreground`, `--card`, `--card-foreground`, `--muted`, `--muted-foreground`, `--primary` (navy), `--primary-foreground`, `--accent` (teal), `--accent-foreground`, `--highlight` (gold, decorative or large text only), `--success`, `--warning`, `--danger` (+ foregrounds), `--border`, `--input`, `--ring`, `--radius`. Spacing follows Tailwind's 4 px scale; the type scale is 12/14/16/18/20/24/30/36 px with matching line heights.
  - `components.json` and the shadcn/ui primitives listed in the plan: button, input, textarea, select, dialog, sheet, dropdown-menu, tabs, toast (shadcn's current `sonner` component), avatar, badge, skeleton, form, checkbox, radio-group, switch, tooltip, command. Generated into `src/shared/ui/*` (generated; 0 LOC). Touch targets of interactive primitives are at least 44 px high (`h-11`) per plan §2.3.
  - `src/shared/lib/cn.ts` (`clsx` + `tailwind-merge`, the shadcn helper).
  - `src/shared/theme/ThemeProvider.tsx`: context with `theme: 'light' | 'dark' | 'system'`, `resolvedTheme`, `setTheme`. Stores the choice under `localStorage['av:theme']` (wrapped in try/catch; storage can be blocked), listens to `prefers-color-scheme` changes while on `system`, toggles the `dark` class on `<html>` and updates `<meta name="theme-color">`.
  - `index.html`: a small inline script that applies the stored or system theme before React loads (no flash of the wrong theme); `<meta name="theme-color">` for both schemes.
  - Font: system UI stack for Latin, plus `@fontsource/noto-sans-ethiopic` (400, 600) loaded through its `@font-face` rules with `unicode-range` (Ethiopic block only) and `font-display: swap`, so English pages never download it.
  - `src/app/providers.tsx` (new): `ThemeProvider` + `Toaster`. Later slices add providers here.
  - `tokens.test.ts`: parses `tokens.css` and checks each declared pair in both themes.
- **Excluded:**
  - The theme toggle UI (S05, where it is placed).
  - The settings-backed theme (P1.3).
  - Component documentation (S11), apart from TSDoc on `ThemeProvider` and `cn`.
  - Final brand colours (M0.4 T3; values change, structure stays).
- **Behavior after:**
  - The placeholder page uses tokens; switching the OS to dark mode switches the app.
  - `localStorage['av:theme'] = 'dark'` forces dark on reload with no flash.
  - Ethiopic sample text renders in Noto Sans Ethiopic; an English-only page makes no font request.
- **Edge cases:**
  - Blocked `localStorage` (private mode, some in-app browsers) → falls back to `system` without throwing.
  - Gold is used only for decorative accents or large text; the contrast test checks it at the 3:1 large-text threshold and the test fails if gold is declared as a normal-text foreground pair.
  - Non-text contrast (borders of inputs, focus ring) is checked at 3:1 (WCAG 1.4.11).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/styles/tokens.css` | New | Light and dark tokens | T1, UI-04 |
| `apps/web/src/styles/index.css` | New | Tailwind import, `@theme`, base, focus ring, fonts | T1 |
| `apps/web/vite.config.ts` | Existing (PM0.1-S02) | `@tailwindcss/vite` plugin; `@` alias to `src` | Build |
| `apps/web/components.json` | New | shadcn configuration (paths, CSS variables, `src/shared/ui`) | File table |
| `apps/web/src/shared/ui/*` | New (generated, 0 LOC) | shadcn primitives listed above | File table |
| `apps/web/src/shared/lib/cn.ts` | New | Class merging helper | shadcn requirement |
| `apps/web/src/shared/theme/ThemeProvider.tsx` | New | Theme context, storage, system listener | UI-04 themes |
| `apps/web/index.html` | Existing (PM0.1-S02) | No-flash theme script, `theme-color` metas | UI-04 |
| `apps/web/src/app/providers.tsx` | New | `ThemeProvider`, `Toaster` | File table |
| `apps/web/src/main.tsx` | Existing (PM0.1-S02) | Import `index.css`; wrap in `Providers` | Wiring |
| `apps/web/package.json` | Existing | `tailwindcss`, `@tailwindcss/vite`, `clsx`, `tailwind-merge`, `class-variance-authority`, Radix packages pulled by shadcn, `lucide-react`, `sonner`, `@fontsource/noto-sans-ethiopic` | Dependencies |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `src/styles/tokens.css` | New | 110 |
| `src/styles/index.css` | New | 30 |
| `vite.config.ts` | Modified | 6 |
| `components.json` | New | 18 |
| `src/shared/ui/*` | New | 0 (generated) |
| `src/shared/lib/cn.ts` | New | 5 |
| `src/shared/theme/ThemeProvider.tsx` | New | 60 |
| `index.html` | Modified | 16 |
| `src/app/providers.tsx` | New | 12 |
| `src/main.tsx` | Modified | 4 |
| `package.json` | Modified | 4 |
| **Total** | | **~265** |

**6. Implementation steps**
1. Write `src/styles/tokens.test.ts` first: a WCAG relative-luminance helper (in the test), a parser for `--name: #hex` in `:root` and `.dark`, and a table of pairs with their threshold: foreground/background, card-foreground/card, muted-foreground/background and muted, primary-foreground/primary, accent-foreground/accent, danger/success/warning foregrounds on their fills and as text on background (4.5:1); highlight on primary (3:1, large only); border/input/ring on background (3:1). It fails because `tokens.css` does not exist.
2. Install Tailwind v4 and the Vite plugin; write `index.css` and `tokens.css`; iterate the palette until the test passes in both themes.
3. Run `npx shadcn@latest init` (Tailwind v4 mode, CSS variables, alias `@/shared/ui`), then add the 18 primitives. Adjust the button and input size variants to a 44 px minimum height.
4. Write `ThemeProvider.test.tsx` (cases in §7), then implement `ThemeProvider.tsx`.
5. Add the inline no-flash script and `theme-color` metas to `index.html`.
6. Add the Fontsource import in `index.css`; confirm in the browser network panel that an English page does not request the font.
7. Create `providers.tsx`, wrap the app in `main.tsx`, and make the placeholder page use token classes.
8. Run `npm test`, `lint`, `typecheck`, `build`.

**7. Testing plan**
- **Unit (`tokens.test.ts`):** every pair passes its threshold in light and dark; a deliberately low-contrast pair added in a test copy fails (guards the parser).
- **Unit (`ThemeProvider.test.tsx`):** default `system` follows a mocked `matchMedia`; a change event switches `resolvedTheme`; `setTheme('dark')` adds the `dark` class and writes storage; throwing `localStorage` → no crash, `system` used.
- **Manual (recorded in the PR):** no theme flash on reload in dark mode; Ethiopic sample renders; no font request on an English page.
- **Regression risk:** shadcn updates that change generated files; they are generated and excluded from review LOC, but S11's gallery shows every primitive for visual review.

**8. Acceptance criteria**
- `tokens.test.ts` passes for both themes.
- With the OS in dark mode, the app renders dark on first paint; with `localStorage['av:theme']='light'`, it renders light regardless of the OS.
- All 18 primitives exist under `src/shared/ui/` and compile under strict TS.
- `npm run lint`, `typecheck`, `test` and `build` exit 0.

**9. Dependencies and integration**
- **Prerequisites:** M0.1 (PM0.1-S01 toolchain, PM0.1-S02 web skeleton).
- **Contracts provided:** the token names and Tailwind utilities; `src/shared/ui/*` primitives; `cn()`; `ThemeProvider` / `useTheme()`; `providers.tsx`; the `av:theme` storage key (P1.3 syncs it to the server setting).
- **Downstream:** every UI slice and phase.
- **Parallel:** yes, with S02.
- **Unresolved:** none. Colours are placeholders until M0.4 T3.

**10. Definition of done:** global DoD (plan §2.7), plus the acceptance criteria above. Actual LOC: **~340** (`ThemeProvider.tsx` 95, `index.css` 91, `tokens.css` 54, `components.json` 21, `package.json` +18, `providers.tsx` 17, `index.html` +15, `vite.config.ts` +11, `cn.ts` 7, `main.tsx` +6, `App.tsx` ±3, tsconfig +3; the 19 generated primitives in `src/shared/ui/` and tests excluded). Above the ~265 estimate mainly because of the full `@theme` mapping and type scale in `index.css` and the TSDoc on the provider. Implemented 2026-10-24 on `slice/pm0.3-s01` (after S02, D-192).

**Founder decisions before implementation (2026-10-24, D-192)**
- **Merges:** D-181 extends to M0.3 (same five conditions, summary with PR link after each merge). UI PRs include Playwright screenshots (mobile and desktop). Ask before merging any PR that adds or changes public text about AyoungVest (claims, numbers, partners, users, testimonials, investment wording); no invented traction; no investment features without legal review.
- **Palette:** Claude proposes placeholder hexes (comment "placeholder, replaced in M0.4 T3"); WCAG AA: ≥ 4.5:1 normal text, ≥ 3:1 large text and UI elements (borders, focus rings, icons), all checked by the test; success/warning/danger always paired with an icon or text.
- **Browser checks:** Claude in Chrome on localhost, recorded in the PR; where possible also automated in Playwright (no font request on an English page; dark theme before first paint; Ethiopic glyphs render).
- **Ethiopic check:** the sample renders as real glyphs in Noto Sans Ethiopic, not boxes (tofu) or a fallback font.
- **Order:** S02 first (Playwright, axe, size-limit; 7-day rule; browser tests in CI only when web files change), then S01 using it for screenshots and the three automated checks.
- **Versions checked 2026-10-24:** tailwindcss and @tailwindcss/vite 4.3.3 (plugin accepts Vite 8), shadcn CLI 4.22.0, radix-ui 1.8.1, sonner 2.0.8, lucide-react 1.58.0, tailwind-merge 3.7.0, clsx 2.1.1, class-variance-authority 0.7.1, @fontsource/noto-sans-ethiopic 5.3.0 — all accept React 19.

**Implementation notes (2026-10-24)**
- **Versions (7-day rule):**
  - **Runtime:** tailwindcss and @tailwindcss/vite 4.3.3, radix-ui 1.8.1, sonner 2.0.8, lucide-react 1.58.0, tailwind-merge 3.7.0, clsx 2.1.1, class-variance-authority 0.7.1, @fontsource/noto-sans-ethiopic 5.3.0, react-hook-form 7.90.0, @hookform/resolvers 5.9.2, cmdk 1.1.1 (the last three for the `form` and `command` primitives), plus zod 4.6.7 (same version as the shared package).
  - **Dev:** shadcn CLI 4.22.0, jsdom 30.1.3, @testing-library/react 16.3.3, @testing-library/dom 10.4.2 (a DOM for the ThemeProvider tests).
  - **Audit:** `npm audit` shows only the known body-parser advisory.
- **shadcn findings (corrected 2026-10-25):** `shadcn add` (a) wrote `import { cn } from "cn"` in the generated files and (b) added `next-themes` for `sonner.tsx`. **Correction:** `cn` 0.2.6 is shadcn's own class-name package (maintainer shadcn, repo `shadcn-ui/cn`, "drop-in replacement for clsx + tailwind-merge"); CLI 4.22 imports it on purpose. Earlier notes and the PR wrongly called it an unrelated package picked from a misread alias. What was done: the generated files import our local `@/shared/lib/cn` instead, the direct `cn` and `next-themes` dependencies were removed, and `sonner.tsx` uses our `useTheme()` (`--popover` → `--card`). `next-themes` is fully gone. **`cn` remains in `package-lock.json` as a dev-only dependency of the `shadcn` CLI** (`shadcn` → `cn`, `@shadcn/registry` → `cn`): not imported by app code, not shipped. The screen-reader "Close" texts carry `TODO(PM0.3-S03)` i18n disable comments.
- **Tokens and styles:**
  - **Tokens:** `tokens.css` holds placeholder hexes (comment "placeholder, replaced in M0.4 T3") for light (`:root`) and dark (`.dark`).
  - **`index.css`:** imports Tailwind and the tokens, maps every token to utilities in `@theme inline` (shadcn's `popover`, `secondary` and `destructive` names map to our tokens), sets the type scale 12–36 px, the `dark` custom variant, a visible 2 px focus ring, reduced motion, and the Ethiopic-only Fontsource files (`ethiopic-400/600.css`, Ethiopic unicode range).
  - **Wiring:** the `@` alias is set in tsconfig and Vite.
- **Contrast** (`tokens.test.ts`): parses `tokens.css` (imported as text; Vitest processes only `tokens.css`) and checks 19 pairs per theme: 4.5:1 for normal text, 3:1 for gold, borders, input, ring and icons. The gold-as-normal-text guard, a parser guard (a deliberately bad pair must fail) and a ratio sanity test complete it. Lowest ratios: light — `highlight` on `primary` 4.48 (3:1 rule), `border` 3.77; dark — `border` 4.02. Swatches: `docs/screenshots/pm0.3-s01/palette-{light,dark}.png`.
- **ThemeProvider** (`src/shared/theme/ThemeProvider.tsx`): `theme` / `resolvedTheme` / `setTheme`, the `av:theme` storage key with try/catch, the `prefers-color-scheme` listener, the `dark` class, and the `theme-color` tags; React 19 `use()` and `<Context>`.
  - **Bug found in the Chrome check:** only the first of the two `theme-color` tags was updated. Fixed: all tags update, with a test for each direction.
  - **First paint:** the `index.html` inline script applies the stored or system theme before React.
  - **Providers:** `providers.tsx` wraps the app in ThemeProvider, TooltipProvider and Toaster.
- **Placeholder page:** token classes only, no new public text. The Ethiopic sample is inserted by the tests, not shown on the page, so the English page really downloads no font.
- **Tests:**
  - **Unit:** 10 (tokens 5, ThemeProvider 4, App 1).
  - **Playwright** (`e2e/theme-and-fonts.spec.ts`, both projects, 12 with the shell spec): an English page makes no Ethiopic font request; dark before first paint with the **app bundle blocked** (stored dark beats a light OS, dark OS without storage, stored light beats a dark OS); Ethiopic text inserted → a loaded "Noto Sans Ethiopic" face covers it (`document.fonts.check`) and the 400 font file is fetched.
- **Chrome check on localhost (D-192):** with the built app in the founder's Chrome (extension), the English page fetched only the HTML, JS and CSS (no font); a stored dark choice gave `html.dark` and the background `rgb(11,18,32)` on reload; inserted Ethiopic text rendered as real glyphs, with only `noto-sans-ethiopic-ethiopic-400-normal.woff2` fetched on demand.
- **Results:** lint, typecheck, format, unit, test:tools, depcruise and build pass; Playwright 12/12; initial JS 106.88 KB gzip (limit 250).
- **Screenshots:** `docs/screenshots/pm0.3-s01/{mobile,desktop}-chromium-{light,dark}.png`. The Ethiopic test attaches a screenshot to the Playwright report; a copy is `docs/screenshots/pm0.3-s01/ethiopic-desktop.png` ("ሰላም ዓለም" at 32 px).
- **PR template (founder, 2026-10-25):** checklist item "List every new dependency and why"; the New dependencies section now asks for runtime/dev, publish date, justification, notable packages tools add indirectly, and removals.
- **Lockfile diff vs `main` (founder check):** 314 unique packages added (542 entries), none removed, no version changes.

---

### PM0.3-S02 — Web test and bundle-budget gates

**1. Identity**
- **Feature:** the web app has two CI gates that every later slice must pass: Playwright end-to-end tests on a mobile (360×740) and a desktop Chromium project, with an axe accessibility scan that fails on serious or critical violations; and a size-limit budget that fails when the initial JavaScript exceeds 250 KB compressed.
- **Value:** PERF-04 is checked on every PR from the first UI slice on; ACC-A-01 automated checks run on every visited page. Setting this up early lets every later slice write its E2E test first.

**2. Traceability**
- **SRS:** PERF-04 (build report), ACC-A-01 (automated checks), MNT-01 (CI checks).
- **Plan tasks:** M0.3 T10. File table rows `.size-limit.json`, `e2e/shell.spec.ts`, `playwright.config.ts`.
- **Inherited acceptance:**
  - T10: "Add size-limit to CI and Playwright to CI with the axe fixture (fails on serious or critical violations)."
  - Plan DoD: "size-limit passes."

**3. Scope**
- **Included:**
  - `playwright.config.ts` (test tooling): projects `mobile-chromium` (viewport 360×740, `isMobile`, `hasTouch`) and `desktop-chromium` (1280×800); `webServer` runs `vite build --mode test && vite preview --port 4173`; traces on first retry.
  - `e2e/fixtures.ts`: an extended `test` whose `page` fixture runs `@axe-core/playwright` (WCAG 2.0/2.1/2.2 A and AA tags) after each test on the final page state and fails on `serious` or `critical` violations, listing them.
  - `e2e/shell.spec.ts`: the first spec, for the M0.1 placeholder page (renders on both projects; no axe violations). Later slices add their specs to this file or beside it.
  - Vite `build.rollupOptions.output.chunkFileNames`: dynamic-entry chunks (lazy routes) go to `assets/lazy/`, so the budget can measure everything else.
  - `.size-limit.json`: `@size-limit/file`, `path: ["dist/assets/*.js"]` (excludes `assets/lazy/`), `limit: "250 KB"`, `gzip: true`.
  - `apps/web` scripts: `e2e` (`playwright test`), `size` (`size-limit`).
  - `.github/workflows/ci.yml`:
    - the `e2e` job builds the web app in `test` mode itself (instead of using the production `build` artifact, because dev/test overrides from S06 are compiled only into test builds), installs Chromium with cache, runs `npm run e2e`, and uploads the Playwright report on failure;
    - a new `size` job (needs `build`) runs `npm run size -w @ayoungvest/web` on the production build.
- **Excluded:**
  - Lighthouse and the installability check (S09).
  - Feature E2E specs (each slice adds its own).
  - Visual regression snapshots (not in the plan).
  - Firefox and WebKit projects (SRS 2.3 names more browsers; the plan's E2E projects are Chromium only; see G-6).
- **Behavior after:**
  - On a PR, `e2e` and `size` checks appear; both pass on the placeholder.
  - Adding an `<img>` without `alt` turns `e2e` red with the axe rule name; adding a 300 KB dependency to the entry turns `size` red.
- **Edge cases:**
  - The axe scan must run after the page is stable (wait for `networkidle` or a test-provided ready marker).
  - A chunk shared only by lazy routes is not a dynamic entry and lands in `assets/`, so it is counted: the budget errs on the strict side (A-9).
  - CI time: Chromium download is cached by the Playwright version.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/playwright.config.ts` | New (test tooling, 0 LOC) | Projects, web server | File table |
| `apps/web/e2e/fixtures.ts` | New (test, 0 LOC) | axe fixture | T10 |
| `apps/web/e2e/shell.spec.ts` | New (test, 0 LOC) | First spec | File table |
| `apps/web/.size-limit.json` | New | 250 KB gzip budget | PERF-04 |
| `apps/web/vite.config.ts` | Existing (S01) | Lazy chunk folder | Budget measurement |
| `apps/web/package.json` | Existing | `@playwright/test`, `@axe-core/playwright`, `size-limit`, `@size-limit/file`; scripts | Tooling |
| `.github/workflows/ci.yml` | Existing (PM0.1-S05) | `e2e` job update; `size` job | T10 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `.size-limit.json` | New | 10 |
| `vite.config.ts` | Modified | 8 |
| `package.json` | Modified | 9 |
| `.github/workflows/ci.yml` | Modified | 38 |
| Playwright config, fixture, spec | New | 0 (test) |
| **Total** | | **~65** |

**6. Implementation steps**
1. Install Playwright and axe; write `playwright.config.ts` and `e2e/fixtures.ts`.
2. Write `e2e/shell.spec.ts` for the placeholder page; run it locally on both projects.
3. Prove the axe gate: temporarily add an `<img>` without `alt` → test fails and names `image-alt`; revert.
4. Add the `chunkFileNames` function in `vite.config.ts` (`chunkInfo.isDynamicEntry ? 'assets/lazy/[name]-[hash].js' : 'assets/[name]-[hash].js'`).
5. Add `.size-limit.json` and the `size` script; run it on `vite build` output.
6. Update `ci.yml`: the `e2e` job (`npm run build -w @ayoungvest/shared && npx vite build --mode test` inside `apps/web`, Playwright browsers cached on `~/.cache/ms-playwright`, report artifact) and the `size` job.
7. Open a PR and confirm both checks; run the negative checks on a throwaway branch.

**7. Testing plan**
- **E2E:** placeholder renders on `mobile-chromium` and `desktop-chromium`; axe finds no serious/critical violations.
- **Gate self-checks (throwaway branch, not committed):** missing `alt` → `e2e` red; importing a large library into `main.tsx` → `size` red; a lazy route importing the same library → `size` stays green.
- **Regression risk:** a later slice that moves code from a lazy route into the entry; the budget catches it.

**8. Acceptance criteria**
- On a PR, the `e2e` and `size` checks run and pass.
- The two negative checks above turn the matching job red.
- The size report shows the initial JS (gzip) and the 250 KB limit.

**9. Dependencies and integration**
- **Prerequisites:** M0.1 (PM0.1-S02 web skeleton, PM0.1-S05 CI). Not S01.
- **Contracts provided:** the axe-enabled `test` fixture (`import { test, expect } from './fixtures'`); the two Playwright projects; the `assets/lazy/` convention; CI check names `e2e` and `size` (add `size` to the required checks from PM0.1-S07).
- **Downstream:** S05, S06, S09, S10 and S11 add specs; every UI phase; P1.14 T2 (PERF-04 verification).
- **Parallel:** yes, with S01.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~70** (`ci.yml` +41/−3, `vite.config.ts` +13, `.size-limit.json` 8, `package.json` +2 scripts; Playwright config, fixture and spec are test tooling). Implemented 2026-10-24 on `slice/pm0.3-s02` (done before S01 per D-192).

**Implementation notes (2026-10-24)**
- **Versions (7-day rule, D-192):** `@playwright/test` 1.64.1 (2026-10-14), `@axe-core/playwright` 4.14.0 (2026-10-15), `size-limit` 14.2.0 and `@size-limit/file` 14.2.0 (2026-10-07; the newest `@size-limit/file` needs `size-limit` 14.3.0, which is only 2 days old, so the matching 14.2.0 pair). `npm audit`: only the known body-parser advisory.
- **Playwright:**
  - **Config** (`playwright.config.ts`): projects `mobile-chromium` (360×740, `isMobile`, `hasTouch`) and `desktop-chromium` (1280×800). The `webServer` runs `vite build --mode test && vite preview --port 4173`; traces on the first retry; GitHub plus HTML reporters in CI.
  - **axe fixture** (`e2e/fixtures.ts`): runs `@axe-core/playwright` on the final page state after `networkidle`, with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and fails on serious or critical violations, listing them. The callback is named `runTest`, not `use`, because the React hooks lint rules misread Playwright's `use`.
  - **First spec** (`e2e/shell.spec.ts`): the placeholder page renders. Vitest now excludes `e2e/`; `tsconfig.node.json` type-checks the Playwright files.
- **Size budget:** `.size-limit.json` limits `dist/assets/*.js` to 250 KB gzipped. Vite puts dynamic-entry chunks in `assets/lazy/`, outside the budget.
- **CI:**
  - The install job outputs `web=true` when `apps/web/`, `packages/shared/`, `package*.json`, `tsconfig.base.json` or `ci.yml` change (D-192: browser tests only when web files change).
  - **`e2e`:** builds `@ayoungvest/shared`, caches `~/.cache/ms-playwright` by Playwright version with `actions/cache` pinned to `55cc834…` (v6.1.0, 2026-06-26), installs Chromium, runs `npm run e2e -w @ayoungvest/web`, and uploads the report on failure.
  - **`size`** (new, needs `build`): runs `npm run size -w @ayoungvest/web` on the production build artifact.
  - **Check count:** CI now has **11** checks, so "CI 10/10" in D-181/D-192 reads "11/11" from here on. No GitHub setting changed: branch protection is deferred (D-155).
- **Local results:**
  - **Playwright:** 2/2 (mobile, desktop).
  - **Gate self-checks** (temporary, reverted): an `<img>` without `alt` failed with `image-alt (critical)`. A 300 KB random module imported eagerly gave 401.81 KB gzip and failed (151.81 KB over); imported lazily it went to `assets/lazy/` and the total stayed at 93.17 KB. The baseline is 92.47 KB gzipped.
  - **Other checks:** typecheck, lint, web unit tests and test:tools (83) pass.

---

### PM0.3-S03 — Internationalization and language switcher

**1. Identity**
- **Feature:** all interface text comes from translation files in `@ayoungvest/shared/locales/<lng>/<ns>.json`, loaded lazily per namespace through i18next. The language is detected in the order user setting > stored choice > browser language > `en`, `<html lang>` follows it, and users can switch language at any time with a `LanguageSwitcher` (English active; አማርኛ and Afaan Oromoo listed as disabled "coming soon"). A pseudo-locale `en-XA` (40% longer strings) is available in dev and test builds for layout checks. The literal-string lint is tightened so attributes such as `aria-label`, `placeholder`, `alt` and `title` are also checked.
- **Value:** C-7 and UI-06 from the first release; L10N-01 "users switch language at any time"; P2.11 and P3.9 add languages by adding JSON files and enabling them.

**2. Traceability**
- **SRS:** C-7, UI-06, L10N-01 (switching).
- **Plan tasks:** M0.3 T2. File table rows `src/shared/i18n/index.ts`, `packages/shared/locales/en/{common,errors,legal,vocab}.json` (here: `common` and `vocab`; `legal` in S05, `errors` in S07), `src/features/settings/components/LanguageSwitcher.tsx`. Plan §2.5 (namespaces, `vocab:<vocab>.<code>` keys).
- **Inherited acceptance:**
  - T2: "Write the i18n setup, `en` namespaces and the ESLint literal-string rule. Add a pseudo-locale `en-XA` generator script (`scripts/pseudo-locale.ts`) that expands strings by 40% for layout tests."
  - Plan DoD: "The literal-string lint is active."

**3. Scope**
- **Included:**
  - `src/shared/i18n/index.ts`: i18next + `react-i18next` init; `fallbackLng: 'en'`; default namespace `common`; a backend that dynamically imports `@ayoungvest/shared/locales/${lng}/${ns}.json` (Vite turns each file into its own lazy chunk); `react.useSuspense: true`; `interpolation.escapeValue: false` (React escapes).
  - A small custom detector (no extra dependency): `session.user.locale` (once P1.1 provides it; `useSession` is read through a setter called by S06) > `localStorage['av:lang']` > `navigator.languages` matched against enabled languages > `en`. In non-production builds, `?lng=en-XA` also selects the pseudo-locale.
  - `src/shared/i18n/languages.ts`: `LANGUAGES = [{ code: 'en', enabled: true }, { code: 'am', enabled: false }, { code: 'om', enabled: false }]` with `dir: 'ltr'` (all three are LTR). Native names come from `vocab:language.<code>`.
  - On `languageChanged`: set `document.documentElement.lang` and store the choice.
  - `src/features/settings/components/LanguageSwitcher.tsx`: a shadcn `Select` listing all languages; disabled items show "coming soon" (`common:language.comingSoon`); keyboard accessible; labelled.
  - Translation files: `packages/shared/locales/en/common.json` (app name, language labels, generic actions), `packages/shared/locales/en/vocab.json` (`language.en` "English", `language.am` "አማርኛ", `language.om` "Afaan Oromoo"; native names are intentionally not translated).
  - `packages/shared/package.json` `exports["./locales/*"]` if PM0.2-S10 has not added it.
  - `apps/web/scripts/pseudo-locale.ts` (dev tooling): reads every `en/*.json`, writes `packages/shared/locales/en-XA/*.json` with accented characters and ~40% padding (`[!! Ŝîĝñ îñ ·········· !!]`), keeping `{{placeholders}}` intact. Output is git-ignored and generated by `predev` and the `test`-mode build.
  - `eslint.config.js`: `i18next/no-literal-string` switched from `jsx-text-only` to `jsx-only` (text and attributes), with `ignoreAttribute` for non-text attributes (`className`, `to`, `href`, `type`, `id`, `data-*`, `variant`, `size`, `name`, `role`, `rel`, `target`, `key`, `as`). The M0.1 `TITLE` constant workaround in `App.tsx` is replaced by `t()`.
  - `providers.tsx`: `I18nextProvider` and a `Suspense` boundary with a minimal skeleton.
- **Excluded:**
  - Amharic and Afaan Oromoo strings (P2.11, P3.9).
  - Saving the language on the server (P1.3 settings).
  - Where the switcher is placed (S05 puts it in the public header and the app's More sheet / TopBar).
  - Dates and numbers (S04).
- **Behavior after:**
  - The placeholder page text comes from `common.json`; the network panel shows `common` loaded as a separate chunk.
  - `?lng=en-XA` in dev shows padded pseudo-text.
  - Choosing a disabled language is impossible; the stored choice survives reload.
- **Edge cases:**
  - A stored language that is not enabled (for example `am` in R1) → ignored, falls back down the order.
  - `navigator.language = 'am-ET'` in R1 → `en`, because `am` is disabled.
  - Missing key in `en` → i18next shows the key; a Vitest check (`locales.test.ts`) fails if any `t('ns:key')` literal used in `src/` is missing from `en` JSON.
  - The pseudo-locale never ships in production builds (build-mode check; covered by S06's bundle check).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/shared/i18n/index.ts` | New | Init, lazy backend, detector, `lang` sync | T2, file table |
| `apps/web/src/shared/i18n/languages.ts` | New | Supported languages and enabled flags | L10N-01 |
| `apps/web/src/features/settings/components/LanguageSwitcher.tsx` | New | Switch at any time | File table |
| `packages/shared/locales/en/common.json` | New | Base strings | File table |
| `packages/shared/locales/en/vocab.json` | New | Language names | File table, §2.5 |
| `packages/shared/package.json` | Existing (PM0.1-S01) | `./locales/*` export (if missing) | Lazy imports |
| `apps/web/scripts/pseudo-locale.ts` | New (dev tooling, 0 LOC) | `en-XA` generator | T2 |
| `eslint.config.js` | Existing (PM0.1-S01) | Stricter rule mode and attribute ignores | C-7 |
| `apps/web/src/app/providers.tsx`, `src/App.tsx` | Existing | Provider; replace the constant workaround | Wiring |
| `.gitignore` | Existing | `packages/shared/locales/en-XA/` | Generated output |
| `apps/web/package.json` | Existing | `i18next`, `react-i18next`; `predev` hook | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `src/shared/i18n/index.ts` | New | 75 |
| `src/shared/i18n/languages.ts` | New | 15 |
| `src/features/settings/components/LanguageSwitcher.tsx` | New | 45 |
| `locales/en/common.json` | New | 20 |
| `locales/en/vocab.json` | New | 6 |
| `packages/shared/package.json` | Modified | 3 |
| `eslint.config.js` | Modified | 18 |
| `providers.tsx`, `App.tsx` | Modified | 10 |
| `.gitignore`, `package.json` | Modified | 6 |
| **Total** | | **~200** |

**6. Implementation steps**
1. Write `i18n/index.test.ts` (detector order, disabled-language fallback, `lang` attribute, storage) and `LanguageSwitcher.test.tsx` (lists three, two disabled with "coming soon", selecting `en` stores it). They fail.
2. Add `common.json` and `vocab.json`; add the `exports` entry if missing.
3. Implement `languages.ts`, then `index.ts` with the dynamic-import backend and the detector.
4. Implement `LanguageSwitcher.tsx` with the shadcn `Select`.
5. Write `pseudo-locale.ts` and its unit test (placeholders preserved, length ≥ 1.4× for strings over 5 characters); wire `predev` and the test-mode build to run it.
6. Tighten the ESLint rule; fix any violations (the placeholder page).
7. Write `locales.test.ts` (static scan of `t('…')` keys in `src` against `en` JSON).
8. Add an E2E case to `shell.spec.ts`: `?lng=en-XA` shows pseudo-text and nothing overflows horizontally (`document.documentElement.scrollWidth <= innerWidth`) on mobile.

**7. Testing plan**
- **Unit:** detector order (setting > storage > browser > en); `am-ET` browser → `en`; disabled stored value ignored; `<html lang>` updated on change; storage failure tolerated.
- **Unit:** switcher renders three options, two disabled, accessible name present.
- **Unit:** pseudo-locale generator keeps `{{name}}` and expands length.
- **Unit:** every literal `t()` key exists in `en`.
- **Lint:** `<button aria-label="Close">` in `apps/web/src` fails lint; `<div className="p-4">` passes.
- **E2E:** `en-XA` page has no horizontal overflow at 360 px.
- **Regression risk:** a dynamic key (`t(\`vocab:sector.${code}\`)`) cannot be checked statically; such keys are tested in their feature phases.

**8. Acceptance criteria**
- No literal UI string remains in `apps/web/src` (lint passes in `jsx-only` mode).
- The placeholder page renders from `common.json`; `common` loads as a separate chunk.
- The switcher shows English active and the two other languages disabled with "coming soon"; the choice persists across reload.
- `?lng=en-XA` works in dev and in the test build and is absent from the production build.

**9. Dependencies and integration**
- **Prerequisites:** S01 (`Select` primitive, providers).
- **Contracts provided:** `t('ns:key')` conventions; the locales folder layout `packages/shared/locales/<lng>/<ns>.json`; `LANGUAGES` with `enabled`; `av:lang` storage key; the `en-XA` pseudo-locale; a `setUserLocale(locale)` hook point that S06's session wiring (and P1.1) calls.
- **Downstream:** every UI slice; S04 (month names); P2.11/P3.9 (enable `am`/`om`); P1.3 (server-side preference); P1.14 T17 (full `en-XA` run).
- **Parallel:** yes, with S02.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~400** added / 23 removed (`i18n/index.ts` 89, `pseudo.ts` 78, `detect.ts` 51, `LanguageSwitcher.tsx` 41, `eslint.config.js` +39, `languages.ts` 21, `scripts/pseudo-locale.ts` 16, `providers.tsx` +14/−6, `common.json` 14, `App.tsx` +8/−6, `vocab.json` 7, `dialog.tsx`/`sheet.tsx` +8/−6, `package.json` +5, config files +7; tests, docs and lockfile excluded).

**Founder rules and decisions before implementation (2026-10-25)**
- **Rules:** languages only as named in the SRS (ask if unclear); placeholder or English-only strings where real translations would be needed; no machine translation into Amharic or any other language for anything shipped; every non-English string listed for founder review and marked "needs human review"; ask before merging.
- **SRS check:** L10N-01 — English at R1, Amharic at R2, Afaan Oromoo at R3; users switch language at any time. Matches this slice (English enabled; Amharic and Afaan Oromoo listed but disabled).
- **`cn` (D-193):** accepted as a development-only dependency of the shadcn CLI (`cn` 0.2.6, maintainer shadcn, repo `shadcn-ui/cn`, verified on npm by the founder; shadcn 4.22.1 depends on it); not imported by app code, not shipped.
- **Language names (D-194):** endonyms "English", "አማርኛ", "Afaan Oromoo", each with its `lang` attribute (`am`, `om`); the two non-English names go into `docs/i18n/needs-human-review.md`.
- **"Coming soon" (D-194, approved public text):** Amharic and Afaan Oromoo shown disabled with "coming soon" — no dates or timelines; announced as unavailable (`aria-disabled`), not selectable; remove an entry if P2.11/P3.9 is dropped or postponed.
- **Review list:** `docs/i18n/needs-human-review.md` (key, text, where used, status, reviewer, date); a unit test fails if a non-English locale string is missing from it.

**Implementation notes (2026-10-25)**
- **Versions:** `i18next` **26.5.2** and `react-i18next` **17.1.0** (both published 2026-10-17, more than 7 days old, exact pins). `tsx` **4.23.15** was added to the web devDependencies for the `pseudo` script. It's the version already in the tree for the API: no new package, and the lockfile changes by one line; before this, web relied on the API's copy being hoisted. `npm audit` shows body-parser only (D-183).
- **Loading:** `i18n/index.ts` loads `packages/shared/locales/<lng>/<ns>.json` through `import.meta.glob`, each file as its own chunk, with `en` as the fallback. `I18nextProvider` plus `Suspense` (Skeleton fallback) live in `providers.tsx`.
- **Detection:** `detect.ts` checks the user setting, then the stored choice (`av:lang`, which tolerates blocked storage), then the browser, then `en`. Disabled languages fall back to `en`. `<html lang>` follows the language (the pseudo-locale counts as `en`).
- **Switcher:** `LanguageSwitcher.tsx` uses the shadcn `Select` with endonyms and their `lang`, and the disabled entries show "coming soon" with `aria-disabled`. **Not placed on a page yet**; per the spec, S05 puts it in the public header and the More sheet / TopBar. The PR screenshots show it through a temporary, uncommitted mount.
- **Pseudo-locale:** `pseudo.ts` holds the pure functions and `scripts/pseudo-locale.ts` wraps them. Output goes to the git-ignored `packages/shared/locales/en-XA/`; it runs before `dev` and before the Playwright test-mode build.
- **Lint:** the ESLint i18next rule now uses `jsx-only`, with an attribute exclude list. Dialog and sheet "Close" labels are translated.
- **Found and fixed while finishing:**
  1. **`en-XA` reached the production bundle.** The negative glob `!**/en-XA/**` didn't match `import.meta.glob`'s relative paths, so a production build emitted the pseudo-locale files as lazy chunks (never selected: `allowPseudo` was off). Fixed with the same relative form (`!../../../../../packages/shared/locales/en-XA/*.json`), in both `index.ts` and the review-list test. A rebuilt production bundle contains no pseudo files or text, only the `'en-XA'` name constant.
  2. **The pseudo-locale was off in the Playwright build.** Playwright tests a `vite build --mode test` bundle, but the code gated the pseudo-locale on `PROD`. It now uses `import.meta.env.MODE !== 'production'`, which Vite replaces at build time, so normal (production-mode) builds still exclude it.
  3. **The switcher test was wrong.** Radix Select doesn't fire `onValueChange` when the current value is picked again, and English is the only enabled language, so "selecting `en` stores it" (planned test list, §7) can't be exercised through the UI in R1. The test now checks that a disabled language can't be chosen, nothing is stored, and English stays selected. Storing a choice is covered by `detect.test.ts`.
  4. **Lint error in the review-list regex.** It contained literal invisible characters; now written as `\u` escapes.
- **Results (local):** lint (0 errors; 4 existing warnings in `form.tsx`), typecheck, format, unit tests (web 25, API 241 + 2 skipped, tools 7), test:tools, depcruise, build; Playwright **14/14** (mobile and desktop: shell, axe, theme and fonts, `en-XA` no overflow); size **132.17 kB** gzipped of 250 kB.
- **Acceptance note:** "the choice persists across reload" is covered at the storage level (`detect.test.ts`). With only English enabled and the switcher not yet placed, there's nothing to switch to in the UI until S05 (placement) and P2.11 (Amharic).
- **PR #37 (2026-10-25):** CI 11/11; 6 Playwright screenshots attached (mobile and desktop). Founder checked the screenshots and approved the merge, including the public text (language names, "coming soon"). Merged as `84d486e`; branch deleted.

---

### PM0.3-S04 — Ethiopian calendar and locale formatting

**1. Identity**
- **Feature:** dates can be shown in the Gregorian or the Ethiopian calendar, and dates, numbers and relative times are formatted for the current language. A pure, dependency-free converter in `packages/shared` converts between Gregorian and Ethiopian dates (including the 13th month Pagume and its leap day). The web app's `formatDate`, `formatNumber` and `formatRelative` and a `useFormat()` hook bind the current language and calendar preference.
- **Value:** L10N-01 "dates, numbers and the Ethiopian calendar display correctly where chosen". The converter is shared so the API can use it later (for example in emails).

**2. Traceability**
- **SRS:** L10N-01.
- **Plan tasks:** M0.3 T7. File table rows `packages/shared/src/dates/ethiopian-calendar.ts`, `src/shared/lib/format.ts`. Plan §2.5 dates convention.
- **Inherited acceptance:**
  - T7: "unit tests against known pairs. Examples: 2026-09-11 Gregorian = Meskerem 1, 2019 E.C.; leap-year handling (Pagume 6). Add `formatDate` in the web app."
  - Plan tests: "Unit: calendar converter."

**3. Scope**
- **Included:**
  - `packages/shared/src/dates/ethiopian-calendar.ts`: `toEthiopian(date: Date) → { year, month (1–13), day }` and `fromEthiopian(year, month, day) → Date` via Julian Day Numbers (UTC, no time zone math beyond the date); `isEthiopianLeapYear(year)` (`year % 4 === 3`); `ethiopianMonthDays(year, month)` (30, or 5/6 for Pagume); input validation (`RangeError` on month 0/14, day 31, Pagume 6 in a non-leap year); `ETHIOPIAN_MONTH_KEYS` (`dates:ethiopianMonth.1` … `.13`).
  - `packages/shared/src/dates/index.ts` and the `./dates` export.
  - `apps/web/src/shared/lib/format.ts`:
    - `formatDate(date, { locale, calendar: 'gregorian' | 'ethiopian', style: 'short' | 'medium' | 'long', t })`: Gregorian via `Intl.DateTimeFormat`; Ethiopian via the converter and translated month names, e.g. "Meskerem 1, 2019 E.C." (pattern from `dates:ethiopianPattern.<style>`).
    - `formatNumber(value, { locale, ...Intl.NumberFormatOptions })`.
    - `formatRelative(date, { locale, now })`: `Intl.RelativeTimeFormat` with thresholds (seconds → "just now", minutes, hours, days, then falls back to `formatDate`).
  - `apps/web/src/shared/lib/useFormat.ts`: returns the three functions bound to `i18n.language` and the calendar preference (`session.user.calendar` once P1.1 provides it, otherwise `'gregorian'`).
  - Strings: a `dates` section in `common.json` (13 Ethiopian month names in English transliteration, the "E.C." era label, calendar names, patterns, "just now").
- **Excluded:**
  - A calendar chooser UI (P1.3 PreferencesPage, per the plan); M0.3 has no place to choose it (A-2).
  - Ethiopian date input pickers (feature phases, if needed).
  - Ge'ez numerals (not required by the SRS).
  - Time zone handling beyond the browser's (displayed dates use local time for Gregorian; the converter works on the local calendar date).
- **Behavior after:**
  - `formatDate(new Date('2026-09-11'), { calendar: 'ethiopian', locale: 'en' })` → "Meskerem 1, 2019 E.C.".
  - `formatNumber(1234567.5, { locale: 'en' })` → "1,234,567.5".
  - `formatRelative(now − 3 h)` → "3 hours ago".
- **Edge cases:**
  - Pagume 6 exists only in Ethiopian leap years (`year % 4 === 3`): 2015 E.C. was one (2023-09-11 = Pagume 6, 2015) and 2019 E.C. is one (2027-09-11 = Pagume 6, 2019); 2018 E.C. is not.
  - New Year falls on 11 September, or 12 September in the Gregorian year before a Gregorian leap year (e.g. 2027-09-12 = Meskerem 1, 2020).
  - Year offset: from Meskerem 1 to 31 December the Ethiopian year is the Gregorian year minus 7; from 1 January to the day before Meskerem 1 it is minus 8. Tests cover both sides of 1 January and of Meskerem 1.
  - Invalid `Date` → `formatDate` returns an empty string and logs in dev (never throws in render).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/dates/ethiopian-calendar.ts` | New | Converter, validation, month keys | T7 |
| `packages/shared/src/dates/index.ts` | New | Re-exports | §2.5 `@ayoungvest/shared/dates` |
| `packages/shared/package.json` | Existing | `./dates` export | Package surface |
| `apps/web/src/shared/lib/format.ts` | New | Date, number, relative formatting | File table |
| `apps/web/src/shared/lib/useFormat.ts` | New | Bound formatters | Ergonomics for pages |
| `packages/shared/locales/en/common.json` | Existing (S03) | `dates.*` strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `packages/shared/src/dates/ethiopian-calendar.ts` | New | 75 |
| `packages/shared/src/dates/index.ts` | New | 4 |
| `packages/shared/package.json` | Modified | 3 |
| `apps/web/src/shared/lib/format.ts` | New | 70 |
| `apps/web/src/shared/lib/useFormat.ts` | New | 18 |
| `locales/en/common.json` | Modified | 20 |
| **Total** | | **~190** |

**6. Implementation steps**
1. Write `ethiopian-calendar.test.ts` first with known pairs: 2026-09-11 ↔ 1/1/2019 (T7); 2027-09-12 ↔ 1/1/2020; 2023-09-11 ↔ 13/6/2015 (Pagume 6); 2024-01-08 ↔ 4/29/2016 (Tahsas 29); 2000-01-01; a round-trip over every day from 1990 to 2100. As an independent oracle, compare with `Intl.DateTimeFormat('en-u-ca-ethiopic', …)` in Node (full ICU) for the same range.
2. Implement the converter until all pass; add the validation tests (`RangeError` cases).
3. Write `format.test.ts`: Gregorian `en` short/medium/long, Ethiopian with month name and era, numbers, relative thresholds, invalid date → empty string.
4. Implement `format.ts` and `useFormat.ts`; add the `dates.*` strings.
5. Run lint (no literal strings: patterns and month names come from JSON).

**7. Testing plan**
- **Unit (converter):** the known pairs above; the leap rule (`isEthiopianLeapYear(2015)` and `(2019)` are true, `(2018)` is false); round-trip for every day 1990–2100; agreement with the Intl `ethiopic` calendar for the same range; invalid inputs throw.
- **Unit (format):** each style; Ethiopian output matches "Meskerem 1, 2019 E.C."; `formatRelative` boundaries (59 s, 60 s, 23 h, 24 h, 7 days → date); invalid date.
- **Regression risk:** time-zone shifts around midnight (a UTC date displayed in Addis Ababa, UTC+3). The converter takes a calendar date (`{ y, m, d }` from the local date), and the tests run with `TZ=Africa/Addis_Ababa` and `TZ=UTC`.

**8. Acceptance criteria**
- All converter tests pass, including 2026-09-11 = Meskerem 1, 2019 E.C. and Pagume 6 handling (T7).
- The converter agrees with Intl's `ethiopic` calendar for every day from 1990 to 2100.
- `formatDate`, `formatNumber` and `formatRelative` produce the outputs in §3 for `en`.
- `packages/shared` still has no runtime dependency except `zod`.

**9. Dependencies and integration**
- **Prerequisites:** S03 (translation files and `i18n.language`).
- **Contracts provided:** `@ayoungvest/shared/dates` (`toEthiopian`, `fromEthiopian`, `isEthiopianLeapYear`, `ETHIOPIAN_MONTH_KEYS`); web `formatDate`, `formatNumber`, `formatRelative`, `useFormat()`; the calendar preference source (`session.user.calendar`).
- **Downstream:** every page that shows dates (P1.3 profile, P1.6 projects, P1.10 opportunities); P1.3 (calendar chooser); P1.14 T17 (Ethiopian display verification); P2.7 (deadline dates).
- **Parallel:** yes, with S05.
- **Unresolved:** none (A-1 and A-2 confirmed 2026-10-26, D-204).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~253** added: `ethiopian-calendar.ts` 106, `format.ts` 69, `useFormat.ts` 37, `common.json` +24, `dates/index.ts` 10, `package.json` +5, `skeleton.tsx` +2/−1. Tests excluded.

**Founder decisions (2026-10-26, D-204)**
- **A-1:** `formatDate` stays in the web app; only the converter goes into `@ayoungvest/shared/dates`.
- **A-2:** Gregorian only until P1.3's preferences page.
- **Approved text with fixed spellings** (recorded in D-204):
  - format **"Meskerem 1, 2019 E.C."**;
  - months **Meskerem, Tikimt, Hidar, Tahsas, Tir, Yekatit, Megabit, Miyazya, Ginbot, Sene, Hamle, Nehase, Pagume**;
  - **"Gregorian"**, **"Ethiopian"**, **"just now"**.
- **Ge'ez-script month names** only with the reviewed Amharic translation (P2.11); listed under "Planned" in `docs/i18n/needs-human-review.md`.
- **Tests** around the Ethiopian New Year (11 and 12 September) and Pagume in leap and non-leap years. The grey skeletons are in this PR (D-203).

**Implementation notes (2026-10-26)**
- **Converter** (`packages/shared/src/dates`, export `@ayoungvest/shared/dates`): Julian Day Numbers, pure and dependency-free.
  - `gregorianToEthiopian` / `ethiopianToGregorian` work on `{ year, month, day }`.
  - `toEthiopian(date)` / `fromEthiopian(y, m, d)` use the `Date`'s local calendar day.
  - Also `isEthiopianLeapYear` (`year % 4 === 3`), `ethiopianMonthDays`, and `ETHIOPIAN_MONTH_KEYS` (`common:dates.ethiopianMonth.1–13`).
  - `RangeError` for month 0/14, day 0/31, non-integers, and Pagume 6 in a non-leap year.
  - **Bug found by the tests:** the first Ethiopian → JDN formula was 364 days off. Corrected to the standard `EPOCH + 365 + 365·(y−1) + ⌊y/4⌋ + 30·m + d − 31`.
- **Web** (`shared/lib/format.ts`, `useFormat.ts`):
  - `formatDate`: Gregorian via `Intl.DateTimeFormat` `dateStyle`; Ethiopian via the converter and `common:dates.ethiopianDate` ("{{month}} {{day}}, {{year}} {{era}}"). An invalid date returns `''` and warns in dev.
  - `formatNumber`: `Intl.NumberFormat`.
  - `formatRelative`: "just now" under 60 s; then minutes, hours and days via `Intl.RelativeTimeFormat` (`numeric: 'auto'`, so "yesterday"); from 7 days on, the date in the user's calendar.
  - `useFormat()` binds the language (`en-XA` formats as `en`) and the calendar from `session.user.calendar` (Gregorian unless the user's setting says Ethiopian; there's no chooser before P1.3).
- **Strings:** `common:dates.*` (format pattern, era, "just now", calendar names, 13 months, all as approved). The review list gains a "Planned (not shipped yet)" table for the Ge'ez month names.
- **Skeleton:** `bg-muted` (neutral grey) instead of `bg-accent` (D-203).
- **Tests:**
  - Converter (`packages/shared`, 18): 11 known pairs, including both New Year dates (11 and 12 Sept), Pagume 6 in 2015 and 2019, Pagume 5 in 2017, and both sides of 1 January; the leap rule; month lengths; invalid dates; **every day 1990–2100 against Node's ICU `ethiopic` calendar plus round-trip**; the `Date` wrappers in `Africa/Addis_Ababa` and `UTC` (runtime `TZ` switching verified on this machine).
  - Web (`format.test.ts` 9, `useFormat.test.tsx` 1): Gregorian styles, the Ethiopian format and New Year/Pagume cases, approved spellings, invalid dates, numbers, relative thresholds (59 s, 60 s, 3 h, 23 h, 24 h, 6 d, 7 d in both calendars), and the hook's Gregorian default.
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 135 + shared), test:tools, depcruise, build (`dist/dates/index.js` emitted), prod-bundle scan; Playwright 49 passed + 7 skipped by design; size 174.64 kB (unchanged, since no first-load page formats dates yet); audit body-parser only.
- **Screenshots:** isolated, on a throwaway page in a temporary folder (deleted, never committed): the formats and the grey skeleton, on mobile, desktop and desktop dark.

---

### PM0.3-S05 — App navigation and layouts

**1. Identity**
- **Feature:** the page frames and navigation every page plugs into:
  - `PublicLayout` (visitor header with logo, language switcher, theme toggle, sign-in and sign-up buttons; footer with legal links),
  - `AppLayout` (TopBar; desktop SideNav with the UI-01 items and a primary "Post a project" button; under 768 px a bottom tab bar with at most 5 items, a "Post a project" floating action button and a More sheet),
  - `AdminLayout` (admin frame with a link back to the app),
  - one source of nav items (`nav-items.ts`) with a `release` field so R2/R3 items stay hidden,
  - a light/dark/system theme toggle (your decision: TopBar and public header),
  - a skip link and keyboard-accessible navigation.
- **Value:** UI-01 and UI-02; the UI-04 theme switch; ACC-A-01 keyboard and focus. Later phases add a nav item by adding one entry.

**2. Traceability**
- **SRS:** UI-01, UI-02, UI-04 (theme toggle), UI-06 (layouts tolerate longer text), ACC-A-01 (keyboard, focus, labels, touch targets).
- **Plan tasks:** M0.3 T4. File table rows `src/app/layouts/{PublicLayout,AppLayout,AdminLayout}.tsx`, `src/app/nav/{TopBar,SideNav,BottomTabBar,MoreSheet,PostProjectButton}.tsx`, `src/app/nav/nav-items.ts`, `packages/shared/locales/en/legal.json`.
- **Inherited acceptance:**
  - T4: desktop side nav with "Home, Network, Marketplace, Opportunities, Messages (hidden R1), Notifications, Profile, plus 'Post a project' as the primary button"; mobile "bottom tab bar with at most 5 items: Home, Network, Marketplace, Opportunities, More. 'Post a project' is a floating action button. Notifications go in the top bar. Profile, Settings and the later items go in More." *Verify:* "a Playwright test at 360 px counts ≤ 5 tab items."
  - Plan tests: "E2E: … ≤ 5 bottom tabs, theme toggle, no axe violations."

**3. Scope**
- **Included:**
  - `src/app/routes.ts`: path constants used by nav and router: `/`, `/home`, `/network`, `/projects` (Marketplace), `/projects/new`, `/opportunities`, `/notifications`, `/profile`, `/settings`, `/sign-in`, `/sign-up`, `/legal/terms`, `/legal/privacy`, `/legal/conduct`, `/legal/ip`, `/admin` (A-11).
  - `src/app/nav/nav-items.ts`: `NavItem = { id, labelKey, path, icon, release: 'R1' | 'R2' | 'R3', placements: { side?, bottom?, top?, more? } }` and `CURRENT_RELEASE = 'R1'` (P2.1 replaces release gating with feature flags). R1 items: Home, Network, Marketplace, Opportunities, Notifications, Profile, Settings. Hidden items declared now with their release: Messages (R2), Mentors (R2), Lab (R3), Challenges (R3), Mentor (R3). `visibleNavItems(placement, release)` helper.
  - `TopBar`: logo wordmark (links to `/home`), Notifications link (bell icon with label), theme toggle, and on desktop the language switcher.
  - `SideNav` (≥ 768 px): the `side` items with icons and labels, active state via `NavLink` (`aria-current="page"`), and the "Post a project" primary button at the top.
  - `BottomTabBar` (< 768 px): the `bottom` items (Home, Network, Marketplace, Opportunities) plus a More tab; fixed to the bottom with safe-area padding; labels under icons; at most 5 items enforced by a runtime assertion in dev and a test.
  - `MoreSheet`: shadcn `Sheet` from the bottom listing the `more` items (Profile, Settings, and later releases' items), the language switcher and the theme toggle.
  - `PostProjectButton`: primary button (desktop SideNav) or a floating action button above the tab bar (mobile); links to `/projects/new`.
  - `ThemeToggle`: shadcn `DropdownMenu` with Light, Dark, System; accessible name "Theme".
  - `SkipLink`: "Skip to main content" focusing `<main id="main">`.
  - `PublicLayout`, `AppLayout`, `AdminLayout`: semantic landmarks (`header`, `nav` with labels, `main`, `footer`), an `<Outlet />` for the page, content padded so the tab bar never covers it.
  - Strings: `common:nav.*`, `common:theme.*`, `common:a11y.skipToContent`, and `packages/shared/locales/en/legal.json` (footer link labels for the four legal pages).
  - Icons from `lucide-react` (tree-shaken, added in S01).
- **Excluded:**
  - The route tree and guards (S06; layouts are built and tested with a `MemoryRouter` here).
  - The notification unread badge (P1.4).
  - The account/avatar menu content (P1.3).
  - Feature flags (P2.1).
  - Global search in the top bar (P1.9).
  - The offline notice (S09 adds it to the layouts).
- **Behavior after (verified in component tests and, after S06, in E2E):**
  - At 360 px: a bottom bar with exactly 5 tabs (Home, Network, Marketplace, Opportunities, More), a FAB, the bell in the TopBar; More opens a sheet with Profile and Settings.
  - At 1280 px: the side nav with the R1 items and the "Post a project" button; no bottom bar.
  - Messages, Lab, Mentors, Challenges and Mentor are nowhere in R1.
  - The theme toggle switches light/dark/system immediately.
- **Edge cases:**
  - Exactly 768 px uses the desktop layout (SRS: "narrower than 768 px" → bottom bar).
  - `en-XA` labels (40% longer) must not overflow tabs: labels truncate with an ellipsis and keep a `title`/accessible name (UI-06).
  - Keyboard: Tab order is skip link → top bar → nav → main; Escape closes the More sheet and returns focus to the More tab.
  - 200% zoom (ACC-A-01): at 1280 px CSS width × 200% zoom the viewport behaves like 640 px and switches to the mobile layout without loss of function.
  - Touch targets ≥ 44 px.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/app/routes.ts` | New | Path constants | Single source for nav and router |
| `apps/web/src/app/nav/nav-items.ts` | New | Items, release gating, helper | File table, UI-01 |
| `apps/web/src/app/nav/TopBar.tsx` | New | Logo, bell, theme, language | T4 |
| `apps/web/src/app/nav/SideNav.tsx` | New | Desktop nav | UI-01 |
| `apps/web/src/app/nav/BottomTabBar.tsx` | New | Mobile tabs (≤ 5) | UI-02 |
| `apps/web/src/app/nav/MoreSheet.tsx` | New | Overflow items | UI-02 |
| `apps/web/src/app/nav/PostProjectButton.tsx` | New | Primary action / FAB | UI-01 |
| `apps/web/src/app/nav/ThemeToggle.tsx` | New | Light/dark/system | UI-04, your decision |
| `apps/web/src/app/layouts/SkipLink.tsx` | New | Skip to content | ACC-A-01 |
| `apps/web/src/app/layouts/PublicLayout.tsx` | New | Visitor frame | File table |
| `apps/web/src/app/layouts/AppLayout.tsx` | New | Member frame | File table |
| `apps/web/src/app/layouts/AdminLayout.tsx` | New | Admin frame | File table |
| `packages/shared/locales/en/common.json` | Existing (S03) | `nav`, `theme`, `a11y` strings | C-7 |
| `packages/shared/locales/en/legal.json` | New | Footer link labels | File table |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `src/app/routes.ts` | New | 20 |
| `src/app/nav/nav-items.ts` | New | 50 |
| `src/app/nav/TopBar.tsx` | New | 45 |
| `src/app/nav/SideNav.tsx` | New | 50 |
| `src/app/nav/BottomTabBar.tsx` | New | 45 |
| `src/app/nav/MoreSheet.tsx` | New | 45 |
| `src/app/nav/PostProjectButton.tsx` | New | 25 |
| `src/app/nav/ThemeToggle.tsx` | New | 40 |
| `src/app/layouts/SkipLink.tsx` | New | 10 |
| `src/app/layouts/PublicLayout.tsx` | New | 40 |
| `src/app/layouts/AppLayout.tsx` | New | 35 |
| `src/app/layouts/AdminLayout.tsx` | New | 25 |
| `locales/en/common.json` | Modified | 22 |
| `locales/en/legal.json` | New | 8 |
| **Total** | | **~460** |

**6. Implementation steps**
1. Write `nav-items.test.ts` first: R1 visible items per placement; R2/R3 items hidden in R1 and visible when `CURRENT_RELEASE` is `'R3'`; bottom placement plus More ≤ 5 for every release value.
2. Implement `routes.ts` and `nav-items.ts`.
3. Write component tests (Testing Library + `MemoryRouter`) for `BottomTabBar` (5 tabs, active state), `MoreSheet` (opens, lists Profile and Settings, Escape restores focus), `SideNav` (items, "Post a project"), `ThemeToggle` (changes `resolvedTheme`), `SkipLink` (moves focus to `main`). Use a `matchMedia` mock for breakpoints where needed.
4. Implement the nav components and `ThemeToggle`, then the three layouts. Use CSS breakpoints (`md:` = 768 px) for showing SideNav vs BottomTabBar, so there is no JS layout flash.
5. Add the strings and `legal.json`.
6. Add the layout E2E cases to `e2e/shell.spec.ts`, written now and enabled when S06 makes the routes reachable (the dev session override is needed): ≤ 5 tabs at 360 px, side nav at 1280 px, theme toggle switches the `dark` class, More sheet keyboard flow, `en-XA` no horizontal overflow. Until S06, they run against a temporary test page that renders `AppLayout` in a `MemoryRouter` mounted only in the test build (removed in S06).
7. Run lint (no literal strings), tests and the axe-enabled E2E.

**7. Testing plan**
- **Unit:** nav item gating; ≤ 5 bottom items for every release; component behaviors above.
- **E2E (`mobile-chromium`):** exactly 5 tab items (T4 verify); FAB visible; bell in the top bar; More sheet lists Profile and Settings; no Messages/Lab/Mentors/Challenges/Mentor anywhere.
- **E2E (`desktop-chromium`):** side nav items in UI-01 order; "Post a project" button; no bottom bar.
- **E2E (both):** theme toggle switches light ↔ dark; skip link focuses main; axe passes; `en-XA` no horizontal overflow.
- **Accessibility:** nav landmarks labelled (`aria-label` from translations); `aria-current` on the active item.
- **Regression risk:** a later phase adding a 5th `bottom` item would push More out; the "≤ 5 for every release" unit test fails first.

**8. Acceptance criteria**
- At 360 px the bottom bar shows ≤ 5 items (exactly Home, Network, Marketplace, Opportunities, More), with "Post a project" as a FAB and Notifications in the top bar (T4).
- At 1280 px the side nav shows Home, Network, Marketplace, Opportunities, Notifications, Profile and the "Post a project" button; Messages is hidden in R1.
- The theme toggle offers Light, Dark and System and applies the choice immediately and after reload.
- The More sheet is fully keyboard operable; the skip link works; axe reports no serious or critical violations.

**9. Dependencies and integration**
- **Prerequisites:** S01 (tokens, `Sheet`, `DropdownMenu`, `Button`, `ThemeProvider`), S03 (strings, `LanguageSwitcher`).
- **Contracts provided:** `routes.ts` path constants; `nav-items.ts` (`NavItem`, `release`, placements, `CURRENT_RELEASE`); the three layouts with `<Outlet />` and `<main id="main">`; `ThemeToggle`.
- **Downstream:** S06 (mounts layouts), S09 (offline notice in layouts), S10 (landing in `PublicLayout`), S11 (gallery); every UI phase (plan §12: "nav items added per phase"); P2.1 (adds `flag`); P1.4 (unread badge on the bell).
- **Parallel:** yes, with S04.
- **Unresolved:** none (A-11 confirmed 2026-10-25, D-197).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-25, D-197)**
- **Routes (A-11):** confirmed as listed. `/dev/components` exists only in dev/test builds, never in production. `/admin/*` will require admin auth later (guards come in S06; admin auth in P1.x).
- **Footer legal links:** left out of the UI until the real pages pass legal review (M0.4); kept in the nav config, disabled.
- **Sign in / Sign up:** hidden until P1.1; kept in the nav config, disabled.
- **Public text approved:** the "AyoungVest" text wordmark (until the M0.4 brand work); nav labels Home, Network, Marketplace, Opportunities, Notifications, Profile, Settings, More, Post a project; theme Light, Dark, System; "Skip to main content". **"Marketplace" must never imply buying or selling investments before legal review.**
- **react-router 8.4.0** (newest version more than 7 days old; 8.5.0 was 6 days old).
- Build S05 with mobile and desktop screenshots; ask before merging.

**Split into two PRs (founder, 2026-10-26, D-198)**
- **Why:** built, S05 came to **~663 LOC**, against the ~460 estimate and the 500 cap: ~624 production plus the 39-line temporary layout test page.
  - Above the estimate because of the disabled sign-in/up and legal entries (D-197), the later-release paths, translated accessible names, and the 768 px / safe-area handling.
  - `nav-items.ts` was compacted with a helper (214 → 101 lines) before the split.
- **PR A (`slice/pm0.3-s05a`, ~241 LOC):**
  - `routes.ts` (A-11 paths, plus proposed paths for later-release items, not routed in R1);
  - `nav-items.ts` (`NavItem` with `placements`, `release` and `disabled`; `CURRENT_RELEASE`; `visibleNavItems`; sign-in/up and legal entries declared but disabled);
  - `ThemeToggle`, `SkipLink`;
  - `common:nav.*`, `common:theme.*`, `common:a11y.*`, `legal.json`;
  - react-router **8.4.0** (new transitive packages `cookie-es` 3.1.1 and `@remix-run/route-pattern` 0.22.1, both months old);
  - test helper `src/test/render-app.tsx`.
  - **Tests:** nav-item gating per placement and release, ≤ 5 bottom tabs for every release, disabled entries never shown, every label key exists in `en`, unique ids; ThemeToggle (name, 44 px, Light/Dark/System, applies and stores Dark); SkipLink (focuses main, URL unchanged).
  - **Results (local):** lint, typecheck, format, unit tests (web 35), test:tools, depcruise, build; Playwright 14/14 (nothing mounted yet). `npm audit` shows body-parser only.
  - **Notes for PR B:** lucide icons are `aria-hidden` by default, so no extra attribute is needed. String arguments inside JSX trip the i18n lint rule, so nav-item lookups are computed before `return`.
- **PR A merged (2026-10-26):** #41, CI 11/11, founder-approved; merged as `1950a4f`.
- **Founder answers (2026-10-26):**
  - **Cut-off tab labels at 360 px** ("Marketpla…", "Opportuni…"): first try fitting them with layout only (slightly smaller font, never below 12 px; less padding). If they still don't fit, propose shorter mobile-only labels for approval, without changing the wording on my own.
  - **Approved:** "Admin" and "Back to app"; Settings only in the mobile More sheet until P1.3.
  - **Dependabot #39:** leave it until PR B merges, then review it under the 7-day rule and report which updates are eligible.
  - **"Opportunities" tab label (second answer):** keep the word. Gain the missing 1–4 px with slightly tighter letter-spacing on bottom-bar labels only (about −0.02em to −0.03em), font staying 12 px. Check it fits at 360 px both normal and active (bold), and still reads well. If it still doesn't fit, keep the cut-off; no new label.
  - **Issue #40 (second answer):** add a comment linking D-183 and leave it open (done 2026-10-26). The body-parser upgrade PR's description must contain "Fixes #40".
  - **Issue #40:** report what it is before touching it. It's the automatic "Weekly security audit failed" issue (2026-10-26) for the known body-parser advisory (D-183).
- **Tab-label result (2026-10-26):** bottom tabs have no side padding and `tracking-[-0.03em]`; the font stays 12 px.
  - **At 360 px (tab 72 px), exact text widths:** "Marketplace" 61.30 px; "Opportunities" 68.58 px normal, 71.31 px active (bold).
  - **Why −0.03em:** at −0.025em the bold active "Opportunities" was 72.09 px, cut off by a sliver.
  - **Fallback:** on devices whose font is wider, the ellipsis applies, as the founder specified.
  - **Test:** a Playwright test (phone project) checks that no bottom-tab label is cut off at 360 px, with Home, Marketplace and Opportunities each active.
  - **Results (local):** lint, typecheck, format, unit tests (web 41), test:tools, depcruise, build; Playwright 34 passed + 6 skipped by design; size 132.14 kB (production).
  - **PR #42, first CI run:** everything passed except the new cut-off test. On CI's Linux Chromium the fallback system font is wider: "Opportunities" measured **77.20 px** in the 72 px tab, even when not active (68.58 px locally with Windows' Segoe UI). The app uses each device's system font (`system-ui`), so whether the label fits depends on the device: Roboto on Android, San Francisco on iOS. Asked the founder what the test should check (2026-10-26).
  - **Founder decision (2026-10-26): strict for Marketplace only.**
    - "Marketplace" (and the short labels Home, Network, More) must never be cut off at 360 px.
    - "Opportunities" must either fit or show a clean ellipsis (`text-overflow: ellipsis`, no overflow outside the tab), with its full name kept in the link's tooltip (`title`) and accessible name.
    - No CI change; the test doesn't claim Opportunities fits on phones.
- **PR B (`slice/pm0.3-s05b`, on top of A, ~420 LOC):** TopBar, SideNav, BottomTabBar, MoreSheet, PostProjectButton, the three layouts, the `LanguageSwitcher` phone tweak (label screen-reader-only below 640 px), the temporary `/__layouts` test page (dev/test builds only, removed in S06), the layout E2E tests and screenshots.
- **PR B merged (2026-10-26):** #42. The second CI run passed 11/11 with the revised label test; 12 screenshots attached; founder-approved. Merged as `8f1295c`; S05 branches deleted (local and remote). S05 is complete.
- **Dependabot #39 review (2026-10-26, not merged; founder asked for the list first):** all 10 updates are more than 7 days old:
  - `@sentry/node` 11.8.0 (10.9 d), `bullmq` 6.3.17 (7.4 d), `nodemailer` 10.1.7 (7.5 d);
  - `lucide-react` 1.59.0 (9.1 d), `react`/`react-dom` 19.3.1 (11.6 d), `shadcn` 4.22.1 (7.6 d);
  - `@eslint-react/eslint-plugin` 5.28.1 (8.7 d), `eslint` 10.13.0 (9.7 d), `vitest` 5.0.5 (10.7 d).
  - All 29 package versions the lockfile adds are also more than 7 days old. Its CI passed 11/11, but against `main` before S05 merged, so it needs a rebase and a fresh CI run before any merge.

---

### PM0.3-S06 — Routing, access guards and route placeholders

**1. Identity**
- **Feature:** a complete route tree for R1. Public routes render in `PublicLayout`; member routes are protected by `RequireAuth` and render in `AppLayout`; admin routes are protected by `RequireRole('admin')` and load as a separate lazy chunk in `AdminLayout`; `/projects` and `/opportunities` choose the layout by session state. Every route that a later phase implements renders one shared, translated "Coming soon" page; unknown paths render a NotFound page. `useSession()` returns a visitor stub until P1.1, with a **dev/test-only** override (`VITE_DEV_SESSION=member|admin`) that is compiled out of production builds and checked in CI.
- **Value:** UI-01 (every nav item leads somewhere), PERF-04 (route-level code splitting), and a place for each later phase to plug in its page by replacing one route element. The guards give UX only; server enforcement stays in the API (C-1, FD-4).

**2. Traceability**
- **SRS:** UI-01, PERF-04 (code splitting); C-1 context (client guards are UX; enforcement is server-side).
- **Plan tasks:** M0.3 T3. File table rows `src/app/router.tsx`, `src/app/providers.tsx` (QueryClientProvider), `src/shared/api/keys.ts` (session key). Plan §2.3 (route-level code splitting; `admin/*` separate chunk).
- **Inherited acceptance:**
  - T3: "Write the router with the `RequireAuth` and `RequireRole` guards. Both read `useSession()`, which is a stub until P1.1 and returns visitor."

**3. Scope**
- **Included:**
  - `src/features/auth/useSession.ts`: a TanStack Query hook on key `keys.session()` whose query function returns `{ user: null, csrfToken: null }` (the P1.1 `GET /auth/session` shape). Types match P1.1's `SessionUser = { id, email, displayName, emailVerified, roles, status, locale, calendar }`. P1.1 replaces only the query function.
  - Dev/test override (your decision): only when `import.meta.env.MODE !== 'production'`, the stub returns a fake member or admin. The value comes from `VITE_DEV_SESSION`, and can be overridden at runtime from `localStorage['av:dev-session']` (`visitor | member | admin`) so one test build serves all E2E cases (A-3). The whole branch sits inside a static `MODE` check so Vite removes it from production bundles.
  - `src/app/guards/RequireAuth.tsx`: visitor → `<Navigate to="/sign-in?next=<current path>" replace />`; while the session query is loading → layout skeleton.
  - `src/app/guards/RequireRole.tsx`: member without the role → NotFound page (A-7, mirrors the API's concealment rule in plan §1.4).
  - `src/app/layouts/AdaptiveLayout.tsx`: `AppLayout` for members, `PublicLayout` for visitors (used by `/projects` and `/opportunities`; plan P1.10: "Public pages in `PublicLayout` when signed out").
  - `src/app/router.tsx` (`createBrowserRouter`):
    - `PublicLayout`: `/` (visitor landing; members are redirected to `/home`), `/sign-in`, `/sign-up`, `/legal/:doc`.
    - `AdaptiveLayout`: `/projects`, `/opportunities`.
    - `RequireAuth` → `AppLayout`: `/home`, `/network`, `/notifications`, `/profile`, `/settings`, `/projects/new`.
    - `RequireAuth` → `RequireRole('admin')` → lazy `AdminLayout`: `/admin/*`.
    - `*` → NotFound.
    - Every page except NotFound is the "Coming soon" page for now (`/` too, until S10).
  - `src/shared/components/ComingSoonPage.tsx`: title from the route's nav label or a page key, the text "This part of AyoungVest is coming soon", and a link home; sets page metadata.
  - `src/shared/components/NotFoundPage.tsx`: translated 404 with a link home.
  - `src/shared/components/PageMeta.tsx`: renders `<title>` and `<meta name="description">` with React 19 document metadata, from translation keys (`common:meta.*`); title format "Page — AyoungVest".
  - `src/shared/api/keys.ts`: the query key factory with `session()` (S07 adds more).
  - `providers.tsx`: `QueryClientProvider` (a plain `QueryClient`; S07 sets defaults); the session hook passes `user.locale` to the i18n detector hook point from S03.
  - `main.tsx`: `RouterProvider`.
  - `tools/ci/check-web-prod-bundle.mjs`: scans `apps/web/dist/**/*.js` for the dev-only markers (`av:dev-session`, `VITE_DEV_SESSION`, `__AV_DEV_ONLY__`, `en-XA`) and fails if any is present; run in the CI `build` job after `vite build`.
  - Remove the temporary S05 test page and switch S05's E2E cases to the real routes with the override.
- **Excluded:**
  - Real sign-in, sign-up, legal and feature pages (P1.1–P1.13).
  - `RequireVerified` (P1.1 adds it when ACC-03 applies).
  - API calls (S07).
  - The dev gallery route (S11 adds it under the same dev-only mechanism).
- **Behavior after:**
  - As a visitor (production build): `/home` → redirected to `/sign-in?next=%2Fhome`, which shows "Coming soon" in `PublicLayout`; `/admin` → sign-in redirect; `/projects` → "Coming soon" in `PublicLayout`; `/nope` → NotFound.
  - In dev with `VITE_DEV_SESSION=member`: `/` → `/home` with `AppLayout`; `/admin` → NotFound; with `admin`: `/admin` loads the admin chunk.
  - The production bundle contains none of the dev markers; the admin code is in `assets/lazy/`.
- **Edge cases:**
  - `next` must be a same-origin path (starts with `/`, not `//`); anything else is dropped (open-redirect guard for P1.1's sign-in page to reuse).
  - Deep links reload correctly on Vercel (SPA fallback from PM0.1-S07).
  - The lazy admin chunk failing to load (offline) → route error element with retry (React Router `errorElement` using a minimal translated message; the full `ErrorState` comes in S08 and replaces it).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/auth/useSession.ts` | New | Session stub, override, types | T3 |
| `apps/web/src/app/guards/RequireAuth.tsx` | New | Auth guard (UX) | T3 |
| `apps/web/src/app/guards/RequireRole.tsx` | New | Role guard (UX) | T3 |
| `apps/web/src/app/layouts/AdaptiveLayout.tsx` | New | Layout by session | Public/member pages |
| `apps/web/src/app/router.tsx` | New | Route tree | File table |
| `apps/web/src/shared/components/ComingSoonPage.tsx` | New | Shared placeholder page | Your decision |
| `apps/web/src/shared/components/NotFoundPage.tsx` | New | 404 | Routing |
| `apps/web/src/shared/components/PageMeta.tsx` | New | Title and description | T9 groundwork |
| `apps/web/src/shared/api/keys.ts` | New | Query key factory | File table |
| `apps/web/src/app/providers.tsx`, `src/main.tsx` | Existing | QueryClientProvider, RouterProvider | Wiring |
| `tools/ci/check-web-prod-bundle.mjs` | New | Dev-marker scan of the prod build | Your decision (CI check) |
| `.github/workflows/ci.yml` | Existing | Run the scan in `build` | CI |
| `packages/shared/locales/en/common.json` | Existing | `comingSoon`, `notFound`, `meta` strings | C-7 |
| `apps/web/package.json` | Existing | `react-router`, `@tanstack/react-query` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `src/features/auth/useSession.ts` | New | 55 |
| `src/app/guards/RequireAuth.tsx` | New | 25 |
| `src/app/guards/RequireRole.tsx` | New | 20 |
| `src/app/layouts/AdaptiveLayout.tsx` | New | 12 |
| `src/app/router.tsx` | New | 90 |
| `src/shared/components/ComingSoonPage.tsx` | New | 28 |
| `src/shared/components/NotFoundPage.tsx` | New | 22 |
| `src/shared/components/PageMeta.tsx` | New | 15 |
| `src/shared/api/keys.ts` | New | 10 |
| `providers.tsx`, `main.tsx` | Modified | 14 |
| `tools/ci/check-web-prod-bundle.mjs` | New | 35 |
| `.github/workflows/ci.yml` | Modified | 5 |
| `locales/en/common.json` | Modified | 16 |
| `package.json` | Modified | 3 |
| **Total** | | **~350** |

**6. Implementation steps**
1. Write `useSession.test.ts`: default visitor; `MODE=test` with `av:dev-session=member` → member user; production mode → always visitor even with the storage key set (test by importing the module under a mocked `import.meta.env`).
2. Write guard tests: visitor → redirect with a safe `next`; member without `admin` → NotFound; admin → children.
3. Implement `useSession`, the guards, `AdaptiveLayout`, `keys.ts`.
4. Implement `ComingSoonPage`, `NotFoundPage`, `PageMeta` and their strings.
5. Write `router.test.tsx` (`createMemoryRouter` with the real route objects): each route renders the expected layout and page for visitor, member and admin.
6. Implement `router.tsx`, mount it in `main.tsx`, add `QueryClientProvider`.
7. Write `check-web-prod-bundle.mjs` and its `node:test` (fixture dist with and without a marker); add it to the CI `build` job.
8. Switch S05's layout E2E cases to real routes using `page.addInitScript(() => localStorage.setItem('av:dev-session', 'member'))`; add routing E2E cases (§7). Delete the temporary S05 test page.

**7. Testing plan**
- **Unit:** session stub and override (dev/test vs production); guards; `next` sanitization (`//evil.com`, `https://evil.com`, `/home?x=1` kept).
- **Unit (`router.test.tsx`):** route × session matrix (visitor/member/admin) → layout and page.
- **Unit (`check-web-prod-bundle`):** a fixture file containing `av:dev-session` → exit 1 naming the file; a clean fixture → exit 0.
- **E2E:** visitor `/home` → `/sign-in?next=%2Fhome` "Coming soon"; member `/` → `/home`; member `/admin` → NotFound; admin `/admin` → admin layout; `/nope` → NotFound; reload on a deep link works; axe passes on each page.
- **Build:** the production build has an admin chunk under `assets/lazy/` and passes the marker scan.
- **Regression risk:** P1.1 replacing the query function must keep the override out of production; the CI scan keeps guarding it.

**8. Acceptance criteria**
- Every nav item and landing link target resolves to a page ("Coming soon" or real), never to NotFound.
- Visitors are redirected from member and admin routes to `/sign-in?next=…`; members cannot see admin routes.
- With the dev override set to `member` in a dev or test build, the full `AppLayout` is browsable; in the production build the override has no effect and the marker scan passes.
- The admin route code is a separate lazy chunk (not counted by size-limit).

**9. Dependencies and integration**
- **Prerequisites:** S05 (layouts, `routes.ts`); S03 (strings); S02 (E2E harness).
- **Contracts provided:**
  - `useSession()` and the session data shape (P1.1 replaces the query function; P1.3 reads `locale`/`calendar`).
  - `RequireAuth` (with the `next` rule), `RequireRole(role)`.
  - The route tree: later phases replace a route's element (`ComingSoonPage` → real page) or add routes.
  - `ComingSoonPage`, `NotFoundPage`, `PageMeta`.
  - `keys.ts` with `session()`.
  - The dev-only mechanism (`MODE !== 'production'`) and the CI marker scan, reused by S11.
- **Downstream:** S07 (401 handling, CSRF from the session cache), S10 (replaces `/`), S11 (dev route), P1.1 (sign-in/up, session), every UI phase.
- **Parallel:** no; S07 and S10 need it.
- **Unresolved:** none (A-3 and A-7 confirmed 2026-10-26, D-199; A-11 in D-197).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-26, D-199)**
- **A-3:** the role override exists only in dev/test builds, with a test proving it's absent from the production build.
- **A-7:** non-admins get "Page not found" on admin pages.
- **Public text approved:**
  - "Coming soon" page: page name as title, "This part of AyoungVest is coming soon", "Go to home"; no dates.
  - "Page not found" page: "Page not found", "We couldn't find this page.", "Go to home".
  - Tab titles: "Page name — AyoungVest".
  - **Default page description, exactly:** "AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia." No numbers, no features that aren't live, no claims.
- **Sign-in:** member pages redirect visitors to `/sign-in?next=…`, which shows "Coming soon" until P1.1, with no temporary redirect code.
- **Legal routes** return "Page not found" until the real pages pass legal review (M0.4), consistent with the hidden footer links (D-197). This changes the spec's `/legal/:doc` → "Coming soon".
- **@tanstack/react-query:** the newest version eligible under the 7-day rule.
- Split S06 if it goes over 500 LOC; include screenshots; ask before merging.
- **Dependabot #39 (same day):** approved to merge after a rebase onto `main` and CI 11/11. Any new lint findings are fixed in the same PR, and the audit must show body-parser only.

**Implementation notes (2026-10-26)**
- **Versions:** `@tanstack/react-query` **5.104.4**, the newest version more than 7 days old (published 2026-10-17; 5.104.5 is too new). `@tanstack/query-core` 5.104.4 is from the same day. `npm audit` shows body-parser only.
- **Session:**
  - `useSession()` is a TanStack Query hook on `keys.session()`. `fetchSession()` returns the visitor shape `{ user: null, csrfToken: null }`; P1.1 replaces only that function.
  - **Dev override:** in dev/test builds only, `fetchSession` loads `dev-session.ts` through a dynamic import behind a build-time `MODE` check, so a production build has neither the branch nor the chunk.
  - The override reads `localStorage['av:dev-session']`, then `VITE_DEV_SESSION` (`visitor`, `member` or `admin`; anything else means visitor).
- **Guards:**
  - `RequireAuth`: a visitor goes to `/sign-in?next=<path>` through `signInPath`/`safeNextPath`, which drop `//…`, `/\…` and absolute URLs.
  - `RequireRole('admin')`: a member sees "Page not found" inside `AppLayout` (A-7).
  - `VisitorOnly`: members on `/` go to `/home`.
  - `AdaptiveLayout`: the member or visitor frame by session; used by `/projects`, `/opportunities` and the catch-all.
  - `AppLayout` and `PublicLayout` accept optional `children`, so a guard can show its fallback page inside a frame.
- **Routes** (`router.tsx`, `createBrowserRouter`):
  - visitor frame: `/` (landing, "Coming soon" until S10), `/sign-in`, `/sign-up` ("Coming soon" until P1.1, D-199);
  - adaptive: `/projects`, `/opportunities`, `*` → "Page not found";
  - member: `/home`, `/network`, `/notifications`, `/profile`, `/settings`, `/projects/new`;
  - admin: `/admin` (+ children), a lazy `AdminLayout` chunk under `assets/lazy/`.
  - **Legal paths have no route**, so they are "Page not found" (D-199; this changes the spec's `/legal/:doc` → "Coming soon").
  - A minimal `RouteError` (title plus "Try again") until S08's ErrorState.
- **Pages:** `ComingSoonPage(titleKey)`, `NotFoundPage`, `PageMeta`.
  - `PageMeta` sets `document.title` ("Page name — AyoungVest") and renders the default description through React 19 metadata.
  - The static `<title>` stays in `index.html` as the fallback before JavaScript runs. Removing it made the no-JavaScript theme tests fail axe's document-title rule, and React 19's hoisted `<title>` would come second, so the browser would ignore it.
- **Wiring:** `providers.tsx` adds `QueryClientProvider` (plain client; S07 sets defaults) and `SessionLocale`, which passes `user.locale` to the S03 detector only when it changes. `main.tsx` mounts `RouterProvider`. `App.tsx`/`App.test.tsx` and the temporary `/__layouts` page are removed, along with the unused `placeholder.status` string.
- **CI:** `tools/ci/check-web-prod-bundle.mjs`, run in the `build` job after `npm run build`, scans `apps/web/dist/**/*.js` for `av:dev-session`, `VITE_DEV_SESSION`, `__AV_DEV_ONLY__` and `locales/en-XA/`.
  - `en-XA` alone is the pseudo-locale's name constant and allowed; the spec listed it, but the production bundle legitimately contains it (found in S03).
  - 4 `node:test` cases.
  - Checked by hand: a test-mode build fails the scan (it names the dev-session chunk and the pseudo files); the production build passes.
- **Strings:** `meta.title`, `meta.description` (exactly the approved text), `comingSoon.text`, `notFound.*`, `actions.goHome`. **Not yet approved:** `routeError.title` "This page couldn't load." and `actions.retry` "Try again" (the error fallback; flagged in the PR).
- **Tests:**
  - Unit: session stub, override and production mode; `next` sanitization; a route × session matrix (`router.test.tsx`, 20 cases) including the lazy admin chunk and the tab title/description.
  - E2E: S05's layout tests now use the real routes with `addInitScript` setting the override. New `routing.spec.ts`: visitor redirect with `next`, legal/unknown → not found, member `/` → `/home`, member `/admin` → not found, admin `/admin`, every side-nav item resolves, deep-link reload.
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 74), test:tools (incl. the 4 new), depcruise, build, bundle scan, vite-env check; Playwright **47 passed + 7 skipped by design**.
  - **Size: 193.14 kB** gzipped of 250 kB, up from 132 kB because the router, react-query and the layouts now load on the first page.
- **Actual LOC:** **~451** added / 85 removed: `router.tsx` 81, `check-web-prod-bundle.mjs` 52, `dev-session.ts` 39, `useSession.ts` 35, `ComingSoonPage.tsx` 23, `NotFoundPage.tsx` 21, `providers.tsx` +20/−12, `RequireRole.tsx` 20, `RequireAuth.tsx` 18, `SessionLocale.tsx` 18, `next-path.ts` 17, `RouteError.tsx` 17, `AdaptiveLayout.tsx` 16, `PageMeta.tsx` 16, `common.json` +16/−3, `VisitorOnly.tsx` 14, the rest ≤ 8 each; tests excluded. Under 500, so no split.
- **Dependabot #39 merged (2026-10-26):** Dependabot didn't act on `@dependabot rebase`, so GitHub rebased the branch onto `main` (`gh pr update-branch --rebase`; no force-push by us). CI 11/11; no new lint findings; lockfile `npm audit` = body-parser only. Merged as `c8b40db`; CI on `main` passed. `main` was then merged into `slice/pm0.3-s06` (clean); local checks and Playwright passed again.
- **PR #43 merged (2026-10-26):** CI 11/11, rerun after merging `main`; 11 screenshots. Founder approved the merge, including the error-fallback strings "This page couldn't load." and "Try again". Merged as `760188b`; branch deleted. S06 is complete.
- **First-load bundle analysis (2026-10-26, founder asked for a report, no changes):**
  - **Method:** one production build with source maps into the session scratchpad; every byte of the first-load chunk attributed to its package or app folder; gzip shares scaled to the chunk's real gzip size. Figures are approximate (±10 %).
  - **The chunk:** 639 kB raw / ~189 kB gzip; size-limit reports 193.14 kB for `dist/assets/*.js`. Lazy and not counted: the admin frame, the translations and the Ethiopic font.
  - **Gzip shares:**

    | Part | Share |
    |---|---|
    | React (react-dom, react, scheduler) | ~62 kB |
    | Radix UI primitives, incl. floating-ui and scroll lock | ~46 kB (Select ~6, Menu ~3, floating-ui ~8, Dialog ~1.6, rest shared) |
    | react-router | ~27 kB |
    | i18next + react-i18next | ~15 kB |
    | TanStack Query | ~9 kB |
    | sonner (toasts, mounted but unused until later phases) | ~8 kB |
    | tailwind-merge / clsx / cva | ~8 kB |
    | Our own code (all of `src/`) | ~9 kB |
    | lucide icons | ~4 kB |

  - **Visitors vs members:** visitors already use most of the Radix code, because the language switcher (Select) and the theme toggle (DropdownMenu) are in the public header. Making only the member frame lazy saves little.
  - **Options reported to the founder (not implemented):**
    - (A) load the toast library on first toast, ~8 kB;
    - (B) load the language switcher's and theme menu's Radix internals on first open, ~20–28 kB;
    - (C) lazy member frame (AppLayout, nav and Sheet/Dialog), ~4–6 kB for visitors;
    - (D) lazy TanStack Query: not recommended, since the session check runs on every page including the landing, and S07/P1.x build on it;
    - (E) lazy routes for every future page, as plan §2.3 already says: no saving now, but it stops growth;
    - (F) swapping React for Preact or dropping tailwind-merge: not recommended (compatibility risk, small gain).
    - A + B + C together: roughly 155–160 kB. Each estimate needs confirming with a real build.

---

### PM0.3-S07 — API client and same-site API proxy

**1. Identity**
- **Feature:** the web app talks to the API through one typed client. `apiFetch<T>()` always sends cookies, adds the `X-CSRF-Token` header on mutations when a token is in the session cache, parses the plan §2.1 error envelope into an `ApiError { code, status, message, details, requestId }`, and on 401 clears the session cache and redirects to sign-in when the current route requires auth. Error codes map to translated messages. TanStack Query gets sensible defaults (no retries on 4xx). In every environment the browser calls `/api/*` on its own origin: a Vite dev proxy locally, and a Vercel Edge Middleware in deployments that routes each web preview to the matching Render PR-preview API and `main` to the production API (your decisions).
- **Value:** first-party cookies and a single error contract for every feature (plan §1.6, §2.1); proven end to end on the preview before P1.1 needs sessions.

**2. Traceability**
- **SRS:** UI-03 (error states with translated messages), C-7 (error messages from translation files), C-2 (no secrets in the client: the API origin lives in the middleware's server env).
- **Plan tasks:** M0.3 T6. File table rows `src/shared/api/client.ts`, `src/shared/api/keys.ts`, `packages/shared/locales/en/errors.json`. Plan §1.6 (Vercel rewrite of `/api/*`, first-party cookies). PM0.1-S07 hand-off ("the `/api/*` rewrite … M0.3/P1.1").
- **Inherited acceptance:**
  - T6: "Write the API client, `ApiError` and the error-code → i18n message mapping (`errors` namespace)."
  - Plan tests: "Unit: … API client error parsing."

**3. Scope**
- **Included:**
  - `src/shared/api/api-error.ts`: `ApiError extends Error` with `code: ErrorCode | string`, `status`, `details`, `requestId`; `isApiError()`; a `NetworkError` for fetch failures and offline (`code: 'NETWORK_ERROR'`).
  - `src/shared/api/client.ts`: `apiFetch<T>(path, { method = 'GET', body, signal, schema? })`:
    - base URL `import.meta.env.VITE_API_BASE_URL ?? '/api/v1'`;
    - `credentials: 'include'`, `Accept: application/json`, JSON body with `Content-Type`;
    - `X-CSRF-Token` from `queryClient.getQueryData(keys.session())?.csrfToken` on `POST/PUT/PATCH/DELETE` when present;
    - success: returns `data` from `{ data }` (or the whole body for list responses with `nextCursor`); `204` → `undefined`; optional Zod `schema` validation of the response in dev and test only;
    - error: parses the envelope with `errorEnvelopeSchema` from `@ayoungvest/shared` (PM0.2-S03); a non-JSON or malformed error body → `ApiError('INTERNAL_ERROR', status)`;
    - 401: clears `keys.session()` and, if the current route is under `RequireAuth`, navigates to `/sign-in?next=…` (through a router reference registered by the app, so the client stays framework-light).
  - `src/shared/api/error-messages.ts`: `errorMessageKey(error)` → `errors:<CODE>` if the key exists, else `errors:INTERNAL_ERROR`; `NETWORK_ERROR` → `errors:NETWORK_ERROR`; `RATE_LIMITED` uses `Retry-After`/details for "Try again in {{seconds}} s".
  - `packages/shared/locales/en/errors.json`: messages for every M0.2 `ErrorCode` plus `NETWORK_ERROR` and `OFFLINE`.
  - `src/shared/api/query-client.ts`: `createQueryClient()` with `retry: (count, err) => !(isApiError(err) && err.status < 500) && count < 2`, `staleTime: 30_000`, `refetchOnWindowFocus: true`; mutations do not retry. Used by `providers.tsx`.
  - `src/shared/api/keys.ts`: extended with the factory pattern later phases follow (`keys.feature.list(params)`, documented in TSDoc).
  - `apps/web/vite.config.ts`: `server.proxy['/api'] → http://localhost:3000` (and `preview.proxy` the same, for E2E).
  - `apps/web/middleware.ts` (Vercel Routing Middleware, Edge runtime, `matcher: ['/api/:path*']`): computes the upstream origin — on `VERCEL_ENV=preview` with `VERCEL_GIT_PULL_REQUEST_ID`, `API_PREVIEW_ORIGIN_TEMPLATE` with `{pr}` replaced (default `https://ayoungvest-api-pr-{pr}.onrender.com`); otherwise `API_ORIGIN` — and rewrites the request there, preserving method, headers, body and the `Set-Cookie` response. Requests without a configured origin get a 502 JSON envelope (`code: 'UPSTREAM_UNAVAILABLE'`).
  - `apps/web/vercel.json`: keep the SPA fallback but exclude `/api/` from it.
  - Vercel project env (documented in `docs/runbooks/local-dev.md` previews section): `API_ORIGIN` (production), `API_PREVIEW_ORIGIN_TEMPLATE` (preview). These are server-side middleware variables, not `VITE_*`.
- **Excluded:**
  - Session fetching and CSRF issuance (P1.1).
  - Socket.IO proxying (P2.3 adds `/socket.io/*`).
  - SSE streaming routes (P3.10; plan §1.6 caveat).
  - Feature API modules (`features/<f>/api.ts`, each phase).
- **Behavior after:**
  - Locally, `apiFetch('/health')` from the browser reaches the API through the Vite proxy and returns `{ status: 'ok', … }`.
  - On a PR preview, the same call goes through the middleware to that PR's Render API; on `main`, to production.
  - A 404 response from the API yields `ApiError { code: 'ROUTE_NOT_FOUND', status: 404, requestId }`, and `errorMessageKey` returns a translated message.
- **Edge cases:**
  - Fetch rejected (offline, DNS) → `NetworkError`; aborted by `signal` → rethrown `AbortError` (TanStack Query handles cancellation).
  - A 401 on a public route (e.g. `/projects`) does not redirect.
  - The middleware must not buffer or alter `Set-Cookie` and must forward `X-Forwarded-For`/`X-Forwarded-Host`; the API's `TRUST_PROXY` hop count (PM0.2-S04) must account for it (risk R-1).
  - A web-only PR has no matching Render preview (Render creates previews per PR in the same repo, so a monorepo PR always has one; if the API preview is not up yet, the middleware returns the 502 envelope).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/shared/api/api-error.ts` | New | `ApiError`, `NetworkError` | T6 |
| `apps/web/src/shared/api/client.ts` | New | `apiFetch` | File table |
| `apps/web/src/shared/api/error-messages.ts` | New | Code → message key | T6 |
| `apps/web/src/shared/api/query-client.ts` | New | Query defaults | Error-aware retries |
| `apps/web/src/shared/api/keys.ts` | Existing (S06) | Factory pattern docs and helpers | File table |
| `packages/shared/locales/en/errors.json` | New | Error messages | File table |
| `apps/web/src/app/providers.tsx`, `src/app/router.tsx` | Existing | Use `createQueryClient`; register router for 401 redirects | Wiring |
| `apps/web/vite.config.ts` | Existing | Dev and preview proxy | Your decision |
| `apps/web/middleware.ts` | New | Edge proxy per environment | Your decision |
| `apps/web/vercel.json` | Existing (PM0.1-S07) | SPA fallback excludes `/api/` | Routing |
| `.env.example` | Existing | `VITE_API_BASE_URL=/api/v1` comment; middleware vars documented as Vercel-only | Env contract |
| `apps/web/package.json` | Existing | `@vercel/functions` (middleware helpers) | Dependency (A-8) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `src/shared/api/api-error.ts` | New | 30 |
| `src/shared/api/client.ts` | New | 85 |
| `src/shared/api/error-messages.ts` | New | 22 |
| `src/shared/api/query-client.ts` | New | 22 |
| `src/shared/api/keys.ts` | Modified | 6 |
| `locales/en/errors.json` | New | 22 |
| `providers.tsx`, `router.tsx` | Modified | 10 |
| `vite.config.ts` | Modified | 10 |
| `middleware.ts` | New | 45 |
| `vercel.json` | Modified | 5 |
| `.env.example`, `package.json` | Modified | 6 |
| **Total** | | **~265** |

**6. Implementation steps**
1. Write `client.test.ts` with a stubbed `fetch` (cases in §7). It fails.
2. Implement `api-error.ts`, `client.ts`, `error-messages.ts`, `query-client.ts`; add `errors.json`.
3. Write `errors-coverage.test.ts`: every `ErrorCode` from `@ayoungvest/shared` has an `errors:` key.
4. Wire the query client and the router reference; add the Vite proxy.
5. Write `middleware.test.ts` (unit, calling the exported function with synthetic `Request`s and env): preview with PR id → templated origin; production → `API_ORIGIN`; missing origin → 502 envelope; path and query preserved.
6. Implement `middleware.ts`; update `vercel.json`; set the two Vercel env vars (manual).
7. Add an E2E case (test build + `vite preview` with the proxy to a locally started API in CI is not available in the web-only E2E job): mock `/api/v1/health` with Playwright `route` and assert the client parses it; the real end-to-end check is manual on the preview (§8).

**7. Testing plan**
- **Unit (`client.test.ts`):** `credentials: 'include'` always; CSRF header on POST when the session cache has a token, absent on GET and when no token; `{ data }` unwrapped; 204 → `undefined`; envelope 404 → `ApiError` with code, status, `requestId`; non-JSON 502 → `INTERNAL_ERROR`; fetch rejection → `NetworkError`; abort → `AbortError`; 401 on an authed route clears the session and navigates with `next`; 401 on a public route does not navigate.
- **Unit:** retry policy (no retry on 404/422, up to 2 on 503 and network errors); every `ErrorCode` has a message.
- **Unit (`middleware.test.ts`):** origin selection and 502 fallback.
- **Manual (recorded in the PR):** on the PR preview, `fetch('/api/v1/health')` in the browser console returns the PR API's health JSON; a cookie set by the API is first-party (visible under the web origin).
- **Regression risk:** a later change to the envelope shape in M0.2/P1.x breaks parsing; the shared Zod schema makes the type change visible at compile time.

**8. Acceptance criteria**
- Locally, a browser call to `/api/v1/health` from the web app reaches the API through the Vite proxy.
- On a PR preview, `/api/v1/health` from the web origin returns the matching Render PR API's response; on `main`, the production API's.
- Error responses become `ApiError` objects with the server's `code` and `requestId`, and every M0.2 error code has a translated message.
- No API origin or secret appears in the client bundle (`vite-env` and the S06 marker scan pass; `API_ORIGIN` is not `VITE_`-prefixed).

**9. Dependencies and integration**
- **Prerequisites:** S06 (`keys.session()`, router, guards), S03 (`errors` namespace). **PM0.2-S03** (`ErrorCode`, `errorEnvelopeSchema` in `@ayoungvest/shared`). PM0.1-S07 (Render PR previews; the deployed API answers `/api/v1/health` since PM0.1-S02). *Manual:* Vercel env vars.
- **Contracts provided:** `apiFetch`, `ApiError`, `NetworkError`, `isApiError`, `errorMessageKey`; the query-key factory pattern; `createQueryClient` defaults; same-origin `/api/*` in every environment.
- **Downstream:** S08 (`ErrorState` messages), P1.1 (session query, CSRF), every feature `api.ts`, P2.3 (adds `/socket.io/*` to the middleware matcher).
- **Parallel:** yes, with S09 and S10.
- **Unresolved:** R-1 and R-2 (§10) are verified during this slice.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-26, D-200)**
- **Vercel:** build S07 with the Routing Middleware unit-tested, but don't connect Vercel (D-156 stays deferred).
  - The live preview check (§7 manual step, §8 second criterion) stays open until hosting is decided.
  - First the founder gets a short comparison of Vercel Pro, Cloudflare Pages and a Render static site: commercial-use terms, cost, PR previews, how the same-site `/api` proxy works, and the effect on TRUST_PROXY hops. It uses current official pricing pages, with sources.
- **Error messages:** draft all 15 (13 M0.2 codes, plus network and offline) in the PR for approval: plain, short, no blame, no technical codes shown to users.
- **TRUST_PROXY (D-196):** the fix waits until the web proxy is live, but the deadline stays: before any real users, regardless of hosting.
- **`@vercel/functions` 3.10.1:** approved. **Superseded by D-201:** 3.10.1 pulls in zod 4.1.11 (high advisory GHSA-mrhx-c7xc-m3w5) via `@vercel/oidc` → `@vercel/cli-config`, so it's pinned at **3.6.1** (no zod copy, same `rewrite()`; audit body-parser only). Founder rule: accept a newer `@vercel/functions` from Dependabot only if the audit stays clean.
- **Hosting comparison:** delivered in `docs/hosting/web-hosting-comparison.md` (2026-10-26).
- Ask before merging.

**Implementation notes (2026-10-26)**
- **Client** (`shared/api/client.ts`): `apiFetch<T>(path, { method, body, signal, schema })`.
  - **Requests:** base `VITE_API_BASE_URL ?? '/api/v1'`; `credentials: 'include'`; `Accept: application/json`; JSON body with `Content-Type`. `X-CSRF-Token` comes from the session cache on POST/PUT/PATCH/DELETE when present.
  - **Responses:** `{ data }` is unwrapped; list responses (`nextCursor`) are returned whole; 204 → `undefined`. An optional `schema` is checked in dev/test builds only.
  - **Errors:** an error envelope becomes `ApiError { code, status, message, details, requestId, retryAfterSec }`. A non-JSON or malformed body becomes `INTERNAL_ERROR` with the status and `X-Request-Id`. A rejected fetch becomes `NetworkError` (`OFFLINE` when `navigator.onLine` is false, else `NETWORK_ERROR`); an abort is rethrown.
  - **401:** resets `keys.session()` and calls the handler that `createAppRouter` registers. It redirects to `/sign-in?next=…` only when the current match is under the `RequireAuth` route (`handle.requiresAuth`), so public routes stay put.
- **Envelope check without Zod (deviation from §3, founder's bundle concern):** `isErrorEnvelope` mirrors `errorEnvelopeSchema`, so Zod stays out of the first load. A unit test runs 9 samples through both and requires the same verdict. First load 193.35 kB (+0.2 kB).
- **Messages** (`error-messages.ts`, `errors.json`): `errorMessage(error)` → `{ key, values }`, and `errorMessageKey` for the spec name.
  - Unknown codes and non-API errors get the general message; `RATE_LIMITED` with `Retry-After` uses the plural `RATE_LIMITED_RETRY_one/_other`.
  - **15 messages** (13 M0.2 codes, plus `NETWORK_ERROR` and `OFFLINE`) and one plural variant, **drafted for the founder's approval in the PR**. A test fails if any message contains a code-like token or a 3-digit status.
- **Query client** (`query-client.ts`): one shared `queryClient`. 4xx is never retried; 5xx and network errors are retried up to twice; `staleTime` 30 s; refetch on focus; mutations don't retry.
- **Keys:** `keys.ts` documents the per-feature factory pattern.
- **Proxy:**
  - `vite.config.ts` forwards `server.proxy` and `preview.proxy` `/api` to `http://localhost:3000`.
  - `middleware.ts`: `upstreamOrigin(env)` allows numeric PR ids only and http(s) origins only; `proxyToApi` rewrites with path and query, or answers 502 `UPSTREAM_UNAVAILABLE`. It uses `rewrite()` from `@vercel/functions/middleware` 3.6.1 (D-201).
  - `vercel.json`: SPA fallback `/((?!api/).*)`, and `x-vercel-enable-rewrite-caching: 0` for `/api/(.*)`. Vercel now caches external rewrites by default when upstream sends cache headers.
- **Env:** `.env.example` replaces `VITE_API_BASE_URL=http://localhost:3000`, which would have made calls cross-origin, with a commented `/api/v1` default and notes on the Vercel-only middleware variables. The runbook entry is in `deploy.md` §8; `local-dev.md` doesn't exist.
- **Local acceptance (2026-10-26):** with the API and web dev servers running, `http://localhost:5173/api/v1/health/live` → 200 `{"data":{"status":"ok"}}` through the Vite proxy. `/api/v1/nope` → 404 with the API's envelope (`ROUTE_NOT_FOUND`, `requestId`). `/api/v1/health` → 503 only because Docker (DB/Redis) was down.
- **Not done / open:**
  - The PR-preview check and first-party-cookie check: Vercel isn't connected (D-200).
  - The spec's E2E mock step (§6.7): no page calls the API yet; unit tests cover the client, and S08/P1.1 add UI callers.
  - R-1 (middleware proxying on Vercel) stays unverified.
- **Tests:** `client.test.ts` (18 incl. 9 envelope-agreement samples), `error-messages.test.ts` (6: coverage, mapping, rate-limit text, no codes, retry policy), `middleware.test.ts` (7).
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 106), test:tools, depcruise, build, bundle scan, vite-env check, no API origin in the client bundle; Playwright 47 passed + 7 skipped by design; audit body-parser only.
- **Actual LOC:** **~326** added: `client.ts` 119, `middleware.ts` 58, `api-error.ts` 31, `query-client.ts` 22, `error-messages.ts` 21, `errors.json` 19, `router.tsx` +18, `keys.ts` +11, config files +25, the rest ≤ 2. Tests excluded.
- **PR #44 merged (2026-10-26):** CI 11/11. The e2e job took 16 min, almost all in `playwright install --with-deps` (876 s, a slow apt mirror; the tests took 68 s). Founder approved the merge incl. the 15 error messages and confirmed the 3.6.1 interpretation (D-201). Merged as `b58128c`; branch deleted. S07 is complete apart from the hosted checks, which wait for the hosting decision.
- **Hosting follow-up (founder, 2026-10-26):** no decision yet, leaning towards Cloudflare Pages.
  - Cloudflare's official terms checked: commercial use is allowed on the free plan, but no card data may be processed on a free web property (§2.2.1(h)).
  - Per-PR preview work estimated: about ½ day via a GitHub Actions deploy, recommended.
  - Both are in `docs/hosting/web-hosting-comparison.md`. The secret-header approach is recorded as the planned TRUST_PROXY fix in D-196, replacing "TRUST_PROXY=3".
- **Bundle follow-up (same day):** options A (load the toast library on first toast) and B (load the language-switcher and theme-menu dropdown code on first open, keeping the first open fast and accessible) become a small slice after S07, verified with a real build. E (lazy routes for future pages) is the standing rule; C, D and F are skipped.

---

### PM0.3-S08 — Loading, empty and error states

**1. Identity**
- **Feature:** every list and page can show designed loading (skeleton), empty and error states with a retry action, through three components and a `QueryBoundary` helper that picks the right state for a TanStack Query result.
- **Value:** UI-03, and the plan's global DoD ("every new UI string … the page has loading, empty and error states"). Feature pages get all three states from one wrapper.

**2. Traceability**
- **SRS:** UI-03; ACC-A-01 (status announcements, focus on retry).
- **Plan tasks:** M0.3 T5. File table row `src/shared/components/states/{LoadingSkeleton,EmptyState,ErrorState}.tsx`. Plan §2.3 ("Every list and page renders `LoadingSkeleton`, `EmptyState` and `ErrorState` (with a Retry button that calls `refetch`)").
- **Inherited acceptance:**
  - T5: "Build the state components and a `QueryBoundary` helper that renders loading, error (with retry) and empty states for a query result. Add Storybook-free unit tests with Testing Library."
  - Plan tests: "Unit: … state components."

**3. Scope**
- **Included:**
  - `LoadingSkeleton`: variants `list` (n rows with avatar + two lines), `card` (grid of n cards), `detail` (header + paragraphs), `inline`; built from the shadcn `Skeleton`; container has `aria-busy="true"` and a visually hidden "Loading…" label; respects `prefers-reduced-motion`.
  - `EmptyState`: icon, `title`, `description`, optional `action` (button or link); text passed as already-translated strings or keys.
  - `ErrorState`: takes an `error` and `onRetry`; message from `errorMessageKey(error)` (S07); offline (`NetworkError` while `navigator.onLine === false`) shows the offline message; `role="alert"`; Retry button (44 px) calls `onRetry`; shows the `requestId` in small text when present ("Reference: …") so users can report it.
  - `QueryBoundary<T>`: props `query` (a `UseQueryResult` or infinite result), `isEmpty?(data)`, `skeleton` variant, `empty` (EmptyState props), `children(data)`; while `isPending` → skeleton; `isError` → `ErrorState` with `onRetry={query.refetch}`; empty → `EmptyState`; otherwise children. A background refetch error with existing data keeps the data and shows a toast instead of replacing the page.
  - Replace S06's minimal route `errorElement` with `ErrorState` (lazy chunk load failure → retry reloads the route).
  - Strings: `common:states.*` (loading, retry, reference, offline).
- **Excluded:**
  - Feature-specific empty-state copy and illustrations (each feature).
  - Infinite-scroll "load more" controls (P1.8 feed).
- **Behavior after:**
  - A query that is pending, fails, returns `[]`, or returns data renders the skeleton, the error with a working retry, the empty state, or the content.
- **Edge cases:**
  - Retry while already refetching → button disabled with a spinner, no double request.
  - An error object that is not an `ApiError` → generic message.
  - Very long `en-XA` strings wrap without overflow.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/shared/components/states/LoadingSkeleton.tsx` | New | Skeleton variants | UI-03 |
| `apps/web/src/shared/components/states/EmptyState.tsx` | New | Empty state | UI-03 |
| `apps/web/src/shared/components/states/ErrorState.tsx` | New | Error with retry | UI-03 |
| `apps/web/src/shared/components/states/QueryBoundary.tsx` | New | State selection for a query | T5 |
| `apps/web/src/app/router.tsx` | Existing (S06) | Route `errorElement` uses `ErrorState` | Consistency |
| `packages/shared/locales/en/common.json` | Existing | `states.*` strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `LoadingSkeleton.tsx` | New | 40 |
| `EmptyState.tsx` | New | 28 |
| `ErrorState.tsx` | New | 40 |
| `QueryBoundary.tsx` | New | 45 |
| `router.tsx` | Modified | 4 |
| `locales/en/common.json` | Modified | 8 |
| **Total** | | **~165** |

**6. Implementation steps**
1. Write Testing Library tests for each component and `QueryBoundary` (cases in §7) with a real `QueryClient` and controlled query functions. They fail.
2. Implement the three components, then `QueryBoundary`.
3. Replace the route `errorElement`.
4. Add strings; run lint and tests.

**7. Testing plan**
- **Unit:** skeleton variants render the requested count and `aria-busy`; EmptyState renders title, description and action; ErrorState shows the mapped message, the `requestId`, the offline message when offline, and calls `onRetry` once per click (disabled while refetching).
- **Unit (`QueryBoundary`):** pending → skeleton; error → ErrorState and Retry triggers `refetch` (the query function is called again); `[]` with `isEmpty` → EmptyState; data → children; background refetch error with data → content stays and a toast appears.
- **Accessibility:** `role="alert"` on errors; the retry button has an accessible name.
- **Regression risk:** feature pages bypassing `QueryBoundary`; the global DoD and review cover it.

**8. Acceptance criteria**
- `QueryBoundary` renders the correct state for pending, error, empty and success, and Retry re-runs the query.
- Error messages come from the `errors` namespace and show the request ID when available.
- All component tests pass. Axe runs in E2E only (plan §2.6), so these states are scanned once S11 shows them in the gallery.

**9. Dependencies and integration**
- **Prerequisites:** S07 (`ApiError`, `errorMessageKey`); S01 (`Skeleton`, `Button`, toast); S03 (strings).
- **Contracts provided:** `LoadingSkeleton`, `EmptyState`, `ErrorState`, `QueryBoundary` (the UI-03 standard every page uses).
- **Downstream:** S11 (gallery); every feature page from P1.1 on.
- **Parallel:** yes, with S09 and S10.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-26, D-202)**
- **Request reference:** shown short.
  - The API's IDs are `randomUUID()` (v4), so the first 8 characters are shown. For a UUID v7 (time-based), the last 8 (random part) are shown. Other client-supplied IDs of 12 characters or fewer are shown whole.
  - The shown part must be searchable in the logs: it's a substring of the logged `reqId`. Add a test.
- **Public text:** "Reference: {{id}}" approved.
- **Screenshots:** isolated component screenshots; no page added to the app.
- Ask before merging.

**Implementation notes (2026-10-26)**
- **`LoadingSkeleton`** (`list`, `card`, `detail`, `inline`, `count`): a `role="status"` region with `aria-busy="true"` and a visually hidden "Loading…" (reused `common:loading`). The shapes are `aria-hidden`.
  - `Skeleton` now has `motion-reduce:animate-none` (used everywhere).
- **`EmptyState`:** icon, `title` (h2), `description`, `action`; text comes translated from the feature.
- **`ErrorState`:** `role="alert"`; the message comes from `errorMessage()` (S07), or `errors:OFFLINE` for a `NetworkError` while `navigator.onLine` is false. Unknown errors get the general message.
  - A 44 px "Try again" (reused `common:actions.retry`), disabled with a spinner while `retrying`.
  - "Reference: {{id}}" with `shortReference(requestId)` (D-202).
- **`shortReference`:** UUID v4 → first 8 characters; UUID v7 → last 8; other IDs of 12 characters or fewer → whole, longer → first 8. The API uses `randomUUID()` (v4). A test checks the shown part is always a substring of the logged `reqId`.
- **`QueryBoundary<T>`:**
  - `isPending` → skeleton; error without data → `ErrorState` with `refetch` and `retrying={isFetching}`; `isEmpty(data)` → `EmptyState`; otherwise `children(data)`.
  - A failed background refetch with data keeps the content and shows an error toast (lazy `showToast`, M0.3 bundle follow-up).
  - It accepts plain and infinite query results, since it uses only the fields it needs.
- **Route errors:** `RouteError` uses `useRouteError()` and `ErrorState`. The heading "This page couldn't load." is unchanged; Retry reloads the page.
- **Strings:** only `common:states.reference` is new (approved). Loading, retry and offline reuse approved strings.
- **Bundle fix found while finishing:** the route error screen now imports the error-message mapping, which imports `ErrorCode` from `@ayoungvest/shared`. That pulled **zod (~23 kB gzipped) into the first load** (size-limit 199.77 kB), because the shared package didn't declare itself side-effect-free.
  - Fixed with `"sideEffects": false` in `packages/shared/package.json` (constants, codes and schemas only; bundlers only, Node ignores it).
  - First load **174.65 kB** (+0.9 kB over the bundle follow-up), with zod absent from the first-load chunk.
- **Screenshots:** the components rendered on a throwaway page in a temporary folder (`apps/web/.tmp-states-shots`, deleted afterwards, never committed). Mobile and desktop, light, plus desktop dark. The empty-state text in them is example copy, not shipped.
- **Design point for the founder:** `Skeleton` uses the `accent` token, which in our palette is the brand teal, so loading placeholders look strongly saturated (shadcn's default accent is a light grey). Proposal: switch `Skeleton` to `bg-muted`. Not changed; asked in the PR.
- **Tests (`states.test.tsx`, 15):**
  - `shortReference` (v4, v7, short/long client IDs, substring);
  - skeleton variants (count, busy, label); EmptyState;
  - ErrorState (mapped message without codes, short reference, retry once, disabled while retrying, offline, generic);
  - QueryBoundary (pending → content, empty, error → retry re-runs the query, background error keeps content and shows a toast).
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 125), test:tools, depcruise, build, prod-bundle scan; Playwright 49 passed + 7 skipped by design. No new dependencies.
- **Actual LOC:** **~218** added: `LoadingSkeleton.tsx` 66, `QueryBoundary.tsx` 55, `ErrorState.tsx` 48, `EmptyState.tsx` 23, `request-reference.ts` 15, `RouteError.tsx` +6/−6, `common.json` +3, `package.json` +1, `skeleton.tsx` +1/−1. Tests excluded.
- **PR #46 merged (2026-10-26):** CI 11/11 (e2e install again 725 s, tests 81 s). Founder approved. Before merging, the founder asked to confirm `sideEffects: false` is safe: no module in `packages/shared` runs code on import (`deepFreeze` only freezes the object it creates; no zod registry, globals or console/process use), and the API builds with `tsc -b` on Node, which ignores the flag. Merged as `e29f03a`; branch deleted.
- **Skeleton colour (founder, D-203):** switch `Skeleton` to the neutral grey (`muted`) in the next code PR. It's a loading convention, not a palette choice.

---

### PM0.3-S09 — Installable PWA with offline shell

**1. Identity**
- **Feature:** AyoungVest installs as a PWA (manifest with name, icons, standalone display, theme colours; a service worker precaching the app shell and English translations). With no network, navigations still open the app shell and show a translated "You are offline" notice with a Retry action. When a new version is deployed, a toast offers "Reload" (your decision). CI verifies installability on each web preview with Chrome's installability check, and records Lighthouse scores for P1.14 (your decisions).
- **Value:** SRS 2.3 "Installable as a PWA" and "tolerate dropped connections" (shell level); groundwork for the Capacitor apps (P3.1).

**2. Traceability**
- **SRS:** SRS 2.3 (PWA installable; dropped connections), C-7 (offline text from translation files).
- **Plan tasks:** M0.3 T8; file table row `vite.config.ts` (`vite-plugin-pwa`, manifest, Workbox, API caching off in R1); M0.3 T10 / plan §1.3 `.github/workflows/lighthouse.yml` (your decision).
- **Inherited acceptance:**
  - T8: "Configure the PWA (manifest, icons, service worker precaching the shell). Add an offline fallback page for navigations when there is no network: 'You are offline, retry'. *Verify:* Lighthouse 'installable' passes" — replaced, per your decision, by Chrome's `Page.getInstallabilityErrors` returning no errors.
  - Plan DoD: "Lighthouse installable is green" (same replacement).

**3. Scope**
- **Included:**
  - `vite-plugin-pwa` in `vite.config.ts`, `strategies: 'generateSW'`, `registerType: 'prompt'`:
    - manifest: `name: 'AyoungVest'`, `short_name: 'AyoungVest'`, `description`, `start_url: '/'`, `scope: '/'`, `display: 'standalone'`, `theme_color` (navy token), `background_color`, `lang: 'en'`, icons 192, 512 and maskable 512 (A-14);
    - Workbox: precache `**/*.{js,css,html,svg,png,woff2}` including the `en` locale chunks; `navigateFallback: '/index.html'`, `navigateFallbackDenylist: [/^\/api\//]`; **no runtime caching for `/api/*`** (plan: off in R1); `cleanupOutdatedCaches: true`.
  - `apps/web/public/icons/*`: placeholder wordmark icons generated once with `@vite-pwa/assets-generator` from a placeholder SVG (binary; replaced when M0.4 T3 delivers the logo). `apple-touch-icon` and `favicon` links in `index.html`.
  - `src/app/pwa/ReloadPrompt.tsx`: `useRegisterSW` (`virtual:pwa-register/react`); when `needRefresh`, shows a persistent toast "A new version of AyoungVest is available" with "Reload" (calls `updateServiceWorker(true)`) and "Later".
  - `src/shared/hooks/useOnlineStatus.ts`: `navigator.onLine` + `online`/`offline` events.
  - `src/app/pwa/OfflineNotice.tsx`: a banner inside all three layouts when offline: "You are offline" + Retry (reloads the current route's data with `queryClient.refetchQueries` and, if the page itself failed, `location.reload()`); `role="status"`.
  - Layouts render `OfflineNotice` and `ReloadPrompt` (mounted once in `providers.tsx`).
  - CI: `e2e/pwa.spec.ts` (test code):
    - opens the app, waits for the service worker to be active, then uses a CDP session: `Page.getInstallabilityErrors` → `[]`;
    - fetches the manifest and checks required fields and icon sizes;
    - goes offline (`context.setOffline(true)`), navigates to `/projects` → the shell renders with the offline notice.
    It runs in the regular `e2e` job against `vite preview` (localhost counts as secure).
  - `.github/workflows/lighthouse.yml`: on `deployment_status` (Vercel preview success): runs `pwa.spec.ts` against the preview URL (`BASE_URL`), then `lhci autorun` with `lighthouserc.json` (mobile preset, URLs `/` and `/projects`) uploading reports to temporary public storage and **asserting nothing yet** except that the run completes; the Lighthouse accessibility and performance scores are printed in the job summary for P1.14 to set thresholds.
  - `lighthouserc.json` (collect settings, `upload.target: 'temporary-public-storage'`).
  - Strings: `common:pwa.*` (offline, retry, update available, reload, later).
- **Excluded:**
  - API response caching and offline data or queues (P3.1).
  - Push notifications (P3.1).
  - An install button or custom install prompt UI (not in the plan; browsers show their own).
  - Lighthouse performance thresholds (P1.14 T2).
- **Behavior after:**
  - Chrome shows the install option; installed, the app opens standalone.
  - Offline after one visit: opening `/home` (dev session) or `/projects` shows the shell and the offline notice.
  - After a new deploy, an open tab shows the reload toast; nothing reloads without consent.
  - Each Vercel preview gets an installability check and a Lighthouse report link.
- **Edge cases:**
  - First visit while offline: no service worker yet → browser offline page (expected; documented).
  - iOS Safari has no install prompt; users use "Add to Home Screen" (manifest and `apple-touch-icon` still apply). Documented in the runbook.
  - Vercel Deployment Protection on previews blocks CI: `lighthouse.yml` sends the `x-vercel-protection-bypass` header from a repository secret (manual setup; R-3).
  - The service worker must never serve stale `/api/*` responses (denylist + no runtime caching; asserted in `pwa.spec.ts` by checking that an API request while offline fails instead of returning cached data).
  - `index.html` is precached, so a deploy is picked up on the next load after the update prompt; `cleanupOutdatedCaches` removes old precaches.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/vite.config.ts` | Existing | `vite-plugin-pwa` manifest and Workbox | File table, T8 |
| `apps/web/public/icons/*`, placeholder `public/logo.svg` | New (binary, 0 LOC) | Placeholder icons | T8; your decision |
| `apps/web/index.html` | Existing | Icon links | Install metadata |
| `apps/web/src/app/pwa/ReloadPrompt.tsx` | New | Update toast | Your decision |
| `apps/web/src/app/pwa/OfflineNotice.tsx` | New | Offline banner with retry | T8 |
| `apps/web/src/shared/hooks/useOnlineStatus.ts` | New | Online state | Offline UX |
| `apps/web/src/app/layouts/*.tsx`, `src/app/providers.tsx` | Existing (S05, S01) | Mount notice and prompt | Wiring |
| `apps/web/src/vite-env.d.ts` | Existing | `vite-plugin-pwa/react` types | Typing |
| `packages/shared/locales/en/common.json` | Existing | `pwa.*` strings | C-7 |
| `apps/web/e2e/pwa.spec.ts` | New (test, 0 LOC) | Installability and offline checks | Your decision |
| `.github/workflows/lighthouse.yml` | New | Preview checks and Lighthouse reports | Your decision; plan §1.3 |
| `apps/web/lighthouserc.json` | New | LHCI configuration | Lighthouse |
| `apps/web/package.json` | Existing | `vite-plugin-pwa`, `@vite-pwa/assets-generator` (dev), `@lhci/cli` (dev) | Dependencies |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `vite.config.ts` | Modified | 40 |
| `index.html` | Modified | 5 |
| `src/app/pwa/ReloadPrompt.tsx` | New | 35 |
| `src/app/pwa/OfflineNotice.tsx` | New | 30 |
| `src/shared/hooks/useOnlineStatus.ts` | New | 15 |
| Layouts, providers, `vite-env.d.ts` | Modified | 9 |
| `locales/en/common.json` | Modified | 8 |
| `.github/workflows/lighthouse.yml` | New | 55 |
| `lighthouserc.json` | New | 14 |
| `package.json` | Modified | 4 |
| **Total** | | **~215** |

**6. Implementation steps**
1. Write `e2e/pwa.spec.ts` first (installability errors empty; manifest fields; offline shell; API not served from cache). It fails.
2. Generate placeholder icons; add `vite-plugin-pwa` with the manifest and Workbox settings.
3. Implement `useOnlineStatus`, `OfflineNotice` and `ReloadPrompt` with unit tests (offline event shows the banner; `needRefresh` shows the toast; Reload calls `updateServiceWorker(true)`).
4. Mount them; add strings.
5. Make `pwa.spec.ts` pass locally against `vite preview`.
6. Write `lighthouse.yml` and `lighthouserc.json`; add the bypass secret (manual); open a PR and confirm the workflow runs on the preview deployment.

**7. Testing plan**
- **E2E (`pwa.spec.ts`, local preview and Vercel preview):** `Page.getInstallabilityErrors` returns no errors; manifest has `name`, `short_name`, `start_url`, `display: standalone`, icons 192 and 512 and a maskable icon; offline navigation renders the shell and the offline notice; an `/api/` request while offline fails (not cached).
- **Unit:** `useOnlineStatus` reacts to events; `OfflineNotice` renders only offline and Retry triggers refetch; `ReloadPrompt` behavior.
- **Manual (recorded in the PR):** install from Chrome on Android (or desktop) and launch standalone; deploy a second commit and see the reload toast in an open tab.
- **Regression risk:** a later dependency increasing precache size beyond Workbox's default `maximumFileSizeToCacheInBytes` (2 MiB per file); the build warns, and the size budget keeps JS small anyway.

**8. Acceptance criteria**
- Chrome reports no installability errors for the preview (`lighthouse.yml` green) and for the local preview build (`e2e` green).
- After one online visit, navigating offline shows the app shell with a translated offline notice and Retry.
- A new deployment shows the reload toast in an open tab; the page reloads only when the user chooses Reload.
- `/api/*` responses are never served from the service worker cache.
- Each web preview has a Lighthouse report link in the workflow summary.

**9. Dependencies and integration**
- **Prerequisites:** S05 (layouts), S02 (Playwright harness, `e2e` job); S01 (tokens for theme colour); S03 (strings); S07 recommended (query refetch on Retry; without it Retry reloads the page). *Manual:* Vercel protection bypass secret.
- **Contracts provided:** the service worker configuration (P3.1 adds API caching and offline queues); `useOnlineStatus`; `OfflineNotice`; `ReloadPrompt`; `lighthouse.yml` (P1.14 adds thresholds: PERF-01 LCP ≤ 3 s, PERF-04).
- **Downstream:** P1.14 T2, T15; P3.1 (Capacitor reuses the manifest assets and the offline groundwork).
- **Parallel:** yes, with S07, S08 and S10.
- **Unresolved:** R-3 (bypass secret) is a manual prerequisite.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-26, D-205)**
- **Checks:** (b) a local installability test now (Chrome `Page.getInstallabilityErrors` in the regular `e2e` job). The Lighthouse workflow (`lighthouse.yml`, `lighthouserc.json`) waits until web hosting is decided (D-200). `@lhci/cli` is skipped for now.
- **Dependencies:** `vite-plugin-pwa` and `@vite-pwa/assets-generator` (dev) approved at versions passing the 7-day rule. List every transitive package they add in the PR.
- **Placeholders:** icons from the text wordmark and the navy theme colour, both replaced in M0.4 (S08 logo, S44 palette).
- **Public text approved:** app name "AyoungVest"; the reused offline message with "Try again"; the toast "A new version of AyoungVest is available" with "Reload" and "Later".
- **Size:** +3–5 kB first load is fine.
- **Safety requirements:**
  - never cache `/api/*` or any user-specific data; cache only the static app shell;
  - no service worker in dev or test builds unless a test needs it;
  - a documented kill switch (a self-unregistering service worker) in the runbook.
- Ask before merging.

**Implementation notes (2026-10-26)**
- **Dependencies:** `vite-plugin-pwa` **2.0.0** and `@vite-pwa/assets-generator` **2.0.0** (dev), installed with `npm --before` a date 7 days back, so every transitive package also passes the 7-day rule. They add **288 transitive packages** (listed in the PR; mostly Workbox and its Babel/Rollup build chain, plus `sharp` for the icon generator). No existing package changed.
- **Audit:** one new **low** advisory, build-time only: `serialize-javascript` 7.1.2 (GHSA-m5mm-p8h7-m29v) via `vite-plugin-pwa` → `workbox-build` → `@rollup/plugin-terser`. The fix (7.1.3) was published 2026-10-22, so it passes the 7-day rule on 2026-10-29. Question to the founder in the PR.
- **Service worker (`vite.config.ts`):** `generateSW`, `registerType: 'prompt'`, `injectRegister: false`, dev mode off.
  - Precache: the built `js, css, html, svg, png, ico, woff2` files. **The Ethiopic font is excluded** (`globIgnores`), so it stays on demand as plan M0.3 T4 requires; an English user installing the app doesn't download it. Production precache: 37 files, 716 KiB uncompressed (about 200 kB over the wire), almost all of it the JS the app already loads.
  - `navigateFallback: '/index.html'` with `/api/` denied; `runtimeCaching: []`; `cleanupOutdatedCaches`.
  - Manifest: name, short name and description read from `common.json` (`appName`, the approved default description, D-199), so they can't drift; `start_url` and `scope` `/`, `standalone`, `lang: en`, theme `#13294b`, background `#ffffff`, icons 64/192/512 and maskable 512.
- **Where the worker registers (`src/app/pwa/sw-policy.ts`):** production builds only; test builds only with `?sw=1` (used by `pwa.spec.ts`); never in dev. `ReloadPrompt` and its Workbox code are a lazy chunk, mounted only where allowed.
- **Kill switch:** `PWA_KILL_SWITCH=true` at build time sets `selfDestroying`: the shipped `sw.js` unregisters itself, deletes all caches and reloads open tabs. Verified locally (the generated `sw.js` contains only that code). Steps in `docs/runbooks/deploy.md` §9, plus serving `sw.js` with `Cache-Control: no-cache` once hosting exists.
- **Icons:** `public/pwa-icon.svg` (placeholder wordmark, white on navy) → `npm run pwa-icons` (`pwa-assets.config.ts`, minimal-2023 preset) → `favicon.ico`, `pwa-64/192/512`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`. The maskable and Apple icons are padded with navy instead of white. They live in `public/` (not `public/icons/`), the generator's default layout. `index.html` links the favicon and Apple icon.
- **`ReloadPrompt`:** the approved toast, with no time limit, "Reload" → `updateServiceWorker(true)`, "Later" → dismiss. Nothing reloads without the user's choice.
- **`OfflineNotice`:** in all three layouts below the header: `role="status"`, the reused `errors:OFFLINE` message and a 44 px "Try again" (reused `common:actions.retry`) that re-runs the active queries. No new offline strings; the `common:pwa.*` strings are the three approved toast texts.
- **Found while taking screenshots:** sonner's toast buttons are 24 px. The shared `Toaster` now gives every toast's action and cancel buttons `min-h-11` (44 px, ACC-A-01).
- **Tests:**
  - unit (10): `useOnlineStatus` (events), `OfflineNotice` (hidden online; message, Try again refetches, hides on reconnect), `ReloadPrompt` (toast, 44 px buttons, Reload updates, Later dismisses without reload), `sw-policy` (production yes; test only with `?sw`; dev never);
  - e2e `pwa.spec.ts` (3 × 2 projects): installability errors `[]` plus manifest fields and icons; offline after one visit `/projects` shows the shell and the offline notice, an `/api/` request fails, Cache Storage has `index.html` but nothing under `/api` and no Ethiopic font; without `?sw=1` the test build registers no worker.
- **Manual check (scripted, not committed):** installed a test build, then served a different production build: the open tab showed the update toast, and Reload loaded the new version (mobile and desktop). These are the PR screenshots.
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 143, all workspaces green), test:tools 87, build, prod-bundle scan clean, Playwright 55 passed + 7 skipped by design. **First load 175.78 kB** (+1.1 kB).
- **Actual LOC:** **~206** added: `vite.config.ts` +56/−1, `ReloadPrompt.tsx` 30, `OfflineNotice.tsx` 34, `pwa-assets.config.ts` 25, `useOnlineStatus.ts` 21, `sw-policy.ts` 7, `providers.tsx` +8/−2, layouts +6, `common.json` +5, `package.json` +5/−2, `index.html` +3, `sonner.tsx` +2, `pwa-icon.svg` 6, tsconfigs +2/−1. Tests, icons (binary) and lockfile excluded.
- **Founder answers on the PR (2026-10-26, D-206):**
  - `serialize-javascript`: merge #49 once CI passes; pin 7.1.3 on or after 2026-10-29 in the body-parser PR (one CI run).
  - **Ethiopic font not precached: approved.** An offline user who has switched to Amharic sees the system font until back online; Amharic is still "coming soon", so nobody is affected today.
- **PR #49 merged (2026-10-26):** CI 11/11 green; founder-approved (D-206). Squash-merged as `dc5267b`; branch deleted. `gh` couldn't reach GitHub from this machine (DNS gave an unreachable API address), so the merge went through the REST API directly.
- **Not done (per D-205):** `lighthouse.yml`, `lighthouserc.json`, `@lhci/cli`: these wait for the hosting decision. The Vercel bypass secret (R-3) isn't needed yet.

---

### PM0.3-S10 — Public landing page and page metadata

**1. Identity**
- **Feature:** visitors at `/` see what AyoungVest is: a hero with the value proposition and sign-up/sign-in calls to action, the four pillars (Network, Venture Marketplace, Opportunity Intelligence, Build & Support), links to public opportunities and public projects, and the footer legal links. Every route sets its `<title>` and meta description through `PageMeta`. Signed-in members visiting `/` go to `/home`. The copy is a placeholder draft from SRS §1.4 and §2.2 for your review (your decision).
- **Value:** SRS 2.2 visitor needs ("understand AyoungVest; see public projects and opportunities"); the shell's first real page, deployed to the preview (plan DoD).

**2. Traceability**
- **SRS:** SRS 2.2 (visitor landing), UI-04 (visual style applied), UI-06/C-7 (all copy in translation files), LEG-02/C-4 context (the copy must not suggest investment transactions or fundraising features).
- **Plan tasks:** M0.3 T9. File table row `src/features/landing/pages/LandingPage.tsx`.
- **Inherited acceptance:**
  - T9: "Build the landing page with public CTA links. Set `<title>` and meta description per route using React 19 document metadata."
  - Plan tests: "E2E: landing renders on mobile and desktop … no axe violations."
  - Plan DoD: "The shell and landing page are deployed to the preview."

**3. Scope**
- **Included:**
  - `src/features/landing/pages/LandingPage.tsx` (lazy route chunk):
    - hero: headline, sub-headline, primary "Join AyoungVest" (→ `/sign-up`) and secondary "Sign in" (→ `/sign-in`);
    - four pillar cards (`PillarCard`) with a lucide icon, title and one-sentence description each; the AI Mentor is described as "coming later", not as available;
    - "Explore" section: links to public opportunities (`/opportunities`) and public projects (`/projects`);
    - a closing CTA band.
  - `src/features/landing/components/PillarCard.tsx`.
  - `PageMeta` on the landing page (title "AyoungVest — innovation network and venture ecosystem", description from SRS §1.4 wording); `PageMeta` already used by `ComingSoonPage` and `NotFoundPage` (S06).
  - Router: `/` renders `LandingPage` for visitors (members redirect to `/home`, from S06).
  - Strings: `common:landing.*` (hero, pillars, explore, CTA, meta). Kept in `common` to stay within plan §2.5's namespace list.
  - Images: none except inline SVG icons (PERF-04 friendly).
- **Excluded:**
  - Public opportunity and project listings (P1.10, P1.6).
  - Sign-up and sign-in pages (P1.1).
  - Legal document pages (P1.1 T10).
  - Server-side rendering or prerendering for crawlers and social previews (R-6).
  - Analytics (P1.14 T18).
- **Behavior after:**
  - `/` on mobile and desktop shows the landing; all CTAs and links reach their routes ("Coming soon" until their phases).
  - The browser tab title and meta description match the landing strings; other routes set their own titles.
- **Edge cases:**
  - `en-XA` (40% longer): no horizontal overflow at 360 px; pillar cards stack on mobile.
  - 200% zoom at desktop width: layout reflows to the mobile arrangement.
  - Signed-in member at `/` → `/home` without rendering the landing (no flash).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/landing/pages/LandingPage.tsx` | New | Visitor landing | File table |
| `apps/web/src/features/landing/components/PillarCard.tsx` | New | Pillar card | Landing |
| `apps/web/src/app/router.tsx` | Existing (S06) | `/` → `LandingPage` (lazy) | Wiring |
| `packages/shared/locales/en/common.json` | Existing | `landing.*` copy | C-7 |
| `apps/web/e2e/landing.spec.ts` | New (test, 0 LOC) | Landing E2E | Plan tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `LandingPage.tsx` | New | 115 |
| `PillarCard.tsx` | New | 25 |
| `router.tsx` | Modified | 4 |
| `locales/en/common.json` | Modified | 50 |
| **Total** | | **~195** |

**6. Implementation steps**
1. Write `e2e/landing.spec.ts` first (cases in §7). It fails.
2. Draft the copy in `common.json` from SRS §1.4 (four pillars) and §2.2 (visitor needs); avoid investment or fundraising claims (C-4, LEG-02); mark it for founder review in the PR description.
3. Implement `PillarCard` and `LandingPage` (responsive grid; tokens; 44 px CTAs).
4. Wire `/` in the router as a lazy route.
5. Run E2E on both projects with axe; check `size` (landing is lazy, so the entry stays small).
6. Merge and confirm the Vercel preview of `main` shows the landing (plan DoD).

**7. Testing plan**
- **E2E (`landing.spec.ts`, mobile and desktop):** hero headline visible; four pillar cards; "Join AyoungVest" → `/sign-up` ("Coming soon"); "Sign in" → `/sign-in`; explore links → `/opportunities` and `/projects`; `document.title` and the description meta match the strings; axe passes; `?lng=en-XA` has no horizontal overflow at 360 px; with the dev session `member`, `/` → `/home`.
- **Unit:** `PillarCard` renders title, description and icon with `aria-hidden` on the icon.
- **Regression risk:** copy changes by the founder that introduce literal strings in JSX; the lint catches them.

**8. Acceptance criteria**
- `/` renders the landing on mobile (360 px) and desktop with no axe serious/critical violations (plan tests).
- Every CTA and link on the landing reaches its route.
- Each route sets a translated `<title>` and meta description.
- The landing is live on the Vercel preview (plan DoD), and `size` still passes.

**9. Dependencies and integration**
- **Prerequisites:** S06 (routes, `PageMeta`, member redirect), S05 (`PublicLayout`), S01, S03. S02 (E2E).
- **Contracts provided:** the landing page (copy replaceable through `common.json`); the `PageMeta` usage pattern on real pages.
- **Downstream:** P1.1 (CTA targets become real), P1.6/P1.10 (explore targets become real), P1.14 (SEO and analytics).
- **Parallel:** yes, with S07, S08 and S09.
- **Unresolved:** the landing copy needs your review (non-blocking for merge; replaceable in JSON).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

---

**Founder decision (2026-10-26, D-203): interim landing.** Ship an interim landing page now: the route, page metadata, and a simple page with already-approved text only (the "AyoungVest" wordmark and the default description). PM0.4-S52 later replaces it with the full design and merges PM0.4-S09's copy sign-off.

**Founder decisions before implementation (2026-10-26, D-207)**
- **Interim page only:** the wordmark "AyoungVest" as the heading and the approved default description. **No links**; sign in/up stay hidden until P1.1. No pillars, hero copy or CTAs.
- **Tab title:** "AyoungVest".
- **`index.html`:** the approved description as a static `<meta name="description">` that the app updates (no duplicate tag), plus `og:title` and `og:description` with the same approved text. No `og:image` or `og:url` until the M0.4 logo and a domain exist.
- **Delivery:** build locally, commit with screenshots, **no PR until the founder asks** (D-206).

**Implementation notes (2026-10-26)**
- **`LandingPage`** (`src/features/landing/pages/`, its own lazy chunk): the heading "AyoungVest" (`common:appName`) and the approved description (`common:meta.description`), centred; no links, no new strings. `/` renders it inside `VisitorOnly`, so members still go to `/home`.
- **`PageMeta`** now updates the one `<meta name="description">` already in `index.html` (or creates it if missing) instead of rendering a React 19 `<meta>`, which would add a second tag. Titles are unchanged; the landing's tab title is "AyoungVest".
- **`index.html`:** a static description, `og:title` "AyoungVest" and `og:description`, all the approved text, for link previews and crawlers without JavaScript (R-6). No `og:image` or `og:url`. A unit test keeps them equal to `common.json`, checks there's exactly one description tag and that `og:image`/`og:url` are absent.
- **Found while taking screenshots:** the heading first used `text-primary` (navy), which is unreadable in dark mode (axe `color-contrast`, serious). It now uses the normal text colour. A new e2e test runs the axe scan on the landing in dark mode; it fails with the old colour (checked).
- **Tests:** router (landing in the visitor frame, no links in `main`, title "AyoungVest"; one description tag after navigation), `index-html-meta.test.ts` (2), e2e `shell.spec.ts` (landing text, no links, title, one description, OG tags; dark-mode scan).
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 145), build, prod-bundle scan; Playwright 57 passed + 7 skipped by design. **First load 175.9 kB** (+0.1 kB; the page is a lazy chunk).
- **Screenshots:** desktop and mobile, light and dark, from a production build, committed in `docs/screenshots/pm0.3-s10/` so the PR can show them (2026-11-02).
- **Actual LOC:** **~52** added: `LandingPage.tsx` 18, `PageMeta.tsx` +14/−4, `router.tsx` +13/−2, `index.html` +11. Tests excluded.
- **Status:** opened from `slice/pm0.3-s10-rebased`, made from current `main` without rewriting `slice/pm0.3-s10` (no force-push). Docs commits already on `main` drop out (D-208, D-234).
- **Full-stop fix added (D-216):** approved in PM0.4-S48 and shipped in this PR to save a CI run: `common:comingSoon.text` "This part of AyoungVest is coming soon." (body sentence), `common:routeError.title` "This page couldn't load" (heading), `common:pwa.updateAvailable` "A new version of AyoungVest is available." (toast sentence); tests and comments updated. Unit tests (145) and the routing and PWA browser tests pass.

### PM0.3-S11 — Component documentation and dev gallery

**1. Identity**
- **Feature:** shared components are documented in two places (your decision): TSDoc on every exported component and hook in `src/shared/**` and `src/app/nav/**` (enforced by lint), and a dev-only `/dev/components` gallery that shows every shadcn primitive, the state components, the navigation pieces and the tokens, with switches for light/dark, `en`/`en-XA`, and an Ethiopic sample panel. The gallery is excluded from production builds.
- **Value:** MNT-01 "documented components" (closes M0.1 gap G-1); a visual review surface for UI-04 tokens, UI-06 long text and Ethiopic script, and ACC-A-01 (axe runs on the gallery in E2E).

**2. Traceability**
- **SRS:** MNT-01 (documented components), UI-04, UI-06, ACC-A-01.
- **Plan tasks:** none explicit in M0.3; added by your decision to close M0.1 G-1. Consistent with T5 ("Storybook-free").
- **Inherited acceptance:** none from the plan; acceptance defined below.

**3. Scope**
- **Included:**
  - Lint: `eslint-plugin-jsdoc` `require-jsdoc` (exported functions, arrow components and hooks) and `jsdoc/require-description` for `apps/web/src/shared/**` and `apps/web/src/app/nav/**`, excluding the generated `src/shared/ui/**`. TSDoc for the generated primitives lives in the gallery descriptions instead.
  - TSDoc added to every existing exported component and hook in those folders (comments; 0 LOC).
  - `src/dev/ComponentGalleryPage.tsx`: lazy, registered only when `import.meta.env.MODE !== 'production'` (same mechanism and CI marker scan as S06; marker `__AV_DEV_ONLY__`); a sticky toolbar (theme toggle, language `en`/`en-XA`, viewport hint); a section index.
  - `src/dev/sections/PrimitivesSection.tsx`: each of the 18 primitives with variants, sizes, disabled and error states.
  - `src/dev/sections/StatesSection.tsx`: `LoadingSkeleton` variants, `EmptyState`, `ErrorState` (ApiError, NetworkError), `QueryBoundary` with a fake query in each state.
  - `src/dev/sections/NavigationSection.tsx`: TopBar, BottomTabBar and MoreSheet in a 360 px frame; SideNav in a desktop frame.
  - `src/dev/sections/FoundationsSection.tsx`: colour tokens with their contrast ratio, the type scale, spacing, and an Ethiopic sample paragraph ("ኢትዮጵያ …") in body and heading styles.
  - ESLint override: `src/dev/**` is exempt from `i18next/no-literal-string` (developer tooling, never shipped; A-6).
  - Router: the dev route.
  - `docs/runbooks/local-dev.md`: a short "Component gallery" section (docs, 0 LOC).
- **Excluded:**
  - Storybook (you chose the gallery).
  - Visual regression snapshots.
  - Feature components from later phases (each phase adds its shared components to the gallery as part of its DoD).
- **Behavior after:**
  - `npm run dev` → `http://localhost:5173/dev/components` shows the gallery; the production build has no `/dev` route (NotFound) and no gallery code.
  - Lint fails if a new exported shared component has no TSDoc.
- **Edge cases:**
  - The gallery must not ship: covered by the S06 marker scan with the added `__AV_DEV_ONLY__` marker.
  - The axe scan of the gallery is part of E2E (test build), so token or primitive regressions surface in CI.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `eslint.config.js` | Existing | jsdoc rules; `src/dev/**` i18n exemption | MNT-01 enforcement |
| `apps/web/src/dev/ComponentGalleryPage.tsx` | New | Gallery shell | Your decision |
| `apps/web/src/dev/sections/PrimitivesSection.tsx` | New | Primitives | Documentation |
| `apps/web/src/dev/sections/StatesSection.tsx` | New | State components | Documentation |
| `apps/web/src/dev/sections/NavigationSection.tsx` | New | Navigation pieces | Documentation |
| `apps/web/src/dev/sections/FoundationsSection.tsx` | New | Tokens, type, Ethiopic sample | UI-04, UI-06 |
| `apps/web/src/app/router.tsx` | Existing | Dev-only route | Wiring |
| `tools/ci/check-web-prod-bundle.mjs` | Existing (S06) | Add `__AV_DEV_ONLY__` marker | Prod exclusion |
| `apps/web/e2e/gallery.spec.ts` | New (test, 0 LOC) | Gallery renders, axe passes | Verification |
| `docs/runbooks/local-dev.md` | Existing (PM0.1-S03) | Gallery section (docs) | Discoverability |
| `apps/web/package.json` | Existing | `eslint-plugin-jsdoc` (dev) | A-8 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `eslint.config.js` | Modified | 15 |
| `src/dev/ComponentGalleryPage.tsx` | New | 55 |
| `src/dev/sections/PrimitivesSection.tsx` | New | 85 |
| `src/dev/sections/StatesSection.tsx` | New | 35 |
| `src/dev/sections/NavigationSection.tsx` | New | 25 |
| `src/dev/sections/FoundationsSection.tsx` | New | 35 |
| `router.tsx`, `check-web-prod-bundle.mjs`, `package.json` | Modified | 10 |
| **Total** | | **~260** |

**6. Implementation steps**
1. Add the jsdoc lint rules; run lint and add TSDoc to every flagged component and hook (`ThemeProvider`, `cn`, `LanguageSwitcher`, layouts, nav, guards, `useSession`, `apiFetch`, `QueryBoundary`, …).
2. Write `e2e/gallery.spec.ts` (gallery renders every section; axe passes in light and dark; `en-XA` shows no horizontal overflow in the navigation frames). It fails.
3. Implement the gallery page and sections; register the dev-only route.
4. Add the marker to the bundle scan; confirm the production build passes it and returns NotFound for `/dev/components`.
5. Write the runbook section.

**7. Testing plan**
- **E2E (test build):** gallery renders all sections; axe passes in light and dark; `en-XA` navigation frames do not overflow.
- **Lint self-check:** removing a TSDoc block from `ErrorState` makes lint fail.
- **Build:** the production build has no gallery chunk and the marker scan passes; `/dev/components` in production → NotFound.
- **Regression risk:** later phases forgetting to add shared components; the jsdoc rule enforces TSDoc, and the gallery is part of the UI DoD from P1.1 on (proposed for the global DoD).

**8. Acceptance criteria**
- Every exported component and hook in `src/shared/**` and `src/app/nav/**` has TSDoc, and lint enforces it.
- `/dev/components` in dev shows all 18 primitives, the state components, navigation pieces, tokens and an Ethiopic sample, with theme and `en-XA` switches.
- The production build contains no gallery code and serves NotFound at `/dev/components`.
- The gallery E2E (with axe) passes in CI.

**9. Dependencies and integration**
- **Prerequisites:** S05 (navigation), S06 (dev-only route mechanism and bundle scan), S08 (state components); S01, S03.
- **Contracts provided:** the documentation standard (TSDoc + gallery entry) for shared components in every later UI phase.
- **Downstream:** every UI phase (adds its shared components to the gallery); M0.4 T3 (designers review tokens there).
- **Parallel:** no; it is the last slice.
- **Unresolved:** A-6 (gallery exempt from the i18n lint) is open for your confirmation.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Founder decisions before implementation (2026-10-26, D-209)**
- **Foundations section:** left out; PM0.4-S44–S46 add it with the final palette and typography. S11 shows primitives, state components and navigation.
- **No `eslint-plugin-jsdoc`:** write doc comments on every exported shared component and hook, without the lint rule (no new dependency).
- **Ethiopic sample:** reuse "አማርኛ" and "ሰላም ዓለም" from the repo; no new Ge'ez text.
- **Gallery labels:** dev-only tooling, no translation or approval. Keep a test proving `/dev/components` is absent from production builds.
- **Delivery:** build locally and commit; no PR until the batch PR on/after 2026-10-30 (D-208).

**Implementation notes (2026-10-26)**
- **Doc comments:** every exported component and hook in `src/shared/**` (except generated `ui/` primitives; our own `ToastHost` included) and `src/app/nav/**` has a `/** … */` comment. Where a `//` description already sat above the export, it became the doc comment (no duplicated text). No lint rule (D-209).
- **Gallery (`src/dev/`):** `ComponentGalleryPage` with a sticky header (section links, `en`/`en-XA` buttons, the theme toggle) and four sections:
  - **Primitives:** buttons (6 variants, 4 sizes, icon, disabled), badges, input/textarea/label (normal, disabled, error), checkbox, switch, radio group, select, tabs, avatar, tooltip, skeleton, dialog, sheet, dropdown menu, toast, command, and a react-hook-form field with its error state;
  - **States:** `LoadingSkeleton` variants, `EmptyState`, `ErrorState` (API error with reference, network error while retrying), `QueryBoundary` with fake queries (pending, error, empty, success);
  - **Navigation:** `TopBar`, `SideNav` and `BottomTabBar` in frames. They switch with CSS at 768 px, so a desktop window shows the side nav and a phone-width one the tab bar.
  - **Ethiopic:** "አማርኛ" (`vocab:language.am`) and "ሰላም ዓለም", in heading and body sizes, `lang="am"`.
  - Foundations left for S44–S46.
- **Dev-only:** the route is added behind `import.meta.env.MODE === 'production'`, so production builds drop it and the chunk. The gallery renders the `__AV_DEV_ONLY__` marker; `dev/components` is now also a prod-scan marker. The unused `ROUTES.devComponents` constant (from S06) was removed, since it put the path into the production bundle (the new marker caught it). Verified: production `dist` has no gallery code.
- **Lint:** `src/dev/**` is exempt from `i18next/no-literal-string` (dev tooling, D-209).
- **Accessibility findings from the gallery (fixed):**
  - inactive **tab** labels used shadcn's `text-foreground/60`, 4.41:1 on `muted` in light mode (under AA) → `text-muted-foreground`;
  - **link buttons** used `text-primary`, navy on the dark background (1.68:1) → `dark:text-foreground`.
  - Neither was used on a real page yet. **Input for PM0.4-S44:** the dark `--primary` (`#1e3a6e`) can't be used as text on the dark background (also the S10 heading); the palette should give dark mode a readable primary.
- **Tests:** `e2e/gallery.spec.ts` (sections and the Ethiopic sample; axe scan in light and dark, both projects); the bundle-scan tool tests cover the new marker.
- **Results (local):** lint (0 errors), typecheck, format, depcruise, unit tests (web 145), test:tools 87, build, prod-bundle scan clean; Playwright 61 passed + 7 skipped by design. First load **175.9 kB** (unchanged).
- **Actual LOC:** **~475** code lines added (blank lines and comments excluded), of which **~455 are the dev-only gallery** (`PrimitivesSection.tsx` alone ~230, half of it imports and JSX). The plan's estimate was ~260; the gallery shows more states than estimated. Shipped production code changes: ~20 lines (router, `button`/`tabs` classes, removed constant). Under the 500 cap.
- **Screenshots:** desktop light and dark, mobile light (whole page), from a test-mode build, committed in `docs/screenshots/pm0.3-s11/` so the PR can show them (2026-11-03).
- **Status:** opened from `slice/pm0.3-s11-rebased`, made from `main` after S10 merged (#56), without rewriting `slice/pm0.3-s11` (no force-push). The handoff keeps `main`'s text; `ComingSoonPage`'s doc comment keeps the D-216 full stop.

---

### M0.3 bundle follow-up — lazy toasts and dropdowns (D-200)

_Founder, 2026-10-26: this is the M0.3 bundle follow-up, not a numbered slice ("S12" was a working name)._

**1. Identity**
- **Feature:** visitors download less on the first page.
  - The toast library (sonner) loads on the first toast.
  - The Radix dropdown code behind the language switcher (Select) and the theme menu (DropdownMenu) loads on first use, behind lightweight look-alike buttons with the same accessible role and name.
  - That code also preloads when the page is idle, or when the user hovers, focuses or touches the button, so the first open stays fast.
- **Value:** PERF-04 headroom (first load was 193 kB of 250 kB after S06/S07). Founder-approved options A and B from the S06 bundle analysis (D-200). Option E (lazy routes for future pages) is the standing rule; C, D and F are skipped.

**2. Traceability**
- **SRS:** PERF-04 (initial JS budget), ACC-A-01 (keyboard, focus, names unchanged).
- **Decision:** D-200 (founder, 2026-10-26): "verified with a real build", "keeping first open fast and accessible".

**3. Scope**
- **Included:**
  - `shared/ui/toast.ts`: `showToast()` loads sonner and mounts the Toaster on first use; `ToastHost` replaces the always-mounted `<Toaster />` in `providers.tsx`.
  - `LanguageSwitcher`: a light trigger, the same size and look, as a `combobox` labelled "Language". The real `LanguageSelect` (Radix Select) is lazy and opens straight away when activated by click, Enter, Space or the arrow keys.
  - `ThemeToggle`: a light trigger named "Theme" (`aria-haspopup="menu"`); the real `ThemeMenu` (Radix DropdownMenu) is lazy and opens straight away when activated.
  - `shared/lib/idle.ts`: `whenIdle(fn)` (`requestIdleCallback`, with a timeout fallback) for the background preload.
- **Excluded:** the member frame's More sheet (Dialog), option C, skipped by the founder; any visual change.
- **Behavior after:** same UI, keyboard and screen-reader behaviour. The first-load chunk no longer contains sonner, Radix Select, DropdownMenu/Menu, or the floating-ui/popper code they need, unless the More sheet still shares some of it.

**8. Acceptance criteria**
- A real production build shows the first-load size before and after, and which packages left the first-load chunk.
- Unit and Playwright tests (incl. axe) pass. The language switcher and theme menu open on the first click or keypress and work by keyboard; focus returns to the trigger on close.
- No visible change (screenshots before/after).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~324** added / 66 removed: `ThemeMenu.tsx` 65, `LanguageSelect.tsx` 55, `toast.tsx` 50, `LanguageSwitcher.tsx` +48/−24, `ThemeToggle.tsx` +37/−36, `use-load-on-intent.ts` 24, `use-open-after-mount.ts` 21, `idle.ts` 10, `sonner.tsx` +5, the rest ≤ 4; tests excluded.

**Implementation notes (2026-10-26)**
- **Toasts:** `shared/ui/toast.tsx`.
  - `showToast(fn)` marks a toast as requested, loads `sonner`, waits until the lazy `<Toaster>` reports it has mounted (from `sonner.tsx`), then calls `fn(toast)`, so the first toast isn't lost.
  - `ToastHost` (in `providers.tsx`, replacing the always-mounted `<Toaster />`) mounts the Toaster only once a toast is requested. Nothing calls `showToast` yet.
- **Dropdowns:**
  - `LanguageSwitcher` renders a look-alike `button role="combobox"` (same label, `aria-expanded="false"`, `aria-haspopup="listbox"`, the current endonym with its `lang`, and the same classes via `select-trigger-class.ts`).
  - `ThemeToggle` renders a look-alike ghost icon button ("Theme", `aria-haspopup="menu"`).
  - **Preloading** (`useLoadOnIntent`): on idle (`whenIdle`), and on `pointerenter`, `focus` or `touchstart`.
  - **Activation:** click, Enter, Space or the arrow keys swap in the lazy `LanguageSelect` or `ThemeMenu`.
  - **Opening:** the first version used `defaultOpen` and failed about one full Playwright run in two on the phone project, because the real control opened during its first render and could close again under load. `useOpenAfterMount` now mounts it closed, then in the next animation frame focuses its trigger and opens it, as if clicked.
  - **Focus on close:** `onCloseAutoFocus` returns focus to the trigger explicitly.
  - Eslint: `aria-haspopup` added to the i18n rule's non-text attributes.
- **Measured (real production build, 2026-10-26):**
  - **size-limit: 193.35 → 173.77 kB** gzipped (−19.6 kB).
  - **What actually loads first** (`index.html` plus its modulepreloads): main chunk ~135 kB, a shared chunk (tailwind-merge etc.) ~24 kB, icons ~4.6 kB, small helpers ~2 kB, so **~166 kB**.
  - size-limit also counts a 4.2 kB chunk of Radix code shared only by the two lazy menus (it sits in `assets/`, not `assets/lazy/`) that isn't loaded first.
  - **Left the first load:** sonner, Radix Select, DropdownMenu/Menu, Collection, RovingFocus.
  - **Still there, because the member More sheet's Dialog uses it** (option C skipped): floating-ui (~8 kB, via Popper), DismissableLayer, FocusScope, RemoveScroll.
  - **Lazy chunks** (raw): `LanguageSelect` 28.8 kB, `ThemeMenu` 35.2 kB, `sonner` 34.5 kB.
- **Visual check:** 8 screenshots before and after (visitor and member, mobile and desktop, both menus open) are **byte-identical**.
- **Tests:**
  - Unit (new `lazy-controls.test.tsx`): stand-ins have the same names and closed state; ArrowDown opens the real list and Escape returns focus; a click opens the real theme menu; nothing is mounted before the first toast, which is then shown. Existing switcher/theme tests now wait for the lazy chunk.
  - E2E: keyboard open of both controls on first use, with focus returning on Escape.
  - Reliability: 3 consecutive full Playwright runs clean (49/49 each), plus 40 repetitions of the keyboard and theme tests on 6 workers.
- **Results (local):** lint (0 errors), typecheck, format, unit tests (web 110), test:tools, depcruise, build, prod-bundle scan; audit body-parser only.
- **PR #45 merged (2026-10-26):** CI 11/11 (the e2e job took 15m53s, 833 s of it installing Linux packages). Founder approved; the PR title was corrected to "M0.3 bundle follow-up: lazy toasts and dropdowns" before merging, and the notes, decision log and code comments were renamed in the next PR. Merged as `15f0e50`; branch deleted.

---

## 5. Slice dependency graph

```
M0.1 baseline ──┬──▶ PM0.3-S01 (tokens, themes, primitives)
                │        └──▶ PM0.3-S03 (i18n + language switcher)
                │                 ├──▶ PM0.3-S04 (Ethiopian calendar + formatting)
                │                 └──▶ PM0.3-S05 (navigation + layouts) ◀── S01
                │                          └──▶ PM0.3-S06 (routing, guards, placeholders)
                │                                   ├──▶ PM0.3-S07 (API client + proxy) ◀── PM0.2-S03
                │                                   │        └──▶ PM0.3-S08 (loading/empty/error states)
                │                                   └──▶ PM0.3-S10 (landing + page metadata)
                └──▶ PM0.3-S02 (Playwright + axe + size-limit)
                         └──▶ PM0.3-S09 (PWA + offline + lighthouse.yml) ◀── S05
S05 + S06 + S08 ──▶ PM0.3-S11 (TSDoc + dev gallery)
```

**Dependency list:**
- S01: M0.1 (PM0.1-S01, S02)
- S02: M0.1 (PM0.1-S02, S05)
- S03: S01
- S04: S03
- S05: S01, S03
- S06: S05 (S02 for its E2E cases)
- S07: S06, S03, **PM0.2-S03** (cross-phase)
- S08: S07
- S09: S02, S05 (S07 recommended for data refetch on Retry)
- S10: S06
- S11: S05, S06, S08

There are no circular dependencies.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S05 → S06 → S07 → S08 → S04 → S09 → S10 → S11.

S04 is independent after S03 and can be done at any point before S11; it is placed later because nothing in the shell needs it yet.

**Parallel windows:**

| Window | Slices that can run in parallel | Condition |
|---|---|---|
| Start | S01, S02 | — |
| After S03 | S04, S05 | S05 also needs S01 |
| After S06 | S07, S09, S10 | S07 also needs PM0.2-S03 merged; S09 needs S02 |
| After S07 | S08 | — |
| After S08 | S11 | — |

**Critical path:** S01 → S03 → S05 → S06 → S07 → S08 → S11.

**Cross-phase note:** S07 waits for PM0.2-S03 (the third M0.2 slice). If M0.2 runs behind, do S09 and S10 first; nothing else in M0.3 depends on M0.2.

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs (Edited SRS):**

| Requirement | Part | Slice(s) |
|---|---|---|
| UI-01 | Nav items (Home, Network, Marketplace, Opportunities, Messages, Notifications, Profile) and "Post a project" | S05 |
| UI-01 | Lab, Mentors, Challenges appear when released | S05 (`release` gating); P2.1 flags; the phases that release them |
| UI-01 | Every nav item leads to a page | S06 (routes + "Coming soon") |
| UI-02 | Bottom tab bar ≤ 5 under 768 px; rest under More | S05 |
| UI-03 | Designed loading, empty, error states with retry | S08; error messages S07 |
| UI-04 | Navy/teal/gold palette, spacing and type scale | S01 |
| UI-04 | Light and dark themes | S01 (tokens, provider), S05 (toggle) |
| UI-06 | All text from translation files | S03 (setup, lint) and every slice |
| UI-06 | Layouts tolerate +40% text | S03 (`en-XA`), S05, S10, S11 (checks) |
| UI-06 | Ethiopic script | S01 (font), S11 (sample panel) |
| C-7 | Every interface text in translation files | S03 (lint, files); S09 (offline/update text), S10 (landing copy) |
| L10N-01 | English at R1; switch language at any time | S03 |
| L10N-01 | Dates, numbers, Ethiopian calendar | S04 |
| L10N-01 | Amharic (R2), Afaan Oromoo (R3) | P2.11, P3.9 (G-2) |
| PERF-04 | Initial JS < 250 KB compressed | S02 (budget), S06/S10 (lazy routes) |
| PERF-04 | Images compressed and lazy-loaded | Feature phases and P1.14 T2 (G-1) |
| ACC-A-01 | Contrast | S01 |
| ACC-A-01 | Keyboard, focus, labels, 200% text | S05 (nav, skip link), S08 (alerts), S02 (axe gate on every page) |
| ACC-A-01 | Manual screen-reader test | P1.14 T15 (G-3) |
| MNT-01 | Documented components | S11 |
| SRS 2.3 | Installable PWA | S09 |
| SRS 2.3 | Tolerate dropped connections | S09 (shell and notice); data level in P3.1 (G-5) |
| SRS 2.2 | Visitor landing page | S10 |
| SRS 2.2 | Public project summaries and opportunity listings | Routes in S06; pages in P1.6, P1.10 |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| M0.3 T1: Tailwind + shadcn, tokens, contrast test | S01 |
| M0.3 T2: i18n, `en` namespaces, lint, `en-XA` script | S03 |
| M0.3 T3: router, `RequireAuth`, `RequireRole`, `useSession` stub | S06 |
| M0.3 T4: layouts and navigation; ≤ 5 tabs test | S05 (E2E enabled by S06) |
| M0.3 T5: state components, `QueryBoundary` | S08 |
| M0.3 T6: API client, `ApiError`, error mapping | S07 |
| M0.3 T7: Ethiopian calendar, `formatDate` | S04 |
| M0.3 T8: PWA, offline fallback, installability | S09 |
| M0.3 T9: landing, per-route metadata | S10 (`PageMeta` created in S06) |
| M0.3 T10: size-limit and Playwright + axe in CI | S02; `lighthouse.yml` in S09 (your decision) |
| PM0.1-S07 hand-off: `/api/*` proxy | S07 (your decision) |
| PM0.1 G-1: documented components | S11 (your decision) |

**Plan file-table rows:**

| File row | Slice(s) |
|---|---|
| `vite.config.ts` | S01 (Tailwind), S02 (chunk naming), S07 (proxy), S09 (PWA) |
| `tailwind.config.ts` / `src/styles/tokens.css` | S01 |
| `components.json`, `src/shared/ui/*` | S01 |
| `src/app/router.tsx` | S06 (extended by S07, S08, S10, S11) |
| `src/app/providers.tsx` | S01 (created), S03, S06, S07, S09 |
| `src/app/layouts/*` | S05 (+ `AdaptiveLayout` in S06) |
| `src/app/nav/*`, `nav-items.ts` | S05 |
| `src/shared/api/client.ts` | S07 |
| `src/shared/api/keys.ts` | S06 (created), S07 |
| `src/shared/components/states/*` | S08 |
| `src/shared/i18n/index.ts` | S03 |
| `src/shared/lib/format.ts` | S04 |
| `packages/shared/src/dates/ethiopian-calendar.ts` | S04 |
| `packages/shared/locales/en/{common,errors,legal,vocab}.json` | S03 (`common`, `vocab`), S05 (`legal`), S07 (`errors`) |
| `src/features/landing/pages/LandingPage.tsx` | S10 |
| `src/features/settings/components/LanguageSwitcher.tsx` | S03 |
| `.size-limit.json` | S02 |
| `e2e/shell.spec.ts`, `playwright.config.ts` | S02 (extended by S03, S05, S06) |

**Plan tests and DoD:**

| Plan item | Verified in |
|---|---|
| Unit: calendar converter | S04 |
| Unit: token contrast | S01 |
| Unit: state components | S08 |
| Unit: API client error parsing | S07 |
| E2E: landing renders on mobile and desktop | S10 |
| E2E: ≤ 5 bottom tabs | S05 / S06 |
| E2E: theme toggle | S05 |
| E2E: no axe violations | S02 fixture, applied in every spec |
| DoD: shell and landing deployed to the preview | S10 acceptance |
| DoD: installable is green | S09 acceptance (Chrome installability check, your decision) |
| DoD: size-limit passes | S02 acceptance (re-checked by every slice) |
| DoD: literal-string lint active | S03 acceptance |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Token names, Tailwind utilities, `src/shared/ui/*` primitives, `cn()` | S01 | Every UI slice and phase |
| `ThemeProvider` / `useTheme()`, `av:theme` storage key | S01 | S05 toggle; P1.3 server-side theme |
| `providers.tsx` (single provider stack) | S01 | S03, S06, S07, S09 |
| Axe-enabled Playwright `test` fixture; projects `mobile-chromium`/`desktop-chromium`; CI checks `e2e`, `size`; `assets/lazy/` convention | S02 | Every UI slice and phase; P1.14 |
| `t('ns:key')`, locales layout `packages/shared/locales/<lng>/<ns>.json`, `LANGUAGES` with `enabled`, `av:lang`, `en-XA`, `setUserLocale()` hook point | S03 | Every UI phase; P1.3; P2.11; P3.9; P1.14 T17 |
| `@ayoungvest/shared/dates`; `formatDate`, `formatNumber`, `formatRelative`, `useFormat()`; calendar from `session.user.calendar` | S04 | Pages with dates; P1.3; P2.7 |
| `routes.ts`; `nav-items.ts` (`NavItem`, `release`, placements, `CURRENT_RELEASE`) | S05 | S06; every UI phase; P2.1 (`flag`) |
| `PublicLayout`, `AppLayout`, `AdminLayout` (`<Outlet />`, `<main id="main">`), `ThemeToggle` | S05 | S06, S09, S10; every page |
| `useSession()` and `SessionUser` shape; dev/test override (`VITE_DEV_SESSION`, `av:dev-session`) | S06 | S07; P1.1 replaces the query function; P1.3 |
| `RequireAuth` (`next` rule), `RequireRole`, `AdaptiveLayout` | S06 | Every protected page; P1.1 adds `RequireVerified` |
| Route tree (replace "Coming soon" elements); `ComingSoonPage`, `NotFoundPage`, `PageMeta` | S06 | S10; every UI phase |
| Dev-only code mechanism and `tools/ci/check-web-prod-bundle.mjs` | S06 | S11; P1.1 (session override must stay out of prod) |
| `apiFetch`, `ApiError`, `NetworkError`, `errorMessageKey`, `createQueryClient`, query-key factory | S07 | S08; every feature `api.ts`/`hooks.ts` |
| Same-origin `/api/*` (Vite proxy; Vercel Edge Middleware with `API_ORIGIN` / `API_PREVIEW_ORIGIN_TEMPLATE`) | S07 | P1.1 cookies; P2.3 (`/socket.io/*`); P3.10 (SSE caveat) |
| `LoadingSkeleton`, `EmptyState`, `ErrorState`, `QueryBoundary` | S08 | Every page (UI-03, global DoD) |
| Service worker config; `useOnlineStatus`; `OfflineNotice`; `ReloadPrompt`; `lighthouse.yml` | S09 | P3.1; P1.14 |
| TSDoc rule and `/dev/components` gallery | S11 | Every UI phase |

**Boundary with M0.2 (in parallel):** M0.3 reads `ErrorCode`, `errorEnvelopeSchema` (PM0.2-S03) and shares the `packages/shared/locales/` folder (PM0.2-S10 owns `email.json`). M0.3 never edits `apps/api`. Conflicts are limited to additive edits in `packages/shared/src/index.ts` and `packages/shared/package.json` `exports`.

**Boundary with P1.1:** P1.1 replaces `useSession`'s query function with `GET /auth/session`, adds sign-in/up and legal pages in place of "Coming soon" elements, adds `RequireVerified`, and reads the `next` parameter with the S06 sanitization rule. No M0.3 structure changes.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Justification |
|---|---|---|---|
| S01 | ~265 | Below | Mostly CSS tokens and configuration; the 18 primitives are generated and excluded. Merging with S03 (→ ~465) would mix theming with localization, two features with separate verification (contrast tests vs language behavior). |
| S02 | ~65 | Below | CI and test-tooling configuration; test code is excluded. Kept separate and early so every later slice can write E2E tests first. |
| S03 | ~200 | Below | i18n setup is compact; the generator script is excluded tooling. |
| S04 | ~190 | Below | A pure converter and formatters; independent of the shell. |
| S05 | ~460 | **In range** | — |
| S06 | ~350 | **In range** | — |
| S07 | ~265 | Below | Client, error mapping and proxy form one feature ("the app talks to the API on its own origin"). |
| S08 | ~165 | Below | Four small components; merging into S07 would mix data access with presentation. |
| S09 | ~215 | Below | PWA configuration is declarative; most effort is verification. |
| S10 | ~195 | Below | One page plus copy. |
| S11 | ~260 | Below | Dev-only documentation surface. |
| **Total** | **~2,630** | | Two slices are inside the range; nine are below. No slice exceeds 500 LOC. |

**If you prefer fewer, larger slices,** these merges would land inside the range at the cost of the one-feature rule:

- S03 + S04 (~390): "localization".
- S07 + S08 (~430): "data access and states".
- S09 + S10 (~410): "public web presence" (weak cohesion; not recommended).
- S01 + S02 (~330): "design system and quality gates" (weak cohesion; not recommended).

This document keeps them separate. Say if you want any of them merged.

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: the target phase is M0.3, with the same conventions as M0.1/M0.2 (Edited SRS IDs only; `docs/slices/M0.3/`; `PM0.3-Sxx`; earlier phases planned but not built).
- D-b: routes for later phases are registered now and render a shared "Coming soon" page.
- D-c: `useSession` is a visitor stub with a dev/test-only override (`VITE_DEV_SESSION=member|admin`), stripped from production and checked in CI.
- D-d: MNT-01 documented components = TSDoc + dev-only `/dev/components` gallery.
- D-e: the `/api/*` proxy is built in M0.3, as Vercel Edge Middleware routing each preview to the matching Render PR API; Vite dev proxy locally.
- D-f: `lighthouse.yml` is built in M0.3; installability is verified with Playwright + Chrome `Page.getInstallabilityErrors` (Lighthouse 12+ has no installable audit).
- D-g: theme defaults to the system preference; toggle in the TopBar and public header; stored in `localStorage`.
- D-h: brand assets are replaceable placeholders (wordmark icons, system font + self-hosted Noto Sans Ethiopic, drafted landing copy for review).
- D-i: the service worker prompts the user to reload on update.
- D-j: the language switcher shows English active, Amharic and Afaan Oromoo disabled ("coming soon").

**Assumptions (plan-consistent; please confirm or correct):**
- **A-1:** `formatDate` lives in the web app (`src/shared/lib/format.ts`, as the M0.3 file table says), not in `@ayoungvest/shared/dates` (as plan §2.5 says). The shared package exposes the converter and month keys; if the API needs formatted dates later (P2.7 emails), the formatter moves to shared then.
- **A-2:** M0.3 has no calendar chooser. `useFormat` reads `session.user.calendar` (P1.1 shape) and defaults to Gregorian; the chooser is P1.3's PreferencesPage.
- **A-3:** besides `VITE_DEV_SESSION`, the override can be set at runtime through `localStorage['av:dev-session']` in non-production builds, so one test build covers visitor, member and admin E2E cases.
- **A-4:** E2E runs against a `--mode test` build (dev overrides compiled in); `size` and the marker scan run on the production build.
- **A-5:** the literal-string lint is tightened from M0.1's `jsx-text-only` to `jsx-only` (JSX text and text attributes such as `aria-label`, `placeholder`, `alt`, `title`), and M0.1's `TITLE` constant workaround is removed.
- **A-6:** `src/dev/**` (the gallery) is exempt from the literal-string lint, because it is developer tooling that never ships.
- **A-7:** a member opening an admin route sees NotFound (mirrors the API's concealment rule in plan §1.4), not an "access denied" page.
- **A-8:** dependencies not named in plan §1.2: `lucide-react` (shadcn's icon set), `sonner` (shadcn's current toast), `@fontsource/noto-sans-ethiopic`, `@vercel/functions` (middleware), `@vite-pwa/assets-generator` (dev), `@lhci/cli` (dev; "Lighthouse CI" is named), `eslint-plugin-jsdoc` (dev), plus shadcn's own Radix/`cva`/`clsx`/`tailwind-merge`. Each needs the one-line PR justification.
- **A-9:** the 250 KB budget counts every non-lazy chunk (dynamic-entry chunks go to `assets/lazy/`). Chunks shared only by lazy routes are counted too, so the check is slightly stricter than "initial JS".
- **A-10:** the offline fallback is the precached SPA shell plus a translated `OfflineNotice`, not a static `offline.html`, because a static file could not use the translation files (C-7).
- **A-11:** route paths: `/`, `/home`, `/network`, `/projects` (Marketplace and public summaries, layout by session), `/projects/new`, `/opportunities` (layout by session), `/notifications`, `/profile`, `/settings`, `/sign-in`, `/sign-up`, `/legal/{terms,privacy,conduct,ip}`, `/admin/*`, `/dev/components`. They match the paths the plan names (`/home`, `/opportunities`, `/projects/new`, `/settings`, `/admin`); P1.3 may redirect `/profile` to `/u/:id`.
- **A-12:** the no-flash theme script is an inline `<script>` in `index.html`; when a Content-Security-Policy is added to the web app (P1.14), it needs a hash for this script.
- **A-13:** `lighthouse.yml` reports Lighthouse scores without failing on them in M0.3; P1.14 sets the thresholds.
- **A-14:** the manifest's `name`, `short_name` and `description` are brand strings in `vite.config.ts`, not translation keys (a manifest cannot change per user language in R1).
- **A-15:** `CURRENT_RELEASE = 'R1'` controls nav visibility until P2.1 introduces feature flags.

**Risks:**
- **R-1:** Vercel Routing Middleware for a non-Next.js (Vite) project must support rewriting to an external origin with cookies passed through. Mitigation: verified first in S07 against a PR preview; fallback is a static `vercel.json` rewrite to the main API (your second option) if middleware proxying fails. The extra proxy hop also changes the API's `TRUST_PROXY` count (PM0.2-S04/S12).
- **R-2:** the Render PR preview URL pattern (`ayoungvest-api-pr-<n>.onrender.com`) is assumed. Mitigation: it is a template env var (`API_PREVIEW_ORIGIN_TEMPLATE`), not code.
- **R-3:** Vercel Deployment Protection can block CI requests to previews. Mitigation: the protection-bypass header from a repository secret in `lighthouse.yml`.
- **R-4:** shadcn/ui, Tailwind v4 and React 19 move fast. Mitigation: pin exact versions (M0.1 `save-exact`); generated primitives are reviewed visually in the gallery.
- **R-5:** the SPA has no server rendering, so crawlers and social previews see little of the landing page. Mitigation: out of scope for M0.3; consider prerendering `/` in P1.14 if SEO matters for launch.
- **R-6:** Noto Sans Ethiopic files are large. Mitigation: `unicode-range` means English pages never download them; fonts are outside the JS budget.
- **R-7:** a stale service worker serving an old shell after deploy. Mitigation: prompt-to-reload, `cleanupOutdatedCaches`, and no API caching.
- **R-8:** S07 depends on PM0.2-S03 (cross-phase). Mitigation: schedule S09/S10 first if M0.2 is behind.
- **R-9:** iOS Safari has no install prompt. Mitigation: documented "Add to Home Screen" path; native apps arrive in P3.1.

**Gaps (known, not silently dropped):**
- **G-1:** PERF-04 "images served compressed and lazy-loaded": M0.3 has no content images; feature phases (P1.3 avatars with `sharp`, P1.6 media) and P1.14 T2 cover it.
- **G-2:** L10N-01 Amharic and Afaan Oromoo (P2.11, P3.9), the calendar chooser (P1.3) and native-speaker review.
- **G-3:** ACC-A-01 manual screen-reader test (P1.14 T15).
- **G-4:** UI-05 form behavior is not part of M0.3 (forms start in P1.1).
- **G-5:** SRS 2.3 "tolerate dropped connections" at the data level (offline queues, cached reads) is P3.1; M0.3 delivers the offline shell and notice.
- **G-6:** SRS 2.3 lists Chrome, Edge, Firefox and Safari; the plan's E2E projects are Chromium only. Cross-browser checks are not in M0.3 (candidate for P1.14).
- **G-7:** final visual design and logo (M0.4 T3); tokens and icons are placeholders.

**Unresolved questions:** none block S01–S11. A-1 to A-15 are open for your confirmation, and the landing copy (S10) needs your review.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase M0.3 requirement mapped to at least one slice | Yes: UI-01, UI-02, UI-03, UI-04, UI-06, C-7, L10N-01 (R1 part), PERF-04, ACC-A-01 (plan's M0.3 parts), MNT-01 (documented components), SRS 2.3 (PWA) and SRS 2.2 (landing) are mapped (§7). Parts owned by other phases are gaps G-1 to G-7 with owners. |
| Every plan task T1–T10 mapped | Yes (§7) |
| Every plan file-table row mapped | Yes (§7) |
| Every plan test and DoD item verified by a slice | Yes (§7); "Lighthouse installable" replaced by the Chrome installability check per your decision D-f |
| Your decisions D-b to D-j reflected | Yes: S06 (Coming soon, dev override, bundle scan), S11 (TSDoc + gallery), S07 (Edge Middleware + Vite proxy), S09 (installability check, `lighthouse.yml`, reload prompt), S01/S05 (system theme + toggle), S01/S09/S10 (placeholders), S03 (switcher) |
| Each slice implements exactly one cohesive feature | Yes: design system / test gates / i18n / calendar and formatting / navigation and layouts / routing and guards / API client and proxy / UI states / PWA / landing / component docs |
| Each slice has a clear scope boundary (included and excluded) | Yes, in §3 of each slice |
| Production LOC excludes tests, generated primitives, tooling scripts, assets and docs | Yes (§2 methodology) |
| Exceptions to 300–500 justified, not inflated | Yes (§9) |
| File paths: no existing code; paths are New or created by an earlier slice (M0.1, M0.2 or M0.3) | Yes |
| Dependencies form a valid order with no cycles | Yes (§5, §6); one cross-phase dependency (S07 → PM0.2-S03) is explicit |
| No slice relies on unimplemented functionality | Yes. Manual prerequisites (Vercel env vars, bypass secret) are listed in S07 and S09. |
| Tests and acceptance criteria verify observable behavior | Yes |
| No scope leakage into P1.x | Yes. Feature pages, real sessions, preferences and flags are excluded; routes exist only as "Coming soon" placeholders by your decision. |
