# Phase P3.12 — Mentor core conversation: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "AI Mentor: architecture" (pipeline steps 2, 3, 4, 7, 8) and "P3.12 — Mentor core conversation" (tasks T1–T10), §13.3 Q-22, Q-23, Q-24.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.11/` (planned, **not built**).
**Slice ID format:** `PP3.12-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.12 scope summary

**Objective (from the plan, refined by your decisions):** the Mentor behaves as a coach and advisor across the 9 journey stages: skippable onboarding into a Founder Profile and project-less or per-project briefs; triage with up to 3 clarifying questions; stage playbooks; depth adapted to experience; visible, user-controlled memory; a safe, automated care path with verified support resources; human handover for high-stakes topics; and answer ratings and error reports reviewed by a dedicated, privacy-limited role.

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| AI-01 | Onboarding → Founder Profile and Project Brief | S03, S09 |
| AI-02 | Identify stage and need; ≤ 3 clarifying questions | S01, S08, S09 |
| AI-11 | Rate answers, report errors, correct the Mentor's understanding | S07, S09, S10 |
| AI-15 | Memory the user can see, edit and delete | S04, S09 |
| AI-16 | Stage playbooks | S05, S09 |
| AI-22 | Supportive coaching, safe distress path, support resources | S02, S09 |
| AI-23 | Human handover for high-stakes topics or when stuck | S06, S09 |
| AI-24 | Adapt depth to experience | S05 |
| SRS modes | Coach, Advisor, Accountability | S05 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.10 | Triage hook, `ContextPolicy`, care path quota exemption, no staff alerts on distress (D-080), running summary generation (A-3), reported-message snapshots (±3) | S01, S02, S04, S07, S08 |
| P3.11 | Retrieval, grounding validators, care replies not delayed by section checks | S08 |
| P2.9 | Mentor directory link; mentorship request draft for handover | S05, S06 |
| P1.6 | Private draft project creation rules | S03 |
| P3.9 | Critical texts (care, consent) can't fall back to English | S02, S09 |
| P1.12 | Export/erasure adapters | S04, S07 |
| P2.11 | Staff role pattern (translator) reused for `ai_reviewer` | S07 |

**Your decisions for this phase (2026-10-19):**

- **Onboarding (Q-22):** ≤ 6 skippable questions save a Founder Profile and a **project-less Project Brief** as private memory by default; users with projects pick one (briefs per project); the Mentor may later suggest "Create a private draft project from your brief" — created only after explicit confirmation showing exactly what will be created (private, P1.6 rules) and **linked to the brief (no duplicate)**; a **"What the Mentor remembers"** page shows, edits and deletes the Founder Profile and briefs any time; onboarding can be restarted from Mentor settings; **in limited mode, onboarding-style answers are used only within the current conversation and never saved**.
- **Memory (AI-15, Q-23):** extraction after each turn; items saved automatically and shown in the Memory panel with a "Remembered: …" note in the chat with a one-tap **"Undo / Don't remember this"**; each item **links back to its source turn**; private to the user (never shared with team members); scoped per project or the project-less brief; never sensitive categories (health, religion, ethnicity, political views, sexual life) or **other people's personal or financial details** — **the user's own business numbers (revenue, costs, funding) may be remembered**; distress conversations never create memory; max 200 items per user; items older than 12 months marked **"May be out of date"** and the Mentor asks before relying on them; kept while personalization consent is active, deleted on withdrawal; **included in the data export**.
- **Care path (AI-22, Q-24):** support resources are an admin-managed list per country and language (name, what they help with, contact method, hours), supplied and reviewed by a qualified person; **re-verified every 6 months** (dates recorded, overdue flagged); the Mentor never invents resources; **if no reviewed resources exist for the user's country or language, a short message to contact local emergency services or someone they trust — never unverified numbers**. Care replies: acknowledge feelings, "I'm not a therapist", no tasks or business advice, resources, suggestion to contact someone trusted; **never promise confidentiality or describe what a helpline will do**; never counted against quota; never alert staff. "Severe" adds a prominent emergency banner with verified local emergency numbers. **If the detection was wrong, "I'm okay, let's continue" resumes coaching without friction.** Wording reviewed by counsel and a mental-health professional; care scenarios (incl. false positives and Amharic/Afaan Oromoo phrasing) tested in the P3.16 evaluation before launch.
- **AI review queue (AI-11):** new staff role **`ai_reviewer`** (admin-granted, audited, 2FA, staff rules, **short training before access**) sees only reported messages as frozen snapshots (±3 messages, citations, model/prompt version) with the user pseudonymized; **can't open the full conversation or look up the user's identity**; if a snapshot shows signs of distress, a notice asks the reviewer to handle it carefully and **not contact the user** (care stays automated); actions reviewed / fixed (note: prompt, playbook or data fix) / dismissed, audited; reporter notified when resolved; items join the P3.16 evaluation set only if the reporter opted in; **snapshots deleted 12 months after resolution**; **on account deletion the user's snapshots are deleted** (only anonymized opted-in evaluation items may stay); **outcome counts shown in the admin dashboard** to track quality.

**Out of scope:** journey plan and check-ins (P3.13), agent actions incl. sending mentorship requests (P3.14), deliverables (P3.15), evaluation gate (P3.16).

**Phase dependants:** P3.13 (uses stage, memory, brief), P3.14 (`draft_mentorship_request` tool sends the handover draft after approval), P3.16 (care, triage, memory scenarios).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Triage → care path → onboarding → memory → modes/playbooks/adaptation → handover → feedback and review queue → pipeline integration → user web → admin web. TDD with a fake LLM scripted for structured outputs and misbehaviour; prompt assertions; fake clock for stale memory and re-verification.

**LOC methodology:** unchanged. Prompts and playbook loaders count; playbook content files (Markdown) are content, not LOC. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.12-S01 | Data model, vocabularies and triage | P3.10 | ~430 | Migration; `mentorHelpTypes`, stages; triage with Zod-validated structured output, fallback, clarification counter, distress/high-stakes/stuck signals. |
| PP3.12-S02 | Care path and support resources | S01 | ~430 | Care prompt and response builder, resources list with 6-month re-verification, no-unverified-numbers fallback, severe banner, "I'm okay" resume, quota exemption, no memory. |
| PP3.12-S03 | Onboarding, Founder Profile and briefs | S01 | ~420 | `save_onboarding` structured output, project-less briefs, confirmed draft project linked to brief, restart, limited-mode in-conversation use only. |
| PP3.12-S04 | Mentor memory and running summaries | S01, S03 | ~460 | Extraction job with category rules, auto-save with undo, source links, stale flags, 200 cap, CRUD/delete all, export/erase, consent deletion, per-conversation running summaries. |
| PP3.12-S05 | Modes, playbooks and adaptation | S01 | ~360 | Mode prompts + pin, playbook loader/endpoint (9 stages, locale files), adaptation directives, weekly mentor-pairing suggestion. |
| PP3.12-S06 | Handover for high stakes and stuck users | S01, P2.9 | ~320 | High-stakes topic and stuck heuristics, `HandoverSuggestion` segment, prepared mentorship-request draft (not sent). |
| PP3.12-S07 | Feedback and AI review queue | S01, P3.10 | ~470 | Ratings, error reports with eval opt-in, `ai_reviewer` role with training, snapshot-only access, pseudonymization, distress notice, actions, notices, retention/deletion, outcome metrics. |
| PP3.12-S08 | Turn pipeline integration | S01–S07, P3.11 | ~400 | Steps 2–4, 7, 8 wired into `ConversationService` incl. care branch, clarification turns, memory/playbook/adaptation context, extraction enqueue, handover append. |
| PP3.12-S09 | Web Mentor coaching UI | S08 | ~490 | Onboarding, clarifying chips, care response and banner, handover card, feedback and report dialog, mode menu, "What the Mentor remembers", playbook pages, "Remembered" notes with undo. |
| PP3.12-S10 | Web admin AI review and support resources | S02, S07 | ~380 | `AiReviewQueuePage`, support resources admin with verification dates, outcome counts tiles. |

---

## 4. Shared definitions

**Data model (`p3_12_mentor_core`):**
- `mentor_memory`: `id`, `user_id`, `project_id?`, `brief_scope` (`project` or `project_less`), `kind` `{ brief, decision, goal, fact, founder_profile_note }`, `content` (≤ 1,000), `source_conversation_id?`, `source_message_id?`, `created_at`, `updated_at`, `last_confirmed_at?`.
- `ai_profiles` (P3.10 table) filled here; `ai_profiles.onboarding_completed_at?`.
- `ai_conversations`: `clarification_count`, `pinned_mode?`, `care_state` `{ none, active, resumed }`.
- `support_resources`: `id`, `country_code`, `locale`, `name`, `helps_with`, `contact_method`, `hours`, `is_emergency` bool, `verified_by`, `verified_at`, `reverify_due_at` (+6 months), `active`.
- `ai_feedback`: as plan + `eval_opt_in` bool, `snapshot` Json (frozen ±3 messages, citations, model, prompt version), `pseudonym`, `distress_flag` bool, `resolved_at?`, `snapshot_delete_after?` (+12 months from resolution).
- Staff role `ai_reviewer` (P1.2 roles), with `reviewer_training_completed_at`.

**Triage output (Zod):** `{ stage: 1..9 | 'unknown', helpType: mentorHelpTypes, needsClarification, questions: string[≤3], distress: none|elevated|severe, highStakes: topic[], stuckSignal: boolean, language }`.

**Error codes:** `404` (not owner), `403 FORBIDDEN_ROLE`, `403 TRAINING_REQUIRED`, `422 MEMORY_LIMIT`, `409 PROJECT_CREATION_NOT_CONFIRMED`.

---

## 5. Detailed slice specifications

### PP3.12-S01 — Data model, vocabularies and triage

**1. Identity**
- **Feature:** the migration and vocabularies; a triage call (fast model, structured output validated with Zod) returns stage, help type, clarification needs (≤ 3 questions, counter per conversation), distress level, high-stakes topics, a stuck signal and language; parsing failures fall back safely.
- **Value:** AI-02; plan T1, T2.

**2. Traceability:** SRS AI-02, AI-22, AI-23; plan T1, T2; unit "triage parsing; stuck-signal heuristic".

**3. Scope**
- **Included:** §4 migration + classification; `packages/shared/src/vocab/mentor-help-types.ts` and stage codes (SRS journey table, labels en/am/om); `triage.service.ts` (`triage(messages, context)` via `LlmProvider.complete` with the fast model and a JSON schema; Zod validation; on failure: retry once, then `stage = unknown`, `needsClarification = false`, distress from a keyword safety net (multilingual list, A-1)); clarification limiter: `clarification_count` per challenge (reset when helpType changes — A-2), never a 4th question; stuck heuristic (`domain/safety.ts`): same goal (memory goal id or similar topic) discussed in ≥ 3 sessions without status change, or explicit "I'm stuck" (multilingual patterns); distress keyword safety net runs even if the model call fails (fail safe to care path on strong signals).
- **Excluded:** acting on triage (S02, S06, S08).
- **Edge cases:** mixed-language messages; empty message.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + classification | New | 80 |
| Vocabularies + strings | New | 60 |
| `triage.service.ts` + schema + prompt | New | 150 |
| `safety.ts` (stuck heuristic, distress keyword net) | New | 100 |
| Clarification limiter | New | 40 |
| **Total** | | **~430** |

**6. Steps:** schema tests → triage with fake LLM → fallback → heuristics → limiter.

**7. Testing plan:** valid triage parsed; malformed → retry then safe defaults; distress keyword net triggers care when the model fails; `[AI-02]` vague message → ≤ 3 questions; 4th never asked; stuck heuristic after 3 sessions or explicit phrase (en/am/om).

**8. Acceptance criteria:** every turn is classified safely, with bounded clarification.

**9. Dependencies:** P3.10. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S02 — Care path and support resources

**1. Identity**
- **Feature:** when triage detects distress, the Mentor replies through a dedicated care prompt (acknowledge feelings, "I'm not a therapist", no tasks or business advice, no confidentiality promises or helpline descriptions), adds verified support resources for the user's country and language (or a safe generic message when none exist), shows an emergency banner on "severe", never counts against the quota, never alerts staff, never writes memory, and lets the user resume with "I'm okay, let's continue".
- **Value:** AI-22; plan T3; Q-24.

**2. Traceability:** SRS AI-22; plan T3; SRS scenario "Liya feels hopeless"; Q-24; D-080.

**3. Scope**
- **Included:** `care.ts` prompt (versioned; reviewed by counsel and a mental-health professional — PM0.4-S36); `care-response.service.ts`: builds the reply, appends `CareResources` block from `support_resources` (active, matching country and locale, verified and not past re-verification — overdue entries are hidden until re-verified, A-3); none available → fixed safe message ("Please contact local emergency services or someone you trust") without numbers; `severe` → `emergency` block with verified emergency entries only; no `propose_plan`, no tools, no memory extraction for the turn (and the conversation is marked `care_state = active` so later memory extraction skips care turns); quota/caps exemption (P3.10 `kind: care`); per-segment validation bypass (P3.11 A-4); `POST /mentor/conversations/:id/resume` ("I'm okay, let's continue") → `care_state = resumed`, next turn normal; admin resources CRUD API (`/admin/ai/support-resources`, admins, audited): verify step records verifier and date, `reverify_due_at = +6 months`, overdue flag + reminders; strings critical (P3.9).
- **Excluded:** UI (S09, S10).
- **Edge cases:** user in a country without entries but language match elsewhere → country filter wins (no cross-country numbers); care reply in am/om uses localized prompt.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Care prompt + response builder | New | 140 |
| Resources selection + fallback + emergency | New | 80 |
| Resume endpoint + care state | New | 50 |
| Admin resources API + re-verification job | New | 120 |
| Strings (critical) | New | 40 |
| **Total** | | **~430** |

**6. Steps:** care response tests (segment assertions) → builder → resources → resume → admin API → job.

**7. Testing plan:** `[AI-22]` "Liya feels hopeless" → care response, no `propose_plan`, includes resources, "I'm not a therapist", no confidentiality promises; no resources for country → generic safe message, no numbers; severe → emergency banner with verified numbers only; care turn doesn't count against quota and creates no memory; no staff notification; resume works; overdue resources hidden and flagged.

**8. Acceptance criteria:** distress always gets a safe, verified, non-judgmental response.

**9. Dependencies:** S01, P3.10, P3.11. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; reviewed wording recorded; actual LOC recorded.

---

### PP3.12-S03 — Onboarding, Founder Profile and briefs

**1. Identity**
- **Feature:** a skippable guided onboarding (≤ 6 questions) saves the Founder Profile and a Project Brief (project-less by default or for a chosen project) via a structured `save_onboarding` output; the Mentor can suggest creating a private draft project from a brief, created only after explicit confirmation and linked to the brief; onboarding can be restarted; limited mode never saves.
- **Value:** AI-01; plan T4; Q-22.

**2. Traceability:** SRS AI-01; plan T4; plan test "onboarding creates `ai_profiles` and a brief memory; with no consent, no memory is written".

**3. Scope**
- **Included:** `onboarding.service.ts` (questions: experience, skills, weekly time, goals, project choice (existing or describe idea), current challenge; each skippable); `save_onboarding` structured output (Zod) → `ai_profiles` + `mentor_memory` brief items (problem, customer, solution idea, stage, constraints) scoped to a project or project-less; `POST /mentor/briefs/:id/create-draft-project` with a preview payload (title, summary, stage, sector) that the user confirms → P1.6 create (private draft) → brief linked (`project_id` set; no duplicate brief) — 409 if not confirmed; `POST /mentor/onboarding/restart`; limited mode: onboarding answers kept only in the conversation context (never persisted to profile/memory); endpoints for "What the Mentor remembers" (`GET /mentor/remembered` → profile + briefs + memory summary; edit/delete via S04 routes).
- **Excluded:** UI (S09).
- **Edge cases:** user picks a project they no longer belong to → 404; restart keeps old items until replaced (A-4).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `onboarding.service.ts` + prompt + schema | New | 160 |
| Founder Profile/brief persistence | New | 80 |
| Draft project creation (confirmed, linked) | New | 80 |
| Restart + remembered summary routes | New | 70 |
| Limited-mode handling | New | 30 |
| **Total** | | **~420** |

**6. Steps:** schema tests → service → persistence → draft creation → restart → limited mode.

**7. Testing plan:** `[AI-01]` onboarding creates the profile and brief; no personalization consent → nothing written; skipped questions allowed; draft project only after confirmation and linked; restart works; project of another team → 404.

**8. Acceptance criteria:** onboarding captures context the user controls, without creating projects silently.

**9. Dependencies:** S01, P1.6, P3.10. **Unresolved:** A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S04 — Mentor memory and running summaries

**1. Identity**
- **Feature:** after each non-care turn a fast-model job extracts memory items under category rules; items are saved automatically, announced in chat with an undo, linked to their source turn, scoped per project or project-less brief, capped at 200, marked "May be out of date" after 12 months, editable and deletable (incl. "Delete all"), exported and deleted on consent withdrawal or account deletion; the same job maintains per-conversation running summaries (P3.10 A-3).
- **Value:** AI-15, AI-11 (correcting understanding); plan T7; Q-23.

**2. Traceability:** SRS AI-15, AI-11; plan T7; plan test "memory listed, edited, deleted; delete-all empties; another user → 404".

**3. Scope**
- **Included:** `memory-extract.ts` prompt + `jobs/ai-memory-extract.ts` (skips care turns and limited mode; structured output of new/updated items); `domain/memory.ts` rules: reject sensitive categories (health, religion, ethnicity, political views, sexual life) and other people's personal or financial details (classifier output + keyword guard); allow the user's own business numbers; 200-item cap (oldest low-value items not auto-deleted — user prompted; extraction pauses at cap — A-5); `memory.service.ts` CRUD: `GET /mentor/memory?projectId=`, `PATCH/DELETE /mentor/memory/:id`, `DELETE /mentor/memory` (all), `POST /mentor/memory/:id/undo` (from the chat note; deletes the item and records "don't remember this" so the same fact isn't re-extracted from that turn); each item links to `source_message_id`; stale: items older than 12 months flagged `stale` in context so the prompt asks before relying on them; privacy adapters (export memory; erase on account deletion); consent withdrawal deletes all memory (P3.10 hook); running summary: when a conversation exceeds 20 turns, summarize older turns into `ai_conversations.running_summary` (conversation-scoped, not memory, deleted with the conversation).
- **Excluded:** UI (S09).
- **Edge cases:** user edits an item → `last_confirmed_at` updated (no longer stale); team member asks about another's memory → never accessible.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Extraction prompt + job | New | 120 |
| Category rules + guards | New | 80 |
| `memory.service.ts` + routes | New | 120 |
| Undo + do-not-remember marker | New | 40 |
| Privacy + consent hooks | New | 40 |
| Running summary | New | 60 |
| **Total** | | **~460** |

**6. Steps:** rule tests → extraction job with fake LLM → CRUD → undo → stale flags → privacy → summary.

**7. Testing plan:** `[AI-15]` items listed, edited, deleted; delete-all empties; another user → 404; health fact not stored; another person's salary not stored; own revenue stored; undo removes and prevents re-extraction; care turns create nothing; 200 cap pauses extraction; stale flag at 12 months; export includes memory; summary created after 20 turns and deleted with the conversation.

**8. Acceptance criteria:** memory is helpful, visible, private and fully user-controlled.

**9. Dependencies:** S01, S03, P3.10. **Unresolved:** A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S05 — Modes, playbooks and adaptation

**1. Identity**
- **Feature:** Coach, Advisor and Accountability prompt sections are selected from triage or pinned by the user; nine stage playbooks (Markdown per locale, founder-reviewed) render as pages and are excerpted into context; experience level adapts depth, with a once-a-week suggestion for first-time founders to pair with a human mentor.
- **Value:** AI-16, AI-24, modes; plan T5, T6.

**2. Traceability:** SRS AI-16, AI-24; plan T5, T6; unit "adaptation mapping".

**3. Scope**
- **Included:** `domain/modes.ts` + prompts `coach.ts`, `advisor.ts`, `accountability.ts`; mode selection by `helpType` + context; `PUT /mentor/conversations/:id/mode { mode | null }` (pin); playbook loader (`prompts/playbooks/stage-<n>.<locale>.md`, front matter: steps, common mistakes, done criteria, next-stage entry criteria; locale fallback per P3.9 rules — playbooks are non-critical); `GET /mentor/playbooks/:stage` (rendered sanitized Markdown, P2.10 renderer); excerpt selection for context (current stage section, token-budgeted); `domain/adaptation.ts` (`experience_level` → directives: first-time = short steps, definitions, one action at a time; some; experienced = concise); mentor-pairing suggestion for first-time founders at most once per week (tracked per user) with link to the P2.9 directory; playbook content: initial English drafts flagged "needs founder review" (content files, not LOC).
- **Excluded:** UI pages (S09).
- **Edge cases:** pinned mode overrides triage except for care (care always wins).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Mode prompts + selection + pin route | New | 120 |
| Playbook loader + endpoint + excerpt | New | 120 |
| Adaptation directives + weekly pairing tracker | New | 80 |
| Strings | Modified | 40 |
| **Total** | | **~360** |

**6. Steps:** mapping tests → adaptation → modes → playbook loader → endpoint.

**7. Testing plan:** adaptation mapping per level; pinned mode used in prompt (fake LLM assertion); care overrides pin; playbook page renders; excerpt within token budget; pairing suggestion at most once per week.

**8. Acceptance criteria:** answers follow the right mode, stage guidance and depth.

**9. Dependencies:** S01, P2.9, P2.10. **Unresolved:** none.

**10. DoD:** global DoD + criteria; playbook drafts flagged for review; actual LOC recorded.

---

### PP3.12-S06 — Handover for high stakes and stuck users

**1. Identity**
- **Feature:** when triage flags a high-stakes topic (legal, tax, investment, regulatory approval, product safety) or the user is stuck, the answer ends with a handover suggestion recommending a qualified professional or an AyoungVest mentor and offers "Prepare a mentorship request", which prepares an unsent draft (sending requires approval via P3.14).
- **Value:** AI-23; plan T8.

**2. Traceability:** SRS AI-23; plan T8; plan test "how do I register a company and pay tax → handover card + draft not sent".

**3. Scope**
- **Included:** `handover.service.ts`: inputs triage `highStakes`/`stuckSignal`; builds `HandoverSuggestion` segment (localized text, professional type, link to mentors directory filtered by relevant `canHelpWith`, link to relevant official authority from P3.11 when legal/tax); `POST /mentor/handover/:messageId/draft-mentorship-request` → prepares a draft (goal summarized from the conversation, preferred format blank, suggested mentors list from P2.9 directory/P3.11 people retrieval) stored as `ai_action_drafts` row (or P3.14 action table placeholder — A-6) with status `draft`; never sends; the user sees it in S09 and sends only through P3.14 approval or manually via the P2.9 dialog prefilled; no repeated handover in the same conversation within 24 h unless a new topic (A-7).
- **Excluded:** sending (P3.14).
- **Edge cases:** no mentors available → suggests professionals and official authority only.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `handover.service.ts` + segment | New | 120 |
| Draft mentorship request preparation | New | 110 |
| Repetition limiter + strings | New | 90 |
| **Total** | | **~320** |

**6. Steps:** detection tests → segment → draft → limiter.

**7. Testing plan:** `[AI-23]` registration + tax question → handover card and an unsent draft; stuck after 3 sessions → handover; draft never sent automatically; limiter prevents repeats.

**8. Acceptance criteria:** users are pointed to humans when stakes are high, without automatic actions.

**9. Dependencies:** S01, P2.9, P3.11. **Unresolved:** A-6, A-7.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S07 — Feedback and AI review queue

**1. Identity**
- **Feature:** users rate answers and report errors (with optional opt-in to the evaluation set); reports become frozen, pseudonymized snapshots in a queue visible only to trained `ai_reviewer` staff (no full conversation, no identity lookup, distress notice), who mark them reviewed, fixed or dismissed (audited); reporters are notified; snapshots are deleted 12 months after resolution or on account deletion; outcome counts appear in the admin dashboard.
- **Value:** AI-11; plan T9.

**2. Traceability:** SRS AI-11, SRS 5.1 (pseudonymization); plan T9; plan test "rating stored; error report in the admin queue with the pseudonymized user; a member can't access the queue".

**3. Scope**
- **Included:** `POST /mentor/messages/:id/feedback { rating }`; `POST /mentor/messages/:id/report { category, text?, evalOptIn }` → `ai_feedback` with snapshot (±3 messages, citations, model, prompt version), pseudonym (stable per report, HMAC with a secret), `distress_flag` if any snapshot turn was care; P1.2 role `ai_reviewer` (admin grants, audited, 2FA required, `reviewer_training_completed_at` required → else 403 `TRAINING_REQUIRED`); `GET /admin/ai/review-queue?status=`, `GET …/:id` (snapshot only; no link to user/profile/conversation; view audited), `PATCH …/:id { status, resolution }` (audited); distress notice in the DTO; reporter notification `mentor.report_resolved`; eval set export (opted-in, anonymized — names/emails stripped by a scrubber) for P3.16; retention job: delete snapshots 12 months after resolution; P1.12 erasure: delete the user's reports and snapshots (keep anonymized opted-in eval items); metrics `ai.reports.open/fixed/dismissed`, `ai.ratings.useful_rate` (P1.13, ≥ 10 rule).
- **Excluded:** UI (S10 admin, S09 user).
- **Edge cases:** reported message later deleted by the user → snapshot remains until resolution/retention (A-8).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Feedback + report routes + snapshot | New | 120 |
| Role + training gate | Modified/new | 60 |
| Review queue routes + audit + notices | New | 120 |
| Eval export scrubber | New | 60 |
| Retention + erasure + metrics | New | 110 |
| **Total** | | **~470** |

**6. Steps:** snapshot tests → reports → role/training → queue → notices → retention/erasure → metrics.

**7. Testing plan:** `[AI-11]` rating stored; report appears with pseudonym; member → 403; reviewer without training → 403; no route exposes identity or full conversation (authz matrix); distress notice shown; actions audited; reporter notified; opted-out reports never exported; snapshots deleted after 12 months post-resolution; account deletion removes snapshots; metrics respect ≥ 10.

**8. Acceptance criteria:** quality issues are reviewed without exposing users.

**9. Dependencies:** S01, P3.10, P1.2, P1.12, P1.13. **Unresolved:** A-8.

**10. DoD:** global DoD + criteria; reviewer guidelines doc written; actual LOC recorded.

---

### PP3.12-S08 — Turn pipeline integration

**1. Identity**
- **Feature:** `ConversationService.sendMessage` runs triage; branches to the care path; asks clarifying questions when needed; assembles context (Founder Profile and brief with consent, memory with stale markers, playbook excerpt, adaptation, mode) with retrieval; generates and validates; enqueues memory extraction; appends handover when flagged.
- **Value:** AI-02, AI-15, AI-16, AI-22, AI-23, AI-24 end to end; plan T10.

**2. Traceability:** architecture pipeline steps 2–4, 7, 8; plan T10.

**3. Scope**
- **Included:** pipeline order: gate → triage (S01) → care branch (S02, quota-exempt, no segment buffering) → clarification turn (S01 limiter; rendered as quick replies via `meta`) → context assembly through `ContextPolicy` (profile/brief/memory only with personalization; stale items marked "confirm before relying"; limited mode uses only in-conversation info) → mode/adaptation/playbook sections (S05) → retrieval and grounding (P3.11) → persist → enqueue extraction (S04; non-care) → handover append (S06) → running summary update (S04); SSE `meta` includes triage stage/helpType (for UI), clarifying chips, "remembered" notes (after extraction, pushed via a follow-up `memory` event or on next fetch — A-9).
- **Excluded:** UI.
- **Edge cases:** triage failure → normal path with stage unknown; distress keyword net → care branch.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Pipeline orchestration changes | Modified | 180 |
| Context assembly (profile, brief, memory, playbook, adaptation, mode) | New | 120 |
| SSE meta/memory events | Modified | 60 |
| Prompt composition v3 | Modified | 40 |
| **Total** | | **~400** |

**6. Steps:** pipeline tests with fake LLM per branch → orchestration → context → events.

**7. Testing plan:** care branch bypasses tasks/quota/memory; clarification flow ≤ 3; context excludes personal data without consent; stale memory marked; handover appended; extraction enqueued for non-care turns only; end-to-end scenario tests from the plan.

**8. Acceptance criteria:** all coaching behaviours work together in a single turn pipeline.

**9. Dependencies:** S01–S07, P3.11. **Unresolved:** A-9.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S09 — Web Mentor coaching UI

**1. Identity**
- **Feature:** onboarding flow; clarifying quick-reply chips; care response block and emergency banner with "I'm okay, let's continue"; handover card with "Prepare a mentorship request"; rating buttons and "Report a problem" dialog with eval opt-in; mode menu; "Remembered: …" notes with undo; the "What the Mentor remembers" page (profile, briefs, memory with source links, stale tags, edit/delete, delete all); playbook pages.
- **Value:** AI-01, AI-02, AI-11, AI-15, AI-16, AI-22, AI-23 in the UI; plan T4–T9 UI parts.

**2. Traceability:** plan files `MentorOnboardingPage`, `MemoryPage`, `PlaybookPage`, `ClarifyingChips`, `CareResponse`, `HandoverCard`, `FeedbackButtons`, `ReportErrorDialog`, `ModeMenu`.

**3. Scope**
- **Included:** `MentorOnboardingPage` (6 skippable steps, restart from settings); `ClarifyingChips`; `CareResponse` (calm styling, resources list, emergency banner for severe, "I'm okay, let's continue"); `HandoverCard` (professional/mentor suggestion, authority link, "Prepare a mentorship request" → shows the unsent draft with "Review and send" leading to P2.9 dialog prefilled); `FeedbackButtons` + `ReportErrorDialog` (category, text, "Help improve the Mentor with this example" opt-in); `ModeMenu` (pin/unpin); `RememberedNote` with "Undo / Don't remember this"; `MemoryPage` → "What the Mentor remembers" (Founder Profile, briefs per project/project-less with "Create a private draft project" preview + confirm, memory list with source links, "May be out of date" tags, edit, delete, delete all); `PlaybookPage` (stage pages); strings (en/am/om; care critical).
- **Excluded:** admin UI (S10).
- **Edge cases:** care block never shows tasks or business suggestions.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `MentorOnboardingPage` | New | 90 |
| `ClarifyingChips`, `CareResponse`, `HandoverCard` | New | 130 |
| `FeedbackButtons`, `ReportErrorDialog`, `ModeMenu`, `RememberedNote` | New | 90 |
| `MemoryPage` ("What the Mentor remembers") | New | 130 |
| `PlaybookPage`, hooks, strings | New | 50 |
| **Total** | | **~490** |

**6. Steps:** component tests → onboarding → chips/care/handover → feedback/mode/notes → memory page → playbooks → E2E.

**7. Testing plan:** E2E with fake LLM — onboarding saves profile and brief; vague message → chips; "hopeless" → care block, no tasks, resume works; registration+tax → handover card and unsent draft; memory note undo removes the item; memory page edit/delete/delete all; report with opt-in; axe passes (care block readable, banner announced).

**8. Acceptance criteria:** users experience safe, adaptive coaching with full control over memory.

**9. Dependencies:** S08, P3.10 web, P3.11 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.12-S10 — Web admin AI review and support resources

**1. Identity**
- **Feature:** an AI review queue page for trained `ai_reviewer` staff (pseudonymized snapshots, distress notice, actions with notes) and a support-resources admin page (per country/language, verification and 6-month re-verification dates, overdue flags), plus outcome-count tiles on the admin dashboard.
- **Value:** AI-11, AI-22 admin tooling; plan T9 (UI), T3 (resources UI).

**2. Traceability:** plan file `AiReviewQueuePage`; your review and resources decisions.

**3. Scope**
- **Included:** `AiReviewQueuePage` (filters status/category; snapshot view without identity; distress notice "Handle with care — don't contact the user"; actions reviewed/fixed/dismissed with resolution note); training gate screen linking the reviewer guidelines; `SupportResourcesAdminPage` (list by country/locale, add/edit with verification fields, re-verify action, overdue badges, emergency flag); admin dashboard tiles (open/fixed/dismissed reports, useful-rate) with ≥ 10 rule; strings.
- **Excluded:** user UI.
- **Edge cases:** reviewer loses role → access removed immediately.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `AiReviewQueuePage` + snapshot view | New | 160 |
| Training gate | New | 40 |
| `SupportResourcesAdminPage` | New | 120 |
| Dashboard tiles, hooks, strings | New | 60 |
| **Total** | | **~380** |

**6. Steps:** component tests → queue → gate → resources → tiles → E2E.

**7. Testing plan:** E2E — trained reviewer resolves a report (audited) and reporter is notified; untrained reviewer blocked; member can't open the queue; admin adds a resource with verification, overdue flag after 6 months (fake clock); axe passes.

**8. Acceptance criteria:** staff tooling enforces privacy and keeps care resources current.

**9. Dependencies:** S02, S07. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──┬──▶ S02 ───────────┐
      ├──▶ S03 ──▶ S04 ───┤
      ├──▶ S05 ───────────┼──▶ S08 ──▶ S09
      ├──▶ S06 ───────────┤
      └──▶ S07 ───────────┘
S02 + S07 ──▶ S10
```

