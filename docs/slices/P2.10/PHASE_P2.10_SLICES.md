# Phase P2.10 — Resource library: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.10 — Resource library" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.9/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.10-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.10 scope summary

**Objective (from the plan, refined by your decisions):** curators and admins publish guides, templates and readiness checklists on validation, business model, finance basics, legal setup, IP and pitching — each with a source, a last-reviewed date and a 12-month review cycle; resources are public and indexable while in date; templates are scanned and stripped of metadata; signed-in users track checklist progress; resources appear in site search and as related links.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| SUP-03 | "Provide a resource library (guides, templates, readiness checklists on validation, business model, finance basics, legal setup, IP, pitching), each with a source and last-reviewed date." | S01–S06 |
| LEG-03 | Legal setup resources link to official sources (StartupET for designation) | S01, S05 |
| LEG-05 / C-6 | Content used with permission; source terms | S01 |
| PRIV-01/02 | Checklist progress export/erasure | S04 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.6 | Document validator (no macros, zip-bomb guard) | S02 |
| P1.9 | Site search indexing and filters | S03 |
| P1.10 | `permitted_use` rules for quoted sources | S01 |
| P1.14 | Sitemap index, CSP, LEG-03 StartupET URL config | S03, S05 |
| P2.1 | `resources` flag | all |
| P2.4 | ClamAV scanning | S02 |
| P1.2 | Audit, admin section registry | S01, S06 |

**Your decisions for this phase (2026-10-19):**

