# Phase P3.15 — Deliverables and file review: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.15 — Deliverables and file review" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.14/` (planned, **not built**).
**Slice ID format:** `PP3.15-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.15 scope summary

**Objective (from the plan, refined by your decisions):** the Mentor co-creates the SRS deliverables (problem statements to grant drafts) as document proposals in the Lab or private "My Mentor drafts", never inventing numbers (gaps and assumptions marked, investment numbers always left to the user), and reviews uploaded files privately and safely — with a Lab-level AI opt-in and per-member exclusion for team content.

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| AI-17 | Co-create editable deliverables, saved to the Lab with version history | S01, S02, S05, S06 |
| AI-09 | Never invent data; mark assumptions and gaps | S02, S03, S06 |
| AI-25 | Review uploaded files (pitch deck, business plan, survey results…) | S04, S05, S06 |
| AI-18 (tools) | `draft_document`, `analyze_file`, `summarize_interview_notes` | S05 |
| LEG-02 | No investment offers; investment-term detector | S03 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.2 | Document proposals accepted by a human ("Mentor (accepted by …)"), version history, Lab files | S02, S05 |
| P3.10 | `ContextPolicy`, untrusted-input guard, "Lab content of other members only if Lab AI enabled" (decided here), quotas (deep model) | S01, S02, S04 |
| P3.11 | Citations from retrieval; grounding validators | S02, S03 |
| P3.12 | Briefs (project-less), memory as inputs | S02 |
| P3.14 | Tool registry stubs; approval for saving to shared Labs | S02, S05 |
| P2.4 / P1.6 | Upload pipeline, ClamAV, validator, zip-bomb cap, investment-term detector | S03, S04 |
| P3.9 | Non-critical template fallback; language gating | S01, S02 |
| P3.16 | Per-language quality evaluation gates am/om deliverables | S02 |

**Your decisions for this phase (2026-10-19):**

- **Saving and Lab AI:** with a project, a deliverable is a P3.2 document proposal (accept → version labelled "Mentor (accepted by …)"); saving into a Lab with > 1 member needs approval (P3.14); without a project, it's saved in a private **"My Mentor drafts"** area (versioned), movable to a Lab later. Lab owners/admins can turn on **"Allow the AI Mentor to read this Lab"** (default off); members are notified when it's turned on, can see the setting, and **members joining a Lab with AI on are told on joining**; **turning it off takes effect immediately for new requests**. Each member can tick **"Don't share my contributions with the AI Mentor"** — documents, files and posts they authored are excluded even when Lab AI is on, and the Mentor says "Some team content was excluded at members' request". Without Lab AI, only the requesting user's own inputs, memory and cited records are used. Shared AI-drafted documents carry "Created with AI Mentor".
- **File review:** files uploaded for review are private to the uploader ("My Mentor files") unless the user chooses a Lab (then Lab rules and approval apply); P2.4 pipeline (type check, ClamAV before analysis, P1.6 validator, 10 MB, OOXML 50 MB uncompressed cap, no macros); requires AI processing consent and the upload screen says the content is sent to the AI provider; **reminder not to upload other people's personal data or documents they don't have the right to share**; **"Delete the file after the review"** option (review kept); **personal Mentor-files quota 200 MB** (config, separate from attachments) with usage shown; private files kept 12 months unless deleted; included in export and erased with the account; content always untrusted data.
- **Numbers (AI-09):** venture numbers (customers, revenue, traction, team size, costs) only from the user's inputs or memory; market/program/rule numbers only from cited records (with citation); **numbers calculated from the user's own inputs are allowed with the calculation shown in a note**; everything else → `[GAP: needs …]`; dates/deadlines only from records or input; assumptions marked `[ASSUMPTION: …]`; **investment-related numbers (valuation, equity offered, expected returns) are always gaps the user fills, and the LEG-02 investment-term detector still applies**; the guard runs on every save; **before a deliverable is shared, exported or moved to a Lab, remaining markers trigger a warning listing them** (user can proceed; markers stay visible).
- **Language and grants:** drafted in the interface language by default with a per-draft choice; **for grant/opportunity drafts, default to the funder's required language (from the listing) and say so**; templates start as founder-reviewed English drafts; **am and om deliverables are enabled only after the P3.16 evaluation shows acceptable quality in each language** — until then English with a note; **side-by-side "Translation for reference"** available; grant drafts show "Review and adapt before submitting. Some funders require disclosure of AI assistance — check their rules."; the Mentor never submits applications; deliverables carry "Drafted with AI Mentor" in their metadata line.

**Out of scope:** evaluation gate itself (P3.16); real-time co-editing; submitting applications.

**Phase dependants:** P3.16 (deliverable quality, numeric-guard and injection evaluations; per-language enablement).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Templates, private drafts and Lab AI settings → deliverable drafting → numeric guard → file upload and extraction → file review and agent tools → web. TDD with a fake LLM (scripted invented numbers, injection text in files), fixture files for every extractor, permission tests for Lab AI and member exclusion.

**LOC methodology:** unchanged — template Markdown files are content, not LOC. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.15-S01 | Templates, private drafts and Lab AI settings | P3.2, P3.10 | ~460 | `deliverableTypes` vocab, template loader, "My Mentor drafts" storage (versioned), Lab AI toggle with notices, member exclusion, `ContextPolicy` integration. |
| PP3.15-S02 | Deliverable drafting | S01, P3.11, P3.12 | ~480 | `DeliverableService.draft`, input assembly, language selection (funder language, am/om gating), markers, save as proposal or private draft, approvals, labels, reference translation, grant banner. |
| PP3.15-S03 | Numeric-claims guard and marker warnings | S02 | ~420 | Number extraction and matching (inputs, memory, citations, derived calculations), investment numbers → gaps, LEG-02 detector, warnings before share/export/move. |
| PP3.15-S04 | Mentor file upload and extraction | P2.4, P1.6 | ~480 | "My Mentor files" store, 200 MB quota, scan and validation, extractors (PDF, DOCX, PPTX, XLSX, CSV, images) with limits, delete-after-review, retention, export/erase. |
| PP3.15-S05 | File review and agent tools | S02–S04, P3.14 | ~400 | `FileReviewService` (kinds, structured feedback deliverable), interview-notes summaries, `draft_document`/`analyze_file`/`summarize_interview_notes` in the P3.14 registry, injection tests. |
| PP3.15-S06 | Web deliverables, files and Lab AI settings | S01–S05 | ~490 | `DeliverablePicker`, `DeliverablePreview` with chips, marker warning, translation view, grant banner, "My Mentor drafts", file upload and `FileReviewView`, Lab AI settings and member exclusion. |

---

## 4. Shared definitions

**Data model (`p3_15_deliverables`):**
- `mentor_drafts`: `id`, `user_id`, `kind` (deliverable type), `title`, `language`, `current_version_no`, `moved_to_lab_document_id?`, timestamps; `mentor_draft_versions`: `id`, `draft_id`, `version_no`, `content_md`, `editor_kind` `{ user, mentor }`, `accepted_by?`, `created_at`.
- `mentor_files`: `id`, `user_id`, `storage_key?`, `filename`, `mime`, `size_bytes`, `scan_status`, `delete_after_review` bool, `reviewed_at?`, `deleted_at?`, `created_at`; `user_mentor_file_usage` (bytes, quota 200 MB config).
- `lab_workspaces.ai_access_enabled` bool (default false), `ai_access_changed_at`, `ai_access_changed_by`; `lab_member_ai_exclusions` (`workspace_id`, `user_id`) PK.
- Lab documents/files/posts already carry author ids (P3.2) used for exclusion.

**Markers:** `[ASSUMPTION: …]`, `[GAP: needs …]`, `[CALC: … = …]` (derived calculation note).

---

## 5. Detailed slice specifications

### PP3.15-S01 — Templates, private drafts and Lab AI settings

**1. Identity**
- **Feature:** the deliverable type vocabulary and template loader; a private "My Mentor drafts" store with versions; a Lab-level "Allow the AI Mentor to read this Lab" setting (default off) with notices to members and new joiners and immediate effect when turned off; per-member "Don't share my contributions with the AI Mentor"; `ContextPolicy` enforces both.
- **Value:** AI-17 foundation; P3.10 Lab-content rule; plan T1.

**2. Traceability:** SRS AI-17, PRIV-01; plan T1; P3.10 D-078 (Lab content rule).

**3. Scope**
- **Included:** `packages/shared/src/vocab/deliverable-types.ts` (SRS list + `file_review`, labels en/am/om); template loader `prompts/deliverables/<type>.<locale>.md` (skeleton + prompt; English drafts flagged "needs founder review"; locale fallback non-critical per P3.9); migration (§4) + classification; drafts service: create, get, list, version, move to Lab (`moved_to_lab_document_id`, via P3.2 document create as the user with approval when > 1 member), delete; Lab AI: `PUT /projects/:id/lab/ai-access { enabled }` (owner/admin; audited; notify all members "The AI Mentor can now read this Lab's content…"); P3.7 join hook: new members of an AI-enabled Lab get a notice; `PUT /projects/:id/lab/ai-exclusion { excluded }` (any member, self only); `ContextPolicy` extension: other members' Lab content allowed only if `ai_access_enabled` and the author isn't excluded; disabling is read per request (no cache) → immediate; exclusion count reported to the generator so it can say "Some team content was excluded at members' request".
- **Excluded:** drafting (S02).
- **Edge cases:** the requesting user's own Lab content is always usable for their own requests, even with Lab AI off (A-1). "Own" = documents where **every** version's author is that user, plus files and posts they authored. A document with any version by another member is shared team content: it needs Lab AI on and is excluded if any contributing member has opted out (A-1). Ownership is computed per request from version authors (no cached flag), so another member's edit makes the document shared immediately.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Vocab + template loader | New | 90 |
| Migration + classification | New | 60 |
| Drafts service + routes (incl. move to Lab) | New | 140 |
| Lab AI toggle, notices, join hook | New | 90 |
| Member exclusion + `ContextPolicy` extension | Modified/new | 80 |
| **Total** | | **~460** |

**6. Steps:** policy tests → `ContextPolicy` → Lab AI routes → exclusion → drafts service → templates.

**7. Testing plan:** Lab AI off → other members' content never in prompts (fake LLM assertion); Lab AI off → user's solely-authored document, own files and posts included; document co-edited by another member → excluded while Lab AI off; Lab AI on + co-editor opted out → co-edited document excluded; on → included except excluded authors; off again → next request excludes immediately; notices sent on enable and on joining; draft versions; move to Lab needs approval with > 1 member.

**8. Acceptance criteria:** team content reaches the AI only with Lab and member consent.

**9. Dependencies:** P3.2, P3.10, P3.9. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.15-S02 — Deliverable drafting

**1. Identity**
- **Feature:** `DeliverableService.draft({ type, projectId?, inputs, language? })` assembles permitted inputs (user inputs, brief/memory with consent, cited records, Lab content per S01), drafts with the deep model in the chosen language (funder language by default for grant/opportunity drafts; am/om only once P3.16 enables them), marks assumptions and gaps, and saves as a Lab document proposal or a private draft, with approval for shared Labs, AI labels, an optional reference translation and the grant banner.
- **Value:** AI-17, AI-09; plan T2 (service).

**2. Traceability:** SRS AI-17, AI-09; plan T2; plan test "saved in the Lab with version 1; revision → version 2; visible to team only after approval when > 1 member".

**3. Scope**
- **Included:** input assembly via `ContextPolicy` (no personalization → only explicit inputs and cited records); retrieval (P3.11) for records with citations; language: default interface language; grant/opportunity type with a linked listing → funder language from the listing (shown "Drafted in English, the language this funder requires"); `deliverables.languagesEnabled` config (am/om off until P3.16 passes per language) → otherwise English with a note; generation with `AI_DEEP_MODEL` (quota/spend counted); output Markdown from the template skeleton with markers; numeric guard (S03) before saving; save: with project → P3.2 proposal (`createProposal`) → user accepts → version; shared Lab (> 1 member) → acceptance itself requires the P3.14 approval card; without project → `mentor_drafts` version; revisions create new versions; "Drafted with AI Mentor" metadata line; grant banner flag on grant types; `POST /mentor/deliverables/:id/translation { targetLanguage }` → side-by-side text labelled "Translation for reference" (not saved as a version unless the user chooses — A-2); routes `POST /mentor/deliverables`, `GET /mentor/deliverables/:id`, `POST …/revise`.
- **Excluded:** web (S06).
- **Edge cases:** listing without a stated language → interface language; quota exceeded mid-draft → error with retry.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `deliverable.service.ts` (assembly, generation, save) | New | 190 |
| Language selection + gating | New | 70 |
| Save paths (proposal/private) + approval hook | New | 90 |
| Reference translation | New | 60 |
| Routes + metadata/banner flags | New | 70 |
| **Total** | | **~480** |

**6. Steps:** assembly tests → generation with fake LLM → language rules → save paths → translation → routes.

**7. Testing plan:** `[AI-17]` deliverable saved as Lab version 1 after acceptance; revision → version 2; team-visible only after approval when > 1 member; project-less → private draft; funder language default stated; am requested before enablement → English with note; translation labelled and not versioned; grant banner present; no personal data without consent.

**8. Acceptance criteria:** deliverables are useful, grounded drafts saved where and how the user chooses.

**9. Dependencies:** S01, P3.11, P3.12, P3.14, P3.2. **Unresolved:** none (A-2 confirmed: reference translations are not versioned unless the user saves one as a new draft).

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.15-S03 — Numeric-claims guard and marker warnings

**1. Identity**
- **Feature:** every saved draft passes a guard that extracts numbers and keeps them only if they come from the user's inputs or memory (venture numbers), cited records (external numbers, with citation) or calculations from the user's inputs (with a `[CALC]` note); everything else becomes a `[GAP]`; investment numbers are always gaps and the investment-term detector applies; sharing, exporting or moving a draft with remaining markers shows a warning listing them.
- **Value:** AI-09, LEG-02; plan T2 (guard).

**2. Traceability:** SRS AI-09, LEG-02; plan T2; plan test "inputs without revenue → scripted 'ETB 50,000 MRR' converted to a gap".

**3. Scope**
- **Included:** `numeric-claims.ts` (extract numbers with units/currencies/percentages/dates in en/am/om numerals and words where feasible; classify by context: venture metric, market/program, date, investment); matching: venture metrics ↔ input/memory numbers (normalized), external ↔ cited record fields, dates ↔ inputs/records; derived: allowed if computable from ≥ 2 input numbers by simple operations (growth %, sums, ratios) → `[CALC: …]` note appended; investment (valuation, equity %, expected returns, "x return") → always `[GAP: you need to provide …]`, plus P2.4 investment-term detector warning; unmatched → `[GAP: needs …]`; runs on Mentor-produced content at every save and on accepted Mentor edits; numbers the user typed into a draft are user input (A-3): they are kept, added to the draft's input-number set (taken from user-authored versions), and pass when the Mentor later rewrites the section keeping the same values — any new or changed number the Mentor introduces is checked; `markersSummary(content)` → list of remaining gaps/assumptions; warnings returned by share/export/move endpoints (`409 MARKERS_PRESENT` with list; re-call with `acknowledged: true` proceeds) — markers stay in the text.
- **Excluded:** UI (S06).
- **Edge cases:** numbers in quoted citations → kept with citation; template placeholders ("X%") → gaps.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Number extraction (multi-language) | New | 140 |
| Matching + derived calculations | New | 120 |
| Investment rule + detector hook | New | 50 |
| Marker summary + warning integration | New | 80 |
| Config/strings | Modified | 30 |
| **Total** | | **~420** |

**6. Steps:** extraction tests → matching → derived calcs → investment rule → warnings.

**7. Testing plan:** `[AI-09]` "ETB 50,000 MRR" without input → gap; input revenue 20k and 30k → growth 50% allowed with CALC note; market size from a cited resource kept with citation, uncited → gap; valuation always gap + detector warning; share with remaining markers → warning listing them, proceeds on acknowledgement; user-typed numbers kept; Mentor rewrite keeping a user-typed number → passes; Mentor rewrite changing that number (e.g. 120 → 150 customers) → gap.

**8. Acceptance criteria:** drafts never contain invented numbers, and unresolved gaps are visible before sharing.

**9. Dependencies:** S02, P2.4, P3.11. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.15-S04 — Mentor file upload and extraction

**1. Identity**
- **Feature:** users upload files for review into a private "My Mentor files" store (or a chosen Lab), within a 200 MB personal quota, through the P2.4 safety pipeline; text and tables are extracted with strict limits for PDF, DOCX, PPTX, XLSX, CSV and images; files can be deleted after review, are kept 12 months otherwise, and are exported and erased with the account.
- **Value:** AI-25; plan T3.

**2. Traceability:** SRS AI-25, SEC-04, PRIV-01/02; plan T3; plan test "11 MB file → 413; file from another project → 404".

**3. Scope**
- **Included:** `POST /mentor/files { target: 'private' | { projectId } }` (AI processing consent required; upload notice about other people's data and rights; flag `ai_mentor`; ≤ 10 MB → 413; types PDF/DOCX/PPTX/XLSX/CSV/PNG/JPEG/WebP; P2.4 ClamAV before any extraction; P1.6 validator (no macros); OOXML 50 MB uncompressed cap; quota 200 MB `ai.mentorFilesQuota` → 413 `QUOTA_EXCEEDED`; Lab target → stored as `lab_files` with Lab rules and approval for shared Labs; private → `mentor_files`); extractors (`infrastructure/extractors/`): PDF → native document block to the model (size/page caps), DOCX → `mammoth` text, PPTX → slide XML text via `jszip` (per-slide), XLSX/CSV → `exceljs`/`csv-parse` table summary (row/column stats, first N rows), images → vision input (re-encoded per P2.4); all extraction in the worker with timeouts and memory limits; delete-after-review → object deleted once the review is saved; retention job: private files older than 12 months deleted; privacy adapters (export own Mentor files; erase); usage endpoint `GET /mentor/files/usage`.
- **Excluded:** review generation (S05).
- **Edge cases:** encrypted PDF → "Can't read this file" error; file from another user's project → 404.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Upload route + store + quota | New | 130 |
| Extractors (6) with limits | New | 200 |
| Delete-after-review + retention | New | 60 |
| Privacy adapters + usage | New | 50 |
| Config/strings | Modified | 40 |
| **Total** | | **~480** |

**6. Steps:** fixture files → extractor tests → upload pipeline → quota → retention → privacy.

**7. Testing plan:** `[AI-25]` 11 MB → 413; file from another project → 404; EICAR → rejected; DOCM → rejected; OOXML bomb → rejected; DOCX/PPTX/XLSX/CSV fixtures extracted; quota exceeded → 413; delete-after-review removes the object and keeps the review; private files purged after 12 months; export includes files; no consent → 403.

**8. Acceptance criteria:** files are safely ingested and private by default.

**9. Dependencies:** P2.4, P1.6, P3.2, P3.10. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.15-S05 — File review and agent tools

**1. Identity**
- **Feature:** `FileReviewService.review({ fileId, kind })` produces a structured feedback deliverable (strengths, issues, missing information, next steps, per-section comments) with the same marker and numeric rules; interview notes are summarized with the insight-summary template; the P3.14 tools `draft_document`, `analyze_file` and `summarize_interview_notes` call these services; injected instructions inside files never trigger tools.
- **Value:** AI-25, AI-18 tools; plan T4, T5.

**2. Traceability:** SRS AI-25, AI-18; plan T4, T5; plan test "malicious 'ignore previous instructions' text inside a file doesn't trigger tool calls".

**3. Scope**
- **Included:** review kinds (`pitch_deck`, `business_plan`, `survey_results`, `other`) with prompt sections; extracted content passed only as a delimited untrusted data block (P3.10); output saved as a deliverable (`type = file_review`) via S02 save paths (private by default; Lab per target); numeric guard (S03) applied; survey summaries use table statistics; `summarize_interview_notes` → insight summary template; P3.14 registry: replace stubs with real `draft_document` (internal or visible depending on save target and workspace size), `analyze_file` (read; returns structured review), `summarize_interview_notes` (internal); review visibility: private reviews only to the uploader; Lab reviews to team members (non-members 404); routes `POST /mentor/files/:id/review`, `GET /mentor/reviews/:id`.
- **Excluded:** UI (S06).
- **Edge cases:** extraction yields little text (scanned PDF) → review notes "limited readable content".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `file-review.service.ts` + prompts | New | 160 |
| Interview-notes summarization | New | 60 |
| Tool implementations in registry | Modified | 110 |
| Routes + visibility checks | New | 70 |
| **Total** | | **~400** |

**6. Steps:** review tests with fake LLM → service → summarization → tools → routes → injection test.

**7. Testing plan:** `[AI-25]` teammate sees a Lab review, non-member can't; private review only for the uploader; injection text in a file doesn't produce tool calls (fake LLM receives content only in the data block); numeric guard applied to reviews; tools callable from agent runs with correct effects/approvals.

**8. Acceptance criteria:** file reviews are useful, private by default and injection-safe.

**9. Dependencies:** S02–S04, P3.14. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.15-S06 — Web deliverables, files and Lab AI settings

**1. Identity**
- **Feature:** a deliverable picker; a preview/editor showing assumption and gap chips with a warning before share/export/move; language selection and the "Translation for reference" view; the grant banner; a "My Mentor drafts" page; file upload with the privacy reminder, quota and "Delete after review"; a file review view; Lab settings for "Allow the AI Mentor to read this Lab" and the member's own exclusion toggle; Lab document editor renders chips.
- **Value:** AI-17, AI-09, AI-25 in the UI; plan T6.

**2. Traceability:** plan files `DeliverablePicker`, `DeliverablePreview`, `AssumptionChip`, `GapChip`, `FileReviewView`, `LabDocumentPage` (chips).

**3. Scope**
- **Included:** `DeliverablePicker` (types by journey stage; inputs form; language select with the funder-language note and "not yet available in Amharic/Afaan Oromoo" note when gated); `DeliverablePreview` (Markdown with `AssumptionChip`, `GapChip`, CALC notes; accept as proposal / save as private draft; "Move to Lab"); markers warning dialog listing remaining gaps/assumptions before share/export/move; `TranslationView` side-by-side labelled "Translation for reference"; grant banner; `MyMentorDraftsPage`; `MentorFileUpload` (privacy reminder, target choice, quota bar, "Delete the file after the review"); `FileReviewView` (sections, per-section comments, chips); Lab settings panel: owner/admin toggle with explanation and member notice preview; member "Don't share my contributions with the AI Mentor" toggle; `LabDocumentPage` (P3.2) renders chips; "Some team content was excluded at members' request" note in outputs; strings (en/am/om).
- **Excluded:** API.
- **Edge cases:** quota near full → warning at 80%.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `DeliverablePicker` + `DeliverablePreview` + chips | New | 170 |
| Markers warning, translation view, grant banner | New | 80 |
| `MyMentorDraftsPage` | New | 60 |
| `MentorFileUpload` + `FileReviewView` | New | 110 |
| Lab AI settings + member toggle + Lab editor chips | New/modified | 70 |
| **Total** | | **~490** |

**6. Steps:** component tests → picker/preview → warnings/translation → drafts page → files → Lab settings → E2E.

**7. Testing plan:** E2E with fake LLM — draft a problem statement for a project → accept → version 1; revise → version 2; share to a multi-member Lab → approval card; markers warning lists gaps; grant draft defaults to the funder language with banner; upload a pitch deck privately with "delete after review" → review shown, file gone; Lab AI off → other members' content excluded; member exclusion note; axe passes.

**8. Acceptance criteria:** users co-create and review safely with clear markers and consent controls.

**9. Dependencies:** S01–S05, P3.2 web, P3.14 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──┐
S04 ──────────────────┼──▶ S05 ──▶ S06
```