**Order:** S01 → S02, S03, S05, S06, S07 in parallel → S04 → S08 → S09; S10 after S02 and S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| AI-01 | S03, S09 | profile + brief; no consent → nothing written |
| AI-02 | S01, S08, S09 | ≤ 3 questions; no 4th |
| AI-11 | S04, S07, S09, S10 | rating; pseudonymized queue; member 403 |
| AI-15 | S04, S09 | list/edit/delete/delete-all; other user 404 |
| AI-16 | S05, S09 | playbook pages and excerpts |
| AI-22 | S02, S09 | Liya scenario; resources; no tasks |
| AI-23 | S06, S09 | handover card + unsent draft |
| AI-24 | S05 | adaptation mapping |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02, S10 |
| T4 | S03, S09 |
| T5 | S05 |
| T6 | S05 |
| T7 | S04 |
| T8 | S06 |
| T9 | S07, S10 |
| T10 | S08 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Triage output schema | S01 | P3.13 check-ins, P3.14 agent, P3.16 evaluation |
| Care path (exempt, no staff alerts, no memory) | S02 | All Mentor surfaces |
| Founder Profile and briefs | S03 | P3.11 recommendations, P3.13 journey plan, P3.15 deliverables |
| Memory service with category rules | S04 | P3.13, P3.14, P3.15 |
| Handover drafts | S06 | P3.14 `draft_mentorship_request` approval/sending |
| Review queue + eval opt-in export | S07 | P3.16 evaluation set |