- **Visibility:** published resources are public to visitors and indexable (sitemap, Open Graph previews); drafts curator/admin only; checklist progress needs sign-in. Publicly visible resources must be original or used with permission (P1.10 `permitted_use` rules for quoted sources). **Legal, finance and IP topics** show "Applies to: [country]" and a **"Not legal or financial advice"** note (counsel reviews the wording — M0.4 list). Resources past their review date show **"May be out of date"** and drop out of the sitemap (`noindex`) until reviewed. English only in R2; with P2.11 the Amharic version shows its own review date, falling back to English with a "Not yet translated" note.
- **Templates:** curators upload DOCX/XLSX/PPTX/PDF ≤ 10 MB, validated (P1.6, no macros) and ClamAV-scanned (P2.4) before publishing; **document metadata stripped** (Office docProps, author, company, comments, tracked changes; PDF Info and XMP); stored in the public bucket with immutable cache and `Content-Disposition: attachment`; replacing a file creates a new key (old one deleted after 30 days); anonymous download counts; license line on each template (default "Free to use and adapt, provided by AyoungVest", or the source's license); file type and size shown on the download button.
- **Checklists:** signed-in users track progress by **stable item IDs** (editing text keeps progress, deleting drops the item, reordering is safe); new items appear unchecked with a **"New"** badge for users with progress; a curator can tick **"Ask users to re-check"** on a substantially changed item, unchecking it for everyone and showing "This step was updated"; cards show "4 of 9 done"; visitors see a read-only checklist with "Sign in to track progress"; progress is private, exported, erased with the account and resettable.
- **Review cycle:** publishing requires source name/URL and `last_reviewed_at` (not in the future); resources not reviewed for 12 months (config) appear in a curator "Review overdue" queue and show readers the out-of-date label; "Mark reviewed" is audited; `legal_setup` resources must include at least one official source link (StartupET for designation, LEG-03) — publish blocked without it; every create/edit/publish/unpublish/review is audited.
- **Discovery:** published resources are indexed in site search (P1.9, `entity_type = resource`) with topic/kind filters; out-of-date ones stay in the library with the label, are **ranked lower in search** and **excluded from related links**. Opportunity and project pages show up to 3 related resources by topic (curator-managed mapping, no personalization); hidden when none match (no filler); anonymous click counts per mapping for curators. Resources are tagged by topic and kind so the AI Mentor (R3) can cite them as reviewed sources. No bookmarking in R2.
- **History:** a full snapshot is saved **only when a resource is published or republished**; snapshots are curator/admin-only, read-only, listed by date with the publisher; no restore or diff in R2; the audit log records every action; snapshots of deleted resources are kept for the legal retention period (**counsel to confirm** — M0.4 list).

**Out of scope:** bookmarking; user-submitted resources; restore/diff of snapshots; Amharic content (P2.11); AI citations (P3.11).

**Phase dependants:** P2.11 (Amharic versions), P3.11/P3.12 (AI cites reviewed resources), P1.14-style sitemap.

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Model and curation service → template files → public API and discovery → checklist progress and seed → public web → curator web. TDD: publish-rule tests, Markdown sanitization tests (`<script>` renders as text), metadata-stripping fixtures, progress-by-ID tests, `[SEC-01]` (curator, admin, member, visitor).

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON and seed scripts count; tests, fixtures, resource content files, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.10-S01 | Resource model and curation service | P1.2, P1.10, P2.1 | ~480 | Migration, vocab, publish rules (source, review date, LEG-03 link, applies-to, permission), CRUD/publish/unpublish/mark reviewed with audit, publish snapshots, review-overdue logic. |
| PP2.10-S02 | Template files | S01, P1.6, P2.4 | ~430 | Upload, validation, ClamAV, metadata stripping, public storage, license, replacement, anonymous download counts. |
| PP2.10-S03 | Public API, search and related resources | S01, P1.9, P1.14 | ~420 | List/detail with locale fallback and labels, sitemap/noindex rules, OG, search indexing, topic mappings, related links, click counts. |
| PP2.10-S04 | Checklist progress and content seed | S01 | ~360 | Progress by stable IDs, New badges, re-check, counts, reset, export/erase; seed script for the founder's content. |
| PP2.10-S05 | Web library, resource page and checklists | S02–S04 | ~480 | `ResourcesPage`, `ResourcePage`, `ChecklistView`, `ResourceCard`, related-resources component. |
| PP2.10-S06 | Web curator resources console | S01–S04 | ~470 | `ResourcesAdminPage`: list + review queue, editor with preview, checklist editor, file upload, mappings, snapshots, counts. |

---

## 4. Shared definitions

**Data model (`p2_10_resources`):**
- `resources`: `id`, `slug` UNIQUE, `title`, `kind` `{ guide, template, checklist }`, `topic` (vocab `resourceTopics`: `validation`, `business_model`, `finance_basics`, `legal_setup`, `ip`, `pitching`), `summary` (≤ 300), `body_md?`, `applies_to_country?` (required for `legal_setup`, `finance_basics`, `ip`), `source_name`, `source_url`, `source_permission` `{ original, permitted, licensed }`, `license_text?`, `official_links` Json (`[{ label, url }]`), `last_reviewed_at`, `locale` (`en` now), `translation_of_id?` (P2.11), `status` `{ draft, published, unpublished }`, `published_at?`, `pending_changes` Json? (draft of edits to a published resource, incl. checklist item changes; applied only on "Republish"), `version` int (optimistic concurrency), `deleted_at?`, timestamps.
- `resource_files`: `id`, `resource_id`, `storage_key`, `filename`, `mime`, `size_bytes`, `scan_status`, `metadata_stripped` bool, `replaced_at?`, `delete_after?`, `download_count`.
- `resource_checklist_items`: `id` (stable), `resource_id`, `text` (≤ 300), `position`, `updated_at`, `recheck_requested_at?`, `deleted_at?`.
- `resource_checklist_progress`: (`user_id`, `item_id`) PK, `checked_at`; `resource_progress_seen` (`user_id`, `resource_id`, `seen_at`) for "New" badges.
- `resource_snapshots`: `id`, `resource_id`, `published_by`, `published_at`, `snapshot` Json (all fields incl. checklist items and file metadata).
- `resource_topic_mappings`: `id`, `context` `{ opportunity_type, project_stage, project_sector }`, `context_code`, `topic`, `kind?`, `click_count`.

**Error codes:** `422 PUBLISH_REQUIREMENTS_UNMET` (lists missing fields), `422 VALIDATION_FAILED`, `415/413` (files), `409 FILE_NOT_READY`.

**Audit actions:** `resource.created`, `.updated` (changed field names only), `.published`, `.unpublished`, `.reviewed`, `.deleted`, `.file_replaced`, `.item_recheck_requested`, `.mapping_changed`.

---

## 5. Detailed slice specifications

### PP2.10-S01 — Resource model and curation service

**1. Identity**
- **Feature:** the migration and vocab; curators and admins create, edit, publish, unpublish, delete and mark resources reviewed under publish rules (source, permission, review date, official link for legal setup, applies-to country for legal/finance/IP); every action audited; a snapshot saved on each publish; review-overdue state computed.
- **Value:** SUP-03 core; LEG-03; plan T1, T2.

**2. Traceability:** SRS SUP-03, LEG-03, LEG-05; plan T1 (migration, vocab), T2 (service, curator authorization, audit); plan test "publishing requires a source and `last_reviewed_at`; a member cannot create".

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `packages/shared/src/vocab/resource-topics.ts` (+ English labels); `domain/resource.ts` (`publishRequirements(resource)` → missing list: title, summary, source name/URL (http/https), `source_permission`, `last_reviewed_at` ≤ now, body or file or ≥ 1 checklist item by kind, `applies_to_country` for legal/finance/IP topics, ≥ 1 `official_links` for `legal_setup` (StartupET link from config `STARTUPET_URL` suggested), quoted external sources require `permitted`/`licensed`; `isReviewOverdue(lastReviewedAt, now, months=12)`); `resource.service.ts` (curator/admin: create draft, update (requires the `version` the editor started from — stale → 409 `EDIT_CONFLICT` "Another curator changed this. Reload to see their changes"; audited with changed field names; on a published resource edits go to `pending_changes` and the live page is unchanged), publish/republish (applies `pending_changes`, requirements checked on the merged result → 422; snapshot written so the live text always matches a snapshot; audit), discard pending changes, unpublish, soft delete (snapshots kept), mark reviewed (sets `last_reviewed_at = now`, audit), checklist item CRUD/reorder with stable IDs (progress handling in S04)); curator routes `curation-resources.routes.ts` (`GET/POST/PATCH/DELETE /curation/resources`, `/publish`, `/unpublish`, `/review`, `/items`), `GET /curation/resources/:id/snapshots` (list) and `/:snapshotId` (read-only); `GET /curation/resources?reviewOverdue=true`.
- **Excluded:** files (S02), public API (S03).
- **Edge cases:** editing a published resource saves a draft (`pending_changes`); the live page changes only on "Republish", which saves the snapshot (A-1); concurrent saves resolved by the version check (A-6); slug unique on publish.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 100 |
| Vocab + strings | New | 40 |
| `resource.ts` domain rules | New | 80 |
| `resource.service.ts` + repository + snapshots | New | 160 |
| Curation routes + Zod | New | 100 |
| **Total** | | **~480** |

**6. Steps:** rule tests → domain → service tests (authorization, audit, snapshot) → service → routes.

**7. Testing plan:** `[SUP-03]` publish without source or review date → 422 listing fields; legal_setup without official link → 422; legal/finance/IP without applies-to → 422; future review date → 422; member creating → 403; every action audited; publish writes a snapshot with the publisher; edits to a published resource don't change the public page until republish, and the live text always equals the latest snapshot; stale save → 409 `EDIT_CONFLICT`; snapshots curator/admin-only; review-overdue filter after 12 months.

**8. Acceptance criteria:** resources are managed under the decided rules with full audit and publish snapshots.

**9. Dependencies:** P1.2, P1.10, P2.1. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.10-S02 — Template files

**1. Identity**
- **Feature:** curators attach template files that are validated, malware-scanned and stripped of metadata before they can be published; files live in the public bucket with safe download headers; replacements keep old files for 30 days; each download is counted anonymously; templates carry a license line.
- **Value:** SUP-03 templates; your template decisions.

**2. Traceability:** SRS SUP-03, SEC-04, PRIV-01 (no curator names leaked); plan `file_key` [PROPOSED: public].

**3. Scope**
- **Included:** `POST /curation/resources/:id/file` (curator/admin; DOCX/XLSX/PPTX/PDF ≤ 10 MB; P1.6 validator; staged in a private quarantine prefix) → P2.4 scan job → on clean: `MetadataStripper` port with adapters: OOXML (**rejects files containing tracked changes or comments** with "Accept or reject all changes and remove comments before uploading" — A-2, never modified automatically; otherwise rewrites `docProps/core.xml` and `app.xml` to neutral values and removes `docProps/custom.xml`), PDF (`pdf-lib`: clear Info dictionary and XMP metadata stream) → copy to the public bucket under a new key with `Cache-Control: public, max-age=31536000, immutable` and `Content-Disposition: attachment; filename=…` → `metadata_stripped = true`; publish requires a clean, stripped file for templates (`409 FILE_NOT_READY`); replacement marks the old file `delete_after = now + 30 days` (cleanup job); `GET /resources/:slug/download` → increments `download_count` (anonymous, no user id) and redirects to the public URL; license line from `license_text` or the default string.
- **Excluded:** UI (S06).
- **Edge cases:** stripping fails (corrupt file) → file rejected with a clear error; infected → deleted, curator notified; tracked changes or comments present → rejected with the A-2 message.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Upload route + service + quarantine | New | 100 |
| Scan integration | Modified | 30 |
| `MetadataStripper` OOXML adapter | New | 130 |
| PDF adapter | New | 50 |
| Public copy, download route, counts, cleanup job | New | 120 |
| **Total** | | **~430** |

**6. Steps:** stripping fixtures and tests → adapters → upload/scan → public copy → download counter → cleanup.

**7. Testing plan:** DOCM → 415; 11 MB → 413; EICAR → rejected; DOCX with tracked changes or comments → rejected with the A-2 message; stripped DOCX has no author/company/custom props; PDF has no Info/XMP; public object headers correct; download count increments without user id; replacement keeps old file 30 days then deletes; publish blocked until file ready.

**8. Acceptance criteria:** published templates are safe, anonymous-metadata files with correct headers and licenses.

**9. Dependencies:** S01, P1.6, P2.4. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.10-S03 — Public API, search and related resources

**1. Identity**
- **Feature:** visitors and members list and read published resources with filters, locale fallback, review labels and disclaimers; in-date resources are indexable and in the sitemap; resources appear in site search (out-of-date ranked lower); curators map topics to opportunity types and project stages/sectors so pages show up to 3 related resources; clicks counted anonymously.
- **Value:** SUP-03 public access; plan T3.

**2. Traceability:** SRS SUP-03, LEG-03; plan T3 (`GET /resources?topic=&kind=&locale=`, detail with source and last reviewed).

**3. Scope**
- **Included:** `GET /resources?topic=&kind=&locale=&cursor=` (public, `resources` flag): published, not deleted; locale fallback (requested → `en`, with `translated: false`); DTO: `outOfDate`, `disclaimer` (legal/finance/IP), `appliesTo`, `source`, `lastReviewedAt`, `license`, file `{ type, size }`, checklist summary; `GET /resources/:slug` (detail; `body_md` raw Markdown returned — rendering sanitized on the web with `react-markdown` without `rehype-raw`, plus a server-side check that strips HTML on save as defence in depth — A-3); edge middleware: OG preview (title, summary, topic) and `noindex` when out of date; sitemap `sitemap-resources.xml` (in-date only); search: P1.9 index `entity_type = resource` (title, summary, topic, kind), ranking penalty for out-of-date; topic mappings: `GET/PUT /curation/resource-mappings` (curator/admin, audited); `GET /resources/related?context=opportunity_type&code=grant` → up to 3 in-date published resources ordered by mapping priority then recency; empty → `[]`; `POST /resources/related-click { mappingId }` (anonymous increment, rate-limited per IP); taxonomy fields exposed for AI later (topic, kind, last reviewed, source).
- **Excluded:** web (S05).
- **Edge cases:** resource unpublished → removed from search/sitemap immediately; P2.11 translation exists but outdated → shows its own review date.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Public list/detail routes + DTOs + fallback | New | 120 |
| Edge OG/noindex + sitemap | Modified/new | 70 |
| Search indexing + ranking penalty | Modified | 80 |
| Mappings service/routes + related endpoint + clicks | New | 120 |
| HTML strip on save | New | 30 |
| **Total** | | **~420** |

**6. Steps:** DTO/label tests → routes → sanitization tests → search → mappings/related tests → endpoints → edge/sitemap.

**7. Testing plan:** list filters; visitor can read; drafts hidden; out-of-date label and `noindex`, excluded from sitemap and related links, ranked lower in search; disclaimers for legal/finance/IP; locale fallback note; related returns ≤ 3 or empty; clicks counted without user id; `<script>` in Markdown never rendered as HTML (with S05).

**8. Acceptance criteria:** resources are publicly discoverable as decided with honest freshness signals.

**9. Dependencies:** S01, P1.9, P1.14. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.10-S04 — Checklist progress and content seed

**1. Identity**
- **Feature:** signed-in users check checklist items (stored by stable item IDs), see "New" badges for items added since their last visit, see "This step was updated" when a curator requests a re-check, see "N of M done" on cards, and can reset progress; progress is exported and erased; a seed script loads the founder's initial content for all six topics.
- **Value:** SUP-03 checklists; plan T4, T6.

**2. Traceability:** SRS SUP-03, PRIV-02; plan T4 (checklist progress), T6 (seed); plan test "checklist progress is per user".

**3. Scope**
- **Included:** `PUT /me/resources/:id/progress { itemId, checked }`, `DELETE /me/resources/:id/progress` (reset), `GET /me/resources/progress?ids=` (counts for cards); detail DTO for signed-in users adds per-item `checked`, `isNew` (item `created_at` after the user's `seen_at`, only if the user has progress), `updated` (re-check requested after the user's check); viewing the resource updates `seen_at`; curator "Ask users to re-check" (S01 item update flag) → deletes progress rows for that item and sets `recheck_requested_at`; deleted items ignored in counts; privacy adapter (export: resource title, checked items, dates; erase rows); `scripts/seed-resources.ts` reading `content/resources/*.md` with front matter (topic, kind, source, review date, items) → drafts or published per a flag; staging run publishes all six topics (DoD).
- **Excluded:** UI (S05).
- **Edge cases:** visitor → 401 on progress routes; unpublished resource keeps progress hidden until republished.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Progress service + routes | New | 120 |
| DTO additions (checked, New, updated) | Modified | 60 |
| Re-check handling | Modified | 30 |
| Privacy adapter | New | 50 |
| Seed script | New | 100 |
| **Total** | | **~360** |

**6. Steps:** progress tests → service/routes → badge rules → re-check → privacy → seed.

**7. Testing plan:** `[SUP-03]` progress per user; edits keep progress; deleting an item drops it; reorder safe; new item shows "New" for users with progress only; re-check unchecks for everyone and shows "updated"; counts "4 of 9"; reset; export/erase; seed creates resources for all six topics.

**8. Acceptance criteria:** checklist progress follows the decided rules; initial content seeds cleanly.

**9. Dependencies:** S01; founder content. **Unresolved:** none.

**10. DoD:** global DoD + criteria; resources for all six topics published in staging; actual LOC recorded.

---

### PP2.10-S05 — Web library, resource page and checklists

**1. Identity**
- **Feature:** a public Resources library with topic and kind filters and cards (with "N of M done" for signed-in users); a resource page with sanitized Markdown, source, last reviewed, "May be out of date", "Applies to" and "Not legal or financial advice" notes, official links, translation note, template download button with type, size and license; an interactive checklist (read-only for visitors with "Sign in to track progress"); a related-resources component on opportunity and project pages.
- **Value:** SUP-03 in the UI; plan T5.

**2. Traceability:** SRS SUP-03, LEG-03; plan T5; files `ResourcesPage`, `ResourcePage`, `ChecklistView`, `ResourceCard`; dependency `react-markdown` (no `rehype-raw`).

**3. Scope**
- **Included:** `ResourcesPage` (`/resources`, public; `FlagRoute('resources')`; filters as chips; empty states); `ResourceCard` (topic, kind icon, summary, out-of-date label, progress count); `ResourcePage` (`/resources/:slug`; `MarkdownView` with `react-markdown` + `remark-gfm`, links `rel="noopener nofollow"` with external-link icon, no raw HTML; source block; review date with calendar preference; notes; official links; "Not yet translated" note; `TemplateDownloadButton` "Download DOCX · 48 KB" + license line); `ChecklistView` (checkboxes with optimistic save, "New" and "This step was updated" badges, "Reset progress" with confirm; visitors read-only + sign-in prompt); `RelatedResources` on opportunity detail and project page (hidden when empty; click tracking); nav entry (P2.1 flag) or Opportunities sub-nav (A-4); strings.
- **Excluded:** curator console (S06).
- **Edge cases:** guides with 3 or more headings → automatic table of contents (A-5); offline → read cached page, progress saving disabled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ResourcesPage.tsx` + `ResourceCard.tsx` | New | 120 |
| `ResourcePage.tsx` + `MarkdownView.tsx` + notes | New | 150 |
| `ChecklistView.tsx` | New | 90 |
| `TemplateDownloadButton`, `RelatedResources` | New | 70 |
| Nav, hooks, strings | Modified | 50 |
| **Total** | | **~480** |

**6. Steps:** component tests (Markdown sanitization) → library → page → checklist → related → E2E.

**7. Testing plan:** `<script>` in Markdown renders as text; visitor reads a guide and sees the sign-in prompt on a checklist; member checks items and sees "4 of 9 done" on the card; out-of-date resource shows the label; legal resource shows applies-to and disclaimer; template download shows type/size/license; related resources appear on a mapped opportunity and are hidden otherwise; axe passes.

**8. Acceptance criteria:** users browse, read, download and track resources as decided.

**9. Dependencies:** S02–S04, P2.1 web. **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.10-S06 — Web curator resources console

**1. Identity**
- **Feature:** curators and admins manage resources: list with status and a "Review overdue" queue; an editor with Markdown preview, publish-requirements checklist and validation messages; a checklist item editor (stable items, reorder, "Ask users to re-check"); template upload with scan/strip status; topic mappings with click counts; read-only publish snapshots; download counts.
- **Value:** SUP-03 management; plan T5 (`ResourcesAdminPage`).

**2. Traceability:** SRS SUP-03, LEG-03; plan T5.

**3. Scope**
- **Included:** `ResourcesAdminPage` (admin section; filters status/topic/kind/overdue; "Mark reviewed" quick action); `ResourceEditor` (fields per §4; Markdown editor with live sanitized preview; applies-to, disclaimers auto-shown; official links list with StartupET suggestion for legal setup; permission select; license; publish button disabled with a list of unmet requirements; for published resources an "Unpublished changes" banner with "Republish" and "Discard changes"; saves send the version and a 409 shows "Another curator changed this. Reload to see their changes" while keeping the curator's text in the editor); `ChecklistItemsEditor` (add, edit, delete, drag/keyboard reorder, "Ask users to re-check" checkbox per changed item); `TemplateUploader` (progress, "Checking file…", "Metadata removed", errors); `MappingsEditor` (context → topic rows, click counts); `SnapshotsList` (date, publisher, read-only viewer); strings.
- **Excluded:** restore/diff (not in R2).
- **Edge cases:** concurrent edits → version check 409, curator's text kept (A-6); unsaved changes guard.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ResourcesAdminPage.tsx` (list, queue) | New | 90 |
| `ResourceEditor.tsx` + preview + requirements | New | 150 |
| `ChecklistItemsEditor.tsx` | New | 80 |
| `TemplateUploader.tsx` | New | 50 |
| `MappingsEditor.tsx`, `SnapshotsList.tsx` | New | 70 |
| Hooks, admin section, strings | Modified | 30 |
| **Total** | | **~470** |

**6. Steps:** component tests → list → editor → items editor → uploader → mappings/snapshots → E2E.

**7. Testing plan:** E2E — curator drafts a legal-setup guide, sees unmet requirements, adds StartupET link, applies-to and review date, publishes → visible publicly with disclaimer; uploads a DOCX with author metadata → downloaded file has none; edits a checklist item with re-check → member sees "This step was updated"; review-overdue queue lists a resource reviewed 13 months ago; snapshot listed after republish; edit to a published guide shows "Unpublished changes" and the public page stays unchanged until republish; two curators editing → the second gets the conflict message with text kept; member can't access the console; axe passes.

**8. Acceptance criteria:** curators manage the library end to end as decided.

**9. Dependencies:** S01–S04, P1.2 admin shell. **Unresolved:** A-6.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──┬──▶ S02 ──┐
      ├──▶ S03 ──┼──▶ S05
      └──▶ S04 ──┴──▶ S06
```

**Order:** S01 → S02, S03, S04 in parallel → S05 and S06.
**Critical path:** S01 → S03 → S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| SUP-03 | S01–S06 | publish rules; member can't create; Markdown sanitization; per-user progress |
| LEG-03 | S01, S05 | official link required for legal setup |
| LEG-05 / C-6 | S01 | permission rules |
| PRIV-01/02 | S02, S04 | metadata stripping; progress export/erase |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S03 |
| T4 | S04 |
| T5 | S05, S06 |
| T6 | S04 (seed) |

| Plan test | Slice |
|---|---|
| Publishing requires a source and `last_reviewed_at` | S01 |
| A member cannot create | S01 |
| Markdown with `<script>` renders as text | S03, S05 |
| Checklist progress is per user | S04 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `resourceTopics` vocab, topic/kind tags, review dates | S01 | P2.11 translations; P3.11/P3.12 AI citations |
| `MetadataStripper` port | S02 | Later public document uploads |
| `MarkdownView` (no raw HTML) | S05 | R3 content (AI playbooks, news) |
| Related-resources mapping + endpoint | S03 | P3.x pages |
| Publish snapshots | S01 | Legal retention (counsel) |

**Boundaries:**
- **P2.11:** Amharic versions link via `translation_of_id`, own review date, English fallback with "Not yet translated".
- **P3.11/P3.12:** the AI Mentor may cite only published, in-date resources with their source and review date.
- **M0.4 legal list:** disclaimer wording (PM0.4-S17) and resource snapshot retention (PM0.4-S18).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~480 | Yes |
| S02 | ~430 | Yes |
| S03 | ~420 | Yes |
| S04 | ~360 | Yes |
| S05 | ~480 | Yes |
| S06 | ~470 | Yes |
| **Total** | **~2,640** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: public, indexable resources with permission rules, applies-to and disclaimer notes for legal/finance/IP, out-of-date label and noindex, P2.11 translation fallback.
- D-b: templates validated, scanned, metadata-stripped, public with safe headers, license line, type/size on download, 30-day replacement retention, anonymous counts.
- D-c: checklist progress by stable item IDs with New badges, re-check, "N of M done", sign-in prompt, private/exported/erased/resettable (your correction of the mistaken "No progress tracking").
- D-d: 12-month review cycle, overdue queue, audited "Mark reviewed", official link required for legal setup, full audit.
- D-e: search indexing (out-of-date ranked lower), related links by curator mapping (≤ 3, no filler, excluded when out of date), anonymous click counts, AI-ready tags.
- D-f: publish-time snapshots (curator/admin read-only, no restore/diff), audit of every action, retention of deleted-resource snapshots pending counsel.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-032 to D-035.

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** edits to a published resource are saved as a draft; the live page changes only on "Republish", which also saves the snapshot, so the live text always matches a snapshot; the editor shows "Unpublished changes".
- **A-2 (confirmed):** Office files with tracked changes or comments are rejected ("Accept or reject all changes and remove comments before uploading"), never modified automatically.
- **A-3 (confirmed):** raw HTML is removed on save (Markdown only) and sanitized again on display.
- **A-4 (confirmed):** Resources has its own menu item, under "More" on mobile.
- **A-5 (confirmed):** automatic table of contents for guides with 3 or more headings.
- **A-6 (corrected):** version check like P1.6 — a stale save returns 409 "Another curator changed this. Reload to see their changes", the curator's text stays in the editor; all saves audited.

**Founder / counsel actions:** provide content for all six topics (plan T6); counsel reviews the "Not legal or financial advice" wording (PM0.4-S17) and the retention of deleted-resource snapshots (PM0.4-S18).

**Risks:**
- **R-1:** content goes stale; mitigated by the 12-month cycle, labels and noindex.
- **R-2:** metadata stripping may miss exotic fields; tests cover common Office/PDF fields, and the curator sees "Metadata removed" status.

**Gaps:** bookmarking (not in R2); Amharic content (P2.11).

**Unresolved questions:** none. A-1 to A-6 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| SUP-03, LEG-03 covered | Yes |
| Earlier commitments (P1.2, P1.6, P1.9, P1.10, P1.14, P2.1, P2.4) covered | Yes (§1) |
| Your decisions D-a to D-f reflected | Yes |
| Decision log and M0.4 list updated | Yes (D-032 – D-035; PM0.4-S17, S18) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; bookmarks, user submissions, restore/diff excluded |
