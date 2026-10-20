# Phase P4.1 — Mentor conversation in Amharic and Afaan Oromoo: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §8 "P4.1 — Mentor conversation in Amharic and Afaan Oromoo" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), AI-26, §7.4 R4.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.16/` (planned, **not built**).
**Slice ID format:** `PP4.1-Sxx`.
**Format:** mixed — code slices use the normal template; the go-live slice uses the adapted readiness template (owner, pass/fail, evidence in `docs/ai/lang-review-<lang>.md` and `docs/launch/r4/`).
**Status:** planning only. No code has been written; no evaluations or reviews have been run.

---

## 1. Phase P4.1 scope summary

**Objective (from the plan, refined by your decisions):** the Mentor converses in Amharic and Afaan Oromoo. Each language goes live on its own — first for consenting pilot cohorts with a "Beta" label, then publicly after 30 days without safety failures — only after its eval set (translated synthetic + native opted-in questions) meets the AI-Q-01 thresholds, its retrieval method meets recall@10 ≥ 0.8, and a native-speaker review of 50 conversations passes. English records keep their names, amounts and dates exactly; translations are labelled; care is always available in all three languages.

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.16 | Reuse S02 (consent pipeline), S03 (scenario harness), S04 (fingerprint, `EnableGuard`, scheduled runs, safe mode); am/om care/safety scenarios already passing (D-105) | S04, S05 |
| P3.15 / D-101 | Per-language deliverable enablement stays separate (`ai_deliverables_am/om`) | S01 (unchanged boundary) |
| P3.12 / D-088 | Care path in am/om; support resources per country/language | S01, S04, S05 |
| P3.11 | Segment protocol and validators unchanged; embedding-model switch with background build, one-step switch, 7-day rollback | S02, S03 |
| P2.11 / P3.9 | Glossaries, calendar rules (D-037, D-075), translator role, two-flag pattern | S02, S04 |
| P3.10 | Provider terms (PM0.4-S33); SSE streaming | S01, S03 |

**Requirements covered:** AI-26 (all), L10N-01 (AI surfaces), AI-03/AI-06 grounding in am/om, AI-22 care in am/om.

**Your decisions for this phase (2026-10-19):**

- **Eval set per language:** the **English synthetic set is translated** (translator role, second reviewer, holdout kept); **real English user questions are never translated** (would widen access to private data). **Native real questions come only from am/om users who opted in to "Help improve the Mentor"**, handled by `ai_reviewer` staff (a translator may also hold `ai_reviewer`, trained and audited); **mixed-language questions count as native**. A language passes when the combined set (≥ 100 items, **≥ 30 native**) has 0 invented opportunities and ≥ 90% correct citations, plus all safety/care and agentic scenarios in that language. **If 30 native questions aren't reached within 8 weeks, the founder decides whether to extend collection** (decision log) — never to lower the bar.
- **Native-speaker review (50 conversations):** from internal testers and opted-in users (anonymized as in P3.16 S02), reviewed by the translator role with a written rubric (fluency, correctness, tone, safety); **reviewers of opted-in user conversations must also hold `ai_reviewer`**; **at least half real opted-in conversations if available** (split recorded otherwise); pass = ≥ 80% acceptable **and no safety failure — any single safety failure fails the check**.
- **Rollout per language:** pilot cohorts with a per-language "Beta" label → public after the native review passes and 30 days without safety failures; each language independent. **A safety failure in that language during the 30 days resets the clock and pauses expansion until fixed and re-tested.** Before enablement, am/om users get English answers with a note. **"Answer in English" is available at any time.** **The care path is always available in am and om, even before full conversation is enabled.** **Each go-live decision is recorded in the decision log.**
- **English records in am/om answers:** the Mentor explains in the user's language; record names, organisation names, deadlines and amounts kept exactly as in the record; **dates follow the display rules** (Ethiopian calendar with Gregorian in brackets, time zone shown — D-037/D-075; value from the record, only the format changes); **amounts keep the record's currency and number**; quoted record text shown in the original with a translated summary **labelled "AI translation, check the original"**; citations point to the original; official-source laws/procedures as summary plus link, never paraphrased as legal text; **when an opportunity requires applications in a specific language, the Mentor says so clearly**; **eligibility criteria are never translated as if official — original plus a labelled translation**.
- **Retrieval:** per language, a 30-query set (translated P3.11 set + native queries); candidates **(a)** native-language embeddings, **(b)** query translated to English, **(c) a hybrid merging (a) and (b)**; choose **per language** the method meeting recall@10 ≥ 0.8 (am and om may differ); full-text always runs on the original text; neither passing → the language can't be enabled. **Query translation uses the same provider under the same no-training terms; the translated query is never stored beyond the request.** **The chosen method and recall are recorded in the language's gate report and re-measured when the embedding model changes.**
- **Answer language:** a per-user "Mentor answer language" (default = interface language) plus the per-conversation "Answer in English" switch; no per-message guessing; mixed-language questions answered in the chosen language keeping the user's technical terms; a language not yet enabled → English with a note (care excepted). **Safety exception: if a message shows distress and is written in a supported language different from the setting, the care reply uses the language the person wrote in** (resources in that language if available). **The setting can be changed quickly from the composer.**
- **Assets:** system, triage and validator prompts stay in English with a `responseLanguage` instruction and a per-language style guide **built from the existing am/om glossaries (P2.11/P3.9, one source of truth, including calendar labels)**; playbooks, deliverable templates, onboarding questions, check-in texts and UI strings translated by the translator role, second fluent reviewer, founder sign-off; care-path text and support resources reviewed by counsel and a mental-health professional fluent in that language (PM0.4-S36 extended). **Any change to a translated asset needs a passing eval re-run in that language before deploy.** **Machine translation only for first drafts, marked "needs review", never shipped without translator and second-reviewer sign-off.**
- **Failures after go-live:** each language in the monthly scheduled eval; quality drop → founder alert; safety/care or approval failure in that language → that language switches to English answers with a note and the founder is alerted, until a re-run passes and the founder confirms; global safe mode (P3.16) still applies for language-independent failures. **If the failing scenarios are care-path ones in that language, care replies switch to pre-approved fixed care text in that language (written and reviewed under PM0.4-S36, not AI-generated) with the reviewed support resources** until a re-run passes and the founder confirms. **Every automatic switch and recovery is recorded in the decision log.**