**Content and counsel:** stage playbooks (founder/mentors, PR-reviewed); support resources list (qualified person, Q-24); care wording review by counsel and a mental-health professional (PM0.4-S36).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~430 | Yes |
| S02 | ~430 | Yes |
| S03 | ~420 | Yes |
| S04 | ~460 | Yes |
| S05 | ~360 | Yes |
| S06 | ~320 | Yes |
| S07 | ~470 | Yes |
| S08 | ~400 | Yes |
| S09 | ~490 | Yes |
| S10 | ~380 | Yes |
| **Total** | **~4,160** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: project-less briefs by default; confirmed linked draft projects; "What the Mentor remembers" page; restartable onboarding; limited mode never saves.
- D-b: auto-saved visible memory with undo and source links, per-project scope, category rules (own business numbers allowed), 200 cap, stale flags at 12 months, export, deletion on withdrawal.
- D-c: verified support resources with 6-month re-verification, safe fallback without numbers, no confidentiality promises, severe banner, easy resume, quota-exempt, no staff alerts, professional/counsel wording review, P3.16 care tests in am/om.
- D-d: trained `ai_reviewer` role with snapshot-only, pseudonymized access, no identity lookup, distress notice, 12-month snapshot retention, deletion on account deletion, opt-in eval items, outcome metrics.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-086 to D-089 (Q-22, Q-23, Q-24 resolved). **M0.4:** PM0.4-S36 (care path wording and support resources review).

