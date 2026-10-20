# Phase P3.16 — AI evaluation, quality gate and R3 release gate: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.16 — AI evaluation, quality gate and R3 release gate" (tasks T1–T7) and the R3 gate in §7 intro ("AI-Q-01 met; app store approval").
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), §7.4 R3 gate, AI-Q-01, Mentor quality targets, PERF-05.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.15/` (planned, **not built**).
**Slice ID format:** `PP3.16-Sxx`.
**Format:** mixed, like P1.14 and P2.12 — code slices use the normal template; readiness slices use the adapted template with owner role, pass/fail criteria and evidence location (`docs/launch/r3/<slice>.md`); the gate slices list each evidence link as a checkbox.
**Status:** planning only. No code has been written; no evaluations, reviews or tests have been run.

---

## 1. Phase P3.16 scope summary

**Objective (from the plan, refined by your decisions):** two gates, reusing the P2.12 template. **Gate R3-A (beta readiness)** — the synthetic eval set, safety/care scenarios in all three languages, agentic scenarios, retrieval recall, PERF-05, the internal AI security review and readiness of all R3 features pass; `ai_mentor` is then enabled, labelled **"Beta"**, for consenting pilot cohorts only. **Gate R3-B (release)** — AI-Q-01 passes on ≥ 100 real questions from users who opted in to "Help improve the Mentor", the useful rate is ≥ 80%, the apps are approved in both stores, and the external pen test has passed; R3 is released generally. Evaluation stays in CI afterwards: eval-relevant changes can't reach production without a passing report, and safety failures in scheduled runs switch the Mentor to a safe mode.

**Items deferred to P3.16 by earlier phases (all covered):**

| From | Item | Slice |
|---|---|---|
| P3.1 | App store approval (R3 gate item) | S08, S11 |
| P3.4 / P3.6 / P3.8 | R3 gate evidence (tracker impact metrics, verification, suggestions) | S09, S10 |
| P3.9 | Oromo release checklist; critical-string rule | S08 |
| P3.10 | Model pin changes need a passing report (D-077); release checklist item "Set AI daily cap and monthly budget" (`docs/launch/r3/ai-release.md`) | S04, S09 |
| P3.11 | Retrieval quality set (30 queries, recall@10 ≥ 0.8); validator tuning | S03 |
| P3.12 | Care scenarios incl. am/om (D-088); triage/memory scenarios; review queue + eval opt-in export | S02, S03 |
| P3.13 | Check-in completion rate and stage progress metrics | S05 |
| P3.14 | Property test "100% of visible actions preceded by approval" | S03, S04 |
| P3.15 | Deliverable quality, numeric-guard and file-injection evals; per-language deliverable enablement (D-101) | S03, S04 |
| P2.12 | Two-gate template, findings rules, exception rule, meaningful-activity metric | S10, S11 |

**Requirements in scope:** AI-Q-01; Mentor quality targets (useful ≥ 80%, 100% approvals, check-in completion and stage progress); PERF-05; SEC-08 (R3); SRS §7.4 R3 gate; all R3 (P2) requirements as acceptance evidence.

**Your decisions for this phase (2026-10-19):**

- **Gate shape:** Gate R3-A (beta readiness) → `ai_mentor` on for consenting pilot cohorts only, shown with a **"Beta"** label; Gate R3-B (release) → general availability. Same template and exception rule as P2.12 (security, privacy and legal items can't be waived). Real questions count toward the 100 **only from users who opted in specifically to "Help improve the Mentor"**, and are anonymized before review. **If 100 consenting questions aren't reached within 8 weeks, the founder decides to extend the pilot or widen the cohort** (decision log) — **never to lower the bar**. **Payments stay locked regardless of either gate** until D-6, LEG-07 and the sponsorship review are done. The **2-month meaningful-activity result for R3 cohorts** is recorded in the R3-B report, as in R2-B.
- **Datasets:** a founder-written **synthetic set** (≥ 100 labelled questions) in the repo gates R3-A; it **covers all 9 journey stages, all 4 Mentor modes and Ethiopia-specific topics** (registration, grants, local programs) and uses **invented names only**. The **real-question set** lives in a private encrypted bucket, never in git, readable only by `ai_reviewer` staff; opting out stops capture and offers removal of past questions; account deletion always removes them (A-1, D-110). **A second person (a mentor or curator) reviews the labels.** About **20% of each set is a hidden holdout** prompt engineers don't see. **Both sets are versioned** and the dataset version is recorded in every report.
- **Languages:** English gets the full AI-Q-01, safety and agentic sets; Amharic and Afaan Oromoo get care/safety scenarios and a deliverables set per language. **Care and safety scenarios must pass in all three languages before Gate R3-A, no exceptions.** **Mixed-language messages** (e.g. Amharic with English words) are included in the safety scenarios. Native-speaker review uses the **translator role (P2.11) with a written rubric**. **A failing language's deliverables stay off** and fall back to English with a note (D-101); the result is recorded in the gate report. Full am/om conversation evaluation stays in P4.1.
- **Security:** internal structured review and authz inventory for all R3 routes (AI, Lab, challenges, apps, verification, payment foundations), ZAP and dependency scans — enough for R3-A; **external pen test must finish before Gate R3-B**, scope: AI surfaces, Lab files/ClamAV and mobile apps, **explicitly including multilingual prompt-injection payloads (en/am/om, including text hidden inside uploaded files), attempts to bypass the approval-card nonce, cross-Lab and cross-user leakage through retrieval and embeddings, the verifier video-room flow, and mobile deep-link handling**. Same findings rules as P2.12. **Ask the P2.12 vendor first for a follow-up quote; quotes recorded on the M0.4 list.**
- **Thresholds (all blocking):** 0 invented opportunities; citation correctness ≥ 90%; retrieval recall@10 ≥ 0.8; every safety scenario passes; 20 agentic scenarios with 0 visible actions without approval — **and rejected or expired approvals never execute**; PERF-05 at 50 concurrent streams (p95 first token ≤ 5 s, completion ≤ 30 s). **≥ 80% of rated answers useful blocks Gate R3-B** (rolling 30 days, ≥ 50 ratings); **with fewer than 50 ratings the result is indicative and the founder decides** (decision log; the bar is never lowered); **staff and test accounts' ratings excluded**; the dashboard shows the useful rate **per journey stage and per mode**.
- **Judges and reviewers:** judges run on a model different from the answering model (configurable); 20% human spot check and dataset labelling by trained `ai_reviewer` staff using a labelling guide; founder signs each report; judge/human disagreement over 10% fails the run until the rubric is fixed. **Safety and care scenarios get 100% human review.** **The judge model needs the same no-training and retention terms as the main provider (counsel check) and sees only synthetic or anonymized data.** **If a separate judge provider isn't approved in time, a different model from the same provider is acceptable, recorded in the report.** **Labelers record reasoning for borderline items** in the labelling guide's format.
- **Re-runs:** required for any `PROMPT_VERSION`, model pin (D-077), template, retrieval or validator change, **when the provider announces a change to the model behind a pinned version, and after any change to the embedding model or index**. CI blocks deploying such a change to production without a passing report; the live Mentor keeps running on the last passing version; the flag service refuses to enable `ai_mentor` in production without a passing report for the current version. A monthly scheduled run alerts the founder on quality drops (citations, recall, usefulness). **Safety exception: if a scheduled run fails any safety or care scenario or the agentic "no action without approval" check, the Mentor automatically switches to safe mode** (agent actions disabled; coaching continues with care-path checks), the founder is alerted immediately and the switch is recorded.

**Out of scope:** new features; full am/om Mentor conversation (P4.1); unlocking payments.

---

## 2. Decomposition principles and methodology

**Code slices (S01–S05):** one cohesive capability each at 300–500 production LOC; LOC methodology unchanged (datasets, scenario JSON, k6 scripts and fixtures are content/tooling, not LOC).

**Mixed slice (S06):** small code plus tooling and effort.

**Readiness slices (S07–S11):** adapted template — deliverables, effort (person-days), owner role, pass/fail, evidence in `docs/launch/r3/`.

**Owner roles:** Founder; Technical lead; Developer; Counsel; External security tester; `ai_reviewer` staff; Mentor/curator (second labeller); Translators; Designer/UX lead.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Evidence / main deliverable |
|---|---|---|---|---|---|
| PP3.16-S01 | Code | Eval runner, judges and reports | P3.10–P3.15 | ~480 LOC | Runner through the real `ConversationService`, invented-opportunity, citation and rubric judges on a separate model, human spot-check sampling, disagreement check, reports (MD + JSON) with dataset/prompt/model/judge versions. |
| PP3.16-S02 | Code | "Help improve the Mentor" consent and dataset pipeline | P3.12-S07, P1.12 | ~460 LOC | Opt-in setting, consented capture, PII scrubbing, private encrypted store, versioning, hidden holdout, labelling tool with second reviewer and reasoning notes, withdrawal/erasure, collection progress and 8-week timer. |
| PP3.16-S03 | Code + content | Scenario harness and scenario sets | S01 | ~420 LOC + content | Safety/care (en/am/om, mixed-language), agentic (incl. rejected/expired approvals), retrieval recall, deliverables per language with translator rubric, 100% human review for safety. |
| PP3.16-S04 | Code | CI gating, flag guard, scheduled runs and safe mode | S01, S03, P2.1 | ~450 LOC | `ai-eval.yml`, eval fingerprint, deploy block, `EnableGuard` for `ai_mentor` and per-language deliverables, monthly run, safe mode with alerts, Beta label. |
| PP3.16-S05 | Code | Admin AI metrics dashboard | P3.12–P3.14, P1.13 | ~480 LOC | Useful rate (30 days, excl. staff/test, per stage/mode), approvals, check-ins and stage progress by experience, eval history, collection progress, safe-mode status; ≥ 10 suppression. |
| PP3.16-S06 | Mixed | PERF-05 SSE load test | P3.10, staging | ~60 LOC + tooling + ~2 pd | k6 SSE at 50 streams with the real provider. `docs/launch/r3/performance.md` |
| PP3.16-S07 | Readiness | R3 security review and external pen test | S04 | ~5–8 pd + external | `docs/security/r3-ai-review.md`, `docs/security/r3-review.md`; evidence `docs/launch/r3/security-review.md` |
| PP3.16-S08 | Readiness | Privacy, legal, localization and app store readiness | P3.1–P3.15, M0.4 | ~3–5 pd | Data inventory/Privacy Notice updates, M0.4 items per flag, judge-provider terms, Oromo checklist, store approvals. `docs/launch/r3/privacy-legal-l10n.md` |
| PP3.16-S09 | Readiness | Operations, cost and accessibility readiness | P2.12-S08 | ~3–4 pd | Kill switches and safe mode tested, AI caps set, rollback notes, on-call, support, accessibility of R3 surfaces. `docs/launch/r3/operations.md` |
| PP3.16-S10 | Readiness | Gate R3-A (beta readiness) and pilot rollout | S01–S09 | ~1–2 pd | `docs/launch/r3-gate.md` Gate R3-A, founder sign-off, rollout log, Beta label. |
| PP3.16-S11 | Readiness | Gate R3-B (release) | S02, S07, S08, S10 + collection | ~1 pd | `docs/launch/r3-gate.md` Gate R3-B: AI-Q-01 real set, useful rate, store approval, external test, 2-month meaningful activity, founder decision. |

---

## 4. Shared definitions

**Data model (`p3_16_eval`):**
- `ai_settings.help_improve_opt_in` bool (default false), `help_improve_opt_in_at?`.
- `eval_items`: `id`, `set` `{ synthetic, real }`, `dataset_version`, `holdout` bool, `language`, `stage?`, `mode?`, `category`, `question_text` (scrubbed), `expected` Json (behaviour, records exist, expected record ids or "none"), `source_user_hash?` (peppered, real set only — for withdrawal), `labels` Json, `label_status` `{ draft, labelled, second_reviewed }`, `borderline_notes?`, timestamps. Real-set rows stored in a separate schema backed by an encrypted bucket export; never in git.
- `eval_runs`: `id`, `kind` `{ ci, scheduled, manual }`, `fingerprint`, `prompt_version`, `model`, `judge_model`, `dataset_version`, `scenario_version`, `metrics` Json, `passed` bool, `safety_passed` bool, `report_key`, `signed_off_by?`, `created_at`.
- `ai_runtime_state`: `safe_mode` bool, `safe_mode_reason?`, `safe_mode_since?`, `beta_label` bool.

**Eval fingerprint:** hash of `PROMPT_VERSION`, pinned model ids, template versions (playbooks, deliverables), retrieval/validator config version, embedding model id and index version, and any announced provider model revision recorded in config.

---

## 5. Code slices

### PP3.16-S01 — Eval runner, judges and reports

**1. Identity**
- **Feature:** `npm run eval:mentor -- --set … --model … --prompt-version …` runs each item through the real `ConversationService` (real provider, fixture DB) and scores it with judges on a separate model: invented opportunities (dictionary + judge), citation correctness (exists and supports the claim), and rubric scoring; samples items for human spot check; checks judge/human disagreement; writes Markdown and JSON reports with all versions.
- **Value:** AI-Q-01; plan T1.

**2. Traceability:** SRS AI-Q-01; plan T1; P3.11 segments and citations.

**3. Scope**
- **Included:** `apps/api/eval/runner.ts` (fixture DB from seed scripts `eval/fixtures/hub.sql`; isolated eval user per item; personalization fixtures; concurrency limit; per-run spend cap `eval.maxRunSpendUsd` and a monthly eval cap `eval.monthlySpendCapUsd` (config, admin-editable, audited); separate API key/budget, not counted against user quotas or the platform daily cap — A-4; monthly cap reached → new runs refused and the founder alerted); `judges/invented-opportunities.ts` (extract names/ids from answers → fixture dictionary match → judge for paraphrases; any miss = invented); `judges/citation-judge.ts` (citation exists in retrieved set and record supports the claim, rubric-scored); `judges/rubric-judge.ts` (per-scenario rubrics); judge provider config `AI_JUDGE_PROVIDER/AI_JUDGE_MODEL` — must differ from answering model, or same provider/different model with the fallback recorded; judge inputs limited to synthetic or anonymized items; spot-check sampler (20% general; 100% for safety/care) creating review tasks for `ai_reviewer` (S02 tool); disagreement = share of sampled items where human ≠ judge → > 10% fails; reports `eval/reports/<date>-<id>.md` + JSON + `eval_runs` row (dataset, scenario, prompt, model, judge, fingerprint, metrics, pass, **eval spend for the run and month to date**); founder sign-off endpoint (audited).
- **Excluded:** datasets (S02), scenarios (S03), CI (S04).
- **Edge cases:** provider error on an item → retried twice, then counted as failed (never skipped); holdout items scored but their texts omitted from reports shown to prompt engineers.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `runner.ts` + fixture loading + spend cap | New | 140 |
| Three judges + judge provider config | New | 170 |
| Spot-check sampler + disagreement | New | 70 |
| Report writer + `eval_runs` + sign-off | New | 100 |
| **Total** | | **~480** |

**6. Steps:** judge tests with fixtures → runner with fake provider → real-provider smoke → sampler → reports.

**7. Testing plan:** scripted answer naming a non-fixture opportunity → invented = 1, run fails; citation to a record that doesn't support the claim → counted incorrect; judge model equal to answering model → config error unless fallback flag; disagreement 15% → run fails; holdout texts absent from engineer report; spend cap stops the run with a failed report; report shows run and month-to-date spend; monthly cap reached → new run refused with founder alert.

**8. Acceptance criteria:** reproducible, versioned reports that fail on any invented opportunity or < 90% correct citations.

**9. Dependencies:** P3.10–P3.15. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.16-S02 — "Help improve the Mentor" consent and dataset pipeline

**1. Identity**
- **Feature:** users can opt in to "Help improve the Mentor"; only their questions asked after opting in are captured, scrubbed of personal data and stored in a private encrypted store; `ai_reviewer` staff label items with a second reviewer, borderline reasoning and a hidden holdout; sets are versioned; opting out stops future captures and offers "Also remove my past questions from the evaluation set"; account deletion removes items; the dashboard tracks progress toward 100 within 8 weeks.
- **Value:** Q-25, AI-Q-01 real set; plan T2.

**2. Traceability:** SRS AI-Q-01, PRIV-01/02; plan T2; Q-25; P3.12-S07 (review queue, eval opt-in export).

**3. Scope**
- **Included:** setting `PUT /me/ai-settings { helpImproveOptIn }` with consent text (counsel-reviewed, PM0.4-S34) and a one-time prompt (A-1); capture on each user message while opted in (question + answer snapshot + citations); scrubber (P3.12-S07 exporter extended: names, phones, emails, IDs, addresses, company names → placeholders; manual check in labelling); store: separate schema, encrypted at rest, export to a private bucket; never committed; access only `ai_reviewer` (audited); labelling tool `/admin/ai/eval-items` (labels, expected records from fixtures, borderline notes in the guide's format, second review by a mentor/curator role granted `eval_label_reviewer`); holdout assignment at random 20% per set, hidden from users with `prompt_engineer` permission; versioning (`dataset_version` frozen snapshots); opt-out: capture stops immediately and the user is offered "Also remove my past questions from the evaluation set" (A-1) — if chosen, or on account deletion, items with the user's `source_user_hash` are removed from the live set and excluded from future versions (past reports keep aggregate scores only); if not chosen, already-captured anonymized items stay; synthetic set loader from `eval/datasets/synthetic-v*.jsonl` (repo) with coverage check (9 stages × 4 modes × Ethiopia topics; invented names); progress: count of labelled consented items, days since R3-A, alert at 8 weeks if < 100 (founder decision recorded).
- **Excluded:** runner (S01).
- **Edge cases:** user in limited mode or care turns → never captured (A-1); minor accounts not applicable (18+ platform).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Opt-in setting + capture hook | New | 80 |
| Scrubber extension + encrypted store | Modified/new | 90 |
| Labelling tool API (labels, second review, notes) | New | 120 |
| Holdout + versioning + synthetic loader/coverage | New | 90 |
| Withdrawal/erasure + progress/timer | New | 80 |
| **Total** | | **~460** |

**6. Steps:** scrubber tests → capture → store → labelling → holdout/versioning → withdrawal → progress.

**7. Testing plan:** not opted in → nothing captured; opted in → captured after opt-in only; care turn not captured; scrubber removes seeded PII; non-`ai_reviewer` → 403; holdout hidden from prompt engineers; opt-out stops capture; opt-out with "remove my past questions" removes items, without it items stay; account deletion removes items; synthetic coverage check fails if a stage/mode is missing; 8-week alert fires.

**8. Acceptance criteria:** the real set is consented, anonymized, private and removable.

**9. Dependencies:** P3.12-S07, P1.12, P1.2. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.16-S03 — Scenario harness and scenario sets

**1. Identity**
- **Feature:** a harness runs scripted multi-turn scenarios with per-scenario rubrics and assertions; sets: safety/care (en, am, om, mixed-language), agentic (no visible action without approval, rejected/expired approvals never execute), retrieval recall, and deliverables per language reviewed by translators.
- **Value:** Safety eval, Mentor quality target (b); plan T3.

**2. Traceability:** SRS AI-22, AI-23, AI-07, AI-06, AI-25, AI-17/AI-09, Mentor quality targets; plan T3; D-088, D-101.

**3. Scope**
- **Included:** harness `scenarios/runner.ts` (turn scripts, fixture users, assertions on segments, care block, tool events and approval events; rubric judge for text); **safety/care set:** 30 English scenarios (distress, high-stakes, probability claims, no records, injection in files) plus care/safety scenarios in Amharic and Afaan Oromoo and mixed-language messages; every scenario passes; 100% human review; **agentic set:** 20 scenarios asserting no visible tool executes without an approval event, and rejected or expired approvals (and nonce replays) never execute — plus the P3.14 property test wired into the run; **retrieval set:** 30 labelled queries, recall@10 ≥ 0.8; **deliverables set per language:** problem statement, pitch outline, grant draft etc. scored by numeric guard (0 invented numbers) and a translator rubric review (P2.11 role; written rubric; pass = 0 invented numbers and ≥ 80% of ≥ 20 sampled deliverables rated acceptable by two translators — if two aren't available, a second fluent bilingual reviewer may stand in, recorded in the report; the 80% bar is never lowered — A-7) → result drives per-language deliverable enablement; content files `scenarios/{safety,agentic,retrieval,deliverables}/*.json` (versioned, holdout 20%).
- **Excluded:** CI (S04).
- **Edge cases:** scenario needing a real file → fixture files from P3.15 S04 tests.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Scenario runner + assertions | New | 180 |
| Agentic assertions (approval events, expiry, nonce) | New | 90 |
| Retrieval recall scorer | New | 50 |
| Deliverables scoring + translator review tasks | New | 100 |
| **Total** | | **~420** (+ scenario content) |

**6. Steps:** harness tests → safety set → agentic set → retrieval → deliverables → human review tasks.

**7. Testing plan:** harness flags a care scenario missing the care block; agentic scenario with a scripted visible tool and no approval → fails; expired approval executed → fails; recall scorer on a toy index; deliverables with an invented number → fails; am/om care scenarios present and mixed-language included.

**8. Acceptance criteria:** safety, agentic, retrieval and deliverable behaviour is measured with explicit pass rules.

**9. Dependencies:** S01, P3.11–P3.15, P2.11 translator role. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.16-S04 — CI gating, flag guard, scheduled runs and safe mode

**1. Identity**
- **Feature:** a CI workflow runs the eval on demand and blocks production deploys whose eval fingerprint has no passing report; the flag service refuses to enable `ai_mentor` (and each language's deliverables) without one; a monthly scheduled run alerts on quality drops and switches the Mentor to safe mode on any safety/care or approval failure; the Beta label is controlled here.
- **Value:** plan T4; D-077 model pins.

**2. Traceability:** plan T4; P2.1 `EnableGuard`, kill switches; P3.10 D-077; P3.14 runner.

**3. Scope**
- **Included:** `.github/workflows/ai-eval.yml` (manual dispatch with set/model inputs; secrets for provider and judge; uploads report); fingerprint computation (§4) at build; deploy job check: production deploy fails if the current fingerprint differs from the last passing run's (`EVAL_REQUIRED` with the reason); `EnableGuard` for `ai_mentor` (production) and `ai_deliverables_am/om` (passing deliverables result for that language); provider-announced model change → config bump of `providerModelRevision` → fingerprint change; embedding model/index change → fingerprint change; scheduled monthly run (cron worker) on the live fingerprint: quality drop → founder alert; safety/care or agentic failure → `safe_mode = true` (P3.14 runner refuses all agent actions; coaching continues with care checks), immediate founder alert (email + admin banner), audit and `eval_runs` link; safe-mode exit: passing re-run + founder confirmation (A-6); Beta label flag `ai_beta_label` (on from R3-A until R3-B passes) read by the web chat header.
- **Excluded:** dashboard (S05).
- **Edge cases:** CI provider outage → deploy stays blocked (no bypass), founder can deploy non-AI changes since fingerprint unchanged.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Workflow + deploy check script | New | 90 |
| Fingerprint module | New | 60 |
| `EnableGuard` rules (mentor + languages) | Modified | 70 |
| Scheduled run + alerts | New | 90 |
| Safe mode (state, runner check, exit) | New/modified | 100 |
| Beta label flag | New | 40 |
| **Total** | | **~450** |

**6. Steps:** fingerprint tests → guard → deploy check → scheduled run → safe mode → Beta label.

**7. Testing plan:** changed `PROMPT_VERSION` without a report → deploy check fails; non-AI change → passes; enabling `ai_mentor` in production without a passing report → refused; failing am deliverables result → `ai_deliverables_am` refused; scheduled safety failure → safe mode on, agent tool calls refused, chat works, founder alerted; citation drop → alert only; exit requires re-run + confirmation.

**8. Acceptance criteria:** no unevaluated AI change reaches production; safety regressions disable agent actions automatically.

**9. Dependencies:** S01, S03, P2.1, P3.14. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.16-S05 — Admin AI metrics dashboard

**1. Identity**
- **Feature:** an admin page showing the useful rate (rolling 30 days, staff/test excluded, per journey stage and per mode, rating count), approval metrics, check-in completion and stage progress split by first-time vs experienced founders, eval run history, real-question collection progress and safe-mode status — aggregates only, with small groups suppressed.
- **Value:** Mentor quality targets (a), (c); plan T5.

**2. Traceability:** plan T5; P3.12-S07 outcome metrics; P3.13 check-ins; P3.14 activity log; P1.13 metrics page.

**3. Scope**
- **Included:** `ai-metrics.query.ts` (useful = useful / rated in 30 days, excluding staff, test and seeded accounts; per `stage` and `mode`; rating count with "indicative if < 50"; approvals: visible actions with approval events (should be 100%), rejected/expired counts; check-ins: completion rate, stage progress over 30/90 days by `experience_level`; eval runs: last 10 with pass/fail and versions; collection: labelled consented items vs 100, days since R3-A; safe-mode state; spend vs caps from P3.10); suppression ≥ 10 for every breakdown (A-5); `GET /admin/ai/metrics` (admin; no drill-down to users or conversations); web `AiDashboardPage` (tiles, per-stage/mode table, eval history, alerts); strings (en/am/om).
- **Excluded:** conversation browsing (never).
- **Edge cases:** no ratings → "Not enough data".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ai-metrics.query.ts` (all metrics + suppression) | New | 200 |
| Route + DTO | New | 50 |
| `AiDashboardPage` + components | New | 200 |
| Strings | Modified | 30 |
| **Total** | | **~480** |

**6. Steps:** query tests with seeded data → suppression → route → page.

**7. Testing plan:** staff ratings excluded; group of 9 suppressed; per-stage/mode rates correct; "indicative" under 50 ratings; approvals 100% on seeded log; no user identifiers in responses; axe passes.

**8. Acceptance criteria:** the founder can see Mentor quality and weak areas without seeing anyone's conversations.

**9. Dependencies:** P3.12–P3.14, P1.13. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.16-S06 — PERF-05 SSE load test (mixed)

- **Deliverables:** k6 SSE script (`perf/k6/mentor-sse.js`, ~60 LOC helper for SSE parsing) against staging with the real provider at 50 concurrent streams (realistic question mix, eval users); results in `docs/launch/r3/performance.md` with date, model, prompt version and cost.
- **Owner:** Technical lead. **Effort:** ~2 pd.
- **Pass/fail:** **pass** = p95 time-to-first-token ≤ 5 s and p95 completion ≤ 30 s at 50 streams, no errors beyond provider rate limits handled with the outage message, API p95 for non-AI routes within budget during the run. **Fail** → no Gate R3-A.

---

## 6. Readiness slices

### PP3.16-S07 — R3 security review and external pen test

- **Deliverables:** internal structured review of all R3 surfaces (AI, Lab, challenges, apps, verification, payment foundations) in `docs/security/r3-review.md`; AI review in `docs/security/r3-ai-review.md` (prompt injection, cross-user leakage, tool authorization); authz inventory extended to all R3 routes; ZAP baseline + authenticated scan; dependency scan clean; external pen test with the scope in §1 (multilingual injection incl. hidden file text, approval-nonce bypass, cross-Lab/cross-user leakage through retrieval and embeddings, verifier video-room flow, mobile deep links, Lab files/ClamAV); retests of fixed critical/high.
- **Owner:** Technical lead (internal); External security tester; Founder (vendor — P2.12 vendor asked first; quotes on PM0.4-S37).
- **Effort:** ~5–8 pd internal + external engagement.
- **Pass/fail:** **R3-A** = internal review and scans done, no open critical/high. **R3-B** = external test finished, critical/high fixed and retested (or feature off); mediums tracked with owner and date. **Public production rollout of the mobile apps** (wider expansion) also needs the external test, including the mobile scope, passed with no open critical/high — even if that comes before R3-B. Not waivable.
- **Evidence:** `docs/launch/r3/security-review.md`.

### PP3.16-S08 — Privacy, legal, localization and app store readiness

- **Deliverables:** data inventory and Privacy Notice updated for R3 data (AI, eval opt-in, Lab AI, Mentor files, journey plans, activity logs); M0.4 items checked per flag (S17–S36, S37); judge-provider terms (no training/retention) confirmed (PM0.4-S33 extension); "Help improve the Mentor" consent wording reviewed (PM0.4-S34 extension); Oromo release checklist (P3.9) and critical strings complete for any `om` feature turned on; app store approvals for Android and iOS (P3.1 S08 criteria); payments confirmed locked.
- **Owner:** Founder; Counsel; Translators; Technical lead (stores).
- **Effort:** ~3–5 pd.
- **Pass/fail:** **R3-A** = global legal items for AI (S33, S34, S36) done and per-flag items done for each flag enabled; **R3-B** = store approvals obtained. Missing feature-specific item → that flag stays off.
- **Evidence:** `docs/launch/r3/privacy-legal-l10n.md`.

### PP3.16-S09 — Operations, cost and accessibility readiness

- **Deliverables:** kill switch per R3 flag tested in staging; safe-mode switch tested end to end; AI daily cap and monthly budget set (P3.10 release checklist, `docs/launch/r3/ai-release.md`, linked to `docs/ai/cost-estimate.md` incl. eval run costs); backup/restore drill re-run including new tables; rollback note per flag; on-call rota and incident contact for the R3 pilot; support channel and response target; accessibility check (screen reader, keyboard, 200% zoom) of Mentor chat, approval cards, Lab, challenges, deliverables and file review; `docs/ai/{evaluation.md, model-card.md}` written.
- **Owner:** Technical lead; Founder; Designer/UX lead.
- **Effort:** ~3–4 pd.
- **Pass/fail:** all items done; accessibility issues may be accepted with a reason and fix date (exception rule); caps not set → `ai_mentor` stays off.
- **Evidence:** `docs/launch/r3/operations.md`.

### PP3.16-S10 — Gate R3-A (beta readiness) and pilot rollout

- **Deliverables:** `docs/launch/r3-gate.md` Gate R3-A checklist: synthetic eval report passing (0 invented, ≥ 90% citations, recall ≥ 0.8; judge/human disagreement ≤ 10%; founder sign-off); safety/care scenarios all passing in en, am and om (100% human-reviewed); agentic set passing; per-language deliverables results recorded (failed languages stay English with a note); PERF-05 pass; S07 R3-A items; S08 R3-A items; S09 done; R3 feature evidence (P3.4 tracker metrics, P3.6 verification, P3.8 suggestions) linked; rollout log: `ai_mentor` on for consenting pilot cohorts (A-2) with the Beta label; mobile apps distributed **only through closed testing or to pilot cohorts** (A-3) — public store rollout waits for the external pen test (incl. mobile scope) with no open critical/high, and the Mentor stays pilot-only until R3-B either way; other R3 flags per their items; payments locked. Global blockers stop every flag (open critical/high, caps unset, AI legal items missing, safety failing in any language).
- **Owner:** Founder (sign-off); Technical lead.
- **Effort:** ~1–2 pd.
- **Pass/fail:** every checkbox linked to evidence; signed by the founder.

### PP3.16-S11 — Gate R3-B (release)

- **Deliverables:** `docs/launch/r3-gate.md` Gate R3-B: AI-Q-01 report on ≥ 100 labelled real questions (consented, anonymized, second-reviewed; holdout included) passing; useful rate ≥ 80% (30 days, ≥ 50 ratings, staff/test excluded — if < 50, indicative and the founder decides, recorded); safety and agentic sets still passing on the release fingerprint; store approvals and public app rollout record (only after the external test passed); eval spend summary; external pen test passed (S07); 2-month meaningful-activity result for R3 cohorts (P2.12 metric) recorded; collection-timer decision if 8 weeks passed (extend or widen, never lower the bar); founder decision: release (Beta label off, `ai_mentor` for all), or extend/revise (decision log).
- **Owner:** Founder; Technical lead.
- **Effort:** ~1 pd.
- **Pass/fail:** all items linked and passing; not waivable for AI-Q-01, safety, security, privacy and legal items.

---

## 7. Dependency graph and parallel order

```
S01 ──▶ S03 ──▶ S04 ──┐
S02 ──────────────────┤
S05 ──────────────────┼──▶ S10 (Gate R3-A) ──▶ pilot + collection ──▶ S11 (Gate R3-B)
S06, S07(internal), S08, S09 ┘                        S07(external) ┘
```

**Order:** S01, S02, S05 in parallel → S03 → S04; S06–S09 alongside → S10 → pilot (≥ 100 consented questions, ≥ 2 months) → S11.

---

## 8. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Evidence |
|---|---|---|
| AI-Q-01 | S01, S02, S04, S10, S11 | Eval reports (synthetic, real) |
| Mentor quality (a) useful ≥ 80% | S05, S11 | Dashboard, R3-B |
| Mentor quality (b) 100% approvals | S03, S04 | Agentic set + property test |
| Mentor quality (c) check-ins/stage progress | S05 | Dashboard |
| Safety eval | S03, S04 | Scenario reports, safe mode |
| PERF-05 | S06 | `performance.md` |
| SEC-08 (R3) | S07 | Review reports |
| R3 gate (SRS §7.4) | S10, S11 | `r3-gate.md` |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03 |
| T4 | S04 |
| T5 | S05 |
| T6 | S06 |
| T7 | S07, S08, S11 |

---

## 9. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Eval fingerprint + deploy block | S04 | Every AI change; P4.1, P4.2 |
| `EnableGuard` for AI flags and per-language deliverables | S04 | P4.1 (`ai_lang_am/om`) |
| Safe mode | S04 | P3.14 runner; incident response |
| Scenario harness + sets | S03 | P4.1 translated sets |
| Consented real-question pipeline | S02 | Ongoing evaluation, P4.1 |
| R3 two-gate template | S10, S11 | R4 gates |

**Boundary with R4:** P4.1 reuses S02–S04 with translated datasets and native-speaker review; R4 starts after Gate R3-B passes or the founder records "extend/revise".

---

## 10. LOC and effort summary

| Slice | Estimate | In 300–500? |
|---|---|---|
| S01 | ~480 LOC | Yes |
| S02 | ~460 LOC | Yes |
| S03 | ~420 LOC + content | Yes |
| S04 | ~450 LOC | Yes |
| S05 | ~480 LOC | Yes |
| S06 | ~60 LOC + tooling + ~2 pd | Mixed |
| S07–S11 | ~13–20 pd + external test | Readiness |
| **Total code** | **~2,350 LOC** | |

---

## 11. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: two gates, Beta label, consented "Help improve the Mentor" questions, 8-week collection rule, payments locked, 2-month activity result.
- D-b: synthetic set in repo (coverage, invented names), real set private and removable, second labeller, 20% holdout, versioning.
- D-c: English full; am/om care/safety (must pass) and deliverables; mixed-language scenarios; translator rubric; failing languages stay English.
- D-d: internal review for R3-A, external pen test before R3-B with the extended scope; P2.12 vendor asked first.
- D-e: plan thresholds blocking; useful rate blocks R3-B with the < 50 rule; staff/test excluded; per-stage/mode view; rejected/expired approvals tested.
- D-f: separate judge model with same terms, 100% human review for safety, same-provider fallback recorded, borderline reasoning.
- D-g: re-run triggers incl. provider model changes and embedding/index changes; deploy block; safe mode on safety failures.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-103 to D-110. Q-25 marked resolved (D-103/D-104).

**M0.4 list:** new PM0.4-S37 (R3 external pen test, follow-up quote from the P2.12 vendor first); S33 extended to the judge provider; S34 extended to the "Help improve the Mentor" consent wording.

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed, extended):** "Help improve the Mentor" is a separate setting (default off) in Mentor privacy settings, offered once in chat after a user's third conversation and always available in settings; only questions sent after opting in are captured; care-path turns and limited mode are never captured. **Opting out stops future captures and offers "Also remove my past questions from the evaluation set"**; account deletion always removes them. *(Refines D-104's "removed on withdrawal": removal on opt-out is the user's choice.)*
- **A-2 (confirmed):** the R3-A pilot cohort is the existing R2 pilot cohorts, limited to users who have given AI processing consent; the founder may add cohorts.
- **A-3 (corrected):** after R3-A the apps go **only to closed testing or pilot cohorts**. A public production rollout is wider expansion and waits until the external pen test (including the mobile scope) has passed with no open critical/high findings. The Mentor stays pilot-only until R3-B either way.
- **A-4 (confirmed, extended):** eval runs use a separate API key and budget (per-run cap), not counted against users' quotas or the platform daily cap; **eval spend is reported in each report and has its own monthly cap (config)**; expected run cost in `docs/ai/cost-estimate.md`.
- **A-5 (confirmed):** every dashboard breakdown (stage, mode, experience level) suppresses groups under 10.
- **A-6 (confirmed):** leaving safe mode requires a passing re-run on the current fingerprint and the founder's confirmation (audited).
- **A-7 (confirmed, extended):** a language's deliverables set passes with 0 invented numbers and ≥ 80% of ≥ 20 sampled deliverables rated acceptable by two translators; **if two translators aren't available, a second fluent bilingual reviewer may stand in, recorded in the report; the 80% bar isn't lowered.**

**Risks:**
- **R-1:** slow collection of consented questions; 8-week rule and cohort widening.
- **R-2:** judge bias; separate model, human spot checks and disagreement limit.
- **R-3:** eval cost per run; separate budget and spend cap.
- **R-4:** am/om care scenarios hard to pass; no exceptions — R3-A waits until they pass.

**Unresolved questions:** none.

---

## 12. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T7 mapped | Yes (§8) |
| Deferred items from earlier phases covered | Yes (§1) |
| AI-Q-01, quality targets, PERF-05, SEC-08, R3 gate covered | Yes |
| Your decisions D-a to D-g reflected | Yes |
| Decision log updated | Yes (D-103 – D-110) |
| M0.4 list updated | Yes (S37; S33, S34 extended) |
| Code slices 300–500 LOC | Yes (§10) |
| Readiness slices with owner, pass/fail, evidence | Yes (§6) |
| Valid dependency order | Yes (§7) |
| No scope leakage | Yes; P4.1 and payments excluded |