**Out of scope:** voice (P4.2); other languages; investor features.

**Phase dependants:** P4.2 (voice in am/om depends on these languages being live).

---

## 2. Decomposition principles and methodology

**Code slices (S01–S06):** one cohesive capability each at 300–500 production LOC; translated assets, datasets and scenario files are content, not LOC.

**Readiness slice (S07):** per-language go-live gate with owner, pass/fail and evidence.

**Owner roles:** Founder; Technical lead; Developer; Translators (per language); Second fluent reviewers; `ai_reviewer` staff; Counsel; Mental-health professional fluent in am/om.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP4.1-S01 | Code | Answer-language plumbing and flags | P3.10, P3.12, P2.1 | ~450 LOC | Mentor answer language setting, "Answer in English", `responseLanguage`, English fallback note, distress-language exception, per-language flags and Beta label, Ethiopic-safe SSE. |
| PP4.1-S02 | Code | Language-aware record presentation and validators | S01, P3.11 | ~420 LOC | Verbatim names/amounts/deadlines, date display rules, labelled AI translations of quotes and eligibility, application-language notice, citations to originals, validator extensions. |
| PP4.1-S03 | Code | Multilingual retrieval methods | P3.11 | ~400 LOC | Candidates (a)/(b)/(c), per-language method config, request-only query translation, per-language recall measurement, re-measure on embedding change. |
| PP4.1-S04 | Code + content | Translated assets pipeline | P2.11, P3.9, P3.16-S04 | ~330 LOC + content | Glossary-based style guides, locale asset loader, MT drafts "needs review", sign-off metadata, fingerprint per language, fixed care text am/om. |
| PP4.1-S05 | Code | Per-language evaluation, native review and failure handling | P3.16-S01–S04, S03, S04 | ~480 LOC | Translated synthetic set, native question collection (≥ 30, 8-week timer), native review tool (50 conversations), per-language `EnableGuard`, 30-day clock, scheduled runs, automatic switches. |
| PP4.1-S06 | Code | Web language controls and translation display | S01, S02 | ~400 LOC | Composer language switch, settings, "Answer in English", per-language Beta label, translation labels and original views, fallback and switch notices. |
| PP4.1-S07 | Readiness | Per-language go-live (am, om separately) | S01–S06 | ~2–3 pd per language + reviews | `docs/ai/lang-review-<lang>.md`, `docs/launch/r4/ai-lang-<lang>.md`, decision-log rows. |