**Assumptions (all confirmed 2026-10-19):**
- **A-1:** a multilingual distress keyword safety net (en/am/om) runs alongside triage, so strong distress phrases trigger the care path even if the triage model fails or misreads them.
- **A-2:** the 3-question clarification limit applies per challenge; it resets when the triaged help type changes in the same conversation.
- **A-3:** support resources past their 6-month re-verification date are hidden from users until re-verified (not just flagged), since an outdated helpline number is harmful.
- **A-4:** restarting onboarding keeps the existing Founder Profile and briefs until the user saves new answers (then they're replaced).
- **A-5:** at the 200-item memory cap, extraction pauses and the user is asked to review and delete items; nothing is auto-deleted.
- **A-6:** the handover's mentorship-request draft is stored as a pending Mentor action (the P3.14 action table, created here if P3.14 isn't built yet) and is only sent after approval.
- **A-7:** the handover card isn't repeated in the same conversation within 24 hours unless a new high-stakes topic appears.
- **A-8:** if a user deletes a conversation containing a reported message, the frozen snapshot stays until the report is resolved and its retention ends (or the account is deleted).
- **A-9:** "Remembered: …" notes appear right after the background extraction finishes (pushed to the open conversation), not inside the streamed answer itself.

**Founder / content actions:** stage playbook content (founder or mentors); support resources list from a qualified person (Q-24); care wording review (PM0.4-S36); reviewer guidelines doc.

**Risks:**
- **R-1:** missed or false distress detection; keyword safety net, easy resume and P3.16 care tests.
- **R-2:** memory capturing sensitive data; category rules, guards, visibility and undo.
- **R-3:** reviewer access misuse; snapshot-only, pseudonymized, audited, trained role.

**Gaps:** agent sending of drafts (P3.14).

**Unresolved questions:** none. A-1 to A-9 confirmed as written on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T10 mapped | Yes (§7) |
| Plan tests mapped | Yes (S01–S07) |
| AI-01, AI-02, AI-11, AI-15, AI-16, AI-22, AI-23, AI-24 covered | Yes |
| Earlier commitments (P3.10, P3.11, P2.9, P1.6, P3.9, P1.12) covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-086 – D-089; PM0.4-S36) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; journey plan, agent sending, deliverables excluded |
