# Phase P3.11 — Grounding and retrieval: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "AI Mentor: architecture" (pipeline steps 4–6) and "P3.11 — Grounding and retrieval" (tasks T1–T9), §13.2 D-9.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.10/` (planned, **not built**).
**Slice ID format:** `PP3.11-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.11 scope summary

**Objective (from the plan, refined by your decisions):** every factual claim the Mentor makes about opportunities, organizations, people, laws and procedures comes from AyoungVest's verified records or allow-listed official sources, with answers segmented Verified / Guidance / Unknown, citations to both the AyoungVest page and the official source, closed opportunities never presented as open, no probability-of-winning language, deterministic opportunity recommendations, and people suggested only when they explicitly opted in.

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| AI-03 | Ground facts in verified records / cited official sources; never the open web | S02, S03, S05, S06 |
| AI-04 | Opportunity recommendations with why-fits, requirements, deadline, source, next step | S04, S07 |
| AI-05 | Verified / Guidance / Unknown segments with citations | S05, S07 |
| AI-06 | "Not found" + where to look + alert offer | S05 |
| AI-07 | Never present closed as open; no chance-of-winning | S03, S05 |
| AI-08 | Suggest people only if open to help, with reasons | S03, S07 |
| SI-02 (vector) | Vector index port, pgvector, MySQL note | S01, S03 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.10 | Exclude unverified (unless preference), hidden, "Under review"; state "unconfirmed" values; test the wording | S03, S05 |
| P2.7 | Personalization builder, protected-attribute rule, country/sector/stage | S03, S04 |
| P2.9 | Mentor directory rules (paused hidden, at-capacity labelled) | S03 |
| P2.10 / P3.4 | Only in-date resources and current news; "not legal advice" notes | S03, S05 |
| P3.3 | Challenge eligibility domain | S03 |
| P3.6 | Verification badges (display only) | S07 |
| P3.8 | Suggestion opt-out respected; read-time filtering | S03 |
| P3.10 | `LlmProvider`, `ContextPolicy`, turn skeleton, untrusted-input framing | S05, S06 |
| P1.9 | Full-text search | S03 |

**Your decisions for this phase (2026-10-19):**

- **Records:** opportunities open only, verified only unless the user's "Include unverified" preference is on (then labelled "Not yet verified" and **verified ranked first**), never hidden or "Under review", unconfirmed values stated as "unconfirmed", deadlines with time zone; resources published and in date; news current (non-expired, ≤ 12 months) with source link; challenges open and approved; projects only as the user can see them (summary fields); organizations active, not frozen. **Every citation links to the AyoungVest page and the official source.** **Opportunity facts (deadline, eligibility, amount) only from retrieved records**, never general knowledge. **Sponsored status never affects retrieval or recommendations.** Answers drawing on legal, finance or IP resources or policy news carry the "not legal or financial advice" note. The user's language and country filters apply as in OPP-09.
- **People:** only people who turned on a new **"Open to help via the Mentor"** toggle (default off) or have an accepting mentor profile; tags alone don't count; **paused mentor profiles excluded; at-capacity mentors labelled "Not accepting requests right now"** (P2.9); excluded: blocked pairs, P3.8 suggestion opt-outs, restricted/pending users; profile visibility respected; **existing connections who opted in may be suggested with a "Message" action, labelled "Already connected"**; indexed fields: name, headline, tags, skills, country (never city, contact data or private fields); each suggestion has a "why" from tag overlap and a "Connect"/"Request mentorship"/"Message" action (never auto-messages); turning the toggle off removes the person within 24 hours with a read-time filter as a safety net.
- **Official sources:** admins manage an `official_sources` allow-list (audited) **seeded with Ethiopian authorities** (e.g. trade and business-registration ministry, revenue and tax authority, Ethiopian Capital Market Authority, Ethiopian Intellectual Property Authority, Ministry of Innovation and Technology for the Startup Proclamation, Federal Negarit Gazette) — **an admin verifies each domain before adding it, counsel reviews the list, and each entry has a 12-month review date**. Laws and procedures are cited only via published resources or current policy news whose source is on the list, always with the disclaimer and "Applies to". Never the open web. An "Unknown" answer still helps: **names the responsible authority** and suggests asking a curator or mentor.
- **Embeddings (D-9):** external provider behind `EmbeddingProvider` (Voyage proposed; D-9 open) with contractual no-training and retention terms (added to the PM0.4-S33 counsel check incl. cross-border transfer); **test candidate models on Amharic and Afaan Oromoo text as well as English before choosing** (multilingual quality over small price differences); only display-safe fields indexed; vectors deleted when content becomes private/deleted/hidden or a user opts out; reindex on visibility change; **embedding model and version stored with each vector and background re-embedding on model change**; **vector results always checked against current visibility and blocks at read time**; members-only content never retrievable by visitors; self-hosted model behind the same port as fallback.

**Out of scope:** triage, care path, memory, playbooks (P3.12); journey plan (P3.13); agent tools incl. `create_opportunity_alert` execution (P3.14 — offered here as a suggested action only); evaluation gate (P3.16).

**Phase dependants:** P3.12–P3.16 (all answers pass through retrieval and grounding).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Embedding port and storage → index builders and jobs → hybrid retrieval with read-time filters → deterministic recommendations → segment parser and grounding validators → pipeline wiring and admin/settings → web. TDD with deterministic fake embeddings, a fake LLM scripted to misbehave, field-leak tests per document type, and a labelled retrieval set.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.11-S01 | Embedding port, vector store and data model | P3.10 | ~420 | Migration (pgvector, embeddings with model/version, HNSW, open-to-help toggle, official sources with review dates), `EmbeddingProvider` + fake + adapter, `VectorIndex` pgvector, MySQL note. |
| PP3.11-S02 | Index builders and indexing jobs | S01 | ~470 | Per-type display-safe documents, outbox-driven indexing, deletes on visibility change/opt-out, reindex CLI, background re-embed on model change. |
| PP3.11-S03 | Hybrid retrieval and read-time filters | S01, S02, P1.9 | ~480 | Vector ∪ full-text → RRF → visibility, status, blocks, language/country filters; record and people rules; official-source gating. |
| PP3.11-S04 | Deterministic opportunity recommendations | S03, P2.7 | ~380 | `recommend_opportunities` with hard filters, fit evaluation (met/uncertain), Strong/Partial fit, card fields from data. |
| PP3.11-S05 | Segment parser and grounding validators | S03 | ~480 | Incremental segment parser; downgrade uncited verified; closed-opportunity correction; probability blocking; no-records unknown with authority + curator/mentor; title dictionary check; facts-from-records; disclaimers; dual citations. |
| PP3.11-S06 | Pipeline wiring, official sources admin and open-to-help | S03–S05, P3.10 | ~400 | Pipeline steps 4–6 in `ConversationService`; admin allow-list CRUD with verification and review dates; open-to-help settings API. |
| PP3.11-S07 | Web segments, citations and cards | S05, S06 | ~470 | `AnswerSegment`, `CitationChip`, `OpportunityRecommendationCard`, `PersonSuggestionCard`, `OpenToHelpToggle`, admin official sources page. |

---

## 4. Shared definitions

**Data model (`p3_11_embeddings`):**
- `embeddings`: `id`, `source_type` `{ opportunity, resource, news, project, profile, organization, challenge }`, `source_id`, `chunk_index`, `content` (display-safe text), `embedding vector(<dim>)`, `model`, `model_version`, `metadata` Json (visibility, status, country, sectors, locale, verified), `updated_at`; HNSW index (raw SQL in `*.pg.ts`, `vector.mysql.md` for MySQL alternatives).
- `profiles.open_to_help_mentor` bool default false, `open_to_help_changed_at`.
- `official_sources`: `id`, `domain` UNIQUE, `name`, `authority_kind`, `verified_by`, `verified_at`, `review_due_at` (+12 months), `last_health_check_at?`, `suspended_at?`, `suspended_reason?`, `added_by`, `removed_at?`.
- `embedding_indexes`: `id`, `model`, `model_version`, `status` `{ building, ready, active, retired }`, `activated_at?`, `activated_by?`, `retire_after?` (+7 days) — exactly one `active` (A-1).

**Citation:** `{ recordType, recordId, title, platformUrl, officialUrl?, verifiedAt?, lastCheckedAt?, unconfirmedFields[] }`; id format `<type>:<id>`.

**Segment protocol:** `<seg kind="verified|guidance|unknown" cite="opp:<id>,res:<id>">…</seg>` (P3.10 architecture).

**Fit labels:** `strong` (all hard filters pass, no uncertain requirements), `partial` (hard filters pass, some requirements uncertain); never numeric.

---

## 5. Detailed slice specifications

### PP3.11-S01 — Embedding port, vector store and data model

**1. Identity**
- **Feature:** the migration (pgvector extension, embeddings table with model/version, HNSW index, open-to-help toggle, official sources with review dates); an `EmbeddingProvider` port with a deterministic fake and an external adapter (Voyage proposed, D-9); a `VectorIndex` port with the pgvector adapter and a MySQL note.
- **Value:** SI-02 (vector); plan T1, T2.

**2. Traceability:** SRS SI-02, PORT-01; plan T1, T2; D-9.

**3. Scope**
- **Included:** §4 migration (`CREATE EXTENSION vector` in a raw-SQL `*.pg.ts` migration; MySQL portability note `vector.mysql.md` per the P1.14 portability rule); `EmbeddingProvider` (`embed(texts, { inputType }) → vectors`, `model`, `version`, `dimensions`); `FakeEmbeddingProvider` (deterministic hash vectors); `VoyageEmbeddings` adapter (keys server-side, batching, retries); `VectorIndex` (`upsert`, `delete`, `query(vector, { types, filters, k })`); D-9 evaluation harness script (tooling) comparing candidate models on an invented en/am/om query set (recall@10) — results recorded for the decision.
- **Excluded:** document builders (S02).
- **Edge cases:** model change → a new index (table/partition per model version) is built in the background while the old one serves; queries always use exactly one active index (A-1).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration (pg raw SQL) + Prisma models + classification | New | 90 |
| `EmbeddingProvider` port + fake + Voyage adapter | New | 140 |
| `VectorIndex` port + pgvector adapter | New | 140 |
| `vector.mysql.md` + config | New | 50 |
| **Total** | | **~420** |

**6. Steps:** ports → fakes → pgvector adapter (integration test with real Postgres) → migration → adapter → harness.

**7. Testing plan:** upsert/query/delete round trip with fake vectors; filters by type and metadata; model and version stored; MySQL portability check passes with the documented exception; D-9 harness runs on en/am/om samples.

**8. Acceptance criteria:** vectors can be stored and queried behind switchable ports.

**9. Dependencies:** P3.10, P1.14 (portability). **Unresolved:** A-1; D-9 open.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S02 — Index builders and indexing jobs

**1. Identity**
- **Feature:** per-type document builders select only display-safe fields; outbox events keep the index current (upsert on publish/change, delete on hide, close, private, delete, opt-out); a reindex CLI; background re-embedding when the model changes.
- **Value:** AI-03, AI-07, AI-08 indexing; plan T3, T4.

**2. Traceability:** SRS AI-03, AI-07, AI-08, PRIV-01; plan T3 (visibility-safe builders, tested), T4 (job + CLI).

**3. Scope**
- **Included:** builders: opportunity (title, summary, eligibility, benefits, deadline+tz, country/sector/stage tags, verified flag, unconfirmed fields — open only), resource (published, in date), news (current), challenge (open, approved), project (public/members-visible summary fields only), organization (active, not frozen), profile (only when `open_to_help_mentor` or accepting mentor: name, headline, tags, skills, country); each builder has a field allow-list test (no email, phone, contact, city, private fields); `jobs/ai-index.ts` subscribing to outbox events (`OpportunityPublished/Updated/Closed/Hidden`, resource/news publish/unpublish/expire, project visibility change/delete, profile toggle/visibility/restriction/deletion, org freeze/delete, challenge open/close) → upsert or delete; opt-out of open-to-help → delete within minutes (job), well within 24 h; `scripts/ai-reindex.ts` (full or by type); re-embed job: when `ai.embeddingModel` changes, build the new index in the background in batches while the old index keeps serving; when complete and spot-checked by an admin (recall on the labelled set), switch the active index in one audited step; delete the old vectors after 7 days (rollback window) — never query both models at once (A-1).
- **Excluded:** retrieval (S03).
- **Edge cases:** opportunity deadline passes → P1.10 close event deletes vectors; visibility narrowed → re-indexed with new metadata or deleted.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Document builders (7 types) + allow-lists | New | 200 |
| Indexing job (event mapping) | New | 120 |
| Reindex CLI | New | 60 |
| Re-embed job | New | 60 |
| Config | Modified | 30 |
| **Total** | | **~470** |

**6. Steps:** builder allow-list tests → builders → job → CLI → re-embed.

**7. Testing plan:** no forbidden fields in any document (per-type tests); members-only profile without opt-in never indexed; closed/hidden opportunity removed; opt-out removes vectors; visibility change re-indexes; re-embed builds the new index while the old serves, switches in one step after the spot-check, and keeps old vectors 7 days for rollback.

**8. Acceptance criteria:** the index holds only eligible, display-safe content and stays current.

**9. Dependencies:** S01, P1.10, P2.10, P3.3, P3.4, P1.6, P2.8. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S03 — Hybrid retrieval and read-time filters

**1. Identity**
- **Feature:** `RetrievalService.retrieve` combines vector top-k and P1.9 full-text results with reciprocal-rank fusion, then applies read-time filters against live data (visibility, status, blocks, opt-outs, restrictions), the user's language and country filters, the record rules (verified first, include-unverified preference, sponsored ignored) and people rules; laws/procedures only from allow-listed official sources.
- **Value:** AI-03, AI-07, AI-08; plan T5.

**2. Traceability:** SRS AI-03, AI-07, AI-08; plan T5; plan tests ([AI-08] members-only profile without open-to-help never retrieved; blocked user never retrieved).

**3. Scope**
- **Included:** `retrieval.service.ts` (`retrieve({ query, stage, helpType, actor, filters })`): embed query → vector query per type (k = 20) ∪ full-text search (P1.9) → RRF → **read-time re-check** via each module's query (opportunity status/verification/hidden/under review, resource in date, news current, challenge open, project projection for actor, org active, profile visibility/opt-in/blocks/restriction/P3.8 opt-out, mentor paused/capacity) → drop failures; ranking: verified opportunities first, include-unverified only per preference (labelled), sponsored never used; language/country filters from the user's profile (OPP-09 builder); people: opted-in or accepting mentor, paused excluded, at-capacity labelled, already-connected labelled with "Message"; official sources: legal/procedure records only if their `source_url` domain is on `official_sources`, not removed and not suspended; past-review sources stay usable and are flagged to admins; sources whose domain fails health checks are suspended until re-verified (A-2); returns `RetrievedRecord[]` with citations (platform URL + official URL); visitors never reach Mentor retrieval (Mentor requires sign-in), but the read-time check also enforces members-only rules for any future visitor use.
- **Excluded:** generation (S05/S06).
- **Edge cases:** index stale (record changed) → read-time check wins; empty result for factual intent → `NO_VERIFIED_RECORDS` (S05).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `retrieval.service.ts` (hybrid + RRF) | New | 140 |
| Read-time check adapters (7 types) | New | 170 |
| Record/people rules + labels | New | 90 |
| Official-source gating | New | 40 |
| Config | Modified | 40 |
| **Total** | | **~480** |

**6. Steps:** fusion tests → service → read-time checks (leak tests) → rules → gating.

**7. Testing plan:** `[AI-08]` members-only profile without opt-in never retrieved; blocked user never retrieved; paused mentor excluded; at-capacity labelled; opted-out user filtered at read time before the job runs; `[AI-07]` closed opportunity in a stale vector not returned; unverified excluded unless preference, then ranked after verified; sponsored flag has no effect (test); legal resource from a non-listed domain not returned; language/country filters applied.

**8. Acceptance criteria:** only current, visible, permitted records reach the model.

**9. Dependencies:** S01, S02, P1.9, P2.7, P2.9, P3.8, P1.5. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S04 — Deterministic opportunity recommendations

**1. Identity**
- **Feature:** `recommend_opportunities` (not LLM) applies hard filters (open, country, stage, sector, deadline) and evaluates each requirement against the Founder Profile as met or uncertain (never guessed unmet), labels fit Strong or Partial, and returns structured card data (why it fits, requirements met/uncertain, deadline, platform and official links, next step) — the LLM may only phrase `whyFits`/`nextStep`.
- **Value:** AI-04, AI-07; plan T6.

**2. Traceability:** SRS AI-04, AI-07; plan T6; plan test "recommendation fit rules".

**3. Scope**
- **Included:** `recommend-opportunities.ts`: inputs actor profile facts (P2.7 builder: country, sectors, stages; Founder Profile from P3.12 when consented), listing set from retrieval; hard filters; requirement evaluation: structured eligibility fields matched (country/stage/sector); free-text requirements → `uncertain` unless matched to a profile fact (keywords/tags) → `met`; never `unmet` from guesswork; protected attributes never evaluated (P2.7 rule) — inclusive targeting shown as info; fit label strong/partial; output `{ opportunityId, whyFits[], requirementsMet[], requirementsUncertain[], deadline, deadlineTz, unconfirmedFields[], platformUrl, sourceUrl, nextStep }`; ordering verified first, then deadline, never by sponsored; without personalization consent → country/sector filters from the public profile only, Founder Profile unused.
- **Excluded:** UI (S07).
- **Edge cases:** rolling deadlines; unconfirmed deadline → shown as unconfirmed, not "closing soon".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Hard filters + ordering | New | 90 |
| Requirement evaluation (met/uncertain) | New | 140 |
| Fit labels + card DTO | New | 80 |
| Consent-aware inputs | New | 40 |
| Tests support fixtures | — | 30 |
| **Total** | | **~380** |

**6. Steps:** rule tests → filters → evaluation → labels → DTO.

**7. Testing plan:** fit rules table; no numeric scores in output; protected attributes never evaluated; uncertain never turned into unmet; without personalization consent Founder Profile ignored; sponsored ignored; unconfirmed values carried.

**8. Acceptance criteria:** recommendations are deterministic, explainable and never probabilistic.

**9. Dependencies:** S03, P2.7, P1.10, P3.12 (Founder Profile — optional input). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S05 — Segment parser and grounding validators

**1. Identity**
- **Feature:** an incremental segment parser handles tags split across stream chunks; `GroundingService` validates each closed segment: uncited or out-of-set "verified" → "unknown" with a note; closed opportunities corrected; probability/chance language removed; opportunity facts only from records; no opportunity titles outside the retrieval set; disclaimers added for legal/finance/IP; when no records exist for a factual intent, an "unknown" segment naming the responsible authority, suggesting a curator or mentor and offering an alert.
- **Value:** AI-03, AI-05, AI-06, AI-07; plan T7.

**2. Traceability:** SRS AI-03, AI-05, AI-06, AI-07; plan T7; plan tests (parser on split chunks; downgrade uncited verified; probability phrase blocking; AI-06 agritech scenario).

**3. Scope**
- **Included:** `segment-stream.parser.ts` (tolerant of tags split across chunks, malformed tags → guidance with a warning, max segment length); `grounding.service.ts` validators per closed segment: (1) citations must be in the retrieval set → else downgrade to `unknown` + note "Couldn't verify this"; (2) cited opportunity status re-checked → closed → replace with corrected statement; (3) probability guard: regex (en/am/om patterns for "% chance", "likely to win/receive funding", etc.) first, fast-model classifier for borderline sentences, and if the classifier is unavailable the sentence is removed (fail safe) → replaced by "Fit is shown as Strong or Partial, not as a chance"; counts of pattern hits, classifier decisions and removals logged as metrics (never content) for tuning (A-3); (4) facts guard: deadlines/amounts/eligibility mentioned for an opportunity must match the cited record (numeric/date extraction compare) → else corrected from the record; (5) title dictionary check: opportunity titles not in the retrieval set → removed; (6) disclaimer: if any cited record is a legal/finance/IP resource or policy news → append the PM0.4-S17 note and "Applies to"; (7) unconfirmed values → "(unconfirmed)" appended; `NO_VERIFIED_RECORDS` handling: guarantee an `unknown` segment + "where to look" naming the responsible authority from `official_sources` (by topic mapping) and suggesting curators/mentors + the alert offer action (`create_opportunity_alert` suggested action, executed in P3.14); citations include platform URL and official URL.
- **Excluded:** pipeline wiring (S06).
- **Edge cases:** the model emits no segments → whole reply treated as guidance; each segment is validated before release, with a `checking` SSE event so the client shows "Checking…" during the pause; care-path replies (P3.12) bypass per-segment buffering and are never delayed (A-4).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Segment stream parser | New | 110 |
| Citation + status validators | New | 90 |
| Probability guard (regex + classifier hook) | New | 80 |
| Facts guard + title dictionary | New | 110 |
| No-records handler + disclaimers | New | 90 |
| **Total** | | **~480** |

**6. Steps:** parser tests (split chunks) → parser → validators one by one with misbehaving fake LLM fixtures → no-records handler.

**7. Testing plan:** parser handles tags split at every position; `[AI-03]` citation outside the set → unknown; `[AI-07]` closed opportunity presented as open → corrected; "75% chance" removed (en/am/om); wrong deadline in text → corrected from record; `[AI-06]` "agritech grants" with an empty hub → unknown segment + authority + curator/mentor suggestion + alert offer + no grant names; legal resource answer carries the disclaimer; unconfirmed values marked.

**8. Acceptance criteria:** no ungrounded factual claim reaches the user as "verified".

**9. Dependencies:** S03, P3.10 (fast model), PM0.4-S17. **Unresolved:** A-3, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S06 — Pipeline wiring, official sources admin and open-to-help

**1. Identity**
- **Feature:** `ConversationService` runs retrieval (step 4, via `ContextPolicy`), generation with the segment protocol and read-only tools, and streaming validation (step 6) with validated segments released to the client; admins manage the official sources allow-list (verify domain, audit, 12-month review reminders); members toggle "Open to help via the Mentor".
- **Value:** AI-03, AI-05, AI-08; plan T8; official sources row.

**2. Traceability:** SRS AI-03, AI-05, AI-08; plan T8; architecture pipeline steps 4–6.

**3. Scope**
- **Included:** pipeline: after gate (and P3.12 triage hook), call retrieval with intent from triage (placeholder `helpType` until P3.12), add records as delimited untrusted context with citation ids; system prompt v2 with the segment protocol and grounding rules (opportunity facts only from records; never cite outside the set); read-only tools (e.g. `get_opportunity`, `search_resources`) through the allow-list; stream through the parser and validators; SSE events `segment_start/delta/segment_end {citations}` emitted only for validated content (buffer per segment); persist segments and citations; `recommend_opportunities` invoked when helpType = find opportunities (card payload in `meta`); admin `GET/POST/PATCH/DELETE /admin/ai/official-sources` (admin; domain verification step: admin confirms the domain belongs to the authority (DNS/HTTPS check + manual confirmation), audited; `review_due_at = +12 months`; reminder job to admins; counsel review flag; weekly health check per domain (unreachable, redirect to another domain, TLS/ownership change signals) → `suspended_at` set, the source stops being cited and admins are alerted until re-verified — A-2); seed script with the Ethiopian authorities list (domains entered only after verification — seed holds names and placeholders, A-5); `PUT /me/open-to-help { enabled }` (+ removal job and read-time filter from S02/S03).
- **Excluded:** UI (S07).
- **Edge cases:** retrieval failure → answer with guidance only and an "I couldn't check our records right now" unknown segment.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Pipeline integration (retrieval, tools, validated streaming) | Modified | 160 |
| Prompt v2 (segment protocol, grounding rules) | New | 60 |
| Official sources admin + verification + reminders | New | 110 |
| Seed (authority names) | New | 30 |
| Open-to-help route | New | 40 |
| **Total** | | **~400** |

**6. Steps:** pipeline tests with fake LLM/embeddings → wiring → prompt → admin routes → seed → toggle.

**7. Testing plan:** end-to-end turn with retrieval: citations only from the set; validated segments released; recommendation card payload emitted; retrieval failure handled; official source add requires verification, audited, review reminder fires at 12 months; open-to-help toggle on/off affects retrieval (read-time immediately).

**8. Acceptance criteria:** grounded answers flow end to end; sources and opt-ins are managed as decided.

**9. Dependencies:** S03–S05, P3.10. **Unresolved:** A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.11-S07 — Web segments, citations and cards

**1. Identity**
- **Feature:** answers render each segment with a Verified / Guidance / Unknown chip and citation chips linking to both the AyoungVest page and the official source; opportunity recommendation cards show structured data (Strong/Partial fit, met and uncertain requirements, deadline with time zone, unconfirmed tags, next step); person cards show why, labels (already connected, not accepting requests) and actions; an "Open to help via the Mentor" toggle in profile settings; an admin official-sources page.
- **Value:** AI-04, AI-05, AI-08 in the UI; plan T9.

**2. Traceability:** SRS AI-04, AI-05, AI-08; plan T9; files `AnswerSegment`, `CitationChip`, `OpportunityRecommendationCard`, `PersonSuggestionCard`, `OpenToHelpToggle`.

**3. Scope**
- **Included:** `AnswerSegment` (chip with accessible label, distinct styling, "Couldn't verify this" note; "Checking…" indicator while a segment is validated); `CitationChip` (record title; "View on AyoungVest" and "Official source" links; "Not yet verified" and "Unconfirmed" tags); disclaimer block for legal/finance/IP answers; `OpportunityRecommendationCard` (fit label text — never numbers; requirements met/uncertain lists; deadline via shared formatter with time zone and Gregorian brackets in am/om; Save/Track actions); `PersonSuggestionCard` (why from tag overlap, verification badge display, "Already connected" → Message, mentor at capacity → disabled label, otherwise Connect / Request mentorship); `OpenToHelpToggle` (profile settings with explanation of what's shown to the Mentor); `OfficialSourcesAdminPage` (list, add with verification step, review due dates, remove); strings (en/am/om — disclaimer critical).
- **Excluded:** API.
- **Edge cases:** long citation lists collapse; offline view of past answers keeps chips.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `AnswerSegment` + `CitationChip` + disclaimer | New | 120 |
| `OpportunityRecommendationCard` | New | 100 |
| `PersonSuggestionCard` | New | 90 |
| `OpenToHelpToggle` | New | 40 |
| `OfficialSourcesAdminPage` | New | 90 |
| Hooks, strings | New | 30 |
| **Total** | | **~470** |

**6. Steps:** component tests → segments/citations → cards → toggle → admin page → E2E.

**7. Testing plan:** E2E with fake LLM/embeddings — answer with three segment kinds and dual-link citations; recommendation card shows Partial fit with uncertain requirements and no numbers; person card labels; toggle off removes the person from the next answer; disclaimer shown for a legal answer; axe passes.

**8. Acceptance criteria:** users can see what's verified, where it comes from and why something is suggested.

**9. Dependencies:** S05, S06, P3.10 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──┬──▶ S04 ──┐
                      └──▶ S05 ──┼──▶ S06 ──▶ S07
```

