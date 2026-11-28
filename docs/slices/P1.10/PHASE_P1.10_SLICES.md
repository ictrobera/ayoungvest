# Phase P1.10 — Opportunity Hub and curation: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.10 — Opportunity Hub and curation" (tasks T1–T10), with §1.4, §2.1–§2.5, §2.6, §2.7, §12, §13.3 (Q-13, Q-14).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.9/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.10-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** complete and live (D-445; API PR #84, web PR #85). A-1 to A-9 confirmed by the founder on 2026-11-22. S01 is split in two: **S01a** (vocabularies, contracts, migration, seed templates) and **S01b** (the domain rules: deadlines and time zones, source URLs and domains, publish rules, key-field changes, field views).

**PP1.10-S01a (2026-11-22, branch `slice/pp1.10-s01a`):**
- Vocab `opportunityTypes` (10), `geographyRegions` (11, A-1), `checkMethods` (4) with English labels; `isGeographyCode` (region lowercase or ISO country uppercase).
- `limits.opportunity` (description 1,500, full text 10,000, long text 3,000, URL 2,048, list caps, source limits).
- `schemas/opportunities.ts`: statuses, verification, review states, permitted uses, spot-check results; `UNCONFIRMABLE_FIELDS`; `opportunityFieldsSchema` (OPP-01 shape, exactly one of deadline + zone and rolling; empty optional text = null for "Not stated by source"); `localDeadlineSchema` (date or date and time, no offset); `timeZoneSchema` (IANA Region/City or UTC: `Intl` alone accepts "EAT" and offsets); `opportunitySourceSchema` and `sourceDomainSchema`; `FieldView`.
- Migration `0013_p1_10_opportunities` (generated): sources, source domains (domain is the key: one source per domain, A-3), opportunities, verifications, tags (geography, sector, stage), saved; `SearchEntityType` gains `opportunity` (indexed in S04). Curator ids are plain columns (records stay when an account goes, P1.12); a source with listings can't be deleted; a listing takes its tags, verifications and saves; an account takes its saves. No CHECK constraints (none in the repo); the rules are in S01b's domain.
- Seed templates for the founder and colleagues: `apps/api/prisma/seed/opportunities.template.csv`, `opportunity-sources.template.csv` and the guide `docs/runbooks/opportunity-seed-guide.md`. Change from the plan: no `date_only` column; a deadline without a time means the end of that day. Added `check_method`, `check_note` (A-6) and `collected_by`.
- Tests: shared schema and vocab tests; `opportunities.schema.test.ts` (6, PostgreSQL). Production lines: about 460 hand-written plus 165 generated SQL.
- New English labels approved by the founder ("aac", D-192): the 10 types, 11 regions, 4 check methods. Committed `582d602` (D-423).

