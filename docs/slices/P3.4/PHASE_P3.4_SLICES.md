# Phase P3.4 — Application tracker and news items: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.4 — Application tracker and news items" (tasks T1–T5), §13.3 Q-26.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.3/` (planned, **not built**).
**Slice ID format:** `PP3.4-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.4 scope summary

**Objective (from the plan, refined by your decisions):** members privately track their applications to Hub opportunities (statuses with history, notes, a personal checklist, target date, reminders), optionally showing a status to their project team; curators publish news and policy summaries with sources, review dates, corrections and snapshots, which the AI Mentor may cite only while current.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| OPP-13 | Application tracker (status per opportunity, outcome) | S01, S02, S04 |
| AI-13 (news part) | "News and policy updates" (gap Q-26 — curator-managed `news_items`) | S03, S05 |
| SRS §5.1 | `applications` entity | S01 |
| LEG-05 | Summaries + links to sources | S03 |
| PRIV-01/02 | Tracker export/erasure | S02 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.10 | Saved listings, deadline rules, key-field change, registered sources and permitted use, 3-year hard delete | S01, S03 |
| P1.12 | Export/erase adapters; inactive-account policy | S02 |
| P1.13 | Admin metrics registry with suppression | S02 |
| P2.1 | `application_tracker`, `news` flags | all |
| P2.2 | Weekly digest sections | S03 |
| P2.7 | Reminders, quiet hours, "Deadline changed" | S02 |
| P2.10 | Disclaimer wording (PM0.4-S17), publish snapshots, out-of-date labels, sanitized Markdown | S03, S05 |
| P3.2 | Lab (team view of linked applications) | S02 |
| P1.9 / P1.14 | Search indexing, sitemaps | S03 |

**Your decisions for this phase (2026-10-19):**

- **Tracker:** track any Hub opportunity (tracking also saves it); statuses planning → in progress → submitted → outcome (accepted / rejected / waitlisted / unknown), freely movable with a timestamped status history; private notes ≤ 5,000 characters, optional personal checklist (≤ 20 items) and a personal target date; P2.7 deadline reminders apply to tracked listings, plus an optional reminder at the target date; owner-only (others 404); closed listings stay tracked; never shown to organizations or used for ranking; the tracker shows **"Deadline changed"** when a tracked listing's deadline changes (P2.7). **Admin impact evidence:** aggregated anonymous counts (tracked, submitted, accepted) shown only for groups of **at least 10 people**, never per user and never to organizations. Notes and checklist are exported and erased with the account. Backlog: tracking opportunities outside the Hub.
- **Sharing:** private by default; a user may link a tracked application to a project they belong to, so that project's team sees its **status only** in the Lab (notes stay private); the AI Mentor (R3) can read the user's own tracker only with AI personalization consent (P3.10); never individual data to organizations.
- **News and policy:** curators add items with their own summary ≤ 1,000 characters (no copied article text; LEG-05/P1.10 permitted-use rules), source name and official URL from a registered source (P1.10), published date, kind news/policy, country/sector tags; **policy items** show "Applies to: [country]", the same "not legal advice" note as legal resources (wording on the counsel list) and an expiry/review date — **expired items** are labelled "May be out of date" and drop out of the sitemap and digests; corrections after publishing show **"Updated [date]: [what changed]"**; a **snapshot on each publish/republish** (as for resources); public list and detail, indexable while current, in site search, filters by kind/country/sector; audited CRUD; optional weekly digest section (P2.2) for items matching the user's profile; **the AI Mentor may cite only current (non-expired) items, always with the official source link**.
- **Retention:** applications and notes kept until the user deletes them or their account (P1.12 inactive-account policy, if any, applies); exported and erased via P1.12; deletion asks for confirmation and offers a **10-second "Undo"**; a bulk **"Delete all closed applications"** action; if an opportunity is hard-deleted (P1.10, 3 years), the tracked application keeps a snapshot of **title, organization, deadline and source link only**.

**Out of scope:** external opportunities (backlog); organization-side application management; AI features (P3.10+).

**Phase dependants:** P3.11/P3.12 (AI reads tracker with consent; cites current news), P2.12-style R3 gate (impact metrics).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Tracker core → tracker integrations and privacy → news module → two web slices. TDD: owner-only access tests (second user → 404), status history, reminder scheduling with fake clock, suppression threshold, news publish rules and expiry.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.4-S01 | Application tracker core | P1.10, P2.1 | ~470 | Migration; track/untrack, statuses + history, notes, checklist, target date, project link, deadline-changed flag, snapshot on hard delete, delete and bulk delete. |
| PP3.4-S02 | Tracker integrations and privacy | S01, P2.7, P3.2 | ~380 | Reminders (deadline + target date), Lab team status view, AI read port (consent), admin aggregates (≥ 10), export/erase. |
| PP3.4-S03 | News and policy module | P1.10, P2.10 | ~490 | Migration; curator CRUD with registered sources, policy fields, expiry, corrections, snapshots, audit; public list/detail, search, sitemap, digest section, AI citation query. |
| PP3.4-S04 | Web application tracker | S01, S02 | ~450 | `ApplicationsPage`, status select with history, notes, checklist, target date, project link, delete with undo, bulk delete, "Track application" button. |
| PP3.4-S05 | Web news | S03 | ~420 | `NewsPage`, `NewsItemPage`, `NewsAdminPage` (editor, corrections, snapshots). |

---

## 4. Shared definitions

**Data model (`p3_4_applications_news`):**
- `applications`: `id`, `user_id`, `opportunity_id?` (FK set null on hard delete), `opportunity_snapshot` Json? (title, organization, deadline, source link — filled on hard delete), `status` `{ planning, in_progress, submitted, outcome }`, `outcome?` `{ accepted, rejected, waitlisted, unknown }`, `notes` (≤ 5,000), `target_date?`, `target_reminder` bool, `project_id?`, `deadline_changed_at?`, timestamps; UNIQUE (`user_id`, `opportunity_id`).
- `application_status_history`: `id`, `application_id`, `status`, `outcome?`, `changed_at`.
- `application_checklist_items`: `id`, `application_id`, `text` (≤ 200), `done` bool, `position` (≤ 20 per application).
- `news_items`: `id`, `slug`, `title`, `summary` (≤ 1,000, factual), `what_changed?` (≤ 500, neutral "Applies to / What changed" context — no commentary, A-1), `own_summary_confirmed_at`, `own_summary_confirmed_by` (A-3), `source_id` (P1.10 source), `source_url`, `published_at`, `kind` `{ news, policy }`, `applies_to_country?`, `expires_at?` (required for policy), `status` `{ draft, published, unpublished }`, `pending_changes` Json?, `version`, `created_by`, timestamps.
- `news_item_tags` (`kind` `{ country, sector }`, `code`); `news_item_corrections` (`id`, `news_item_id`, `note`, `corrected_at`, `corrected_by`); `news_item_snapshots` (`id`, `news_item_id`, `published_by`, `published_at`, `snapshot` Json).

**Error codes:** `404` (not owner), `409 ALREADY_TRACKED`, `422 CHECKLIST_LIMIT`, `422 PROJECT_NOT_MEMBER`, `422 PUBLISH_REQUIREMENTS_UNMET`, `409 EDIT_CONFLICT`.

---

## 5. Detailed slice specifications

### PP3.4-S01 — Application tracker core

**1. Identity**
- **Feature:** members track Hub opportunities (tracking also saves), move statuses with history and outcomes, keep private notes, a checklist and a target date, optionally link a project they belong to, see "Deadline changed", and delete applications (single with undo on the client, or bulk for closed listings); hard-deleted opportunities leave a minimal snapshot.
- **Value:** OPP-13; plan T1, T2.

**2. Traceability:** SRS OPP-13, §5.1; plan T1, T2; plan tests (status transitions; notes private — second user 404; closed opportunity remains tracked).

**3. Scope**
- **Included:** §4 tracker tables + classification; `application-tracker.service.ts`: `track(opportunityId)` (visible listing; also saves via P1.10 saved; 409 if tracked), `update(id, { status, outcome, notes, targetDate, targetReminder, projectId })` (owner; status changes append history; `outcome` only with status `outcome`; `projectId` must be a project the user belongs to → else 422), checklist CRUD (≤ 20 → 422), `delete(id)` (immediate; client delays the call for the 10-second undo — A-2), `bulkDeleteClosed()` (applications whose listing is closed or hard-deleted), `list(filters: status, outcome, closed)`; handler on `OpportunityKeyFieldsChanged` (deadline) → set `deadline_changed_at`; handler on opportunity hard delete (P1.12 job) → write `opportunity_snapshot` (title, organization, deadline, source link) and null the FK; routes `GET/POST /me/applications`, `PATCH/DELETE /me/applications/:id`, `POST /me/applications/bulk-delete-closed`, checklist sub-routes; flag `application_tracker`; owner-only (others 404).
- **Excluded:** reminders, team view, AI, metrics (S02).
- **Edge cases:** user leaves the linked project → link cleared (S02 handler); listing hidden by moderators → application stays, shows "Listing unavailable".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 80 |
| `application-tracker.service.ts` + repository | New | 170 |
| Checklist service | New | 60 |
| Routes + Zod | New | 100 |
| Event handlers (deadline change, hard delete snapshot) | New | 60 |
| **Total** | | **~470** |

**6. Steps:** service tests → service → checklist → routes → handlers.

**7. Testing plan:** `[OPP-13]` status transitions recorded in history; second user → 404; closed opportunity remains tracked; tracking saves the listing; duplicate → 409; 21st checklist item → 422; project not mine → 422; deadline change sets the flag; hard delete leaves the 4-field snapshot; bulk delete removes only closed; `[SEC-01]`.

**8. Acceptance criteria:** members track applications privately as decided.

**9. Dependencies:** P1.10, P1.12, P2.1. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.4-S02 — Tracker integrations and privacy

**1. Identity**
- **Feature:** deadline reminders cover tracked listings and an optional target-date reminder exists; a project team sees linked applications' status in the Lab (notes private); a consent-gated read port for the AI Mentor; anonymous admin impact counts shown only for groups of 10+; export and erasure.
- **Value:** OPP-13 integrations; your sharing and impact decisions.

**2. Traceability:** SRS OPP-13, PRIV-01/02, ADM-02 (impact metrics); P2.7, P3.2, P3.10 (consent), P1.13.

**3. Scope**
- **Included:** P2.7 reminder service: tracked applications schedule reminders like saved listings (one set per user/listing, no duplicates); target-date reminder `opportunity.application_target` at 08:00 user-local on the target date (quiet hours apply); "Deadline changed" reminder behaviour from P2.7 applies; Lab: `GET /projects/:id/lab/applications` (team members; linked applications with title, status, outcome, owner display name — never notes/checklist); handler clears `project_id` when the owner leaves the project; `TrackerQuery.forUser(userId, actor, { consent })` — returns data only when `actor = userId` context and the user's P3.10 AI personalization consent is granted (port defined now, used by P3.11/P3.12); P1.13 metrics `tracker.tracked`, `tracker.submitted`, `tracker.accepted` (counts of distinct users per month and per sector/country breakdown) with suppression **< 10 → hidden**; never exposed to organizations (ORG-03 excludes them); P1.12 adapters: export applications with history, notes, checklist, target date; erasure deletes everything for the user.
- **Excluded:** UI (S04; the Lab panel is a small addition in S04).
- **Edge cases:** user withdraws AI consent → port returns nothing immediately.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Reminder integration + target reminder | Modified/new | 100 |
| Lab team view endpoint + leave handler | New | 70 |
| `TrackerQuery` (consent-gated) | New | 50 |
| Metrics entries with ≥ 10 suppression | New | 80 |
| Privacy adapters | New | 80 |
| **Total** | | **~380** |

**6. Steps:** reminder tests (fake clock) → integration → Lab view → query → metrics → privacy.

**7. Testing plan:** tracked listing gets 7 d/1 d reminders once (no duplicate with saved); target-date reminder at 08:00 local respecting quiet hours; team member sees status but not notes; non-member 404; leaving the project clears the link; `TrackerQuery` empty without consent; metrics hidden below 10; export/erase contents.

**8. Acceptance criteria:** integrations respect privacy and the 10-person threshold.

**9. Dependencies:** S01, P2.7, P3.2, P1.13, P1.12, P3.10 (consent flag — stubbed until built). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.4-S03 — News and policy module

**1. Identity**
- **Feature:** curators create news and policy items (own summary, registered source URL, tags, policy "applies to", expiry and disclaimer), publish with snapshots, record visible corrections, and manage drafts with a version check; the public sees current items in a list, detail pages, search and the sitemap; expired policy items are labelled and excluded from the sitemap and digests; the weekly digest can include matching items; a query returns only current items for AI citation.
- **Value:** AI-13 (news part, Q-26); LEG-05; plan T3.

**2. Traceability:** SRS AI-13, LEG-05; plan T3; plan test "news CRUD only for curators"; Q-26.

**3. Scope**
- **Included:** §4 news tables; `news.service.ts` (curator/admin; create draft; edits to published items kept as `pending_changes` until republish (P2.10 pattern); `version` check; publish requirements: title, summary ≤ 1,000, `source_id` registered with `permitted_use ≠ unknown/not_permitted` and URL on its domains, published date, kind; policy → `applies_to_country` and `expires_at` required; summary is the curator's own words — no automatic copy check; publishing requires the curator to tick "I wrote this summary myself" (recorded with user and time — A-3); no commentary field, only the neutral `what_changed` field (A-1); snapshot on publish/republish; `addCorrection(note)` on republish of a published item → "Updated [date]: [note]" shown; unpublish; audit every action); public `GET /news?kind=&country=&sector=&showOlder=&cursor=` (published; current first; expired policy items listed with "May be out of date"; items older than 12 months hidden from the default list unless `showOlder=1`, but still reachable by link and search — A-4), `GET /news/:slug` (disclaimer for policy items: PM0.4-S17 wording), search indexing (P1.9 `entity_type = news`; expired ranked lower), sitemap includes current items only; edge `noindex` for expired; P2.2 weekly digest section: up to 3 current items matching profile country/sector (expired and items older than 12 months never); `NewsQuery.currentForCitation(filters)` (published, not expired, with source URL) for P3.11; flag `news`.
- **Excluded:** UI (S05).
- **Edge cases:** source becomes not permitted → items unpublished automatically (P1.10 rule extended), curators notified.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration | New | 60 |
| `news.service.ts` (+ snapshots, corrections, pending changes) | New | 170 |
| Curator routes + public routes + Zod | New | 120 |
| Search/sitemap/edge + digest section | Modified | 90 |
| `NewsQuery`, source-permission handler | New | 50 |
| **Total** | | **~490** |

**6. Steps:** publish-rule tests → service → routes → expiry/labels → search/sitemap → digest → query.

**7. Testing plan:** news CRUD only for curators (member 403); publish without registered source → 422; policy without expiry/applies-to → 422; republish adds snapshot and the "Updated" line; expired policy labelled, out of sitemap and digest, noindex; `NewsQuery` excludes expired; source not permitted → unpublished; edits to published items invisible until republish; stale save → 409.

**8. Acceptance criteria:** news and policy items are curated, sourced, honest about freshness and safe for AI citation.

**9. Dependencies:** P1.10, P2.10, P1.9, P1.14, P2.2. **Unresolved:** A-1, A-3, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.4-S04 — Web application tracker

**1. Identity**
- **Feature:** a "Track application" button on listings and saved items; an Applications page grouped by status with filters; a detail drawer with status/outcome select, history, notes, checklist, target date and reminder toggle, project link, "Deadline changed" badge; delete with confirmation and a 10-second undo; bulk delete of closed applications; a Lab panel showing team-linked application statuses.
- **Value:** OPP-13 in the UI; plan T4 (tracker part).

**2. Traceability:** SRS OPP-13; plan T4; files `ApplicationsPage`, `ApplicationStatusSelect`.

**3. Scope**
- **Included:** `TrackButton` on opportunity detail, cards and saved list (`useFlag('application_tracker')`); `ApplicationsPage` (`/me/applications`; columns or grouped list by status; filters status/outcome/closed; cards with listing title, organization, deadline with "Closed"/"Deadline changed" badges; snapshot display for deleted listings); `ApplicationDrawer` (`ApplicationStatusSelect`, outcome select, status history timeline, notes textarea with counter, checklist (≤ 20, reorder), target date picker with reminder toggle, project link select (own projects), delete with confirm → 10-second undo toast then API call); "Delete all closed applications" with confirmation; Lab panel "Team applications" (status only); strings (en/am).
- **Excluded:** news UI (S05).
- **Edge cases:** leaving or closing the page within the undo window → the delete is sent on page close (`navigator.sendBeacon`/`keepalive` fetch) (A-2); offline → read-only (P3.1 cache doesn't include tracker — A-5).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `TrackButton` + integrations | New/modified | 50 |
| `ApplicationsPage.tsx` | New | 130 |
| `ApplicationDrawer.tsx` (+ status select, history, checklist) | New | 170 |
| Undo toast + bulk delete | New | 40 |
| Lab panel, hooks, strings | New | 60 |
| **Total** | | **~450** |

**6. Steps:** component tests → button → page → drawer → undo/bulk → Lab panel → E2E.

**7. Testing plan:** E2E — track a listing → move to submitted → outcome accepted; notes saved; second user can't open it (404 page); undo within 10 s restores; bulk delete closed; team member sees status in the Lab; axe passes.

**8. Acceptance criteria:** members manage their applications easily and privately.

**9. Dependencies:** S01, S02, P1.10 web, P3.2 web. **Unresolved:** A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.4-S05 — Web news

**1. Identity**
- **Feature:** a public News page with filters and current/expired states, item pages with source, "Applies to", disclaimer and corrections, and a curator editor with publish requirements, pending-changes banner, corrections and a snapshots list.
- **Value:** AI-13 news in the UI; plan T4 (news part).

**2. Traceability:** SRS AI-13, LEG-05; plan T4; files `NewsPage`, `NewsAdminPage`.

**3. Scope**
- **Included:** `NewsPage` (`/news`; filters kind/country/sector and "Show older" (items over 12 months); cards with source, date, kind; "May be out of date" label); `NewsItemPage` (`/news/:slug`; factual summary, neutral "What changed" block when present, source link "Read on the official source", "Applies to", disclaimer for policy, "Updated [date]: …" lines); nav entry (More menu, `flag: 'news'` — A-6); `NewsAdminPage` (curator list with status/expiry filters; editor with source picker (registered sources), summary counter with the reminder to write it in your own words, neutral "What changed" field, required "I wrote this summary myself" checkbox, tags, policy fields, publish requirements list, "Unpublished changes" with Republish + correction note prompt, snapshots list read-only, version-check conflict handling keeping text); strings (en/am).
- **Excluded:** digest rendering (S03, email).
- **Edge cases:** no items → empty state; long summaries capped.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `NewsPage.tsx` + cards | New | 90 |
| `NewsItemPage.tsx` | New | 80 |
| `NewsAdminPage.tsx` (+ editor, corrections, snapshots) | New | 190 |
| Nav, hooks, strings | Modified | 60 |
| **Total** | | **~420** |

**6. Steps:** component tests → list → item → admin editor → E2E.

**7. Testing plan:** E2E — curator publishes a policy item with expiry → visible with disclaimer; republish with correction shows the "Updated" line; after expiry (fake clock) labelled; member can't open the admin page; axe passes.

**8. Acceptance criteria:** news is browsable and curators manage it as decided.

**9. Dependencies:** S03, P2.10 web. **Unresolved:** A-6.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S04
S03 ──────────▶ S05
```