**Order:** S01 → S02 → S03 → S04 and S05 in parallel → S06 → S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| AI-03 | S02, S03, S05, S06 | citation outside set → unknown |
| AI-04 | S04, S07 | fit rules, structured card |
| AI-05 | S05, S07 | segment chips |
| AI-06 | S05 | agritech empty-hub scenario |
| AI-07 | S03, S05 | closed corrected; "75% chance" removed |
| AI-08 | S03, S07 | members-only without opt-in never retrieved; blocked excluded |
| SI-02 | S01, S03 | vector port, pgvector |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02 |
| T4 | S02 |
| T5 | S03 |
| T6 | S04 |
| T7 | S05 |
| T8 | S06 |
| T9 | S07 |

Retrieval quality set (30 queries, recall@10 ≥ 0.8) → P3.16 evaluation.

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `EmbeddingProvider`, `VectorIndex` | S01 | P3.15 file review (optional), future search |
| Display-safe document builders | S02 | Any later indexing |
| `RetrievalService` with read-time checks | S03 | P3.12–P3.15 |
| `recommend_opportunities` | S04 | P3.13 journey plan, P3.14 tools |
| `GroundingService` validators | S05 | All Mentor answers (P3.12–P3.15) |
| `official_sources` allow-list | S06 | P3.12 playbooks, P3.15 deliverables |