**PP1.10-S01b (2026-11-22, branch `slice/pp1.10-s01b`, stacked on S01a):** domain rules in `apps/api/src/modules/opportunities/domain/`: `deadline.ts` (`toUtcInstant`, `localDate`, `isOpen`, `deadlineLabel`: rolling, closed, deadline unconfirmed, closes in hours with a `today` flag, days left in the viewer's calendar), `source-url.ts` (`normalizeSourceUrl`, `domainMatches`, `hostOf`), `publish-rules.ts` (`checkPublish` lists every problem; `descriptionLimit`), `key-fields.ts` (`isKeyFieldChange`), `not-stated.ts` (`fieldView`). 33 unit tests (Addis Ababa, Nairobi, London and New York across DST, a skipped wall time, look-alike domains). About 280 production lines. The module index and its registration come with S02, the first routes. Committed `c615836` (D-424).

**PP1.10-S02a (2026-11-22, branch `slice/pp1.10-s02`, D-424):** S02 split (~650 by the API overrun rule): S02a here, S02b publish, close, archive, hide and unhide with events. `POST/PATCH /curation/opportunities` (every field each time, `{ fields, duplicateOverrideReason? }`), `GET /curation/opportunities` (status, verification, review state, hidden, stale = open and not checked for 30 days, q on title and organization; newest change first, 50 a page), `GET /curation/opportunities/:id`, `POST …/:id/mark-checked`; curators and admins only. Duplicate check on the normalized source URL among open and draft listings, on create and when the URL changes (409 with matches; a reason of 5–300 characters saves anyway, kept as the audit entry's reason with `duplicateOf`). An unknown `sourceId` is 422; registration and domain match are checked at publishing (S02b). Audit actions have three parts (the audit service requires it). `toLocalDeadline` returns the deadline as entered. 19 integration tests (`opportunities.curation.test.ts`). About 620 code lines without comments and blanks (710 raw): over 500, kept as one slice by the founder's choice; the three error texts approved ("aac", D-424). Committed `be20d30`.

**PP1.10-S02b (2026-11-22, branch `slice/pp1.10-s02b`, D-425):** `listing-lifecycle.service.ts` and `lifecycle.routes.ts`: publish (draft → open after the publish rules and a deadline still ahead), close (open → closed with `closedAt`), archive (draft, open or closed → archived), hide and unhide with a required reason; wrong state → 409; audited as `opportunity.listing.publish` / `.close` / `.archive` / `.hide` / `.unhide` with `from`; four events for S04. 14 integration tests (`opportunities.lifecycle.test.ts`). About 220 code lines. Committed `bcdb9a3`.

**PP1.10-S03a (2026-11-22, branch `slice/pp1.10-s03`, D-426):** S03 split (~570): S03a the sources register here, S03b verification. `sources.service.ts`, `prisma-source.repository.ts`, `sources.routes.ts`, `notifications.ts` (target resolver for `opportunity_source`, curators and admins only; the not-permitted notification to the other curators). One source per domain; not permitted unpublishes open listings in the same transaction; switching back republishes nothing (A-9). 6 integration tests (`opportunities.sources.test.ts`). About 340 code lines. Committed `c6c0e57`.

**PP1.10-S03b (2026-11-22, branch `slice/pp1.10-s03b`, D-427):** `verification.service.ts`, `prisma-verification.repository.ts`, `verification.routes.ts`; config `REQUIRE_SECOND_CURATOR` (default false, in `.env.example`). Verify with method and note (kept; latest date on the listing; also counts as checked), unverify with a reason, admin list by curator and spot checks. 8 integration tests (`opportunities.verification.test.ts`, with a second app built with the setting on). About 400 code lines. **S03 complete.** Committed `8b8bca6`.

**PP1.10-S04a (2026-11-22, branch `slice/pp1.10-s04`, D-428):** S04 split (~675): S04a here; S04b saved, preference, picks, close job. `hub.service.ts` (index, search, detail, mapping), `opportunity-search.pg.ts` (+ `.mysql.md`), `hub.routes.ts`; outbox handlers on seven listing events; `OpportunityUpdated` on edits; the worker now wires the S03a notification. Geography filters match exact codes (a country filter doesn't yet include regions or Global: to decide with S06). 9 integration tests (`opportunities.public.test.ts`). About 420 code lines. Committed `472d81e`.

**PP1.10-S04b (2026-11-22, branch `slice/pp1.10-s04b`, D-429):** `saved.service.ts` (saved, preference, picks), `prisma-saved.repository.ts`, `saved.routes.ts`, job `jobs/opportunities-close.ts` (every 15 minutes) with `closeExpired` in the lifecycle service; the P1.8 picks now come from the Hub. 7 integration tests (`opportunities.saved.test.ts`). About 295 code lines. Committed `7f37208`.

**PP1.10-S05a (2026-11-22, branch `slice/pp1.10-s05`, D-430, D-431):** S05 split: S05a the import here, S05b previews and the sitemap. `application/import.service.ts` (`planImport`, `commitImport`), `scripts/opportunities-import.ts`, factory `opportunityImport`; csv-parse 7.0.3 (devDependency, exact). Operator steps in the seed guide §5. 3 integration tests (`opportunities.import.test.ts`). About 317 code lines. Committed `4c42433`.

**PP1.10-S05b (2026-11-22, branch `slice/pp1.10-s05b`, D-432):** `application/meta.service.ts`, `http/meta.routes.ts`; edge `opportunityPage` and `opportunitiesSitemap` (the tag helper now supports "tags but noindex"); `functions/opportunities/[id].ts`, `functions/sitemap-opportunities.xml.ts`; `_routes.json`. 4 integration tests (`opportunities.meta.test.ts`) and 4 edge tests. About 300 code lines. **The P1.10 API is complete** (S01a–S05b); next the web slices S06–S09. Committed `e239e09`; opened as PR #84 (D-433).

**PP1.10-S06a (2026-11-22, branch `slice/pp1.10-s06`, D-434):** S06 split (~650): S06a the Hub list here, S06b the card labels and the include-unverified toggle. `features/opportunities/`: `opportunity-filters.ts`, `api.ts`, `pages/OpportunitiesPage.tsx`, `components/OpportunityFilters.tsx`, `components/OpportunityCard.tsx` (with `useDeadlineText`); `opportunities.json`; route, query keys, `opportunityPath`; the test setup loads the new namespace. 10 component tests (`opportunities.test.tsx`). About 440 lines with texts. Committed `a4a8f00`.

**PP1.10-S06b (2026-11-22, branch `slice/pp1.10-s06b`, D-436):** `components/ListingLabels.tsx` (labels shared with S07), `components/IncludeUnverifiedToggle.tsx`, the card with every label, preference calls and key. 16 component tests in all. About 250 lines. Committed `957d584`.

**PP1.10-S07a (2026-11-22, branch `slice/pp1.10-s07`, D-437):** S07 split: S07a here, S07b the Saved page, the Preferences toggle and the empty-feed E2E. `pages/OpportunityPage.tsx`, `components/SaveButton.tsx`, route `/opportunities/:id`, listing and saved-list calls and keys; e2e seed listings; `e2e/opportunity-save.spec.ts`. 6 component tests (`opportunity-page.test.tsx`). About 250 lines. Committed `a8b2d6f`.

**PP1.10-S07b (2026-11-22, branch `slice/pp1.10-s07b`, D-438):** `pages/SavedOpportunitiesPage.tsx` (route behind sign-in), the Hub's "Saved opportunities" link, the toggle in `PreferencesPage`, opportunity picks in `EmptyFeedPicks`; e2e seed account `picks` and "E2E Farm Training"; `e2e/empty-feed-opportunities.spec.ts`. 2 component tests (`saved-page.test.tsx`). About 150 lines. **S07 complete.** Committed `d26730d`.

**PP1.10-S08a (2026-11-23, branch `slice/pp1.10-s08`, D-439):** S08 split in three (~800): S08a the section and the list here; S08b the form; S08c the actions, inline sources and the E2E. `features/admin/curation/{api.ts, pages/CurationListPage.tsx}`, section on (`CURATION_ROLES`), route, key, `admin:curation` texts; section, router and admin-shell E2E tests list Opportunities. 2 component tests (`curation-list.test.tsx`). About 300 lines. Committed `4528049`.

**PP1.10-S08b (2026-11-23, branch `slice/pp1.10-s08b`, D-440):** `listing-form.ts` (values ↔ contract, the API schema as the check, error paths), `components/ListingForm.tsx`, `pages/CurationEditPage.tsx` (create and edit, duplicate warning with reason, server field errors), routes and keys. 11 tests. 762 production lines: kept as one slice by the founder (D-440 exception); future form slices to be planned at realistic sizes. Committed `ade7eb0`.

**PP1.10-S08c (2026-11-23, branch `slice/pp1.10-s08c`, D-441):** `components/LifecycleActions.tsx`, `components/InlineSourceDialog.tsx`, wiring in `CurationEditPage` and `ListingForm`, lifecycle and source calls; `e2e/admin/curation.spec.ts`. 5 component tests (`curation-actions.test.tsx`). About 395 lines. **S08 complete.** Committed `a986042`.

**PP1.10-S09a (2026-11-23, branch `slice/pp1.10-s09`, D-442):** S09 split up front (S09a Sources page, S09b verify and unverify, S09c Verifications admin). `pages/SourcesPage.tsx`, `components/SourceDialog.tsx` (was InlineSourceDialog; adds editing and the not-permitted confirmation), `updateSource`, route before `/:id`, console section "Sources". 2 component tests (`sources-page.test.tsx`). About 215 lines. Committed `3e83fb9`.

**PP1.10-S09b (2026-11-23, branch `slice/pp1.10-s09b`, D-443):** `components/VerificationActions.tsx` on the edit page, verify and unverify calls; the curator E2E verifies. 3 component tests (`verification.test.tsx`). About 180 lines. Committed `8ad92d4`.

**PP1.10-S09c (2026-11-23, branch `slice/pp1.10-s09c`, D-444):** `pages/VerificationsPage.tsx` with the spot-check dialog, admin-only route and section, calls and key; the curator E2E spot-checks. 3 component tests (`verifications-page.test.tsx`). About 240 lines. **S09 complete: P1.10 complete in code** (API S01a–S05b merged as PR #84; web S06a–S09c to one PR).

---

## 1. Phase P1.10 scope summary

**Objective (from the plan, refined by your decisions):** curators create and maintain opportunity listings tied to registered sources, with every OPP-01 field, a "last checked" date, explicit verification (method + note), honest labelling of missing ("Not stated by source") and unconfirmed ("Unconfirmed — check the source") values, and duplicate warnings. Listings close automatically within 1 hour of their deadline (UTC instant). Visitors and members search and filter listings; verified listings rank above unverified ones; signed-in users save listings and see days remaining. Open, verified listings are indexable with link previews. At least 150 seed listings are imported. The hooks for P1.11's report rules are in place.

**Commitments from earlier phases fulfilled here:**
- **P1.8:** implement `OpportunityPicksQuery` — "up to 3 open, verified listings matching the member's sectors, soonest deadline first, excluding expired ones" — with a test and an E2E check that the empty feed shows them once the Hub has data (extended by your decisions: `include_unverified` preference; never hidden or "Under review" listings; unconfirmed deadlines don't drive "soonest deadline").
- **P1.9:** reuse `search_documents` (`entity_type = opportunity`), normalization, rate-limit tiers and the shared filter components.
- **M0.4:** seed files `apps/api/prisma/seed/opportunities.csv` and `opportunity-sources.csv` (PM0.4-S10), vocabularies (PM0.4-S12).

**Requirements in scope:**

| SRS ID | Text (Edited SRS, abridged) | P1.10 part |
|---|---|---|
| OPP-01 | Curator creates a listing with required fields; stores optional ones | Model, curation form, validation |
| OPP-02 | "Last checked" date recorded and shown | Mark checked, display |
| OPP-03 | Close within 1 hour of deadline; remove from default results; keep record and source link | Query rule + 15-minute job |
| OPP-04 | Missing or unconfirmed fields labelled, never blank or guessed | "Not stated by source" / "Unconfirmed — check the source" |
| OPP-05 | Search and filter by type, sector, country, stage, deadline window, status | Public search (visitors too) |
| OPP-06 | Signed-in users save listings; Saved list with days remaining | Saved |
| OPP-07 (hooks only) | Reports → curator queue; "under review" after 3 reports | `review_state`, hidden flag, demotion, exclusions, curator hide/unhide; report flow in P1.11 |
| C-6, LEG-05 | Only permitted sources; summaries with links | Sources register with domains and permitted use; description limits |
| A-5 | ≥ 150 accurate listings | Import CLI; staging import (blocked by M0.4 data) |

**Your decisions for this phase (2026-10-17):**

- **Verification labels:** both verified and unverified listings are public, clearly labelled ("Verified by curators on <date>" / "Not yet verified — check the official source before applying."). Every listing needs an official source URL to be publishable. At equal relevance verified ranks above unverified; a "Verified only" filter exists. Unverified listings are excluded from empty-feed picks (P1.8), alerts (R2) and AI Mentor recommendations (R3) unless the user enables "Include unverified". Tests for labels, filter, ranking and exclusions.
- **Report rules (built in P1.11, hooks here):** tiered — every report queues (scam/fraud urgent); 3 distinct reporters → "Under review" badge and demotion; instant hide on a single scam/fraud report only when the listing is unverified **and** the reporter is a verified account in good standing (not restricted, older than 7 days, config); verified listings are never auto-hidden; limits 1 report per user per listing and 10 per user per day (config); rejected reports count against the reporter and feed P1.11's abuse list; curators hide/unhide manually with a reason; everything audited. **SRS change note required for OPP-07** (instant-hide rule).
- **Unconfirmed values:** shown with an "Unconfirmed — check the source" tag on every surface (card, detail, OG/share text); missing values show "Not stated by source". Unconfirmed deadlines show "Deadline unconfirmed", don't trigger reminders/alerts and don't drive "closing soon" sorting. The AI Mentor must say "unconfirmed" when citing such a value (P3 commitment). Marking a field unconfirmed/confirmed is audited. Tests for every surface, the exclusions and the AI wording (the latter in P3).
- **Deadlines and timezones:** stored as a UTC instant + the source IANA timezone; date-only deadlines are stored as 23:59:59 in the source timezone and shown as "30 Nov 2026 (end of day, EAT)"; display shows the source timezone plus the viewer's local time when different; days remaining are calendar days in the viewer's timezone ("Closes today", "1 day left", "N days left", "Closed", and "Closes in X hours" under 24 hours); server jobs (auto-close, reminders, "closing soon") use only the UTC instant; Ethiopian calendar is a display layer only. Tests for date-only, DST viewer zones (e.g. Europe/London), under-24-hour display and Ethiopian rendering.
- **Duplicates: warn on the same normalized source URL** (lowercase host, strip `www.`, trailing slash, fragment and tracking params `utm_*`, `fbclid`, `gclid`; keep other params) among open and draft listings only; the warning lists matches; saving anyway requires a short reason stored in the audit log; the import dry run flags matches against existing listings and within the file; title-similarity de-dup stays with OPP-12 (R3).
- **"Include unverified" preference** (`user_preferences.include_unverified`, default off) shown on the Opportunities page and in Preferences with helper text; search always shows both; "Verified only" is a per-search filter; the preference affects only picks (now), alerts (R2) and AI (R3); visitors and new users get verified only; hidden or "Under review" listings are never used in picks, alerts or AI even with the preference on; changes take effect immediately (picks cache invalidated).
- **Registered sources required:** a source is an organization/website with one or more domains; a listing's source URL must match one of its source's domains; publishing requires `permitted_use ≠ unknown` (drafts may have unknown); curators can register a source inline (audited); description ≤ 1,500 characters unless the source permits full text, always with "Read the full details on the official source"; changing a source to "not permitted" unpublishes its listings automatically, notifies curators and is audited; the import rejects rows with unregistered sources or non-matching domains.
- **Verification by any curator or admin, audited:** a check method (official source page / contacted organization / partner-submitted / other) and a short note are required; editing a key field (deadline, eligibility, amount/benefit, source URL, organization) after verification resets to unverified; minor edits don't; the label uses the latest verification date; config `require_second_curator` (default false) prevents verifying a listing you created or last edited; an admin view lists verifications by curator with a spot-check action (pass/fail, audited).
- **Indexing and previews (edge middleware):** indexable only when open **and** verified **and** not "Under review" (included in a daily sitemap); open unverified listings are `noindex` but keep previews ("Not yet verified"); closed and "Under review" listings are `noindex` without rich previews (the page shows "Closed" / the badge); hidden and draft listings return the generic response; previews show title, organization, type, deadline (with "Unconfirmed" when applicable) and the verification label, with the description truncated to 200 characters and respecting `permitted_use`; canonical URL `/opportunities/:id`; robots meta updates immediately when state changes.

**Cross-phase commitments recorded (see §8):**
- **P1.11:** implement the opportunity report rules exactly, with the tests listed, using the P1.10 hooks (`review_state`, hidden flag, demotion, exclusions, curator hide/unhide); SRS change note for OPP-07.
- **P2.7 (alerts):** exclude unconfirmed deadlines, unverified listings (unless `include_unverified`), hidden and "Under review" listings.
- **P3.11/P3.12 (AI Mentor):** exclude unverified (unless preference), hidden and "Under review" listings; state "unconfirmed" when citing an unconfirmed value; test the citation wording.

**Out of scope:** the report flow (P1.11), recheck reminders and personalization/alerts (P2.7), organization submissions (P2.8), import feeds (P3.5), application tracker (P3.4), AI retrieval (P3.11).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; model and rules first; curation split into listing workflow vs sources + verification; public hub API (search, detail, saved, picks, expiry) separate from import and previews; web split into list, detail + saved, curator listing form, and sources/verification admin. TDD: unit tests for deadline/time-zone math, URL normalization and domain match, key-field change detection, not-stated/unconfirmed mapping, ranking; integration tests per endpoint with `[SEC-01] authorization` (curator, admin, member, visitor); E2E for UC-04 and the empty-feed picks.

**LOC methodology** (unchanged). All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,fixtures <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.10-S01 | Opportunity model, vocabularies and rules | P1.2, P1.3, P1.9 | ~470 | Vocab, schemas, migration (sources + domains, listings, verification log, tags, saved), deadline/time-zone rules, URL normalization, publish and key-field rules, not-stated/unconfirmed mapping. |
| PP1.10-S02 | Curation listing workflow API | S01 | ~430 | Create/update with duplicate warning + reason, unconfirmed toggles, mark checked, publish/close/archive, hide/unhide, curation list, all audited. |
| PP1.10-S03 | Sources register and verification API | S01, S02 | ~380 | Sources CRUD + inline + domains + permitted use + auto-unpublish; verify with method/note, reset on key edits, second-curator flag, verifications list + spot-check. |
| PP1.10-S04 | Public hub API, saved, picks and expiry | S01–S03 | ~450 | Search with filters and verified-first ranking, detail, saved with days remaining, `include_unverified` preference, `OpportunityPicksQuery`, 15-minute close job. |
| PP1.10-S05 | Seed import, previews and sitemap | S03, S04 | ~330 | CSV import CLI (dry run, duplicate and source checks), meta endpoint + edge OG/robots rules, daily sitemap. |
| PP1.10-S06 | Web opportunities list | S04 | ~380 | `/opportunities` with filters, verified-only, include-unverified toggle, cards with labels, badges, deadlines, unconfirmed tags. |
| PP1.10-S07 | Web opportunity detail, saved list and preference | S04, S06 | ~360 | Detail page (sections, Not stated / Unconfirmed, source link, Closed banner), save button, Saved list with days remaining, Preferences toggle. |
| PP1.10-S08 | Web curator listing console | S02, S03 | ~470 | Curation list (filters incl. stale, under review, hidden), listing form with unconfirmed toggles, duplicate warning + reason, inline source registration, lifecycle actions. |
| PP1.10-S09 | Web sources and verification admin | S03, S08 | ~330 | Sources page, verify dialog (method + note), admin verifications list with spot-check. |
| | **Total** | | **~3,600** | All nine in range. |

---

## 4. Detailed slice specifications

### PP1.10-S01 — Opportunity model, vocabularies and rules

**1. Identity**
- **Feature:** the data model and pure rules for the Hub: opportunity types and geographies vocabularies; shared schemas; the migration for sources (with domains and permitted use), listings (incl. verification, hidden, review state, unconfirmed fields, date-only deadlines), verifications log, tags and saved items; deadline and time-zone rules; source URL normalization and domain matching; publish rules; key-field change detection; and the not-stated/unconfirmed mapping.
- **Value:** OPP-01–04 and C-6/LEG-05 enforced in one place.

**2. Traceability**
- **SRS:** OPP-01, OPP-02, OPP-03, OPP-04, OPP-06, C-6, LEG-05.
- **Plan tasks:** T1 (vocabs, schemas, CSV template), T2 (migration), T3 (deadline evaluation, time zones, `daysRemaining`, not-stated mapping; unit tests for DST-free and DST zones, `Africa/Addis_Ababa`, rolling).
- **Inherited acceptance:** T3 unit tests.

**3. Scope**
- **Included:**
  - **Vocab:** `opportunityTypes` (`grant`, `competition`, `accelerator`, `incubator`, `training`, `tender`, `research_call`, `fellowship`, `event`, `program`), `geographies` (ISO countries + `global` + regions `africa`, `east_africa`, `west_africa`, `north_africa`, `southern_africa`, `central_africa`, `europe`, `asia`, `americas`, `middle_east` — A-1); sectors and stages reused (P1.3, P1.6); check methods (`official_source_page`, `contacted_organization`, `partner_submitted`, `other`); labels.
  - **CSV template** `apps/api/prisma/seed/opportunities.template.csv` (columns = OPP-01 fields + `source_name`, `deadline_timezone`, `date_only`, `unconfirmed_fields`, `verification_status`, `last_checked_at`; multi-values with `|`).
  - **Migration `p1_10_opportunities`:**
    - `opportunity_sources`: `id`, `name`, `permittedUse { link_and_summary, full_text_permitted, unknown, not_permitted }`, `termsUrl?`, `termsNote?`, `termsCheckedAt?`, `createdBy`, `createdAt`, `updatedAt`.
    - `opportunity_source_domains`: (`sourceId`, `domain`) PK; index (`domain`).
    - `opportunities`: `id`, `title`, `organizationName`, `organizationId?` (P2.8), `type`, `sourceId?` (required to publish), `sourceUrl`, `sourceUrlNormalized`, `applicationUrl?`, `description?`, `eligibility?`, `benefits?`, `requirements?`, `deadlineAt?` (UTC), `deadlineTimezone?`, `deadlineDateOnly` (bool), `isRolling`, `publicationDate?`, `verificationStatus { verified, unverified }`, `verifiedAt?`, `verifiedBy?`, `status { draft, open, closed, archived }`, `reviewState { normal, under_review }`, `hidden` (bool), `hiddenReason?`, `hiddenAt?`, `hiddenBy?`, `unconfirmedFields` (Json array), `lastCheckedAt`, `lastCheckedBy`, `closedAt?`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt`; indexes (`status`, `deadlineAt`), (`type`), (`sourceUrlNormalized`, `status`), (`hidden`, `reviewState`).
    - `opportunity_verifications`: `id`, `opportunityId`, `curatorId`, `method`, `note`, `createdAt`, `spotCheckResult? { pass, fail }`, `spotCheckedBy?`, `spotCheckedAt?`.
    - `opportunity_tags` (`opportunityId`, `kind { geography, sector, stage }`, `code`) PK; index (`kind`, `code`).
    - `saved_opportunities` (`userId`, `opportunityId`) PK, `createdAt`.
    - `user_preferences.settings.include_unverified` (JSON key; default off) — no schema change (A-2).
  - **Domain:**
    - `deadline.ts`: `toUtcInstant(localDateTime | date, tz, dateOnly)` (date-only → 23:59:59 local); `isOpen(opportunity, now)` (rolling → open while status open; else `deadlineAt > now`); `daysRemainingLabel(deadlineAt, viewerTz, now)` → `closes_in_hours(n)` (< 24 h), `closes_today`, `days_left(n)`, `closed`, `rolling`, `deadline_unconfirmed` (when `deadline` ∈ `unconfirmedFields`); calendar-day difference in the viewer's zone using `Intl` only.
    - `source-url.ts`: `normalizeSourceUrl(url)` (lowercase host, strip `www.`, trailing slash, fragment, `utm_*`/`fbclid`/`gclid`); `domainMatches(url, domains)` (exact host or subdomain of a registered domain).
    - `publish-rules.ts`: required fields (OPP-01); exactly one of deadline and rolling; `sourceUrl` present; source registered with `permittedUse ∉ {unknown, not_permitted}` and domain match; description ≤ 1,500 unless `full_text_permitted`.
    - `key-fields.ts`: `isKeyFieldChange(before, after)` over deadline (instant, tz, date-only, rolling), eligibility, benefits (amount/benefit), source URL, organization name.
    - `not-stated.ts`: `fieldView(value, unconfirmed)` → `{ value, state: 'stated' | 'not_stated' | 'unconfirmed' }`.
- **Excluded:** services and routes (S02–S05).
- **Behavior after:** schema applied; rules unit-tested.
- **Edge cases:** a deadline in a zone with DST viewed from Addis Ababa; a URL with `utm_source` and a meaningful `id` param; subdomain `apply.example.org` matching `example.org`; rolling with an unconfirmed deadline → rolling wins (deadline must be null).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/vocab/{opportunityTypes, geographies, checkMethods}.ts`, `locales/en/opportunities.json`, `vocab.json` | New/existing | Vocab, labels | T1 |
| `packages/shared/src/schemas/opportunities.ts` | New | Contracts | T1 |
| `apps/api/prisma/seed/opportunities.template.csv` | New (data, 0 LOC) | CSV template | T1 |
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables | T2 |
| `apps/api/src/modules/opportunities/domain/{deadline.ts, source-url.ts, publish-rules.ts, key-fields.ts, not-stated.ts, opportunity.ts}` | New | Rules | T3 + your decisions |
| `apps/api/src/modules/opportunities/index.ts`, `src/modules/index.ts` | New/existing | Module | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Vocab + labels | New/modified | 70 |
| `schemas/opportunities.ts` | New | 90 |
| `schema.prisma` | Modified | 120 |
| Domain files | New | 180 |
| `index.ts`, `modules/index.ts` | New/modified | 10 |
| **Total** | | **~470** |

**6. Implementation steps:** unit tests first (deadline: date-only end of day in `Africa/Addis_Ababa`, viewer in `Europe/London` across a DST change, under-24-hour, closes today, rolling, unconfirmed; URL normalization cases; domain match; key-field detection; field views) → domain → vocab, schemas, template → migration (no drift).

**7. Testing plan:** the unit tests above; integration — schema constraints (unique tags, saved PK, source domains).

**8. Acceptance criteria:** schema applied; all rule tests pass, including your time-zone and normalization cases.

**9. Dependencies and integration:** prerequisites P1.2 (curator role), P1.3/P1.6 (sector, stage vocab), P1.9 (search table); provides model and rules; downstream all slices. Unresolved: A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S02 — Curation listing workflow API

**1. Identity**
- **Feature:** curators and admins create and edit listings (validated, with duplicate warnings that require a reason to override), mark fields unconfirmed or confirmed, mark listings as checked, publish (draft → open, subject to publish rules), close, archive, and hide/unhide with a reason; they list listings with filters (status, stale, under review, hidden, query). Every action is audited.
- **Value:** OPP-01, OPP-02, OPP-04 (curator side), OPP-07 hooks (manual hide/unhide), TRS-06.

**2. Traceability**
- **SRS:** OPP-01, OPP-02, OPP-04, OPP-07 (hooks), TRS-06, C-6.
- **Plan tasks:** T4 (curation service with validation and audit; mark-checked; publish and close). API rows `GET /curation/opportunities`, `POST`, `PATCH`, `POST …/mark-checked`, `/publish`, `/close`, `/archive`.
- **Inherited acceptance:** "[OPP-01] each required field missing → 422; both deadline and rolling → 422; a member (non-curator) → 403; audit row written"; "[OPP-02] … mark-checked updates it and is audited".

**3. Scope**
- **Included:**
  - `POST /curation/opportunities` (curator/admin, CSRF): creates a **draft** (required fields validated except source registration, which is enforced at publish); computes `sourceUrlNormalized`; **duplicate check** against open/draft listings with the same normalized URL → 409 `DUPLICATE_SOURCE_URL` with `matches[]` unless `duplicateOverrideReason` (≥ 5 chars) is supplied, which is written to the audit entry; `lastCheckedAt` defaults to now; audit `opportunity.create`.
  - `PATCH /curation/opportunities/:id`: same validation and duplicate check (when the URL changes); key-field change on a verified listing → `verificationStatus = unverified` (reset, audited as `opportunity.verification.reset`); unconfirmed-field changes audited individually (`opportunity.field.unconfirmed` / `.confirmed`); audit `opportunity.update` with changed field names (no personal data).
  - `POST …/mark-checked` → `lastCheckedAt = now`, `lastCheckedBy`; audited.
  - `POST …/publish` → publish rules (S01) → 422 `OPPORTUNITY_NOT_PUBLISHABLE` listing reasons (missing fields, source unknown/not permitted, domain mismatch, description too long, deadline in the past); → `open`; `OpportunityPublished` event (index, picks cache).
  - `POST …/close` (→ `closed`, `closedAt`), `/archive`; events.
  - `POST …/hide` `{ reason }` / `POST …/unhide` `{ reason }` → `hidden` flag with reason, actor, time; audited; event (index removal/restore, previews generic). These are the manual hooks P1.11's report rules also use.
  - `GET /curation/opportunities?status=&q=&stale=&reviewState=&hidden=&verification=&cursor=` (curator/admin): `stale=true` → open listings not checked for 30 days (display only; alerts are P2.7).
  - Audit via `AuditService.record` (actor role `curator`/`admin`).
- **Excluded:** sources and verification (S03); public endpoints (S04).
- **Behavior after:** curators run the listing lifecycle through the API.
- **Edge cases:** publishing a rolling listing; editing a closed listing → allowed for corrections (stays closed); duplicate check ignores closed/archived (your decision); same-file duplicates handled in import (S05).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/opportunities/application/curation.service.ts` | New | Listing workflow | T4 |
| `apps/api/src/modules/opportunities/application/ports.ts` | New | Repositories, audit | Layering |
| `apps/api/src/modules/opportunities/infrastructure/prisma-opportunity.repository.ts` | New | Persistence | T4 |
| `apps/api/src/modules/opportunities/http/curation.routes.ts` | New | Routes | Plan API |
| `apps/api/src/modules/opportunities/application/events.ts` | New | Events | Indexing, picks |
| `packages/shared/src/errors/codes.ts`, `errors.json` | Existing | Codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `curation.service.ts` | New | 170 |
| `ports.ts` | New | 25 |
| `prisma-opportunity.repository.ts` | New | 110 |
| `curation.routes.ts` | New | 85 |
| `events.ts` | New | 15 |
| Codes and messages | Modified | 25 |
| **Total** | | **~430** |

**6. Implementation steps:** integration tests (`opportunities.curation.test.ts`, `expectAudited`) → repository → service → routes → events.

**7. Testing plan:** [OPP-01] each required field missing → 422; both deadline and rolling → 422; member → 403; audit written (plan); [OPP-02] mark-checked updates `lastCheckedAt` and is audited (plan); duplicate warning with matches, override with reason stored in the audit entry, closed listings don't trigger; key-field edit resets verification (audited), minor edit doesn't; unconfirmed toggles audited; publish blocked with reasons; hide/unhide audited with reason; stale filter. `[SEC-01]`: visitor 401, member 403, curator/admin 200.

**8. Acceptance criteria:** curators manage listings end to end with validation, duplicate warnings, honest unconfirmed marking and full audit (OPP-01, OPP-02, OPP-04).

**9. Dependencies and integration:** prerequisites S01, P1.2; provides curation API, events, hide/unhide hooks; downstream S03–S05, S08, P1.11. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S03 — Sources register and verification API

**1. Identity**
- **Feature:** curators maintain the sources register (organizations/websites with domains, permitted use, terms URL and check date), including inline registration from the listing form; changing a source to "not permitted" automatically unpublishes its listings, notifies curators and is audited. Curators and admins verify listings with a check method and note (latest date drives the label), subject to the `require_second_curator` flag; admins list verifications by curator and record spot-checks.
- **Value:** C-6, LEG-05, OPP-01 (verification status), your verification decision.

**2. Traceability**
- **SRS:** C-6, LEG-05, OPP-01, TRS-06.
- **Plan tasks:** API row `GET/POST/PATCH /curation/sources`; your verification and source decisions.
- **Inherited acceptance:** none beyond the plan; defined below.

**3. Scope**
- **Included:**
  - `GET /curation/sources?q=`, `POST /curation/sources` `{ name, domains[], permittedUse, termsUrl?, termsNote?, termsCheckedAt }`, `PATCH /curation/sources/:id` — audited (`opportunity_source.create/update`); domains normalized and unique across sources (409 if taken).
  - Inline registration: the listing form calls the same `POST` (no separate endpoint).
  - Permitted-use change to `not_permitted` → in one transaction: all `open` listings of the source → `draft` with reason `source_not_permitted`; event per listing; notification `opportunity.source_not_permitted` to all curators (new P1.4 type); audited.
  - `POST /curation/opportunities/:id/verify` `{ method, note (5–500) }` (curator/admin): with `REQUIRE_SECOND_CURATOR=true`, the verifier must not be the creator or last editor (403 `SECOND_CURATOR_REQUIRED`); writes `opportunity_verifications`, sets `verificationStatus = verified`, `verifiedAt`, `verifiedBy`; audited; `OpportunityVerified` event (index, picks, sitemap).
  - `POST …/unverify` `{ reason }` (manual downgrade), audited.
  - Admin: `GET /admin/opportunity-verifications?curatorId=&cursor=` and `POST /admin/opportunity-verifications/:vid/spot-check` `{ result: pass|fail, note? }` (admin only), audited.
- **Excluded:** UI (S08, S09).
- **Behavior after:** sources and verification are managed through the API with full audit.
- **Edge cases:** source domain shared by two organizations (e.g. a platform) → registered under one source; others link via full URL matching a domain they register (A-3); verifying a draft → allowed (published later); verification reset by a later key-field edit (S02) — label falls back to unverified.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/opportunities/application/sources.service.ts`, `verification.service.ts` | New | Sources, verification | Your decisions |
| `apps/api/src/modules/opportunities/infrastructure/prisma-source.repository.ts`, `prisma-verification.repository.ts` | New | Persistence | — |
| `apps/api/src/modules/opportunities/http/sources.routes.ts`, `verification.routes.ts`, `admin-verifications.routes.ts` | New | Routes | Plan + decisions |
| `apps/api/src/config/env.ts` | Existing | `REQUIRE_SECOND_CURATOR` | Your decision |
| `packages/shared/src/notifications/types.ts` | Existing | New type | Notifications |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `sources.service.ts` | New | 90 |
| `verification.service.ts` | New | 75 |
| Repositories | New | 85 |
| Routes (3) | New | 90 |
| Config, types, codes | Modified | 40 |
| **Total** | | **~380** |

**6. Implementation steps:** integration tests (`opportunities.sources.test.ts`, `opportunities.verification.test.ts`) → repositories → services → routes.

**7. Testing plan:** domain normalization and uniqueness; inline registration audited; switch to not permitted → open listings unpublished, curators notified, audited; publish blocked for unknown source (S02 rules with S03 data); verification requires method + note; label date = latest; `REQUIRE_SECOND_CURATOR` on → creator/last editor cannot verify, off → can; spot-check recorded and audited; `[SEC-01]` member/visitor denied, non-admin spot-check 403.

**8. Acceptance criteria:** every published listing links to a permitted, registered source with a matching domain; verification is explicit, audited and resettable; spot-checks are recorded.

**9. Dependencies and integration:** prerequisites S01, S02, P1.2, P1.4; provides sources and verification API, events; downstream S04, S05, S08, S09. Unresolved: A-3.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S04 — Public hub API, saved, picks and expiry

**1. Identity**
- **Feature:** visitors and members search open listings (default `status=open` and `deadlineAt > now` or rolling) with filters (keyword, types, sectors, country/geography, stages, deadline window, status, verified only), verified ranking above unverified, "Under review" demoted and hidden excluded; open the detail of any open or closed listing (hidden/draft → generic response); signed-in users save listings and list them with days-remaining labels; the `include_unverified` preference is read and written; `OpportunityPicksQuery` is implemented for P1.8; a 15-minute job closes expired listings and reindexes.
- **Value:** OPP-03, OPP-05, OPP-06, OPP-02/04 display, P1.8 commitment.

**2. Traceability**
- **SRS:** OPP-02, OPP-03, OPP-04, OPP-05, OPP-06.
- **Plan tasks:** T5 (public query with `search_documents`), T6 (saved + `daysRemaining`), T7 (expiry job + reindex). P1.8 commitment.
- **Inherited acceptance:** "[OPP-03] a listing with its deadline 1 min ago is absent from default results immediately (query rule); after the job runs, `status = closed` and `closed_at` set; still retrievable by id with the source link; `status=closed` filter returns it"; "[OPP-04] null eligibility → `notStated: true`; a field marked unconfirmed → …" (adapted: `unconfirmed` state with value); "[OPP-05] each filter; visitors can search"; "[OPP-06] save, list with `daysRemaining` correct across timezones; saved items are private"; P1.8: picks test.

**3. Scope**
- **Included:**
  - **Indexing:** handlers on opportunity events upsert `search_documents` (`entityType = opportunity`, `audience = public`; text = title, organization, type/sector/stage/geography labels, description, eligibility, benefits) for open or closed, non-hidden, non-draft listings; hidden/draft → deleted.
  - `GET /opportunities?q=&types=&sectors=&geographies=&stages=&deadlineWithinDays=&status=open|closed|all&verifiedOnly=&tz=&cursor=` (public; P1.9 `searchRateLimit` tiers): default open with `deadlineAt > now OR isRolling` (query rule, OPP-03a); `deadlineWithinDays` uses UTC instants and excludes unconfirmed deadlines (your decision); ranking: keyword relevance, then `verificationStatus = verified` first, `reviewState = normal` before `under_review`, then soonest confirmed deadline, then newest; hidden never.
  - `GET /opportunities/:id` (public): open/closed visible (closed with `closedAt`); hidden/draft/archived → generic 404 (A-4); DTO with field views (`stated` / `not_stated` / `unconfirmed`), verification label data (`verifiedAt`), `lastCheckedAt`, deadline (UTC + tz + date-only flag), `daysRemaining` computed for `tz` (browser) or `Africa/Addis_Ababa` default, `reviewState` (for the badge), source link and permitted-use flag (to truncate when required).
  - Saved: `PUT/DELETE /me/saved-opportunities/:id` (auth, `socialAction` not required — saving is private and not a social action, A-5), `GET /me/saved-opportunities?tz=` → listings incl. closed ones, with `daysRemaining` labels; private (another user's list is never accessible).
  - Preference: `GET/PUT /me/preferences/opportunities` `{ includeUnverified }` → `user_preferences.settings.include_unverified`; invalidates the picks cache (P1.8 S05 key) immediately.
  - **`OpportunityPicksQuery`** (implements the P1.8 port): up to 3 listings with `status = open`, not expired, not hidden, `reviewState = normal`, verified (or unverified too when `include_unverified` is on), matching any of the member's sectors/interests, ordered by soonest **confirmed** deadline (unconfirmed and rolling after), excluding expired; visitors and members without the preference get verified only.
  - **Expiry job** `opportunities.close-expired` (BullMQ repeatable every 15 minutes, UTC instants only): sets `closed` + `closedAt` for open listings with `deadlineAt <= now` (excluding rolling), emits events (reindex, previews, sitemap).
- **Excluded:** web (S06, S07); alerts (P2.7).
- **Behavior after:** the public Hub, saved list and picks work through the API.
- **Edge cases:** a listing whose deadline passed a minute ago → absent from default results before the job runs; rolling never auto-closes; `tz` invalid → default zone; saved list shows closed items with "Closed".

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/opportunities/application/opportunity.service.ts`, `saved.service.ts`, `picks.query.ts`, `index-handlers.ts` | New | Public query, saved, picks, indexing | T5, T6, commitment |
| `apps/api/src/modules/opportunities/infrastructure/opportunity-search.pg.ts` (+ `.mysql.md`) | New | Search query | T5 |
| `apps/api/src/modules/opportunities/http/opportunities.routes.ts`, `saved.routes.ts`, `opportunity.mapper.ts` | New | Routes, DTO | Plan |
| `apps/api/src/jobs/close-expired-opportunities.ts`, `jobs/index.ts` | New/existing | Expiry job | T7 |
| `apps/api/src/container.ts` | Existing | Inject picks into P1.8 | Commitment |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `opportunity.service.ts` | New | 90 |
| `opportunity-search.pg.ts` | New | 100 |
| `saved.service.ts` | New | 45 |
| `picks.query.ts` | New | 40 |
| `index-handlers.ts` | New | 35 |
| Routes + mapper | New | 95 |
| Job | New | 35 |
| Container | Modified | 10 |
| **Total** | | **~450** |

**6. Implementation steps:** integration tests (`opportunities.public.test.ts`, `opportunities.saved.test.ts`, `opportunities.picks.test.ts`, `opportunities.expiry.test.ts`) → index handlers → search query → service and mapper → saved → preference → picks (inject into P1.8) → job.

**7. Testing plan:** [OPP-03] plan scenario incl. fake clock + job invocation; [OPP-04] null → `not_stated`; unconfirmed → `unconfirmed` with value; [OPP-05] each filter; visitors can search; verified-only filter; ranking verified above unverified at equal relevance; under-review demoted; hidden never returned; `deadlineWithinDays` ignores unconfirmed deadlines; [OPP-06] save, list, `daysRemaining` across zones (Addis Ababa, London across DST); privacy (second user empty list, can't delete another's); preference default off, toggle invalidates picks cache; **picks:** verified only by default, unverified included with the preference, never hidden/under-review, sector match, soonest confirmed deadline first, expired excluded (P1.8 commitment test); `[SEC-01]` saved endpoints require auth.

**8. Acceptance criteria:** the Hub returns only appropriate listings with correct ordering and labels; expired listings close within 15 minutes and disappear from default results immediately (OPP-03); saved lists show correct days remaining (OPP-06); P1.8 picks are implemented per the commitment.

**9. Dependencies and integration:** prerequisites S01–S03, P1.9 (index, tiers), P1.8 (port), P1.4 (`user_preferences`); provides public API, picks, preference; downstream S05–S07, P1.8 (picks live), P2.7, P3.11. Unresolved: A-4, A-5.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S05 — Seed import, previews and sitemap

**1. Identity**
- **Feature:** a CSV import CLI that validates every row through the same rules (dry-run report first: field errors, unregistered sources, domain mismatches, duplicate URLs against existing listings and within the file), then commits listings with their verification status and last-checked date; an opportunity meta endpoint plus edge-middleware rules that inject previews and robots headers per your indexing matrix; and a daily sitemap of indexable listings.
- **Value:** A-5 (≥ 150 listings), OPP indexing/preview decisions, LEG-05 (truncated descriptions).

**2. Traceability**
- **SRS:** A-5, C-6, LEG-05, OPP-02.
- **Plan tasks:** T8 (import service and CLI), T9 (staging import — **blocked by M0.4 T4 / PM0.4-S10 data**). Your decision: previews, indexing, sitemap.
- **Inherited acceptance:** "Import: a CSV with 3 good rows and 1 bad row → dry run reports 1 error; commit inserts 3"; DoD "≥ 150 seed listings exist in staging".

**3. Scope**
- **Included:**
  - `npm run opportunities:import -- --file <csv> --sources <csv> [--commit]`: parses with `csv-parse` (plan-proposed dependency); optional sources CSV registers sources first (PM0.4-S10 format); each row → curation validation + publish rules; flags duplicates (existing open/draft, and within the file); dry run prints a per-row report; `--commit` creates `open` listings (or `draft` when not publishable), `verificationStatus` from the CSV (verified rows require a method and note columns, else imported as unverified, A-6), `lastCheckedAt` from the CSV or the import date; audited as `system` with the operator recorded.
  - **Meta** `GET /opportunities/:id/meta` (public): returns `{ robots: 'index' | 'noindex', preview: 'rich' | 'basic' | 'generic', title, organization, type, deadlineLabel (with "Unconfirmed"), verificationLabel, description (≤ 200 chars, respecting `permittedUse`) }`; matrix: open + verified + normal → `index` + rich; open + unverified → `noindex` + rich ("Not yet verified"); closed or under review → `noindex` + basic (title only + state); hidden/draft/archived → generic response identical to unknown; cached 5 minutes, invalidated on every opportunity event (robots update immediately).
  - **Edge middleware** (`apps/web/middleware.ts`): matcher `/opportunities/:id`; injects tags and `X-Robots-Tag`; canonical `/opportunities/:id`; same timeout and fail-open-to-generic behavior as profiles/projects.
  - **Sitemap:** daily job writes `sitemap-opportunities.xml` (indexable listings only) to the public bucket; served at `/sitemap-opportunities.xml` via a middleware rewrite (A-7); P1.14 adds the sitemap index for other entities.
- **Excluded:** UI (S06–S09).
- **Behavior after:** seed data can be imported safely; public listings are discoverable per the matrix.
- **Edge cases:** CSV with BOM and Windows line endings; Ethiopic text; same URL twice in the file → second flagged; a row whose source domain doesn't match → rejected; listing switching to under review → next request `noindex`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/opportunities/application/import.service.ts`, `infrastructure/csv-parser.ts`, `apps/api/scripts/import-opportunities.ts` | New | Import | T8 |
| `apps/api/src/modules/opportunities/application/meta.service.ts`, `http/meta.routes.ts` | New | Meta matrix | Your decision |
| `apps/web/middleware.ts` | Existing | Opportunity injection | Your decision |
| `apps/api/src/jobs/opportunities-sitemap.ts`, `jobs/index.ts` | New/existing | Sitemap | Your decision |
| `apps/api/package.json` | Existing | `csv-parse` | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Import service + parser + CLI | New | 170 |
| Meta service + route | New | 70 |
| Middleware | Modified | 35 |
| Sitemap job | New | 45 |
| `package.json`, jobs index | Modified | 10 |
| **Total** | | **~330** |

**6. Implementation steps:** import tests with fixture CSVs (good, bad, duplicate, unregistered source, domain mismatch, BOM) → parser and service → CLI → meta matrix tests → meta service, middleware → sitemap job → staging import with PM0.4-S10 data (T9, when available).

**7. Testing plan:** plan import test (3 good + 1 bad → dry run 1 error; commit 3); duplicate and source flags; meta matrix per state (byte-identical generic responses for hidden/draft/unknown); description truncation respects permitted use; sitemap contains only indexable listings; middleware sets robots and canonical.

**8. Acceptance criteria:** imports validate every row and never publish listings that break the rules; previews and indexing follow the matrix; ≥ 150 open listings exist in staging once the data is delivered (A-5, blocked by M0.4).

**9. Dependencies and integration:** prerequisites S03, S04, P1.3/P1.6 middleware pattern, PM0.4-S10 data (T9); provides import CLI, meta/OG, sitemap; downstream P1.14 (sitemap index, SEO checks), P3.5 (feeds). Unresolved: A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria (staging import tracked separately until data arrives). Actual LOC: _to record_.

---

### PP1.10-S06 — Web opportunities list

**1. Identity**
- **Feature:** `/opportunities` (public, `AdaptiveLayout`) lists open listings with keyword search and filters (type, sector, geography, stage, deadline window, status, verified only) using the P1.9 filter components, the "Include unverified" toggle with helper text (signed-in), and cards showing title, organization, type, verification label, deadline in source time zone (+ local), days-remaining label, "Deadline unconfirmed"/"Unconfirmed" tags, "Last checked", "Under review" and "Closed" states, and a save button.
- **Value:** OPP-02, OPP-04, OPP-05 in the UI; UC-04 browsing.

**2. Traceability**
- **SRS:** OPP-02, OPP-04, OPP-05, UI-03, UI-06.
- **Plan tasks:** T10 (public hub). Files `OpportunitiesPage.tsx`, `OpportunityCard`, `OpportunityFilters`, `DeadlineBadge`, `LastChecked`, `NotStated`.
- **Inherited acceptance:** E2E UC-04 browse part.

**3. Scope**
- **Included:** `OpportunitiesPage` (URL state, debounce, infinite list, states, rate-limit notice from P1.9); `OpportunityFilters`; `OpportunityCard`; `VerificationLabel`; `DeadlineBadge` (formats via `useFormat`, Ethiopian calendar when chosen; "end of day, EAT" for date-only; local time when different; labels from `daysRemainingLabel`); `UnconfirmedTag`, `NotStated`; `LastChecked`; `UnderReviewBadge`; `IncludeUnverifiedToggle` (signed-in; helper text); strings `opportunities.json`.
- **Excluded:** detail and saved (S07).
- **Behavior after:** users browse and filter the Hub.
- **Edge cases:** visitors see no preference toggle; `en-XA` long labels; Ethiopic titles.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/opportunities/pages/OpportunitiesPage.tsx` | New | List | Plan |
| `apps/web/src/features/opportunities/components/{OpportunityFilters, OpportunityCard, VerificationLabel, DeadlineBadge, UnconfirmedTag, NotStated, LastChecked, UnderReviewBadge, IncludeUnverifiedToggle}.tsx` | New | Components | Plan + decisions |
| `apps/web/src/features/opportunities/api.ts`, `hooks.ts` | New | Calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Replace "Coming soon" | Wiring |
| `packages/shared/locales/en/opportunities.json` | Existing (S01) | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `OpportunitiesPage.tsx` | New | 80 |
| Nine components | New | 210 |
| API/hooks | New | 40 |
| Router, strings | Modified | 50 |
| **Total** | | **~380** |

**6. Implementation steps:** component tests (deadline label cases incl. under 24 h, date-only, Ethiopian calendar; unconfirmed tag; verification label) → components → page → strings.

**7. Testing plan:** unit as above; E2E (visitor and member): filter by sector and stage, verified-only, include-unverified toggle (member), card labels and tags visible; axe passes.

**8. Acceptance criteria:** listings are browsable with all filters and honest labels on every card (OPP-02, OPP-04, OPP-05).

**9. Dependencies and integration:** prerequisites S04, P1.9-S04 filter components; provides list components; downstream S07. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S07 — Web opportunity detail, saved list and preference

**1. Identity**
- **Feature:** `/opportunities/:id` shows the full listing with each field as stated, "Not stated by source" or value + "Unconfirmed — check the source", the verification label, last checked date, deadline display, the "Read the full details on the official source" link, and a "Closed" banner or "Under review" badge; hidden/draft show the generic not-found. Signed-in users save and unsave; `/opportunities/saved` lists saved listings with days remaining (closed shown as "Closed"); Preferences gets the "Include unverified" toggle.
- **Value:** OPP-04, OPP-06; UC-04 up to saving; P1.8 E2E commitment.

**2. Traceability**
- **SRS:** OPP-02, OPP-03, OPP-04, OPP-06.
- **Plan tasks:** T10 (detail, saved list). Files `OpportunityPage.tsx`, `SavedOpportunitiesPage.tsx`, `SaveButton`.
- **Inherited acceptance:** E2E `opportunity-save.spec.ts` (UC-04 up to saving); P1.8: "E2E check that the empty feed shows them once the Hub has data".

**3. Scope**
- **Included:** `OpportunityPage` (sections, field views, labels, source links with `rel` rules from P1.8, closed banner, badge, save button, sign-in prompt for visitors on save); `SaveButton` (optimistic); `SavedOpportunitiesPage` (days-remaining labels, sort by soonest confirmed deadline, closed at the end); Preferences section toggle (shared component from S06); strings.
- **Excluded:** curator UI (S08, S09).
- **Behavior after:** UC-04 R1 part complete.
- **Edge cases:** saved listing becomes hidden → shown as "No longer available" in the saved list (A-8); visitor clicking save → sign-in with return.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/opportunities/pages/OpportunityPage.tsx`, `SavedOpportunitiesPage.tsx` | New | Pages | Plan |
| `apps/web/src/features/opportunities/components/{SaveButton, FieldView, SourceLink}.tsx` | New | Components | Plan + decisions |
| `apps/web/src/features/settings/pages/PreferencesPage.tsx` | Existing (PP1.3-S07) | Toggle | Your decision |
| `apps/web/src/features/opportunities/api.ts`, `hooks.ts`, `router.tsx` | Existing | Wiring | — |
| `packages/shared/locales/en/opportunities.json` | Existing | Strings | C-7 |
| `apps/web/e2e/opportunity-save.spec.ts`, `empty-feed-opportunities.spec.ts` | New (test, 0 LOC) | UC-04; P1.8 commitment | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `OpportunityPage.tsx` | New | 120 |
| `SavedOpportunitiesPage.tsx` | New | 70 |
| Components | New | 85 |
| Preferences toggle | Modified | 15 |
| API/hooks/router | Modified | 30 |
| Strings | Modified | 40 |
| **Total** | | **~360** |

**6. Implementation steps:** E2E specs first → components and pages → preferences toggle → strings.

**7. Testing plan:** E2E UC-04 — filter by sector and stage → open listing → check source link and deadline → save → appears in Saved with days remaining; **empty feed** — new member with matching sectors sees up to 3 verified open listings in the empty-feed block; turning on "Include unverified" adds unverified ones; an under-review listing never appears (P1.8 commitment); detail field views (not stated vs unconfirmed); closed banner. Axe passes.

**8. Acceptance criteria:** users see honest, complete listing details, save listings and see days remaining (OPP-04, OPP-06); the empty feed shows opportunity picks once data exists.

**9. Dependencies and integration:** prerequisites S04, S06, P1.8-S08 (empty-feed block), P1.3-S07 (Preferences); provides detail and saved pages; downstream P2.7 (alerts), P3.4 (tracker). Unresolved: A-8.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S08 — Web curator listing console

**1. Identity**
- **Feature:** the admin-chunk "Opportunities" section (curators and admins): a curation list with filters (status, stale, under review, hidden, verification, query) and a listing form with all OPP-01 fields, per-field "unconfirmed" toggles, deadline entry (date or date-time, source time zone, date-only, rolling), source picker with inline registration, duplicate warning with matches and a required override reason, curation guidance text (summaries, not copies), and actions: save draft, publish (with blocking reasons), mark checked, close, archive, hide/unhide with reason.
- **Value:** OPP-01, OPP-02, OPP-04, C-6/LEG-05 in the curator UI.

**2. Traceability**
- **SRS:** OPP-01, OPP-02, OPP-04, C-6, LEG-05, UI-05.
- **Plan tasks:** T10 (curator console). Files `features/admin/curation/{pages/CurationListPage.tsx, pages/CurationEditPage.tsx, components/OpportunityForm.tsx}`.
- **Inherited acceptance:** plan: "Admin chunk; unconfirmed-field toggles".

**3. Scope**
- **Included:** section registration (`curator`, `admin`; P1.2 registry, now available); `CurationListPage`; `CurationEditPage` + `OpportunityForm` (React Hook Form + shared schema; description counter 1,500 or unlimited per source; unconfirmed toggles; deadline inputs with tz select defaulting to `Africa/Addis_Ababa`; `SourcePicker` with `InlineSourceDialog`; `DuplicateWarning` with reason field; publish errors list; lifecycle action bar; `HideDialog`); strings `admin.json`/`opportunities.json`.
- **Excluded:** sources page and verification UI (S09).
- **Behavior after:** curators manage listings in the console.
- **Edge cases:** leaving with unsaved changes → confirm; publish errors link to fields; Ethiopic input.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/curation/pages/{CurationListPage, CurationEditPage}.tsx` | New | Pages | Plan |
| `apps/web/src/features/admin/curation/components/{OpportunityForm, SourcePicker, InlineSourceDialog, DuplicateWarning, LifecycleActions, HideDialog}.tsx` | New | Form and actions | Plan + decisions |
| `apps/web/src/features/admin/sections.ts` | Existing (PP1.2-S03) | Enable "Opportunities" | Plan |
| `apps/web/src/features/admin/curation/api.ts`, `hooks.ts` | New | Calls | Wiring |
| Strings | Existing | — | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Two pages | New | 120 |
| Six components | New | 270 |
| API/hooks | New | 45 |
| Sections, strings | Modified | 35 |
| **Total** | | **~470** |

**6. Implementation steps:** component tests (validation, unconfirmed toggles, duplicate reason required, publish errors) → components → pages → section → E2E.

**7. Testing plan:** E2E — curator creates a listing with a new inline source, sees a duplicate warning for an existing URL and saves with a reason, marks eligibility unconfirmed, publishes, marks checked, hides with a reason and unhides; member cannot open the console (NotFound). Axe passes.

**8. Acceptance criteria:** curators can run the full listing workflow in the console with every rule surfaced clearly.

**9. Dependencies and integration:** prerequisites S02, S03, P1.2-S03; provides console pages; downstream S09, P1.11 (report queue joins this section). Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.10-S09 — Web sources and verification admin

**1. Identity**
- **Feature:** a Sources page (list, add/edit sources with domains, permitted use, terms URL and check date; warning and confirmation before switching to "not permitted", showing how many listings will be unpublished); a Verify dialog on the listing page (check method + note; shows when the second-curator rule blocks); and an admin "Verifications" page listing verifications by curator with a spot-check action (pass/fail + note).
- **Value:** C-6, LEG-05, verification decisions in the UI.

**2. Traceability**
- **SRS:** C-6, LEG-05, OPP-01, TRS-06.
- **Plan tasks:** T10 (`SourcesPage`); your verification decisions.
- **Inherited acceptance:** none beyond the plan.

**3. Scope**
- **Included:** `SourcesPage` (+ `SourceForm`, `NotPermittedConfirmDialog`); `VerifyDialog` (method radio, note, error for `SECOND_CURATOR_REQUIRED`) and "Unverify" with reason on `CurationEditPage`; `VerificationsAdminPage` (admin only; filter by curator; spot-check dialog); strings.
- **Excluded:** report queue (P1.11).
- **Behavior after:** curators and admins manage sources and verification quality.
- **Edge cases:** domain already registered → inline error; switching back from not permitted doesn't auto-republish (A-9).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/curation/pages/{SourcesPage, VerificationsAdminPage}.tsx` | New | Pages | Plan + decision |
| `apps/web/src/features/admin/curation/components/{SourceForm, NotPermittedConfirmDialog, VerifyDialog, SpotCheckDialog}.tsx` | New | Components | Your decisions |
| `apps/web/src/features/admin/curation/pages/CurationEditPage.tsx` | Existing (S08) | Verify/unverify actions | Your decision |
| `apps/web/src/features/admin/curation/api.ts`, `hooks.ts`, `features/admin/sections.ts` | Existing | Wiring | — |
| Strings | Existing | — | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Two pages | New | 120 |
| Four components | New | 145 |
| Edit page actions | Modified | 20 |
| API/hooks, sections | Modified | 25 |
| Strings | Modified | 20 |
| **Total** | | **~330** |

**6. Implementation steps:** component tests → components → pages → sections → E2E.

**7. Testing plan:** E2E — curator registers a source and verifies a listing with a method and note → public label shows the verification date; admin switches a source to not permitted after confirmation → its listings disappear from the Hub and curators get a notification; admin spot-checks a verification; with `REQUIRE_SECOND_CURATOR=true` the creator's verify shows the error. Axe passes.

**8. Acceptance criteria:** sources and verification are fully manageable in the console, with destructive changes confirmed and all actions audited server-side.

**9. Dependencies and integration:** prerequisites S03, S08; provides sources and verification UI; downstream P2.8 (organization submissions use sources). Unresolved: A-9.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

## 5. Slice dependency graph

```
P1.2 + P1.3 + P1.6 + P1.8 (port) + P1.9 (index, tiers, filters) + P1.4 (preferences)
   └──▶ PP1.10-S01 (model, rules)
           └──▶ PP1.10-S02 (curation workflow API)
                   └──▶ PP1.10-S03 (sources + verification API)
                           └──▶ PP1.10-S04 (public hub, saved, picks, expiry)
                                   ├──▶ PP1.10-S05 (import, previews, sitemap)
                                   ├──▶ PP1.10-S06 (web list) ──▶ PP1.10-S07 (web detail, saved, preference)
   S02 + S03 ──▶ PP1.10-S08 (web curator console) ──▶ PP1.10-S09 (web sources + verification)
```

- S01: P1.2, P1.3, P1.6, P1.9
- S02: S01
- S03: S01, S02
- S04: S01–S03 (P1.8, P1.9, P1.4)
- S05: S03, S04
- S06: S04
- S07: S04, S06 (P1.8-S08)
- S08: S02, S03
- S09: S03, S08

No cycles.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07 → S08 → S09.

| Window | Slices in parallel | Condition |
|---|---|---|
| After S03 | S04, S08 | — |
| After S04 | S05, S06 | — |
| After S06 | S07 | — |
| After S08 | S09 | — |

**Critical path:** S01 → S02 → S03 → S04 → S06 → S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| OPP-01 | Required/optional fields, verification status | S01, S02, S03, S08, S09 |
| OPP-02 | Last checked recorded and shown | S02 (mark checked), S04 (DTO), S06/S07 (display) |
| OPP-03 | Close within 1 h; default results exclude; record kept | S04 (query rule + 15-min job), S07 (closed banner) |
| OPP-04 | Not stated / unconfirmed labels | S01 (mapping), S02 (toggles, audit), S04 (DTO), S05 (OG text), S06/S07 (UI) |
| OPP-05 | Search and filters; visitors too | S04, S06 |
| OPP-06 | Save and Saved list with days remaining | S04, S07 |
| OPP-07 | Hooks for reports | S01 (`reviewState`, hidden), S02 (hide/unhide), S04 (demotion, exclusions); report flow in P1.11 |
| C-6 / LEG-05 | Registered permitted sources; summaries with links | S01, S03, S05, S09 |
| A-5 | ≥ 150 listings | S05 (import; staging run blocked by PM0.4-S10) |

| Plan task | Slice(s) |
|---|---|
| T1 vocab, schemas, CSV template | S01 |
| T2 migration | S01 |
| T3 deadline/time zone/not-stated | S01 |
| T4 curation service | S02, S03 |
| T5 public query with search | S04 |
| T6 saved + days remaining | S04 |
| T7 expiry job + reindex | S04 |
| T8 import service + CLI | S05 |
| T9 staging import (blocked by M0.4 data) | S05 |
| T10 web hub, detail, saved, curator console | S06–S09 |
| P1.8 commitment: `OpportunityPicksQuery` + test + E2E | S04 (implementation + test), S07 (E2E) |

| Plan test / DoD | Verified in |
|---|---|
| [OPP-01] required fields, deadline xor rolling, member 403, audit | S02 |
| [OPP-02] DTO + mark-checked audited | S02, S04 |
| [OPP-03] query rule, job, retrievable, closed filter | S04 |
| [OPP-04] not stated / unconfirmed | S04 (adapted per your decision) |
| [OPP-05] filters, visitors | S04 |
| [OPP-06] saved, days remaining across zones, privacy | S04 |
| Import 3 good + 1 bad | S05 |
| E2E UC-04 | S07 |
| DoD: UC-04; expiry demonstrated; ≥ 150 staging listings | S07, S04, S05 (data-dependent) |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Opportunity rules (deadline/time zone, URL normalization, publish, key fields, field views) | S01 | All slices; P2.7, P2.8, P3.5 |
| Curation events (`OpportunityPublished`, `Updated`, `Verified`, `Hidden`, `Closed`, …) | S02, S03 | S04 (index, picks), S05 (meta, sitemap) |
| Hide/unhide with reason (audited), `reviewState`, demotion, exclusions | S01, S02, S04 | **P1.11** report rules |
| Sources register with domains and permitted use | S03 | S05 import; P2.8 organization submissions; P3.5 feeds |
| `OpportunityPicksQuery` implementation | S04 | P1.8 empty feed |
| `include_unverified` preference | S04 | P1.8 picks; **P2.7** alerts; **P3.11** AI |
| Meta/OG matrix and sitemap | S05 | P1.14 (sitemap index, SEO) |
| Opportunity UI components (labels, deadline badge, field views) | S06, S07 | P2.7, P3.4 |

**Boundary with P1.11 — required task (your decision), cross-linked to these hooks:** implement the opportunity report rules exactly:
- every report enters the curator queue; "scam or fraud" reports are urgent;
- 3 distinct reporters → `reviewState = under_review` (badge + demotion, S04);
- instant hide (`hidden = true`, reason `auto_scam_report`, S02 hook) on a single "scam or fraud" report **only** when the listing is unverified **and** the reporter is a verified account in good standing (not restricted, account older than 7 days, config); verified listings are never auto-hidden — badge + urgent queue item instead;
- limits: 1 report per user per listing; 10 reports per user per day (config);
- reports a curator rejects count against the reporter; repeated rejected reports feed P1.11's abuse list;
- curators hide/unhide manually with a reason (S02); every report, auto-hide, badge and curator decision audited;
- tests: the 3-reporter badge, the instant-hide conditions (verified vs unverified listing; new vs established reporter), the limits, and the audit entries;
- **SRS change note for OPP-07** (instant-hide rule).

**Boundary with P2.7 (alerts):** alerts exclude unconfirmed deadlines, unverified listings (unless `include_unverified`), hidden and "Under review" listings; OPP-08 recheck alerts use `lastCheckedAt` (the curation list already offers a "stale" filter).
**Boundary with P3.11/P3.12 (AI Mentor):** retrieval excludes unverified (unless preference), hidden and "Under review" listings; when citing an unconfirmed value the Mentor states it is unconfirmed; a test covers the wording.
**Boundary with P2.8:** organization submissions go through curator approval and the sources register.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~430 | Yes |
| S03 | ~380 | Yes |
| S04 | ~450 | Yes |
| S05 | ~330 | Yes |
| S06 | ~380 | Yes |
| S07 | ~360 | Yes |
| S08 | ~470 | Yes |
| S09 | ~330 | Yes |
| **Total** | **~3,600** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.10; same conventions; 300–500 LOC sizing.
- D-b: verified and unverified both public with labels; source URL required; verified ranked first; verified-only filter; unverified excluded from picks/alerts/AI unless preferred.
- D-c: tiered report rules built in P1.11 with P1.10 hooks; SRS change note for OPP-07.
- D-d: unconfirmed values shown with a tag on every surface; unconfirmed deadlines excluded from reminders and "closing soon"; AI wording rule; audited toggles.
- D-e: deadlines as UTC instant + source time zone; date-only end-of-day rule; display and days-remaining rules; server jobs on UTC only; Ethiopian calendar display only.
- D-f: duplicate warning on normalized source URL among open/draft, override with an audited reason, import flags.
- D-g: `include_unverified` preference (default off) with the stated scope and immediate effect.
- D-h: registered sources with domains and permitted use; publish block on unknown; inline registration; description limit; auto-unpublish on not permitted; import checks.
- D-i: verification by any curator/admin with method and note, reset on key-field edits, second-curator flag, spot-checks.
- D-j: indexing and preview matrix via the edge middleware; daily sitemap; canonical URL; immediate robots updates.

**Founder action:** add an **SRS change note for OPP-07** describing the instant-hide rule (implemented in P1.11).

**Assumptions (please confirm or correct):**
- **A-1:** region codes for eligible geography: `global`, `africa`, `east_africa`, `west_africa`, `north_africa`, `southern_africa`, `central_africa`, `europe`, `asia`, `americas`, `middle_east`, plus ISO country codes (to confirm with PM0.4-S12).
- **A-2:** `include_unverified` is stored as a key in the existing `user_preferences.settings` JSON (P1.4), read only by application code (never filtered in SQL).
- **A-3:** each domain belongs to exactly one source; for shared platforms, the source is the platform, and listings from different organizations on it reference that source.
- **A-4:** archived listings return the generic not-found to the public (like hidden and draft); closed listings stay public with a "Closed" banner.
- **A-5:** saving a listing is a private bookmark, so it requires sign-in but not the social verification rule.
- **A-6:** imported rows marked `verified` must include check method and note columns; otherwise they are imported as unverified.
- **A-7:** the opportunities sitemap is generated into the public bucket and served at `/sitemap-opportunities.xml` through an edge rewrite; P1.14 adds the sitemap index and other entity sitemaps.
- **A-8:** a saved listing that becomes hidden, draft or archived appears in the Saved list as "No longer available" (no details), and can be removed.
- **A-9:** switching a source back from "not permitted" doesn't republish its listings automatically; curators republish them individually.

**Risks:**
- **R-1:** time-zone mistakes in deadlines; mitigated by UTC storage, `Intl`-only conversions and the DST/date-only test set.
- **R-2:** seed data delivery (PM0.4-S10) may lag; T9 (≥ 150 listings) is tracked separately and doesn't block code.
- **R-3:** curator workload for verification and source terms; spot-checks and the stale filter help prioritise.
- **R-4:** edge-middleware previews add latency to `/opportunities/:id`; cached meta and timeouts mitigate.

**Gaps:** **G-1** report flow (P1.11, rules recorded); **G-2** alerts, personalization, recheck reminders (P2.7); **G-3** organization submissions (P2.8); **G-4** feeds and title de-dup (P3.5); **G-5** sitemap index for other entities (P1.14).

**Unresolved questions:** none block S01–S09. A-1 to A-9 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.10 requirement mapped | Yes: OPP-01–06, OPP-07 hooks, C-6, LEG-05, A-5 (§7) |
| Every plan task T1–T10 mapped | Yes (§7); T9 data-dependent |
| Every plan test and DoD item verified | Yes (§7), with OPP-04 adapted to your unconfirmed rule |
| Earlier-phase commitments fulfilled | Yes: P1.8 picks (+ test, E2E); P1.9 index/tiers/filters reused; M0.4 seed formats |
| Your decisions D-b to D-j reflected | Yes, across S01–S09 |
| Cross-phase actions recorded | Yes: P1.11 task + tests (§8), P2.7 and P3 rules (§8), SRS note (§10) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests, fixtures, generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; report flow explicitly in P1.11 using recorded hooks |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; reports, alerts, submissions, feeds and tracker excluded |
