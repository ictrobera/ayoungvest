---
title: Design References and Visual Direction
status: Proposed (input for M0.4)
owner: Sebona Waktole (product owner)
phase: M0.4
created: 2026-10-26
related: docs/product/entrepreneurial-ux-context.md, docs/IMPLEMENTATION_PLAN.md
---

# Design References and Visual Direction

> **How to use this document**
>
> This is the visual-design input for M0.4. It replaces the placeholder palette from M0.3-S01 (M0.4 T3) and guides the design system. It is **not** an instruction to redesign the app in one pass: work follows the normal slice workflow (plan first, one branch per slice, at most 500 lines, screenshots, approval before merging).

## 1. References (inspiration only)

| Reference | What it is | How we use it |
|---|---|---|
| [Impeccable](https://impeccable.style/) | A design skill for Claude Code that steers away from generic "AI-looking" UI | **Optional tool.** Vet it before installing (see section 2) |
| [Open Design](https://open-design.ai/) | An open-source AI design tool | Visual inspiration only; not part of the build |
| [LinkedIn](https://www.linkedin.com/) | A professional network | Usability reference for profiles, feed and navigation patterns |

**Never copy** any reference's branding, layouts, logos, illustrations or text.

## 2. Vetting a Design Tool Before Installing

Before installing Impeccable (or any design skill or plugin), report:

1. source repository and maintainer;
2. latest release date (the 7-day rule applies);
3. license;
4. exactly which files it adds to the repo, and whether it runs any code or network calls;
5. whether it is needed at all, or the same guidance fits in DESIGN.md.

Install only after the product owner approves, and record the decision in the decision log.

## 3. Visual Direction

**Character:** premium, trustworthy, ambitious but practical, youthful but professional, African in confidence, global in standards.

**Palette** (final values chosen in M0.4 T3; every pair is tested):

| Role | Direction |
|---|---|
| Primary | Restrained forest green / emerald (growth, confidence) |
| Text | Deep charcoal / ink |
| Background | Warm white, neutral greys |
| Accent | Subtle gold or sunrise orange: decorative, milestones, large text only |
| Status | Success, warning, danger, always paired with an icon or text |

**Typography:** one modern, highly legible typeface for Latin script, plus Noto Sans Ethiopic for Amharic (already set up). Clear hierarchy, generous line-height, room for longer translations.

**Layout and components:** generous whitespace, consistent radii, clear borders, purposeful spacing; reuse the existing shadcn primitives and tokens.

**Motion:** subtle and meaningful (progress, connection); none when the system asks for reduced motion.

**Avoid:** excessive gradients, glassmorphism, neon, oversized rounded pills, random floating shapes, meaningless animation, stock-photo clichés, fake statistics.

## 4. Fixed Technical Rules (from M0.3)

- Keep the token structure from M0.3-S01; only values change.
- WCAG AA: at least 4.5:1 for normal text, 3:1 for large text and UI elements, checked by the automated contrast test in both themes.
- Light and dark themes, no flash on load.
- Bundle budget: 250 kB for the first load; illustrations are light SVG or CSS, loaded only where used.
- One icon library (lucide), one stroke style.
- Document the system in `DESIGN.md` (tokens, type scale, spacing, components, do and don't).

## 5. Public Text Proposed for Approval

These need explicit approval (D-192) before they ship:

- Tagline: **"Where young ideas meet opportunity."**
- Brand phrase: **"Discover. Build. Connect. Grow."**

## 6. Proposed M0.4 Slices

| Slice | Deliverable |
|---|---|
| Design tool vetting | Report from section 2; install only if approved |
| Final palette (T3) | New token values, contrast tests passing, swatches in the PR |
| Typography and spacing | Type scale, spacing scale, DESIGN.md |
| Component polish | Existing primitives restyled to the system; before/after screenshots |
| Landing page | Built with `entrepreneurial-ux-context.md`, approved text only |

## 7. Rules for Every Slice

- Follow the SRS and the implementation plan. Anything outside the SRS is listed as a proposal, not built.
- No claims that aren't true yet ("verified", "AI-powered", user numbers, partners).
- No investment features or wording without legal review.
- Every visible control performs a real action.
- Mobile and desktop screenshots in every UI PR; approval before merging.