**Counsel (M0.4):** official sources list review (PM0.4-S35); embedding provider terms and cross-border transfer added to PM0.4-S33 (D-9).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~420 | Yes |
| S02 | ~470 | Yes |
| S03 | ~480 | Yes |
| S04 | ~380 | Yes |
| S05 | ~480 | Yes |
| S06 | ~400 | Yes |
| S07 | ~470 | Yes |
| **Total** | **~3,100** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: record rules (verified first, preference-labelled unverified, no hidden/under review, unconfirmed stated, in-date resources, current news), dual-link citations, facts only from records, sponsored ignored, disclaimers, OPP-09 filters.
- D-b: people only by explicit opt-in or accepting mentor; paused excluded; at-capacity labelled; already-connected labelled with Message; visibility respected; 24 h removal + read-time filter.
- D-c: admin-verified official sources allow-list seeded with Ethiopian authorities, counsel review, 12-month review; helpful Unknown answers naming the authority.
- D-d: external embeddings (D-9 open) tested on am/om/en, model/version per vector with background re-embed, read-time visibility/block checks, members-only never to visitors.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-082 to D-085. **M0.4:** PM0.4-S35; PM0.4-S33 extended to embeddings (D-9).

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** the new index is built in the background while the old one serves; switch in one audited step after completion and a spot-check; old vectors deleted after 7 days (rollback); never query both models at once.
- **A-2 (confirmed, extended):** overdue sources stay usable and are flagged; a domain failing health checks (unreachable, redirects elsewhere, ownership change) is suspended until an admin re-verifies.
- **A-3 (confirmed, extended):** patterns first, classifier for borderline cases, removal if the classifier is unavailable; counts (not content) logged for tuning.
- **A-4 (confirmed, extended):** "Checking…" indicator during each per-segment pause; care-path replies never delayed by section checks.
- **A-5 (confirmed):** seed holds authority names only; domains added by admins after verification.

**Founder / counsel actions:** D-9 embedding provider choice after the multilingual test; counsel review of the official sources list (PM0.4-S35) and embedding provider terms (PM0.4-S33).

**Risks:**
- **R-1:** retrieval misses relevant records → "Unknown" more often; hybrid search and the P3.16 recall target mitigate.
- **R-2:** over-aggressive validators remove good content; tests and P3.16 evaluation tune them.
- **R-3:** streaming feels slower with per-segment validation (A-4).

**Gaps:** alert creation executes in P3.14.

**Unresolved questions:** none. A-1 to A-5 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T9 mapped | Yes (§7) |
| Plan tests mapped | Yes (S03, S05) |
| AI-03 – AI-08, SI-02 covered | Yes |
| Earlier commitments (P1.10, P2.7, P2.9, P2.10, P3.3, P3.4, P3.8, P3.10) covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-082 – D-085; PM0.4-S35, S33 extended) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
