# Phase P3.9 — Afaan Oromoo localization: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.9 — Afaan Oromoo localization" (same tasks as P2.11 for `om`).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.8/` (planned, **not built**); P2.11 is the template.
**Slice ID format:** `PP3.9-Sxx`.
**Format:** mixed, like P2.11 — code slices S01–S03; S04 is a mixed translation/review slice with owner, pass/fail and evidence.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.9 scope summary

**Objective (from the plan, refined by your decisions):** Afaan Oromoo (Qubee, Latin script) becomes available with native-speaker-reviewed translations of all existing namespaces, explicit calendar labels, an Oromo scam-phrase list, its own availability flags and SEO, and a new time-limited English-fallback rule for later features (shared with Amharic) that never applies to legal, safety or consent texts.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| L10N-01 (R3) | "… Afaan Oromoo at R3; users switch language at any time; dates, numbers and the Ethiopian calendar display correctly where chosen." | S01–S04 |
| UI-06 | Script support (Qubee needs no extra font) | S02 |
| TRS-07 (om) | Scam warnings for Oromo text | S03 |
| AI-26 (boundary) | Mentor conversation in Oromo is R4 | §8 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P2.11 | i18n report, parity checks, sheet workflow, translator role and feedback queue (locale-aware), coverage gate, `LocaleAvailability`, two-flag pattern, shared formatter | S01, S02, S04 |
| P2.4 | Scam detector, corpus CI, Afaan Oromoo list (backlog) | S03 |
| M0.3 | `LANGUAGES` with `om` disabled ("coming soon") | S02 |
| P1.1 | Legal documents with `locale` | S04 |
| P1.9 | Search tokenization | S04 |

**Your decisions for this phase (2026-10-19):**