**Order:** S01 and S03 in parallel → S02 → S04 and S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| OPP-13 | S01, S02, S04 | transitions; second user 404; closed stays tracked |
| AI-13 (news) | S03, S05 | curator-only CRUD; expiry; citation query |
| LEG-05 | S03 | registered sources, own summaries |
| PRIV-01/02 | S02 | export/erase |

| Plan task | Slice(s) |
|---|---|
| T1 | S01, S03 |
| T2 | S01 |
| T3 | S03 |
| T4 | S04, S05 |
| T5 | S01, S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `TrackerQuery` (consent-gated) | S02 | P3.11/P3.12 AI |
| Tracker impact metrics (≥ 10 suppression) | S02 | R3 gate evidence; never ORG-03 |
| `NewsQuery.currentForCitation` | S03 | P3.11 AI citations |
| News snapshots and corrections | S03 | — |

**Boundaries / backlog:** track opportunities outside the Hub (backlog); AI citations only of current news with source links (P3.11); policy disclaimer wording reuses PM0.4-S17 (extended to policy news).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~380 | Yes |
| S03 | ~490 | Yes |
| S04 | ~450 | Yes |
| S05 | ~420 | Yes |
| **Total** | **~2,210** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: tracker scope (statuses + history, notes, checklist, target date, reminders, deadline-changed flag), owner-only, admin impact counts only for groups ≥ 10, export/erase, outside-Hub tracking backlog.
- D-b: private by default; optional project link showing status to the team; AI access only with consent; never to organizations.
- D-c: curated news/policy with registered sources, policy disclaimer and "Applies to", expiry labels and sitemap/digest exclusion, visible corrections, publish snapshots, AI cites only current items with source links.
- D-d: retention with the account, confirmation + 10-second undo, bulk delete of closed, minimal snapshot on hard delete, inactive-account policy applies.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-058 to D-060 (Q-26 marked resolved). **M0.4:** PM0.4-S17 extended to policy news items.

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** no curator commentary in R3 — factual summaries only; a neutral "Applies to / What changed" field provides context.
- **A-2 (confirmed):** closing the page within the 10 seconds still deletes; the delete is sent when the page closes.
- **A-3 (confirmed, extended):** no automatic copy check; the editor shows the reminder and the curator ticks "I wrote this summary myself" before publishing (recorded).
- **A-4 (confirmed, extended):** expired policy items stay listed with the label; news items don't expire; items older than 12 months are hidden from the default list ("Show older" filter) and dropped from digests, but stay reachable by link and search.
- **A-5 (confirmed):** no offline tracker in R3.
- **A-6 (confirmed):** News in the "More" menu.

**Risks:**
- **R-1:** stale policy information; expiry dates, labels and AI exclusion mitigate.
- **R-2:** small-group re-identification in impact metrics; the ≥ 10 threshold mitigates.

**Gaps:** external opportunity tracking (backlog).

**Unresolved questions:** none. A-1 to A-6 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T5 mapped | Yes (§7) |
| Plan tests mapped | Yes (S01, S03) |
| OPP-13, AI-13 (news), LEG-05 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-058 – D-060; PM0.4-S17 extended) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