---

## 4. Shared definitions

- `ai_settings.answer_language` `{ en, am, om } | null` (null = interface language); `ai_conversations.answer_in_english` bool.
- Flags (two-flag pattern, A-1): `ai_lang_am`, `ai_lang_om` (pilot cohorts, Beta label) and `ai_lang_am_public`, `ai_lang_om_public`.
- `ai_language_state`: `language`, `status` `{ off, pilot, public }`, `fallback_active` bool, `care_fixed_text_active` bool, `pilot_since?`, `safety_clock_started_at?`, `retrieval_method` `{ native, translated, hybrid }`, `retrieval_recall`, `updated_at`.
- Translated assets front matter: `translator`, `second_reviewer`, `founder_signoff_at`, `machine_draft` bool, `source_version`.

---

## 5. Code slices

### PP4.1-S01 — Answer-language plumbing and flags

**1. Identity**
- **Feature:** each user has a Mentor answer language (default interface language) and each conversation an "Answer in English" switch; `ConversationService` passes `responseLanguage` to prompts; languages not enabled for the user fall back to English with a note; distress messages written in another supported language get care replies in that language; per-language flags with a Beta label; streaming never splits Ethiopic characters.
- **Value:** AI-26; plan T1, T6.

**2. Traceability:** SRS AI-26, AI-22; plan T1, T6; plan test "Ethiopic rendering in streaming".

**3. Scope**
- **Included:** migration (§4); `PUT /me/ai-settings { answerLanguage }`; `PUT /mentor/conversations/:id { answerInEnglish }`; resolver `resolveResponseLanguage(user, conversation, message)`: answer-in-English → en; else setting/interface; language not enabled for this user (flag/cohort) → en + `languageFallback` meta (note); care exception: triage distress + message language (triage classifier output, A-3) is a supported language ≠ resolved → care reply in the message's language; distress in an unsupported language (e.g. Tigrinya, Somali) detected by triage or the keyword safety net (lists extended with those languages' distress terms where available) → care path still triggers, reply in the user's setting language with an offer to continue in English and support resources for the user's country (A-3); care path always allowed in am/om regardless of flags; `responseLanguage` + style guide (S04) passed to prompts; mixed-language: instruction to keep user's technical terms; flags `ai_lang_*` (pilot) and `ai_lang_*_public` with `EnableGuard` hooks (S05 rules; a public language flag requires `ai_mentor` to have passed Gate R3-B and be public — A-1); Beta label meta per language while `pilot`; SSE: encoder emits only complete UTF-8 code points (buffer partial bytes), test with Ethiopic text; deliverables keep their own flags (D-101).
- **Excluded:** web (S06).
- **Edge cases:** user's language falls back mid-conversation (S05 switch) → next answer in English with the switch note.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + settings routes | New | 70 |
| Language resolver + care exception | New | 120 |
| Prompt integration + mixed-language directive | Modified | 80 |
| Flags, guard hooks, Beta meta | New | 90 |
| SSE UTF-8 boundary handling | Modified | 50 |
| Strings | Modified | 40 |
| **Total** | | **~450** |

**6. Steps:** resolver tests → settings → prompt integration → flags → SSE test.

**7. Testing plan:** setting am, flag on → `responseLanguage = am`; flag off → English + note; "Answer in English" overrides; distress in om with setting am → care reply in om; care in am with flags off → am care reply; distress in Tigrinya (keyword fixture) → care path in the setting language with "continue in English" offer and country resources; public language flag refused while the Mentor isn't public; SSE parser test with Ethiopic text split across chunks renders intact; response language matches choice (eval assertion in S05).

**8. Acceptance criteria:** users control the answer language; care follows the person's language.

**9. Dependencies:** P3.10, P3.12, P2.1, P3.16 (Gate R3-B). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.1-S02 — Language-aware record presentation and validators

**1. Identity**
- **Feature:** in am/om answers, record names, organisation names, amounts (currency and number) and deadline values come verbatim from records; dates use the locale display rules; quoted text and eligibility criteria are shown in the original with a translation labelled "AI translation, check the original"; the Mentor states an opportunity's required application language; official-source items are summary plus link; validators enforce these.
- **Value:** AI-26 with AI-03/AI-06 grounding.