- **Calendar and formats:** same rule as Amharic — Ethiopian calendar by default for `om`, Oromo month names from the `om` locale files (a native-speaker translator decides in the om glossary which names represent the Ethiopian calendar), Gregorian in brackets, 24-hour times with time zone, M0.3 converter everywhere, `Intl` only for numbers/currency (ETB first); users can switch to Gregorian. **In `om` the calendar is always labelled explicitly** (e.g. "… 2019 (A.L.I.)" and the Gregorian in brackets with its label) — not only for deadlines — so Ethiopian and Gregorian months can't be confused. Qubee needs no extra font. Converter output with om month names tested at Pagume and new-year boundaries.
- **Oromo scam list:** `phrases.om.ts` with an invented test corpus (≥ 50/≥ 50), Qubee normalization (case, apostrophe/hudhaa variants ' ’ ʼ) **without destructively collapsing double vowels** — each phrase rule lists its accepted spelling variants (with and without double vowels or the hudhaa), approved by the translator; precision/recall thresholds as for `am`; enabled only after translator sign-off (otherwise UI ships in `om` with the list off); **every enabled language list runs on all text**, since messages often mix Afaan Oromoo, Amharic and English; invented examples only.
- **Flags, legal and SEO:** two flags `lang_om` (cohorts) and `lang_om_public` (global, `?lang=om` + `hreflang`), same OR rule and saved-preference fallback as P2.11; legal documents in `om` only after counsel review, non-binding with "The English version is binding" (M0.4 counsel item with a needed-by date), English with a note until then; admin flag screen shows om coverage before enabling; the switcher lists **"Afaan Oromoo"** in its own name; when both `am` and `om` are enabled, detection respects the browser's preference order.
- **Later features (applies to `om` and `am`):** ship `om` at 100% of the namespaces that exist when P3.9 completes. New feature strings may show in English for `om`/`am` users with a small "Not yet translated" note, **only for a set period (30 days after the feature is enabled, config)**; the coverage report flags overdue namespaces to the translator queue and the founder. **Legal, safety and consent texts** (scam warnings, AI consent, data notices) **can't fall back**: the feature's `om`/`am` version waits until those are translated and reviewed. Mentor conversations in Oromo stay R4 (AI-26).

**Out of scope:** Oromo AI conversations (R4, AI-26); Geʽez-script Oromo; machine translation of content.

**Phase dependants:** P3.10–P3.16 (new namespaces follow the grace-period rule; AI consent strings are "critical" and block the om/am feature version until translated).

---

## 2. Decomposition principles and methodology

**Principles:** reuse P2.11 tooling; generalize where it was `am`-specific; add the grace-period rule centrally so all locales follow it. TDD for the fallback rule, detection order, calendar labels and the Oromo corpus.

**LOC methodology:** unchanged — translation strings are effort, not LOC. Estimates only.

---

## 3. Slice overview

| Slice ID | Type | Feature | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP3.9-S01 | Code | Locale-agnostic coverage and grace-period fallback | P2.11 | ~420 LOC | Generalized tooling for any locale; namespace introduction dates; 30-day fallback with note; critical key classes blocking feature versions; overdue flags to translators and founder. |
| PP3.9-S02 | Code | Afaan Oromoo availability, detection and formats | S01, P2.11 | ~380 LOC | `lang_om`/`lang_om_public`, multi-locale detection by browser order, switcher name, `?lang=om` + `hreflang`, explicit calendar labels in om, Oromo month names, boundary tests. |
| PP3.9-S03 | Code | Afaan Oromoo scam-phrase list | P2.4, P2.11 | ~380 LOC | `phrases.om.ts` with approved variants, Qubee normalization, corpus CI, all lists on all text, sign-off gating. |
| PP3.9-S04 | Mixed | Afaan Oromoo translations, review and quality | S01–S03 | ~120 LOC + ~10–15 pd | `om` locale files, glossary, legal versions after counsel, E2E in `om`, search samples, sign-off. |

---

## 4. Shared definitions

- **Namespace metadata (`locales/_meta.json`):** `{ namespace: { introducedAt, featureFlag?, critical: boolean, criticalKeys?: string[] } }`; `critical` covers legal, safety and consent texts (e.g. `legal`, `safety`, `scam`, `consent`, `ai-consent`, `privacy-notices`).
- **Fallback rule (per locale L ≠ en):** for a missing key in L: if the key/namespace is critical → no fallback; the feature's L version is unavailable (feature flag's L-gate reports "awaiting translation"); else if `now ≤ featureEnabledAt(L) + GRACE_DAYS` (30) → English with "Not yet translated" marker; else → still English but the namespace is **overdue** (reported to translators and the founder; CI coverage job fails for that locale's release checklist — A-1).
- **Calendar labels (om):** Ethiopian dates suffixed with the glossary label (e.g. "A.L.I."), Gregorian with its label (e.g. "A.L.G." — glossary decides — A-2).

---

## 5. Detailed slice specifications

### PP3.9-S01 — Locale-agnostic coverage and grace-period fallback

**1. Identity**
- **Feature:** the P2.11 report, parity checks, sheets and coverage gate work for any locale; namespaces carry introduction dates and a critical flag; non-critical missing keys fall back to English with a "Not yet translated" note for 30 days after the feature is enabled in that locale, then become overdue (reported); critical texts never fall back and hold back the feature's localized version.
- **Value:** L10N-01 quality at scale; your later-features rule (also for `am`).

**2. Traceability:** SRS L10N-01, C-7; P2.11 tooling and D-039; your decision (supersedes P2.11's strict 100% gate for new namespaces — D-076).

**3. Scope**
- **Included:** generalize `i18n-report`, `i18n-parity`, `i18n-sheet` to `--locale`; `locales/_meta.json` maintained by a CI check (new namespace without metadata fails); web `t()` wrapper: missing non-critical key in grace → English text + `<span class="untranslated-note">` (accessible label "Not yet translated"); critical keys missing → the feature's route/component in that locale shows a localized notice "This feature isn't available in your language yet" with a **"View in English"** button that shows only that feature's pages in English for the current visit and never changes the saved language (A-3); `FeatureLocaleGate` integrates with P2.1 flags (feature enabled per locale only when critical keys are approved); coverage job: per locale per namespace status (`complete`, `in_grace(days_left)`, `overdue`, `blocked_critical`) published for the admin flag screen; overdue → notification to translators (P2.11 queue item) and founder (staff alert); `GRACE_DAYS` config (30); same rules applied to `am`.
- **Excluded:** om specifics (S02–S04).
- **Edge cases:** feature enabled before P3.9 for `am` (already 100%) → unaffected; feature flag turned off and on → grace measured from first enablement (A-4).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Tooling generalization (`--locale`) | Modified | 90 |
| `_meta.json` + CI check | New | 50 |
| `t()` fallback wrapper + note | Modified | 70 |
| `FeatureLocaleGate` + flag integration | New | 90 |
| Coverage status job + notifications | New | 90 |
| Config, strings | Modified | 30 |
| **Total** | | **~420** |

**6. Steps:** rule tests → wrapper → gate → meta CI → coverage job → notifications.

**7. Testing plan:** missing non-critical key within 30 days → English + note; after 30 days → overdue flagged and notifications sent; missing critical key → localized notice, no English text shown silently; "View in English" shows that feature in English for the visit only and leaves the saved language unchanged; grace period not reset by turning the feature off and on; new namespace without metadata fails CI; same behaviour for `am`.

**8. Acceptance criteria:** later features can launch with a bounded English fallback, never for legal, safety or consent texts.

**9. Dependencies:** P2.11, P2.1. **Unresolved:** A-1, A-3, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.9-S02 — Afaan Oromoo availability, detection and formats

**1. Identity**
- **Feature:** `om` is enabled through `lang_om` (cohorts) and `lang_om_public` (global, public `?lang=om` with `hreflang`); detection respects the browser's preference order across `am`/`om`/`en`; the switcher shows "Afaan Oromoo"; dates in `om` use Oromo month names with explicit calendar labels everywhere, Gregorian in brackets, 24-hour times.
- **Value:** L10N-01 (R3), UI-06; plan items (flag `lang_om`, Qubee).

**2. Traceability:** SRS L10N-01, UI-06; plan P3.9 list; P2.11 S02/S03 patterns.

**3. Scope**
- **Included:** P2.1 registry: `lang_om`, `lang_om_public`; `LocaleAvailability` generalized (`isLocaleAvailable(code)` = `lang_<code>(actor) || lang_<code>_public`); `Accept-Language` negotiation picks the highest-q **available** locale (e.g. `om` before `am` if listed first); `LANGUAGES` enables `om` with `nativeName: 'Afaan Oromoo'`; edge `hreflang` adds `om`; sitemaps list `om` URLs when public; shared formatter: `om` calendar default Ethiopian; month names via `t('dates:ethiopianMonth.N')` (om glossary); **explicit labels on every date** in `om` (Ethiopian label after the year, Gregorian in brackets with its label) — A-2; boundary tests (Pagume 5/6, new year) with om names; no font changes (Qubee); admin flag screen shows om coverage (S01 report) before enabling.
- **Excluded:** translations (S04).
- **Edge cases:** saved `om` preference while unavailable → English with note (P2.11 rule); `?lang=om` unknown when disabled → English.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Flags + availability generalization | Modified | 70 |
| Multi-locale negotiation | Modified | 60 |
| Switcher/LANGUAGES, edge `hreflang`, sitemaps | Modified | 80 |
| Formatter om labels + month names | Modified | 110 |
| Admin coverage display reuse | Modified | 30 |
| Strings | Modified | 30 |
| **Total** | | **~380** |

**6. Steps:** negotiation tests → availability → switcher/SEO → formatter tests → formatter.

**7. Testing plan:** browser `om, am, en` → om when available, am when om disabled; `?lang=om` + `hreflang`; switcher shows "Afaan Oromoo"; om dates always labelled; Pagume and new-year boundaries correct with om names; cohort vs public flag rules.

**8. Acceptance criteria:** om is selectable and dates are unambiguous.

**9. Dependencies:** S01, P2.11, P2.1, M0.3. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.9-S03 — Afaan Oromoo scam-phrase list

**1. Identity**
- **Feature:** an Oromo phrase list whose rules list translator-approved spelling variants (with/without double vowels and the hudhaa), Qubee normalization (case, apostrophe variants), an invented corpus with CI thresholds, enablement only after sign-off, and the detector running every enabled list on all text.
- **Value:** TRS-07 for Oromo; P2.4 backlog item.

**2. Traceability:** SRS TRS-07; P2.4 S05 (detector), P2.11 S04 (sign-off).

**3. Scope**
- **Included:** `packages/shared/src/safety/phrases.om.ts` (rules with `variants[]`); `normalize.om` (lowercase; map ' ’ ʼ to one apostrophe form; no vowel collapsing); corpus `scam-corpus/om.json` (≥ 50 positive/≥ 50 negative, invented only); CI thresholds from config (precision 0.9, recall 0.8); `SCAM_LISTS_ENABLED` includes `om` only after a translator `scam_list` sign-off for `om` (P2.11 S04 table); detector change: run **all enabled lists** on every text regardless of the UI or content language (mixed-language messages); performance test with all lists enabled on a 50 KB adversarial string.
- **Excluded:** UI changes (warnings are language-independent components).
- **Edge cases:** a phrase matching in two languages → one flag per rule category (deduped).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `phrases.om.ts` | New | 170 |
| Oromo normalization | New | 50 |
| Detector all-lists change + dedupe | Modified | 70 |
| Enablement gating + config | Modified | 50 |
| CI thresholds for om | Modified | 40 |
| **Total** | | **~380** |

**6. Steps:** corpus (invented) → normalization tests → list → detector change → gating → CI.

**7. Testing plan:** om corpus meets thresholds; variants with/without double vowels and hudhaa match only where listed; mixed om/am/en message flagged by the right rules; disabled until sign-off; regex performance with all lists.

**8. Acceptance criteria:** Oromo scam warnings work without false collapsing and only after review.

**9. Dependencies:** P2.4, P2.11. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.9-S04 — Afaan Oromoo translations, review and quality (mixed)

- **Deliverables:** `packages/shared/locales/om/*.json` for every namespace existing at completion (UI, errors, notifications, emails, vocab labels, SEO/OG, help pages, Mentor UI strings that exist by then); `docs/l10n/om-glossary.md` (incl. Ethiopian and Gregorian calendar labels and month names, key terms); `docs/l10n/om-review.md` sign-offs per namespace (translator role); Oromo legal versions after counsel review (non-binding, English binding note; PM0.4-S32) — English with a note until then; Oromo scam list sign-off (S03); Playwright full suite on mobile with `locale=om` plus the pseudo-locale run; search tests with real Qubee samples (profiles, projects, opportunities, resources).
- **Code (~120 LOC):** legal loader for `om`, Playwright `om` project, config switches.
- **Owner:** Founder (arranges translators), native-speaker translators (translator role), Counsel (legal), Developer.
- **Effort (estimate):** translation ~8–12 pd, review ~2–3 pd, integration ~1 pd.
- **Pass/fail:** **pass** = 100% approved coverage of existing namespaces (S01 gate), all namespaces signed off, E2E green in `om`, search tests green, legal versions published or English-with-note in place, scam list signed off or explicitly off. **Fail** blocks enabling `lang_om`/`lang_om_public`.
- **Evidence:** `docs/l10n/om-review.md`, CI coverage report, Playwright `om` report.
- **Dependencies:** S01–S03; PM0.4-S32.

---

## 6. Dependency graph and order

```
S01 ──▶ S02 ──┐
S03 ──────────┼──▶ S04
```

**Order:** S01 and S03 in parallel → S02 → S04 (translation can start once S01's sheet export exists).

---

## 7. Traceability matrix

| Item | Slice(s) |
|---|---|
| Inventory report (om) | S01 |
| Native translations + review in `om-review.md` | S04 |
| Flag `lang_om` (+ `lang_om_public`) | S02 |
| Qubee, no special font | S02 |
| E2E in `om` | S04 |
| Mentor UI strings included; conversation R4 | S01 (grace rule for later strings), S04 |
| L10N-01 (R3) DoD: 100% coverage + sign-off | S04 |
| TRS-07 (om) | S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `_meta.json` (introducedAt, critical) + grace-period fallback | S01 | Every later phase adding namespaces (P3.10–P3.16, R4) |
| `FeatureLocaleGate` | S01 | Features with critical texts (AI consent, scam, legal) |
| Multi-locale negotiation | S02 | Future languages |
| All-lists detector | S03 | All content |

**Boundaries:** AI-26 (Mentor conversation in Oromo) is R4; AI consent and safety texts for P3.10+ are critical and must be translated before the om/am versions of those features open.

---

## 9. Budget summary

| Slice | Type | Estimate |
|---|---|---|
| S01 | Code | ~420 LOC |
| S02 | Code | ~380 LOC |
| S03 | Code | ~380 LOC |
| S04 | Mixed | ~120 LOC + ~11–16 pd |
| **Total** | | **~1,300 LOC + ~11–16 pd** |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: Ethiopian default with explicit labels on every om date, Oromo month names decided by the translator, Gregorian in brackets, boundary tests.
- D-b: Oromo scam list with approved variants (no vowel collapsing), invented corpus, sign-off gating, all enabled lists on all text.
- D-c: two flags, counsel-reviewed non-binding legal versions, "Afaan Oromoo" in the switcher, browser order between am/om.
- D-d: 30-day English fallback with a note for later non-critical strings (am and om), overdue reporting, no fallback for legal/safety/consent texts.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-075 to D-077. **M0.4:** PM0.4-S32.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed):** after 30 days the English fallback with the note continues and the locale's release checklist shows failing; the feature isn't hidden.
- **A-2 (confirmed):** the translator picks both calendar labels in the glossary, reviewed together.
- **A-3 (confirmed, changed):** missing critical text → localized notice with a "View in English" button that applies only to that feature's pages for the current visit and never changes the saved language (same as the `?lang` rule).
- **A-4 (confirmed):** the 30 days start at first enablement for that language; switching off and on doesn't reset the count.

**Founder / counsel actions:** arrange native Oromo translators; approve the om glossary; counsel review of Oromo legal versions (PM0.4-S32).

**Risks:**
- **R-1:** translator availability; grace rule limits impact on later features.
- **R-2:** Qubee spelling variation; variant lists approved by translators.

**Gaps:** Oromo AI conversation (R4).

**Unresolved questions:** none. A-1 to A-4 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan items mapped | Yes (§7) |
| L10N-01 (R3) DoD covered | Yes (S04) |
| Earlier commitments (P2.11, P2.4, M0.3, P1.1, P1.9) covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-075 – D-077; PM0.4-S32) |
| Code slices sized; mixed slice has owner, pass/fail, evidence | Yes |
| No scope leakage | Yes; Oromo AI conversation excluded |
