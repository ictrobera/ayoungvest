# Phase P3.5 — Opportunity import: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.5 — Opportunity import" (tasks T1–T7), §13.2 D-8.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.4/` (planned, **not built**).
**Slice ID format:** `PP3.5-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.5 scope summary

**Objective (from the plan, refined by your decisions):** opportunities flow in from approved feeds (RSS, APIs) and partner files into a curator review queue — never auto-published — with duplicate detection, change suggestions and missing-item rechecks; fetching is polite, permission-based and SSRF-safe; approved items become unverified listings that curators verify one at a time.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| OPP-12 | "Import opportunities from approved feeds (APIs, RSS, partner files) into a review queue, with de-duplication by source URL and title similarity." | S01–S06 |
| SI-07 | External opportunity feeds | S02, S03 |
| C-6 / LEG-05 | Use content only as permitted; summaries + links | S02, S04, S05 |
| SEC-04 | SSRF and upload safety | S02, S04 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.10 | Sources register (domains, permitted use), URL normalization, publish/verification rules, key-field reset, CSV template and import CLI, not-stated/unconfirmed mapping | S01–S05 |
| P2.4 | ClamAV, scam/investment detector, Amharic normalization | S01, S04 |
| P2.7 | Stale queue, outdated flags, deadline-changed handling | S03, S05 |
| P2.8 | Verified orgs, partner terms, org-domain source rule, conflict-of-interest | S04, S05 |
| P1.6 | Macro rejection for Office files | S04 |
| P2.1 | `opportunity_import` flag | all |

**Your decisions for this phase (2026-10-19):**

- **Approval:** approval creates an open listing labelled "Not yet verified"; "Approve and verify" is available only one listing at a time with a P1.10 check method and note (`require_second_curator` respected); unprovided fields stay "Not stated by source"; unconfirmable fields can be marked "Unconfirmed"; imported listings carry an "Imported from <source>" tag and the **import batch ID**. Before approval, imports are checked for duplicates against existing listings (same source URL, or similar title + organization + deadline) and the curator chooses **merge, skip or create new**. **Bulk approval max 25 items** at a time, unverified only. Imported unverified listings follow normal verified-first ranking.
- **Sources and fetching:** only **admins** create/enable sources and confirm terms (`terms_confirmed_at` with a link/note to terms or written permission, audited); curators review items. Fetching: only configured source domains (safe-fetch allow-list, private IPs blocked, 10 s timeout, 5 MB cap), respect robots.txt and API rate limits, **never fetch behind logins, paywalls or CAPTCHAs**, **if a site's terms forbid automated access don't import even if robots.txt allows it** (ask for permission or an official feed), conditional requests (ETag/If-Modified-Since), prefer official RSS/API/partner feeds over HTML parsing, minimum interval 6 h per source (config), identifying User-Agent with a contact email; descriptions truncated to 1,500 characters unless full text is permitted; each source records permitted use (summary/full text) and a **12-month terms review date**; a source failing 3 runs in a row is auto-disabled and admins are notified.
- **Partner files:** curators upload for any registered source; **admins of verified organizations** upload instead of single submissions (accepted partner terms required; max 200 rows per file; 3 files per org per day; ClamAV; P1.10 template); P2.8 rules on every row (source URLs on the org's domains or another registered source; scam and investment-term detector per row); XLSX with macros rejected (P1.6); cells starting with `=`, `+`, `-`, `@` escaped on any later export (formula injection); uploaded files deleted 90 days after processing, keeping per-row results; orgs see per-row results; a downloadable template with an example row and field notes.
- **Updates and disappearances:** a later run seeing the same item (external id or normalized URL) with changed fields creates an **update suggestion** (diff) — **one open suggestion per listing**, newer feed changes replace it with the latest diff against the live listing; approving applies it (key-field changes reset verification and trigger P2.7 deadline-changed handling); minor changes also need approval (no silent edits); fields a curator edited manually since import are highlighted **"Curator edit vs. feed"** and need a deliberate choice; a dismissed suggestion's value isn't suggested again unless it changes; items missing from the feed for 2 consecutive runs flag the listing for recheck in the stale queue with reason **"Missing from source feed"** — never auto-close.

**Out of scope:** HTML scraping (only feeds/APIs/partner files); AI extraction; auto-publishing.

**Phase dependants:** P3.11 (AI retrieval uses listings incl. imported ones with verification labels).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Domain (dedupe, similarity, diff) → safe fetching and source management → adapters and runner → partner files → review actions → web. TDD with fixture feeds (RSS, JSON, CSV/XLSX incl. Amharic titles), SSRF payload tests, fake-clock runs.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.5-S01 | Import data model and dedupe domain | P1.10, P2.4 | ~420 | Migration; URL normalization reuse, title similarity (Ethiopic-aware), duplicate matching (URL; title + org + deadline), update diff, dismissed-value memory. |
| PP3.5-S02 | Safe fetch and source management | S01 | ~450 | `safe-fetch` (allow-list, private IPs, timeouts, size, robots, ETag, UA), admin source config with terms/permitted use/review date, auto-disable, audit. |
| PP3.5-S03 | Feed adapters and import runner | S01, S02 | ~480 | RSS and JSON API adapters, mapping to OPP-01, scheduled runs, import items, duplicate marks, update suggestions, missing-item rechecks, run stats. |
| PP3.5-S04 | Partner files | S01, P2.8, P2.4 | ~450 | Curator and verified-org uploads, validation, per-row rules and detector, per-row results, template, 90-day deletion, export escaping. |
| PP3.5-S05 | Import review actions | S03, S04 | ~450 | Approve (unverified), approve-and-verify (single), merge/skip/create new, bulk ≤ 25, apply/dismiss suggestions with curator-edit protection, batch IDs, audit. |
| PP3.5-S06 | Web import sources and review | S02–S05 | ~490 | `ImportSourcesPage`, `ImportReviewPage`, partner file upload and results (curators and org admins). |

---

## 4. Shared definitions

**Data model (`p3_5_import`):**
- `sources` (P1.10) gain: `import_kind?` `{ rss, api, partner_file }`, `import_config` Json (URL, mapping, JSONPath), `enabled`, `schedule_interval_hours` (≥ 6), `terms_confirmed_at?`, `terms_confirmed_by?`, `terms_evidence` (link/note), `terms_review_due_at?`, `automated_access_allowed` bool, `etag?`, `last_modified?`, `consecutive_failures`, `disabled_reason?`.
- `import_runs`: `id`, `source_id`, `trigger` `{ schedule, manual, partner_file }`, `started_at`, `finished_at?`, `status` `{ running, ok, failed, not_modified }`, `stats` Json, `error?`.
- `import_items`: `id`, `run_id`, `source_id`, `batch_id`, `external_id?`, `normalized_url`, `raw` Json, `mapped` Json, `risk_flags`, `status` `{ pending, approved, merged, rejected, duplicate, skipped }`, `duplicate_of?`, `possible_duplicate_of?`, `reviewed_by?`, timestamps.
- `import_update_suggestions`: `id`, `opportunity_id` UNIQUE where open, `source_id`, `diff` Json, `status` `{ open, applied, dismissed, superseded }`, timestamps.
- `import_dismissed_values`: (`opportunity_id`, `field`, `value_hash`) PK.
- `opportunities` gain: `import_source_id?`, `import_batch_id?`, `import_external_id?`, `curator_edited_fields` Json (fields changed manually since import), `missing_from_feed_runs` int.
- `partner_files`: `id`, `organization_id?`, `uploaded_by`, `source_id`, `storage_key?` (deleted after 90 days), `rows_total`, `results` Json (per row: status, reason), `created_at`, `file_deleted_at?`.

**Key fields (P1.10):** deadline (instant, tz, date-only, rolling), eligibility, benefits/amount, source URL, organization name.

**Error codes:** `422 TERMS_NOT_CONFIRMED`, `422 AUTOMATED_ACCESS_NOT_ALLOWED`, `422 URL_NOT_ALLOWED` (SSRF/domain), `413 FILE_TOO_LARGE`, `422 TOO_MANY_ROWS`, `429 RATE_LIMITED`, `403 ORG_NOT_VERIFIED`, `409 TERMS_ACCEPTANCE_REQUIRED`, `422 BULK_LIMIT`, `403 CONFLICT_OF_INTEREST`.

---

## 5. Detailed slice specifications

### PP3.5-S01 — Import data model and dedupe domain

**1. Identity**
- **Feature:** the migration and pure rules: URL normalization (reusing P1.10), title similarity (trigram/Jaccard on normalized tokens, with P2.4 Ethiopic folding), duplicate classification (exact URL → duplicate; similar title ≥ 0.85 + same organization + same deadline date → possible duplicate), key-field diffing for update suggestions, and dismissed-value memory.
- **Value:** OPP-12 de-duplication; plan T1, T2.

**2. Traceability:** SRS OPP-12; plan T1, T2 (normalization and similarity with real-world variants incl. Amharic titles).

**3. Scope**
- **Included:** §4 migration + classification; `domain/title-similarity.ts` (normalize: NFC, lowercase, punctuation strip, P2.4 Amharic homophone folding, stop words per language; trigram Jaccard; threshold config `IMPORT_TITLE_SIMILARITY` 0.85); `domain/dedupe.ts` (`classify(item, candidates)` → `possible_duplicate | possible_update | new` — **possible duplicate** when the normalized source URL (P1.10 `normalizeUrl`) matches, even if titles differ, or when the title is ≥ threshold **and** same normalized organization **and** same deadline date (or both rolling); **possible update of an existing listing** when the title is ≥ threshold and same organization but the deadline differs — the curator may turn it into an update suggestion (A-1); no item is auto-marked as a duplicate); `domain/update-diff.ts` (`diff(listing, mapped)` → changed fields, flags key fields, marks `curatorEdited` fields; skips values in `import_dismissed_values`); candidates query (open/draft listings + pending items in the same run).
- **Excluded:** fetching (S02).
- **Edge cases:** Amharic vs Latin-typed titles → not matched (A-2; transliteration matching in the backlog); same title different organizations → new.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration | Modified/new | 110 |
| `title-similarity.ts` | New | 90 |
| `dedupe.ts` + candidates query | New | 100 |
| `update-diff.ts` | New | 80 |
| Config, shared types | New | 40 |
| **Total** | | **~420** |

**6. Steps:** fixture variants → similarity → dedupe → diff → schema.

**7. Testing plan:** real-world title variants (case, punctuation, year suffixes, Amharic homophones) ≥ threshold; different orgs not matched; URL with tracking params matching → possible duplicate even with a different title; similar title + same org + different deadline → possible update; diff detects key vs minor fields and curator-edited fields; dismissed values suppressed.

**8. Acceptance criteria:** duplicate classification and diffs behave as decided.

**9. Dependencies:** P1.10, P2.4. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.5-S02 — Safe fetch and source management

**1. Identity**
- **Feature:** a `safe-fetch` utility that only fetches configured domains, blocks private networks, enforces timeouts and size caps, respects robots.txt, uses conditional requests and an identifying User-Agent; admins configure sources with terms confirmation, permitted use, an "automated access allowed" confirmation and a 12-month review date; failing sources auto-disable.
- **Value:** OPP-12 safety; C-6; SEC-04; plan T3.

**2. Traceability:** SRS OPP-12, C-6, LEG-05, SEC-04; plan T3 (`safe-fetch`), SSRF guard row; plan tests (source without terms → 422; private-IP URL rejected).

**3. Scope**
- **Included:** `shared/infrastructure/safe-fetch.ts` (URL must match the source's allow-listed domains; DNS resolution checked against private/link-local/loopback/metadata ranges incl. IPv6, re-checked after redirects (max 3, same allow-list); `https` only; `http` only if an admin explicitly allows it for a source (audited — A-3); 10 s timeout; 5 MB cap via streaming; `If-None-Match`/`If-Modified-Since` → 304 handled; `User-Agent: AyoungVestImporter/1.0 (+contact@<domain>)`; robots.txt per the standard (RFC 9309), cached 24 h: disallowed paths refused; 4xx "not found" → no restrictions, but only for sources with confirmed terms; 5xx or timeout → the run is skipped and retried next time, and 3 consecutive skipped runs count toward auto-disable (A-5); no cookies, no auth headers unless an API key is configured — keys live in the secret manager and the DB stores only the secret's reference name (A-4); source admin routes (`/admin/import-sources`, admin only, audited): create/update config, `confirmTerms { evidence, automatedAccessAllowed, permittedUse }` (`automatedAccessAllowed = false` → enabling blocked 422 `AUTOMATED_ACCESS_NOT_ALLOWED`; no `terms_confirmed_at` → 422 `TERMS_NOT_CONFIRMED`), `terms_review_due_at = +12 months` with reminder to admins, enable/disable, manual "Run now"; failure counter → 3 consecutive failures → disabled with reason + admin notification; interval ≥ 6 h enforced.
- **Excluded:** adapters (S03).
- **Edge cases:** source moves to a new domain → admin must update the allow-list (fetch refused until then); robots.txt behaviour per A-5.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `safe-fetch.ts` (DNS/IP checks, redirects, caps, conditional, UA) | New | 160 |
| robots.txt parser/cache | New | 70 |
| Source admin service + routes + audit | New | 140 |
| Auto-disable + review reminders | New | 50 |
| Config | Modified | 30 |
| **Total** | | **~450** |

**6. Steps:** SSRF payload tests → safe-fetch → robots → admin service → auto-disable.

**7. Testing plan:** `[OPP-12]` source without terms → 422 on enable; `automatedAccessAllowed=false` → 422; private-IP, localhost, `169.254.169.254`, IPv6 ULA, DNS rebinding via redirect → rejected; off-domain redirect refused; 5 MB cap; 304 handled; robots disallow honoured; robots 404 → allowed for confirmed sources; robots 5xx/timeout → run skipped, 3 skips → disabled; http refused unless allowed (audited); 3 failures → disabled and admins notified; only admins manage sources (curator 403).

**8. Acceptance criteria:** fetching is safe, polite and permission-based.

**9. Dependencies:** S01, P1.10, P1.2. **Unresolved:** A-3, A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.5-S03 — Feed adapters and import runner

**1. Identity**
- **Feature:** RSS and JSON API adapters map feed entries to the OPP-01 shape; a scheduled runner fetches each enabled source, creates pending import items with duplicate marks, creates or replaces one update suggestion per changed listing, counts missing items and flags listings missing for 2 runs into the stale queue; run stats are recorded.
- **Value:** OPP-12 import; plan T4, T5.

**2. Traceability:** SRS OPP-12, SI-07; plan T4 (adapters with fixture feeds), T5 (runner + scheduling); plan test (10 items → 7 pending, 2 duplicate, 1 possible duplicate; nothing published).

**3. Scope**
- **Included:** `OpportunityFeedAdapter` port; `RssAdapter` (`rss-parser`; title, link, description, pubDate; mapping overrides in config); `JsonApiAdapter` (JSONPath mapping per field, pagination via config, API key from secrets); mapping to OPP-01 (missing → null "Not stated by source"; description truncated to 1,500 unless full text permitted; deadline parsing with source time zone per P1.10; P2.4 detector → `risk_flags`); `import-runner.service.ts` (lock per source; `safe-fetch` with ETag; per entry: compute normalized URL/external id → if matches an existing **imported or curated listing**: diff → if changed and not dismissed → upsert the single open `import_update_suggestions` (supersede older); else classify via S01 → `import_items` with `batch_id` = run id); missing-item tracking: listings imported from this source not seen in this run → `missing_from_feed_runs++`; at 2 → P2.7 stale queue entry with reason "Missing from source feed" (reset when seen again); `jobs/opportunity-import.ts` (every 15 min, runs sources whose interval elapsed); run stats (fetched, new, duplicates, possible, suggestions, missing); flag `opportunity_import`.
- **Excluded:** partner files (S04), review actions (S05).
- **Edge cases:** 304 Not Modified → run `not_modified`, no changes; malformed entries → counted as errors, run continues.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Adapter port + `RssAdapter` | New | 80 |
| `JsonApiAdapter` | New | 90 |
| Mapping to OPP-01 | New | 80 |
| `import-runner.service.ts` | New | 150 |
| Missing tracking + job | New | 80 |
| **Total** | | **~480** |

**6. Steps:** fixture feeds → adapters → mapping → runner tests → runner → missing tracking → job.

**7. Testing plan:** `[OPP-12]` fixture RSS with 10 items, 2 existing by URL, 1 near-duplicate → 7 new pending, 3 possible duplicates (2 by URL, 1 by title + org + deadline) for the curator to decide (plan's "2 duplicate" adjusted per A-1); nothing published; changed feed item → one suggestion, a newer change supersedes it; dismissed value not re-suggested; item missing 2 runs → stale queue reason; 304 handled; JSON mapping with pagination.

**8. Acceptance criteria:** feeds enter the review queue with correct duplicate marks and change suggestions; nothing auto-publishes.

**9. Dependencies:** S01, S02, P2.7, P2.4. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.5-S04 — Partner files

**1. Identity**
- **Feature:** curators and admins of verified organizations upload CSV/XLSX partner files (P1.10 template) that become import items after file scanning, macro rejection and per-row validation (org-domain source rule, detector); organizations see per-row results; files are deleted after 90 days; exports escape formula-like cells; a template with example row and field notes is downloadable.
- **Value:** OPP-12 partner files; your partner-file decisions.

**2. Traceability:** SRS OPP-12, OPP-11 (org path), SEC-04; plan `PartnerFileAdapter`.

**3. Scope**
- **Included:** `POST /curation/import/partner-files { sourceId }` (curator) and `POST /organizations/:id/partner-files` (org admin of a verified org; `org_opportunity_submissions` + kill switch; current partner terms accepted → else 409; 3 files/org/day → 429); file ≤ 5 MB, ≤ 200 rows (→ 422 `TOO_MANY_ROWS`), CSV/XLSX only, ClamAV, P1.6 validator (macros rejected); parsing with the P1.10 template columns; per row: validation (OPP-01), source URL on the org's domains or another registered source (P2.8), detector (scam + investment terms), dedupe (S01) → import item or row error; `partner_files.results` per row (pending/rejected with reason; later approved/rejected from review); `GET /organizations/:id/partner-files/:fid` (org admins: per-row status); template download `GET /import/partner-template.csv` (example row + notes sheet in XLSX); file deletion job 90 days after processing (results kept); `escapeSpreadsheetCell()` used by every CSV/XLSX export in the app (P1.13 metrics CSV, P3.x exports) for cells starting with `=`, `+`, `-`, `@`.
- **Excluded:** review actions (S05).
- **Edge cases:** encoding issues (UTF-8 BOM, Ethiopic) handled; duplicate rows within the file flagged.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Upload routes + limits + terms check | New | 90 |
| `PartnerFileAdapter` (CSV/XLSX parse, template mapping) | New | 120 |
| Per-row validation + org-domain rule + detector | New | 100 |
| Results endpoint + deletion job | New | 60 |
| Template + `escapeSpreadsheetCell` adoption | New/modified | 80 |
| **Total** | | **~450** |

**6. Steps:** parser fixtures → adapter → row rules → routes → results → deletion → escaping.

**7. Testing plan:** unverified org → 403; terms not accepted → 409; 201 rows → 422; 4th file in a day → 429; XLSM/macro → rejected; EICAR → rejected; row with off-domain URL → row error; flagged investment terms → row flagged; org sees per-row results; file deleted after 90 days, results kept; export escapes `=cmd` cells.

**8. Acceptance criteria:** partner files enter the queue safely with clear per-row feedback.

**9. Dependencies:** S01, P2.8, P2.4, P1.6, P1.10. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.5-S05 — Import review actions

**1. Identity**
- **Feature:** curators approve items as unverified listings (with batch ID and "Imported from" tag), approve-and-verify one at a time, merge into an existing listing, skip, reject or create new despite a possible duplicate; bulk-approve up to 25; apply or dismiss update suggestions with curator-edit protection; every action audited.
- **Value:** OPP-12 review queue; plan T6.

**2. Traceability:** SRS OPP-12, LEG-05; plan T6 (review actions, audited).

**3. Scope**
- **Included:** `import-review.service.ts`: `approve(itemId)` → P1.10 create (publish rules; open, unverified; `import_source_id`, `import_batch_id`, `import_external_id`; fields left null shown "Not stated by source"; curator may mark fields "Unconfirmed" in the review form); `approveAndVerify(itemId, { method, note })` (single only; P1.10 verification rules incl. `require_second_curator`); `merge(itemId, opportunityId, fieldChoices)` (copy chosen fields; key-field changes reset verification); `skip`/`reject(reason)`; `createNewDespiteDuplicate(itemId, reason)`; `bulkApprove(itemIds ≤ 25)` (unverified only; per-item publish rules; partial failures reported) → 422 `BULK_LIMIT` above 25; partner-file rows from an org: curator who administers that org → 403 `CONFLICT_OF_INTEREST` (P2.8); suggestions: `applySuggestion(id, fieldChoices)` (fields in `curator_edited_fields` require explicit choice "use feed value"/"keep curator value"), applying key fields resets verification and triggers P2.7 deadline-changed handling; `dismissSuggestion(id)` → records dismissed values; P1.10 manual edits add field names to `curator_edited_fields`; partner-file row results updated on decisions; audit every action (`import.item.approved`, …).
- **Excluded:** UI (S06).
- **Edge cases:** approving an item whose listing was created meanwhile → becomes a duplicate prompt; listing archived → suggestion superseded.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `import-review.service.ts` (approve/verify/merge/skip/reject/create-new) | New | 170 |
| Bulk approve | New | 50 |
| Suggestions apply/dismiss with curator-edit protection | New | 100 |
| Routes + Zod + audit | New | 90 |
| P1.10 hook (curator-edited fields), partner results update | Modified | 40 |
| **Total** | | **~450** |

**6. Steps:** review tests → service → bulk → suggestion tests → suggestions → routes.

**7. Testing plan:** approve creates an open unverified listing with batch ID and tag; approve-and-verify requires method + note and isn't available in bulk; 26 items → 422; merge copies chosen fields and resets verification on key fields; curator-edited field needs explicit choice; dismissed value not re-suggested; conflict-of-interest for org files; audit rows; member → 403.

**8. Acceptance criteria:** curators control every imported change with traceable, audited decisions.

**9. Dependencies:** S03, S04, P1.10, P2.7, P2.8. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.5-S06 — Web import sources and review

**1. Identity**
- **Feature:** an admin Import Sources page (config, terms confirmation with evidence and "automated access allowed", permitted use, review dates, runs and errors, run now, auto-disabled notices); a curator Import Review page (queue with filters, side-by-side duplicate comparison with merge/skip/create new, approve/approve-and-verify/reject, bulk approve ≤ 25, update suggestions with diffs and "Curator edit vs. feed" highlights); partner file upload and per-row results for curators and org admins.
- **Value:** OPP-12 in the UI; plan T6 (UI).

**2. Traceability:** SRS OPP-12; plan T6; files `ImportSourcesPage`, `ImportReviewPage`.

**3. Scope**
- **Included:** `ImportSourcesPage` (admins; list with status, last run, next run, failures; editor for kind/config/mapping preview (dry-run on sample), terms confirmation dialog, permitted use, review due date; run history with stats and errors); `ImportReviewPage` (curators; tabs New / Possible duplicates / Update suggestions / Rejected; item card with mapped fields, "Not stated by source" placeholders, unconfirmed toggles, risk flags; duplicate compare view with merge field picker; bulk select up to 25 with counter; approve-and-verify dialog (method + note); suggestion diff with highlighted curator edits and per-field choices; dismiss); partner files: curator upload in the review page; org admin "Upload partner file" in the org submissions area (P2.8) with template download and per-row results table; strings.
- **Excluded:** API (S01–S05).
- **Edge cases:** large queues paginated; offline disabled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ImportSourcesPage.tsx` (+ editor, terms dialog, runs) | New | 150 |
| `ImportReviewPage.tsx` (tabs, cards, bulk) | New | 150 |
| Duplicate compare + suggestion diff components | New | 110 |
| Partner file upload + results (curator, org) | New | 60 |
| Hooks, strings | New | 20 |
| **Total** | | **~490** |