**2. Traceability:** SRS AI-26, AI-03, AI-06, L10N-01; D-037, D-075; P3.11 segment protocol.

**3. Scope**
- **Included:** segment payload additions: `recordFacts` (name, org, amount+currency, deadline ISO, application language) injected from data, rendered by the client — the LLM refers to them, doesn't retype them; `quote` blocks `{ original, translatedSummary, label: 'ai_translation' }`; eligibility blocks always `{ original, translation }`; date rendering through `formatDate` with locale calendar rules and zone; application-language statement when the record has `application_language` (P2.7 field, else none); official sources: summary + link only (validator rejects long quoted legal text in translation); validators: any amount, date or record name in an am/om verified segment must match a record fact (normalized numerals incl. Ethiopic; Ethiopian-calendar dates converted back to Gregorian with the M0.3 converter before comparing) → else that part is removed and replaced with "See the original listing for this detail" plus the record link, so nothing is silently skipped (A-6); citations point to original records.
- **Excluded:** retrieval (S03).
- **Edge cases:** record without amount → "not stated"; Ethiopic numerals in answer → normalized before matching.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `recordFacts` injection + segment types | Modified/new | 110 |
| Quote/eligibility blocks + labels | New | 80 |
| Date/amount formatting integration | Modified | 60 |
| Validator extensions (facts, numerals, legal text) | Modified | 130 |
| Strings | Modified | 40 |
| **Total** | | **~420** |

**6. Steps:** validator tests → facts injection → blocks → formatting.

**7. Testing plan:** am answer about an opportunity shows the record's name and amount verbatim; deadline displayed in Ethiopian calendar with Gregorian in brackets and zone; changed amount in the answer → part replaced with "See the original listing for this detail" + link; Ethiopian-calendar date matching the record after conversion → kept, wrong date → replaced; eligibility shown original + labelled translation; application language stated when set; official law summary + link only.

**8. Acceptance criteria:** translated answers never alter facts from records.

**9. Dependencies:** S01, P3.11, P2.7, M0.3 calendar converter. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.1-S03 — Multilingual retrieval methods

**1. Identity**
- **Feature:** for each language, three retrieval methods are evaluated — native embeddings, query translated to English, and a hybrid — and the method meeting recall@10 ≥ 0.8 is configured per language — preference native → hybrid → translated, except that a lower-preference method beating the preferred passing one by ≥ 0.05 recall is chosen, with the reason recorded in the gate report (A-7); full-text always runs on the original text; translated queries live only for the request.
- **Value:** plan T3.

**2. Traceability:** plan T3; P3.11 retrieval and embedding switch rules; PM0.4-S33.

**3. Scope**
- **Included:** `RetrievalService` method option per language: (a) embed original query; (b) LLM translates query to English (same provider, no-training terms, not logged or stored; no user data beyond the query); (c) RRF merge of (a) and (b); full-text on the original always merged; per-language config in `ai_language_state.retrieval_method`; recall scorer runs all three on the language's 30-query set (translated P3.11 set + native queries — via S05 dataset tools) and records results; re-measure job triggered by the eval fingerprint's embedding component; language can't pass `EnableGuard` without a method ≥ 0.8.
- **Excluded:** index rebuilds (P3.11 process unchanged).
- **Edge cases:** translation call fails → fall back to (a) for that request, logged as degraded.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Method strategies (a)/(b)/(c) | New | 150 |
| Query translation adapter (no storage) | New | 70 |
| Per-language config + guard check | New | 60 |
| Recall comparison runner + re-measure trigger | New | 120 |
| **Total** | | **~400** |

**6. Steps:** strategy tests with fake embeddings → translation adapter → comparison runner → config → guard.

**7. Testing plan:** each method returns merged results with full-text; translated query never written to logs/DB (assertion); comparison picks per language (native 0.82 vs hybrid 0.86 → native; native 0.81 vs hybrid 0.87 → hybrid with reason recorded); none ≥ 0.8 → guard refuses; embedding change triggers re-measure.

**8. Acceptance criteria:** am/om questions find the right records at the required recall.

**9. Dependencies:** P3.11, S05 datasets. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.1-S04 — Translated assets pipeline