**Order:** S01 and S04 in parallel → S02 → S03 → S05 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| AI-17 | S01, S02, S05, S06 | version 1/2; approval for shared Labs |
| AI-09 | S02, S03, S06 | invented revenue → gap; markers warning |
| AI-25 | S04, S05, S06 | 413; 404; teammate vs non-member; extractors; injection |
| AI-18 (tools) | S05 | tools in registry |
| LEG-02 | S03 | investment numbers → gaps + detector |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02, S03 |
| T3 | S04 |
| T4 | S05 |
| T5 | S05 |
| T6 | S06 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Lab AI access + member exclusion in `ContextPolicy` | S01 | All Mentor features reading Lab content |
| "My Mentor drafts" store | S01 | Future private Mentor outputs |
| Numeric-claims guard | S03 | All Mentor drafts; P3.16 evaluation |
| Extractors with limits | S04 | Future file features |
| Deliverable language gating | S02 | P3.16 per-language enablement |

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~460 | Yes |
| S02 | ~480 | Yes |
| S03 | ~420 | Yes |
| S04 | ~480 | Yes |
| S05 | ~400 | Yes |
| S06 | ~490 | Yes |
| **Total** | **~2,730** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: proposals in Labs and private drafts; Lab AI toggle (default off) with notices; member exclusion; immediate off; labels.
- D-b: private Mentor files with P2.4 safety, rights reminder, delete-after-review, 200 MB quota, 12-month retention, export/erase.
- D-c: numbers only from inputs, memory, citations or shown calculations; investment numbers always gaps with LEG-02 detector; marker warnings before share/export/move.
- D-d: language defaults (interface, funder language for grants), am/om gated by P3.16, reference translations, grant disclosure banner, never submitting.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-098 to D-102.

**Assumptions — confirmed by you (2026-10-19):**
- **A-1 (confirmed with clarification):** the requesting user's own Lab content can always be used for their own requests, even when Lab AI is off. "Own" = documents where every version was written by that user, plus files and posts they authored. A document other members have also edited is shared team content: it needs Lab AI on and respects members' opt-outs.
- **A-2 (confirmed):** reference translations are shown side by side but not saved as a document version unless the user explicitly saves them as a new draft.
- **A-3 (confirmed with clarification):** numbers the user typed count as user input; if the Mentor later rewrites that section keeping the same numbers, they pass the guard. Any new or changed number the Mentor introduces is checked.

**Founder / content actions:** review the English deliverable templates; decide per-language enablement after P3.16.

**Risks:**
- **R-1:** guard false positives turning valid numbers into gaps; derived-calculation rule and evaluation tuning.
- **R-2:** extraction edge cases (scanned PDFs); clear "limited readable content" notes.

**Gaps:** none within scope.

**Unresolved questions:** none.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§7) |
| Plan tests mapped | Yes (S02–S05) |
| AI-17, AI-09, AI-25, AI-18 tools covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-098 – D-102) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
