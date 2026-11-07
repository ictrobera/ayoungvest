---
title: Design Tool Vetting — Impeccable
status: Decided (D-211, 2026-10-26)
slice: PM0.4-S00
related: docs/product/design-references.md §2, docs/product/srs-change-proposals.md
---

# Design Tool Vetting — Impeccable

**Decision (founder, 2026-10-26, D-211): don't install Impeccable.** Use the "no tool, just `DESIGN.md`" option: the design principles go into `DESIGN.md` (PM0.4-S45), written in our own words.

**Method:** the npm registry metadata and the project README only. **Nothing was downloaded, installed or run** (founder's instruction: the README was enough to decide). README claims were not verified against the code.

## 1. The five checks (design-references §2)

| Check | Finding |
|---|---|
| 1. Source and maintainer | `impeccable` on npm; repository `github.com/pbakaus/impeccable`; maintainer Paul Bakaus. |
| 2. Latest release (7-day rule) | 4.7.0, published 2026-10-19 17:55 UTC; it passed the 7-day rule on 2026-10-26. Previous: 4.6.0 (2026-10-15). Frequent releases (4.0.4 to 4.7.0 in about six weeks). |
| 3. Licence | Apache-2.0. |
| 4. Files added, code and network calls | See section 2. |
| 5. Needed at all? | No. See section 3. |

**What the npm package is:** a small command-line installer (`impeccable`; 6 files, 56,670 bytes unpacked, no dependencies). The design skill itself (one skill with 24 commands for critique, audit, polish, typography, colour, layout, animation and similar) is brought in by the installer, or from the GitHub repository, a ZIP or a Claude Code plugin.

## 2. What it would add and do (per the README)

**Files written to the repository:**
- a `.impeccable/` folder (configuration, design data, critiques, plus local caches and screenshots);
- skill folders for each AI tool (for Claude Code, under `.claude/`);
- **hook configuration** (for Claude Code, `.claude/settings.local.json`): code that runs automatically during the agent's tool calls;
- `PRODUCT.md` and a root `DESIGN.md` from its `init` and `document` commands.

Global installs also write to `~/.claude` (or similar) and `~/.impeccable/` (engine binary, telemetry setting, a seed salt).

**Network activity:**
- the launcher **downloads an engine binary** once into `~/.impeccable/bin/`; the README doesn't name the host;
- starting a new design **always calls an API at impeccable.style**;
- installing pulls the npm package or clones from GitHub; URL scans open pages in a locally installed browser.

**Telemetry: on by default.** The README describes anonymous records of which design option was shown and chosen, and says project names, files and code are never sent. It can be switched off with a command, an environment variable (`DO_NOT_TRACK=1`) or a config setting.

## 3. Comparison

| | Impeccable | No tool, just `DESIGN.md` (chosen) |
|---|---|---|
| Design guidance | 24 commands; flags common "AI-looking" patterns | Our principles, written down once in S45 from design-references §3–4 and entrepreneurial-ux §6 |
| Code that runs | Hooks run automatically during tool calls; an engine binary | None |
| Network and privacy | Engine download from an unnamed host; an API call for each new design; telemetry on by default | None |
| Supply chain | A frequently updated third-party package and binary to vet on every update | Nothing new |
| Fit with our rules | Doesn't fit our security and privacy rules (auto-running code, unnamed download host, default telemetry); every frequent update would need re-vetting under the 7-day rule | Fits; reviewed like any other doc |
| Effort | Install and configure; vet each update | Write `DESIGN.md` in S45 (already planned) |

## 4. Reasons for the decision

1. It adds **hooks that run automatically** during tool calls.
2. It **downloads an engine binary from a host the README doesn't name**.
3. It **always calls the impeccable.style API** when starting a design.
4. **Telemetry is on by default.**

Together these don't fit our security and privacy rules. The useful part, the design principles, costs nothing to capture ourselves.

## 5. What happens instead

- **PM0.4-S45** writes `DESIGN.md`: tokens, type scale, spacing, components, and a "do and don't" list (for example: no excessive gradients, glassmorphism, neon or oversized pills; one icon library; WCAG AA in both themes; low-bandwidth first). In our own words, not copied from any tool.
- Revisit only if the founder asks; any new tool goes through the same five checks.

**Source:** the Impeccable README, `https://github.com/pbakaus/impeccable` (read 2026-10-26), and the npm registry entry for `impeccable` 4.7.0.