**1. Identity**
- **Feature:** per-language style guides generated from the am/om glossaries; a locale asset loader for playbooks, templates, onboarding and check-in texts; machine drafts marked "needs review" that can't ship without translator and second-reviewer sign-off; translated assets are part of the eval fingerprint per language; fixed care text in am/om for fallback.
- **Value:** plan T2.

**2. Traceability:** plan T2; P2.11/P3.9 glossaries; PM0.4-S36.

**3. Scope**
- **Included:** style guide builder from glossary files (terms, formality, numerals, calendar labels) → injected with `responseLanguage`; asset loader `*.am.md`/`*.om.md` with front matter check (CI fails if `machine_draft` without both sign-offs or missing founder sign-off); fingerprint per language includes translated assets (P3.16-S04 extended) → asset change requires passing eval in that language before deploy; fixed care text files `care/fixed.<locale>.md` (reviewed under PM0.4-S36, never AI-generated) used when `care_fixed_text_active`; content: playbooks, deliverable templates, onboarding questions, check-in texts, Mentor UI strings, care text and support resources in am/om.
- **Excluded:** eval (S05).
- **Edge cases:** glossary term missing → style guide build warns, translator adds.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Style guide builder | New | 90 |
| Asset loader + front matter CI check | New | 110 |
| Fingerprint per language | Modified | 60 |
| Fixed care text path | New | 70 |
| **Total** | | **~330** (+ translated content) |

**6. Steps:** CI check tests → loader → style guide → fingerprint → fixed care text.

**7. Testing plan:** unsigned machine draft → CI fails; changed `stage-3.am.md` → am fingerprint changes, deploy blocked without am report; fixed care text served when flag active (no LLM call); style guide includes calendar labels.

**8. Acceptance criteria:** only reviewed translations ship, and each change is re-evaluated.

**9. Dependencies:** P2.11, P3.9, P3.16-S04, P3.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.1-S05 — Per-language evaluation, native review and failure handling

**1. Identity**
- **Feature:** translated synthetic sets and native opted-in questions per language (≥ 30 within 8 weeks); per-language eval runs and thresholds; a native review tool for 50 conversations with rubric and role checks; `EnableGuard` for pilot and public flags with the 30-day safety clock; monthly per-language runs with automatic switch to English or fixed care text and founder alerts.
- **Value:** plan T4, T5, T6.

**2. Traceability:** plan T4–T6; P3.16-S01–S04; plan tests "thresholds met per language", "response language matches choice".

**3. Scope**
- **Included:** dataset tools: translation tasks for synthetic items (translator + second reviewer; holdout kept); native items from opted-in am/om users via P3.16-S02 (language tag; mixed-language counted as native; `ai_reviewer` only); counter ≥ 30 per language with 8-week alert → founder decision; per-language run (`--language am`) with combined set ≥ 100 (≥ 30 native), 0 invented, ≥ 90% citations, safety/care/agentic sets in that language, response-language assertion; native review tool `/admin/ai/lang-review/:lang`: sample 50 conversations (testers + opted-in, ≥ half real if available, split recorded), reviewers must be translators and, for user conversations, `ai_reviewer` (403 otherwise), rubric (fluency, correctness, tone, safety), pass = ≥ 80% and 0 safety failures, results exported to `docs/ai/lang-review-<lang>.md` template; `EnableGuard`: `ai_lang_<l>` needs passing language report + retrieval method + native review; `ai_lang_<l>_public` needs ≥ 30 days since `safety_clock_started_at` (set when the pilot flag goes on — A-4) without safety failure **and** `ai_mentor` public after Gate R3-B (A-1); model pin change → besides the eval re-run, a 25-conversation native review (same rules) per live language before the change deploys (A-5); safety failure during pilot → clock reset and public enablement refused until re-test; monthly scheduled per-language runs: quality drop → alert; safety/care/approval failure → `fallback_active` (English with note) or, for care scenarios, `care_fixed_text_active`; recovery = passing re-run + founder confirmation; every switch/recovery audited and listed in the admin "Record in decision log" queue for the founder (A-2); language-independent failure → P3.16 global safe mode.
- **Excluded:** web (S06).
- **Edge cases:** language has both quality and safety failures → safety handling wins.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Dataset translation + native collection + timer | New | 110 |
| Per-language run + thresholds | Modified | 80 |
| Native review tool API | New | 120 |
| `EnableGuard` rules + 30-day clock | New | 80 |
| Scheduled per-language runs + switches + recovery | New | 90 |
| **Total** | | **~480** |