**6. Steps:** component tests → sources page → review page → compare/diff → partner files → E2E.

**7. Testing plan:** E2E — admin configures a fixture RSS source, confirms terms, runs it → curator sees 7 new / 2 duplicates / 1 possible → approves 5 in bulk (unverified), verifies 1 singly, merges the possible duplicate → listings live with "Not yet verified"; update suggestion with a curator-edited field requires a choice; org admin uploads a partner file and sees per-row results; axe passes.

**8. Acceptance criteria:** admins and curators run the import pipeline end to end as decided.

**9. Dependencies:** S02–S05, P1.10 web, P2.8 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──┐
  └──▶ S04 ───────────┼──▶ S05 ──▶ S06
```

**Order:** S01 → S02 and S04 in parallel → S03 → S05 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| OPP-12 | S01–S06 | 7/2/1 fixture; nothing auto-published; terms 422; private IP rejected |
| SI-07 | S02, S03 | adapters |
| C-6 / LEG-05 | S02, S04, S05 | terms, automated-access confirmation, permitted use, truncation |
| SEC-04 | S02, S04 | SSRF, ClamAV, macros, formula escaping |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02 |
| T4 | S03, S04 |
| T5 | S03 |
| T6 | S05, S06 |
| T7 | S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `safe-fetch` | S02 | Any later outbound fetch (link previews, AI tools P3.14/P4.3) |
| Title similarity + dedupe | S01 | P3.11 retrieval de-duplication |
| `escapeSpreadsheetCell` | S04 | All CSV/XLSX exports |
| Update suggestions + curator-edit protection | S05 | — |

**Boundaries:** enabling sources in production waits for **D-8 (approved source list)** — tracked as PM0.4-S26; P3.11 uses imported listings with their verification labels.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~420 | Yes |
| S02 | ~450 | Yes |
| S03 | ~480 | Yes |
| S04 | ~450 | Yes |
| S05 | ~450 | Yes |
| S06 | ~490 | Yes |
| **Total** | **~2,740** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: approval as unverified; single-item verification; duplicate check before approval with merge/skip/create new; bulk ≤ 25; batch ID; verified-first ranking unchanged.
- D-b: admins manage sources; strict fetch rules (no logins/paywalls/CAPTCHAs, terms over robots.txt, conditional requests, official feeds preferred, 6 h minimum, UA); permitted use and 12-month terms review; auto-disable after 3 failures.
- D-c: partner files by curators and verified org admins with P2.8 per-row rules, macro rejection, formula-injection escaping, 90-day file deletion, template.
- D-d: one open update suggestion per listing, curator-edit protection, dismissed values remembered, "Missing from source feed" recheck, no auto-close.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-061 to D-064. **M0.4:** PM0.4-S26 (approved import sources list, D-8).

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** possible duplicate when the normalized source URL matches (even with different titles), or similar title + same organization + same deadline; similar title + same organization + different deadline → "possible update of an existing listing"; nothing is auto-marked as a duplicate.
- **A-2 (confirmed):** no Amharic–Latin transliteration matching; added to the backlog.
- **A-3 (confirmed):** https only unless an admin explicitly allows http for a source (audited).
- **A-4 (confirmed):** keys in the secret manager; the DB stores only the reference name.
- **A-5 (corrected):** robots.txt per the standard — "not found" means no restrictions (confirmed-terms sources only); server error or timeout skips the run and retries next time; 3 consecutive skipped runs count toward auto-disable.

**Founder / curator actions:** D-8 — final list of approved import sources with terms or written permission (PM0.4-S26).

**Risks:**
- **R-1:** feed formats change; adapters fail loudly and auto-disable.
- **R-2:** curator workload from suggestions; one open suggestion per listing and dismissed-value memory.
- **R-3:** SSRF; strict allow-lists and IP checks after DNS and redirects.

**Gaps:** HTML scraping deliberately excluded.

**Unresolved questions:** none. A-1 to A-5 resolved on 2026-10-19. Backlog: Amharic–Latin transliteration matching for titles.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T7 mapped | Yes (§7) |
| Plan tests mapped | Yes (S02, S03) |
| OPP-12, SI-07, C-6, LEG-05, SEC-04 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-061 – D-064; PM0.4-S26) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; scraping, AI extraction, auto-publish excluded |