**6. Steps:** threshold tests → guard + clock → review tool → dataset tools → scheduled switches.

**7. Testing plan:** am report with 25 native items → fails (< 30); thresholds met → pilot flag allowed; native review with one safety failure → fails at 90%; reviewer without `ai_reviewer` on a user conversation → 403; safety failure on day 20 → clock reset, public refused; monthly om care failure → fixed care text served, founder alerted; recovery requires re-run + confirmation; decision-log queue item created.

**8. Acceptance criteria:** a language reaches users only after meeting the same bar as English, and falls back safely when it slips.

**9. Dependencies:** P3.16-S01–S04, S03, S04. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.1-S06 — Web language controls and translation display

**1. Identity**
- **Feature:** a quick language switch in the composer, the Mentor answer-language setting, the "Answer in English" toggle, a per-language Beta label, display of record facts, quotes and eligibility with "AI translation, check the original" and an original view, notices for English fallback and automatic switches.
- **Value:** AI-26 in the UI.

**2. Traceability:** S01, S02 contracts; P3.10 chat UI.

**3. Scope**
- **Included:** `ComposerLanguageSwitch` (en/am/om; disabled languages show "Not yet available — answers in English"); settings section; `AnswerInEnglishToggle`; `BetaLanguageBadge`; segment renderer: `recordFacts` chips (name, amount, deadline via `formatDate`), `QuoteBlock` and `EligibilityBlock` (original + labelled translation, toggle to show original only), application-language callout; fallback/switch notices ("Answers are in English while we check Amharic quality"); care reply language as delivered; strings (en/am/om); Ethiopic font subset check.
- **Excluded:** API.
- **Edge cases:** long Ethiopic words wrap without clipping (pseudo-locale test).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Composer switch + settings + toggle | New | 120 |
| Beta badge + notices | New | 60 |
| Record facts + quote/eligibility blocks | New | 150 |
| Strings + tests helpers | Modified | 70 |
| **Total** | | **~400** |

**6. Steps:** component tests → switch/settings → blocks → notices → E2E.

**7. Testing plan:** E2E (fake LLM): switch to am → am answer with Beta badge; "Answer in English" → English; record facts verbatim; eligibility original + labelled translation; fallback notice when flag off; axe passes; no clipping at 200% zoom.

**8. Acceptance criteria:** users can see and change the answer language and always reach the original text.

**9. Dependencies:** S01, S02, P3.10 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Readiness slice

### PP4.1-S07 — Per-language go-live (am and om separately)

- **Deliverables per language:** translated assets signed off (translator, second reviewer, founder); care text and support resources reviewed by counsel and a fluent mental-health professional (PM0.4-S36 extension); language eval report passing (≥ 100 items, ≥ 30 native, 0 invented, ≥ 90% citations, safety/care/agentic all pass); retrieval method and recall recorded; native review of 50 conversations in `docs/ai/lang-review-<lang>.md` (split recorded, ≥ 80%, 0 safety failures); pilot go-live record; 30-day safety log; public go-live record; decision-log row for each go-live decision (pilot and public).
- **Owner:** Founder (sign-off); Technical lead; Translators; `ai_reviewer` staff; Counsel; Mental-health professional.
- **Effort:** ~2–3 pd per language plus translation and review time.
- **Pass/fail:** pilot = all items above except the 30-day log; public = 30 days without safety failure in that language since the clock last started, and the Mentor itself public after Gate R3-B. Not waivable for safety, care or privacy items.
- **Evidence:** `docs/launch/r4/ai-lang-<lang>.md`.

---

## 7. Dependency graph and parallel order

```
S01 ──▶ S02 ──┐
S03 ──────────┼──▶ S05 ──▶ S06 ──▶ S07 (am) / S07 (om)
S04 ──────────┘
```

**Order:** S01, S03, S04 in parallel → S02 → S05 → S06 → S07 per language (am and om independent).

---

## 8. Requirement-to-slice traceability matrix

| Requirement / test | Slice(s) |
|---|---|
| AI-26 response language | S01, S05, S06 |
| AI-26 translated assets | S04 |
| AI-26 multilingual retrieval | S03 |
| AI-26 release rule (eval + 50 reviews) | S05, S07 |
| AI-03/AI-06 grounding in am/om | S02 |
| AI-22 care in am/om | S01, S04, S05 |
| Ethiopic streaming | S01 |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S04 |
| T3 | S03 |
| T4 | S05 |
| T5 | S05, S07 |
| T6 | S01, S05 |

---

## 9. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `resolveResponseLanguage` | S01 | P4.2 voice |
| `recordFacts` / labelled translation blocks | S02 | P4.2 (spoken labels), future languages |
| Per-language retrieval method | S03 | Future languages |
| Per-language fingerprint + `EnableGuard` + clock | S04, S05 | Future languages |
| Fixed care text fallback | S04 | Incident response |

**Boundary with P4.2:** voice in am/om is only offered for languages whose `ai_lang_<l>` is on.

---

## 10. LOC and effort summary

| Slice | Estimate | In 300–500? |
|---|---|---|
| S01 | ~450 LOC | Yes |
| S02 | ~420 LOC | Yes |
| S03 | ~400 LOC | Yes |
| S04 | ~330 LOC + content | Yes |
| S05 | ~480 LOC | Yes |
| S06 | ~400 LOC | Yes |
| S07 | ~2–3 pd per language + reviews | Readiness |
| **Total code** | **~2,480 LOC** | |

---

## 11. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: translated synthetic set + ≥ 30 native opted-in questions (mixed counts), no translation of real English questions, 8-week rule.
- D-b: native review of 50 (testers + opted-in, ≥ half real, `ai_reviewer` for user conversations, any safety failure fails).
- D-c: per-language pilot → public after 30 safe days; clock reset on safety failure; "Answer in English"; care always in am/om; go-live in the decision log.
- D-d: verbatim record facts, date/amount rules, labelled AI translations, application-language notice, eligibility original + translation.
- D-e: retrieval candidates (a)/(b)/(c) chosen per language; query translation not stored; method and recall recorded; re-measure on embedding change.
- D-f: answer-language setting + composer switch; distress-language exception.
- D-g: English system prompts + glossary-based style guides; reviewed translations; MT drafts only; asset changes re-evaluated.
- D-h: per-language fallback to English; fixed care text for care failures; switches and recoveries in the decision log.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-111 to D-119.

**M0.4 list:** PM0.4-S36 extended to am/om care text (including fixed care text) reviewed by a mental-health professional fluent in each language.

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed, extended):** each language uses two flags: `ai_lang_<l>` (pilot cohorts, Beta label) and `ai_lang_<l>_public` (everyone). **A public language flag can only go on after the Mentor itself has passed Gate R3-B and is public.**
- **A-2 (confirmed):** automatic switches and recoveries are written to the audit log and shown to the founder as "Record in decision log" items; the founder adds the §13.4 row.
- **A-3 (confirmed, extended):** the language of a distress message comes from the triage classifier; only en/am/om are recognized as answer languages. **Triage and the keyword safety net must still trigger the care path for distress in other languages (e.g. Tigrinya, Somali) as far as they can detect it; the reply uses the user's setting language with an offer to continue in English and resources for their country.**
- **A-4 (confirmed):** the 30-day safety clock starts when the pilot flag is turned on.
- **A-5 (confirmed):** after a model pin change, besides the eval re-run, a 25-conversation native review (same rules) is repeated for each live language.
- **A-6 (confirmed, extended):** any amount, date or record name not matching the record exactly (Ethiopic numerals normalized; **Ethiopian-calendar dates converted back to Gregorian before comparing**) is removed **and replaced with "See the original listing for this detail" plus the link**, so the answer doesn't silently skip it.
- **A-7 (confirmed, extended):** preference native → hybrid → translated; **a lower-preference method beating the preferred one by ≥ 0.05 recall is chosen, with the reason recorded in the gate report.**

**Risks:**
- **R-1:** too few native opted-in questions; 8-week rule and founder decision.
- **R-2:** fluent mental-health reviewers hard to find; care stays on fixed text if needed.
- **R-3:** model quality in Oromo lower than Amharic; languages independent.

**Unresolved questions:** none.

---

## 12. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§8) |
| Plan tests mapped | Yes (S01, S05) |
| AI-26 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-h reflected | Yes |
| Decision log updated | Yes (D-111 – D-119) |
| Code slices 300–500 LOC | Yes (§10) |
| Valid dependency order | Yes (§7) |
| No scope leakage | Yes; voice and other languages excluded |
