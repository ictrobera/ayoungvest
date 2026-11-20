# Phase P1.9 — People and project search: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.9 — People and project search" (tasks T1–T6), with §1.4 (rule 4: raw SQL only in `*.pg.ts`), §2.2, §2.4, §2.6, §2.7, §7.2 (SRS Ethiopic search), §12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.8/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.9-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.9 scope summary

**Objective (from the plan, refined by your decisions):** signed-in members search people by name and filter by skills, sector, location, language (with an optional minimum level), role, "can help with" and "looking for"; members browse and search projects by keyword with type, stage, sector, location, support-needed and skills-needed filters, sorted by newest, most active or most followed. Visitors browse a public Marketplace of public-summary projects only. Keyword search works for Ethiopic text. Results return within 2 s at p95. Search never reveals text a viewer can't see, is rate-limited in tiers, and logs abuse for P1.11 to act on.

**Commitments from earlier phases that P1.9 fulfils:**
- **P1.7 A-10:** the invite dialog's temporary lookup is replaced by real people search (and, per your decision, a blind exact-email invite).
- **P1.6 decision:** archived projects are hidden from browse/search by default.
- **P1.5:** blocks never appear in search (both directions).
- **P1.3:** members-only profiles are excluded from public search; profile events drive indexing.
- **P1.8:** posts are not indexed in R1.

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.9 part |
|---|---|---|
| NET-09 | People search by name, filter by skills, sector, location, language, role, "can help with", "looking for" (UC-02 "open to co-found") | People search |
| PRJ-09 | "… browse and search projects by keyword and filter by type, stage, sector, location, support needed and skills needed, sorted by newest, most active or most followed." | Project search and Marketplace |
| PERF-03 | "Search results return within 2 seconds for 95% of queries." | Indexed queries; k6 script (run in P1.14); local p95 < 300 ms |
| SRS §7.2 | "Search shall handle Ethiopic script." | NFKC/case-fold normalization, `simple` tsvector, trigram fallback |
| PRF-06 / PRJ-06 / TRS-02 | Visibility and blocks | Eligibility and per-audience fields |

**Your decisions for this phase (2026-10-17):**

- **Access:** signed-in members search people and projects; visitors browse the Marketplace (public-summary projects, summary fields, keyword + filters + sorts) and see a sign-in prompt for people search. Visitor browsing is rate-limited per IP more strictly and paginated; visitor project cards show "Sign up to connect with this team"; visitor results never include team names, member counts or contact details.
- **Archived projects:** an "Include archived" filter, off by default; archived results respect visibility, show "Archived", and hide "Request to join" and "support needed" calls to action.
- **Email in invites:** normal people search matches names and profile text only, never emails. The invite dialog also accepts an exact email but **never displays a match**: it always shows "Invitation sent if this address belongs to an eligible AyoungVest member"; a matching verified, unblocked member gets the normal in-app invitation, otherwise nothing is sent. Email invites are rate-limited per inviter (20/day, config) and logged.
- **Anti-scraping:** search endpoints limited (members 60/min and 600/h; visitors per IP lower; new accounts — first 7 days — stricter; all config); results capped at 500 per query with "500+" totals; a translated "You're searching very quickly, please wait a moment" with the retry time; repeated limit hits logged per account and hashed IP (90-day retention, config) and listed for admins.
- **Per-audience keyword fields:** visitors match only summary fields (title, summary, sectors, stage, location, support needed); members additionally match problem, solution and target users, only on projects whose full details they can see; `invited` and `private` projects never appear for anyone outside the team; evidence and team names are never searchable; snippets and highlights only use fields the viewer can see; tests prove a visitor searching a hidden-field-only word gets no result.
- **People ordering without a keyword:** more matching filter values first, then shared sectors/interests with the searcher, then mutual connections, then recently active; connected people are labelled "Connected", not removed; no boosting or demoting by gender, ethnicity, religion, age or similar attributes; a small daily-stable shuffle among equal scores avoids the same people always topping results.
- **Language minimum level:** optional, shown only after a language is chosen, translated levels, each person's level shown next to the language in results.
- **Abuse actions in P1.11:** P1.9 logs and lists; **P1.11 must add a task and test** for a temporary IP block (expiring, audited) and account search restriction using the "Search abuse" list.

**Phase dependants:** P1.10 (opportunity search reuses `search_documents` with `entity_type = opportunity`), P1.11 (abuse actions; `UserStatusChanged` indexing; moderation-hidden items excluded), P1.12 (deletion removes documents), P1.14 (k6 `load/search.js`, PERF-03), P3.11 (separate vector index).

**Out of scope:** post search, opportunity search (P1.10), saved searches, email invitations to non-members (later phase), people suggestions (NET-13, R3), IP blocking actions (P1.11).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; the index, normalization, rate-limit tiers and abuse log form the search foundation; people and project queries are separate features; web split by surface (people search + shared filter components + invite dialog; Marketplace + admin abuse list). TDD: unit tests for normalization (Ethiopic), text builders per audience, ordering and shuffle stability; integration tests against real PostgreSQL (with `pg_trgm`) for every filter, sort and visibility rule, incl. hidden-field leak tests; E2E `find-cofounder.spec.ts` (UC-02 to sending a connection request).

**LOC methodology** (unchanged): hand-written migration SQL counts; generated SQL doesn't; `search.mysql.md` is docs. All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,load <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.9-S01 | Search index, rate-limit tiers and abuse log | P1.3, P1.6 | ~430 | `search_documents` with per-audience text, `pg_trgm`, normalization, indexer + event handlers, reindex CLI, tiered search limits, abuse log with retention. |
| PP1.9-S02 | People search API and blind email invites | S01, P1.5, P1.7 | ~410 | `GET /search/people` (filters incl. language minimum, relevance ordering with daily shuffle, connected label), invite-by-email with the constant response. |
| PP1.9-S03 | Project search and Marketplace API | S01 | ~330 | `GET /search/projects` per audience (visitor summary-only, member full fields), filters, include-archived, sorts, visible-field snippets. |
| PP1.9-S04 | Web people search and invite search | S02 | ~440 | People search page, shared filter panel/chips/URL state, result cards with levels and Connect, "open to co-found" filter, P1.7 invite dialog on real search + email. |
| PP1.9-S05 | Web Marketplace and admin search-abuse list | S03, S04 | ~400 | `/projects` browse for members and visitors, sorts, include-archived, visitor CTA, rate-limit message, admin "Search abuse" page. |
| | **Total** | | **~2,010** | All five in range. |

---

## 4. Detailed slice specifications

### PP1.9-S01 — Search index, rate-limit tiers and abuse log

> **Split (D-378, 2026-11-16):** built as S01 (the index: migration, normalization, document builders, upsert/delete, reindex command) and S02 (event handlers and jobs, follower-count refresh, rate-limit tiers, abuse log). The later slices shift by one: plan S02 → S03, S03 → S04, S04 → S05, S05 → S06.

**1. Identity**
- **Feature:** a portable search index (`search_documents`) holding normalized text for profiles and projects in two audiences — public text (summary fields only) and member text (adds fields members may see) — with PostgreSQL full-text (`simple` config) and trigram indexes for Ethiopic and partial matching; an indexer driven by outbox events plus a full reindex CLI; tiered rate-limit policies for search (members, new accounts, visitors); and an abuse log of repeated limit hits with hashed IPs and 90-day retention.
- **Value:** NET-09/PRJ-09 foundation, SRS §7.2, PERF-03, your leak-prevention and anti-scraping decisions.

**2. Traceability**
- **SRS:** NET-09, PRJ-09, PERF-03, SRS §7.2, PRF-06, PRJ-06.
- **Plan tasks:** T1 (migration: extension, table, generated column, indexes; `search.mysql.md`), T2 (normalization shared with skills; indexer respecting visibility), T5 (event handlers, reindex CLI).
- **Inherited acceptance:** "reindex on visibility change"; "Ethiopic name `ሀና` found by `ሀና` and by the prefix `ሀ`" (verified in S02 using this index).

**3. Scope**
- **Included:**
  - **Migration `p1_9_search`** (`--create-only`, edited; hand-written SQL in the migration per plan §2.2): `CREATE EXTENSION IF NOT EXISTS pg_trgm`; `search_documents` (`entityType` (`profile`, `project`; later `opportunity`), `entityId`, `audience` (`public` | `members`) — the minimum audience allowed to find the entity, `publicText`, `memberText`, `tsvPublic` and `tsvMember` (generated `to_tsvector('simple', …)`), `sortNewest`, `sortActive`, `sortFollowed` (denormalized sort keys for projects), `archived` (bool), `updatedAt`; PK (`entityType`, `entityId`)); GIN on both tsvectors; trigram GIN on both texts; B-tree on sort keys. `search.mysql.md`: `FULLTEXT` with the `ngram` parser on both text columns; same filter joins.
  - **Normalization** (`packages/shared/src/text/normalize.ts`): `normalizeSearchText(s)` — NFKC, case-fold, collapse whitespace, strip punctuation except within words; Ethiopic preserved. `normalizeSkillName` (P1.3) delegates to it.
  - **Indexer** (`search-indexer.ts`, raw upsert in `search-documents.pg.ts`):
    - Profile → eligible only if the user is active and verified and the profile isn't deleted; `audience = public` if visibility `public`, else `members`; `publicText` = name, headline, city, country name, skills, role/sector/tag labels (only for public profiles; empty otherwise), `memberText` = same set (profile fields are all visible to members). Bio is excluded from search text (A-1).
    - Project → eligible only if published (or archived), not deleted, moderation visible, visibility `public_summary` or `members` (never `invited`/`private`, your decision); `audience = public` for `public_summary`, else `members`; `publicText` = summary fields only (title, summary, sector labels, stage label, location, support-needed labels) — for `members` projects `publicText` is empty; `memberText` = summary fields + problem + solution + target users; evidence and team names never included; sort keys from `publishedAt`, `lastActivityAt`, `followersCount`; `archived` flag.
    - Ineligible → row deleted.
  - **Event handlers:** `ProfileUpdated`, `ProfileVisibilityChanged`, `UserStatusChanged` (published by P1.11 — handler ready, A-2), user deletion (P1.12), `ProjectPublished`, `ProjectUpdated`, `ProjectUnpublished`, `ProjectVisibilityChanged`, `ProjectArchived`, `ProjectUnarchived`, `ProjectDeleted`, `ProjectRestored`, follower count changes (debounced via a 5-minute sort-key refresh job, A-3) → enqueue `search.index` jobs (idempotent, by entity).
  - **Reindex CLI** `npm run search:reindex -- [--entity profile|project]` (batched, resumable).
  - **Rate-limit tiers** (M0.2 policy table): `searchMember` (60/min, 600/h per user), `searchNewAccount` (stricter for accounts younger than 7 days, e.g. 20/min, 200/h), `searchVisitor` (per IP, e.g. 20/min, 200/h); a `searchRateLimit()` middleware picks the tier from the actor; all values config. The 429 error code `SEARCH_RATE_LIMITED` maps to the translated message with `retryAfter`.
  - **Abuse log:** `search_abuse_events` (`id`, `userId?`, `ipHash` (HMAC with `IP_HASH_SALT`), `tier`, `hits`, `windowStart`, `lastHitAt`), upserted on each search 429 per (`userId` or `ipHash`, hour); retention purge job after `SEARCH_ABUSE_RETENTION_DAYS` (90) in batches; `GET /admin/search-abuse?cursor=` (admin) listing accounts/IP hashes with hit counts (used by P1.11 actions and S05's admin page).
  - Ports `PeopleSearch`, `ProjectSearch` declared in `modules/search/application/ports.ts`.
- **Excluded:** query services (S02, S03); web.
- **Behavior after:** the index stays in sync with profile and project changes; search endpoints (S02/S03) can rely on per-audience text and tiered limits.
- **Edge cases:** a project switched from `members` to `private` → document deleted within one outbox cycle; a profile switched to members-only → `publicText` emptied; reindex while events flow → idempotent upserts; Ethiopic with combining marks normalized consistently.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/migrations/<ts>_p1_9_search/migration.sql` (+ `schema.prisma` model for `search_abuse_events`) | New (hand-edited) | Extension, table, generated columns, indexes | T1 |
| `apps/api/src/modules/search/infrastructure/search.mysql.md` | New (docs, 0 LOC) | MySQL alternative | Plan rule 4 |
| `packages/shared/src/text/normalize.ts` | New | Normalization | T2 |
| `apps/api/src/modules/search/application/{ports.ts, search-indexer.ts}` | New | Ports; document builders per audience | T2 |
| `apps/api/src/modules/search/infrastructure/search-documents.pg.ts` (+ `.mysql.md`) | New | Raw upsert/delete | T2 |
| `apps/api/src/modules/search/application/index-handlers.ts`, `apps/api/src/jobs/search-index.ts`, `scripts/search-reindex.ts` | New | Events, jobs, CLI | T5 |
| `apps/api/src/shared/http/rate-limit-policies.ts`, `modules/search/http/search-rate-limit.ts` | Existing/new | Tiers | Your decision |
| `apps/api/src/modules/search/application/search-abuse.ts`, `infrastructure/prisma-search-abuse.repository.ts`, `http/admin-search-abuse.routes.ts`, `jobs/search-abuse-purge.ts` | New | Abuse log, list, purge | Your decision |
| `apps/api/src/config/env.ts` | Existing | Config values | Your decisions |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Migration SQL (hand-written) + model | New | 50 |
| `normalize.ts` | New | 20 |
| `ports.ts`, `search-indexer.ts` | New | 120 |
| `search-documents.pg.ts` | New | 45 |
| Handlers, job, CLI | New | 70 |
| Rate-limit tiers + middleware | New/modified | 40 |
| Abuse log, repository, route, purge | New | 75 |
| `env.ts` | Modified | 10 |
| **Total** | | **~430** |

**6. Implementation steps:** normalization tests (Ethiopic `ሀና`, NFKC width forms, case-fold) → normalization → indexer unit tests (per-audience text; hidden fields never in `publicText`; `invited`/`private` → delete) → migration (verify on PostgreSQL 17 with `pg_trgm`) → `.pg.ts` upsert → handlers, job, CLI → rate-limit tiers → abuse log, admin route, purge.

**7. Testing plan:** unit — normalization; document builders (problem text absent from `publicText`; evidence absent everywhere; team names absent). Integration — events update/delete documents (visibility change, archive, delete, unpublish); reindex rebuilds; tier selection (member, new account, visitor) and 429 with retry time; abuse rows upserted per hour with hashed IPs only; purge after 90 days; admin list restricted to admins (`[SEC-01]`).

**8. Acceptance criteria:** the index reflects eligibility and per-audience text within one outbox cycle; search limits apply by tier; abuse hits are logged with hashed IPs and purged on schedule.

**9. Dependencies and integration:** prerequisites P1.3 (profiles, events), P1.6 (project events), P1.2 (admin), M0.2 (outbox, limiter); provides index, normalization, tiers, abuse API; downstream S02–S05, P1.10, P1.11. Unresolved: A-1, A-2, A-3.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

**S01 notes (2026-11-16, the search index, split by D-378):**
- **Built:**
  - Migration `0010_p1_9_search`: `CREATE EXTENSION IF NOT EXISTS pg_trgm` (hand-written) plus the generated table. `search_documents` has primary key (entity type, entity id), the audience, `public_text` and `member_text`, tsvectors written by the upsert, project sort keys and `archived`. Indexes: GIN on both tsvectors, trigram GIN on both texts, B-tree on the sort keys. The Prisma model declares all of it, so `db:drift` shows no difference.
  - `normalizeSearchText` (shared): NFKC, lowercase, punctuation and symbols to spaces except a hyphen, apostrophe or period inside a word; Ethiopic letters kept and Ethiopic punctuation dropped.
  - `documents.ts`: the rule set for who may find what (see the D-f decision and A-1). Visitors match summary fields of public items; members also match problem, solution and target users; bios, evidence and team names are never included. Invited-only, private, draft, deleted and hidden items, and suspended or unverified accounts, get no document.
  - `SearchIndexer`: index one entity (write, or delete when no longer searchable).
  - `searchDocumentsPg`: bound-parameter raw SQL, with `search-documents.mysql.md` for the MySQL form.
  - `PrismaSearchSources`, English labels, and `npm run search:reindex -- [--entity …] [--after <id>]`.
- **Change from the plan:** `normalizeSkillName` keeps its own key. Making it delegate to search normalization would strip punctuation and change existing skill keys ("C++" → "c").
- **Deploy note:** the migration enables `pg_trgm`, a trusted extension that the database owner may create; Render's PostgreSQL supports it.
- **Tests:**
  - `normalize.test.ts` (4) and `documents.test.ts` (13): per-audience text, hidden fields never public, every ineligible case.
  - `search.index.test.ts` (4, real PostgreSQL): an Ethiopic name found by the word and its first letter; members-only profiles found by members only, and suspended accounts leave the index; visitors never match problem text and evidence is never indexed; private leaves the index; reindex rebuilds and repeats without change.
  - Shared 85, API unit 431, integration 443 pass. Lint has 0 errors, depcruise is clean, and the raw-SQL check is clean.
- **No public text.**
- **Actual LOC:** about 380 hand-written production lines (estimate ~300; the generated migration SQL isn't counted).

**S02 notes (2026-11-16, sync, rate limits and abuse log, split by D-378):**
- **Built:**
  - Outbox handlers re-index one entity per event. Profiles: `ProfileUpdated`, `ProfileVisibilityChanged`, the new `EmailVerified` (published when the email link is used) and `PasswordChanged` (a reset also confirms the email). Projects: published, updated, unpublished, visibility changed, archived, unarchived, deleted, restored.
  - `search.refresh-sort-keys` every 5 minutes copies changed follower counts and last-activity times into project documents (A-3).
  - Rate-limit policies `searchMember` (60/min, 600/h), `searchNewAccount` (20/min, 200/h, for accounts younger than `SEARCH_NEW_ACCOUNT_DAYS` = 7) and `searchVisitor` (20/min, 200/h per IP). They can be overridden like every policy.
  - `searchLimit(container)` picks the tier and answers a hit with 429 `SEARCH_RATE_LIMITED` (with the retry time).
  - Each hit adds to `search_abuse_events` (migration `0011`), one row per account or hashed IP per hour. Logging never delays the answer.
  - `GET /admin/search-abuse` (admins, newest first, 50 a page, with names for accounts).
  - `search.purge-abuse` daily after `SEARCH_ABUSE_RETENTION_DAYS` (90).
- **Changes from the plan:**
  - Events re-index directly in the outbox handler (retried by the outbox) instead of queuing a separate `search.index` job: the same idempotent work, one step fewer.
  - The IP hash is an HMAC with the existing rate-limit secret and a search-specific label instead of a new `IP_HASH_SALT`, so no new hosted secret is needed.
  - `UserStatusChanged` and account deletion arrive with P1.11 and P1.12; until then suspended and deleted accounts are left out when the index is read or rebuilt (A-2).
- **Tests:**
  - `search.sync.test.ts` (4):
    - A project made private leaves the index after its event, and a verified email brings a profile in.
    - The follower refresh changes one document, then none.
    - The tiers: members 3, new accounts 1 and visitors 1 per IP with the test limits; 429 with `SEARCH_RATE_LIMITED` and `Retry-After`.
    - One abuse row per subject and hour, visitors as a 32-character hash only; admins list the log (members 403); the purge removes rows past 90 days.
  - `rate-limit.test.ts` lists the new policies.
  - Shared 85, API unit 431, integration 447 pass. Lint has 0 errors, depcruise is clean, and the raw-SQL check is clean.
- **Public text, approved (D-381):** 3 error strings: "You’re searching very quickly. Please wait a moment and try again." and the versions with the seconds ("…Please wait {{count}} second(s) and try again."). They follow your D-e wording.
- **Actual LOC:** about 360 production lines (estimate ~330).

### PP1.9-S02 — People search API and blind email invites

> **Split (D-382, 2026-11-16):** built as S03 (search with keyword and filters), S04 (ordering without a keyword, Connected label, snippets) and S05 (blind email invite, removal of the temporary lookup). Later plan slices: project search S06, web people search S07, web Marketplace S08.

**1. Identity**
- **Feature:** `GET /search/people` returns active, verified members whose profiles the searcher can see (members-only included for members), excluding self and blocked users, matched by keyword (full-text + trigram, Ethiopic-safe) and filters (skills, sectors, interests, country, city, languages with an optional minimum level, roles, "can help with", "looking for"), ordered by relevance (with keyword) or by your relevance signals with a daily-stable shuffle (without), with a "Connected" label and visible-field snippets. A blind `POST /projects/:id/invitations/by-email` lets team owners/admins invite an exact email with a constant response.
- **Value:** NET-09 (UC-02), PERF-03; replaces P1.7's temporary lookup.

**2. Traceability**
- **SRS:** NET-09, PERF-03, SRS §7.2, TRS-02, PRF-06.
- **Plan tasks:** T3 (people search query: filters and keyword; exclude blocked, inactive and self). P1.7 A-10 replacement (your decision).
- **Inherited acceptance:** "[NET-09] each filter alone and combined; members-only profiles hidden from visitors; blocked users absent; Ethiopic name `ሀና` found by `ሀና` and by the prefix `ሀ`; UC-02 query (`lookingFor=co_founder`)".

**3. Scope**
- **Included:**
  - `GET /search/people?q=&skills=&sectors=&interests=&country=&city=&languages=&languageMinLevel=&roles=&canHelpWith=&lookingFor=&page=` (auth; `searchRateLimit`): visitors → 401 with a sign-in-required code (people search is members only).
  - **Query** (`people-search.pg.ts`): eligibility from `search_documents` (`entityType = profile`) joined to profiles/users (active, verified, not deleted) — members see `audience ∈ {public, members}`; excludes self and `BlockQuery.blockedIdsFor(searcher)`; filters via `profile_tags`, `profile_skills`, `profile_languages` (with `proficiency ≥ min` when `languageMinLevel` is set; null proficiency matches only without a minimum); keyword: `tsvMember @@ plainto_tsquery('simple', normalized q)` OR trigram similarity on `memberText` above a threshold (prefix support via `q:*`), ranked by `ts_rank` + similarity, tie-break recently active.
  - **No-keyword ordering:** score = number of matched filter values → shared sectors/interests with the searcher → mutual connections count (batched via `ConnectionQuery`) → recently active → daily-stable shuffle among equal scores (`hash(searcherId, profileId, YYYY-MM-DD)`); never uses personal attributes beyond the listed signals (your decision).
  - **Pagination:** offset pages of 20, capped at 500 results; `total` returned exactly up to 500, then `'500+'`.
  - **Result DTO:** `{ userId, displayName, headline, avatarUrl, location, languages: [{ code, proficiency }], matchedSkills, tags, connectionStatus (incl. 'connected'), snippet? }`; snippets built only from fields in `memberText` (all visible to members) with highlighted terms.
  - **Blind email invite** `POST /projects/:id/invitations/by-email` (owner/admin per P1.7 policy, `socialAction`, `rateLimit('emailInvite')` 20/day per inviter, config): body `{ email, permission, roleTitle? }`; normalize; if it matches a verified, active member not blocked either way with the inviter and not already on the team → create the normal invitation (P1.7 `TeamService.invite`, incl. cap and owner-only admin rules); otherwise do nothing; **always** 202 `{ status: 'sent_if_eligible' }`; every attempt logged (`email_invite_log`: inviter, project, hashed email, matched bool, time; 90-day retention, A-4); no timing difference beyond normal variance (the non-matching path performs the same lookup).
  - Removal of P1.7's temporary lookup endpoint.
- **Excluded:** web (S04); email invitations to non-members (later).
- **Behavior after:** members find people by any combination of filters and keywords, safely and quickly.
- **Edge cases:** `q` of 1 character → prefix search only (trigram needs ≥ 2; Ethiopic single character uses `q:*`); unknown vocab code in filters → 422; `languageMinLevel` without `languages` → 422; blocked user found by exact name → absent; members-only profile visible to members.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/search/application/people-search.service.ts` | New | Validation, ordering, DTO | T3 |
| `apps/api/src/modules/search/infrastructure/people-search.pg.ts` (+ `.mysql.md`) | New | Query | T3 |
| `apps/api/src/modules/search/http/search.routes.ts` | New | `GET /search/people` | Plan |
| `packages/shared/src/schemas/search.ts` | New | Contracts | Plan |
| `apps/api/src/modules/projects/application/team.service.ts`, `http/team.routes.ts` | Existing (PP1.7-S03) | Invite by email; remove temporary lookup | Your decision |
| `apps/api/prisma/schema.prisma` | Existing | `email_invite_log` | Your decision |
| `apps/api/src/shared/http/rate-limit-policies.ts` | Existing | `emailInvite` | Your decision |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `people-search.service.ts` | New | 110 |
| `people-search.pg.ts` | New | 120 |
| `search.routes.ts` | New | 25 |
| `schemas/search.ts` | New | 55 |
| Email invite (service + route + log model + policy) | New/modified | 85 |
| Remove temporary lookup | Modified | 15 |
| **Total** | | **~410** |

**6. Implementation steps:** seed fixture (≈ 200 profiles incl. Ethiopic names, tags, languages with levels, blocks) → integration tests → query → service and ordering → route → email invite with timing-neutral path → remove the old lookup and update P1.7 tests.

**7. Testing plan:** [NET-09] each filter alone and combined; members-only profiles found by members (visitors get 401); blocked users absent in both directions; `ሀና` found by `ሀና` and by `ሀ`; UC-02 `lookingFor=co_founder` returns the expected people; language minimum (fluent excludes basic; unstated proficiency only without minimum); no-keyword ordering follows the signals; same order on repeated calls the same day, different shuffle among ties the next day (fake clock); 500 cap and `'500+'`; email invite: matching verified member → invitation created; unknown email, unverified, blocked or existing member → nothing created; identical responses in all cases; 21st email invite per day → 429; logs stored with hashed emails. Performance: local p95 < 300 ms on the seeded set.

**8. Acceptance criteria:** people search returns only eligible, visible, unblocked members with correct filters, ordering and Ethiopic matching (NET-09); the email invite never reveals whether an address is registered.

**9. Dependencies and integration:** prerequisites S01, P1.5 (`BlockQuery`, `ConnectionQuery`), P1.7 (`TeamService.invite`); provides people search API, blind invite; downstream S04, P1.14. Unresolved: A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

**S03 notes (2026-11-16, people search with keyword and filters, split by D-382):**
- **Built:** `GET /search/people`. It is for signed-in members only (visitors 401), sits behind the tiered search limit (S02), and is never indexed.
  - **Query parameters:** `q`, `skills`, `sectors`, `interests`, `roles`, `canHelpWith`, `lookingFor`, `languages` with an optional `languageMinLevel`, `country`, `city`, `page` (1–25).
  - Filter values are comma-separated codes checked against the vocabularies (422 otherwise; a minimum level without a language is also 422). Within a filter any value matches; every filter given must match.
  - **Keyword:** every word as a prefix in the member text (`'word':*`, so `ሀ` finds `ሀና`), or a close trigram match of the whole text. Ranked by both; then recently active.
  - **Eligibility:** checked again at query time (active, verified, not deleted, A-2). Never the searcher or anyone in a block with them, in either direction. Never by email.
  - **Language minimum:** matches only stated levels at least that high.
  - **Results:** 20 a page, at most 500; the total reads "500+" above 500 (A-5).
  - **Result card:** name, headline, photo, country and city, languages with levels, and the searched skills the person has. Never the email or bio.
  - Files: `people-search.pg.ts` (with `people-search.mysql.md`), `PeopleSearchService`, `PrismaPersonCards`, shared `peopleSearchQuerySchema` and DTOs.
- **Found and fixed in shared code:** the rate limiter named its Redis counters by policy and key type only. The search tiers have two rules with the same key type (per minute, per hour), so both rules shared one counter and the library refused the request as "counted twice". The counter name now includes the rule's window: `rl:<policy>:<keyBy>:<windowSec>:`. Existing counters start fresh after deploy; no other code depends on the format (`rate-limit.test.ts` updated).
- Checked first: PostgreSQL here splits Ethiopic names into words, and prefix queries and trigrams work for Ethiopic.
- **Tests:** `search.people.test.ts` (6):
  - Visitors 401; Ethiopic by name and first letter; partial Latin names; never yourself.
  - Blocks in both directions.
  - Every filter alone and combined, incl. UC-02 `lookingFor=co_founder`; matched skills; no email in results.
  - The language minimum (fluent passes, basic and unstated don't).
  - 422 for unknown codes, a minimum without a language, and page 26.
  - 505 people: 20 a page, page 25 full, total "500+".
  - Results: shared 85, API unit 431, integration 453 pass. Lint has 0 errors; depcruise and the raw-SQL check are clean.
- **No public text.**
- **Actual LOC:** about 315 production lines (estimate ~300).

**S04 notes (2026-11-16, people ordering and the Connected label, split by D-382):**
- **Built:**
  - Without a keyword, the order uses only your D-g signals:
    1. how many of the chosen filter values the person matches (tags, skills, languages);
    2. sectors and interests shared with the searcher;
    3. mutual connections;
    4. the day they were last active;
    5. then a daily shuffle among equal scores (md5 of searcher, person and the UTC day), the same all day and different the next.
  - "Last active" counts by day so that people active the same day are equal and get shuffled; by the exact time, the shuffle would almost never apply.
  - With a keyword: best match first, then the day last active, then the same shuffle.
  - Each result has `connected` (shown as "Connected" in S07); connections are never left out.
  - The searcher's codes and connections come from `profile_tags` and `connectionQuery` (block-aware).
- **Change from the plan:** no snippets in people results. A person's search text is the card itself (name, headline, place, skills, tag labels), stored in lowercase, so a snippet would repeat the card less readably. Snippets stay for project search (S06), where a keyword can match text the card doesn't show (problem, solution, target users).
- **Tests:** `search.people-order.test.ts` (3):
  - More matched values first, then shared sectors, then mutual connections.
  - Connections labelled and still listed.
  - Twelve equal people keep their order on repeated calls and get a different shuffle the next day (fake clock).
  - Results: shared 85, API unit 431, integration 456 pass. Lint has 0 errors; depcruise and the raw-SQL check are clean.
- **No public text.**
- **Actual LOC:** about 95 production lines (estimate ~160; no snippets).

**S05 notes (2026-11-16, blind email invite, split by D-382):**
- **Built:** `POST /projects/:id/invitations/by-email` (`socialAction`, policy `emailInvite` 20 a day per inviter, body `{ email, permission, roleTitle? }`). It always answers 202 `{ status: 'sent_if_eligible' }`.
  - The inviter's own rights come first: owner or admin, who may grant admin, and the project not archived. So a refusal never depends on the address.
  - Then a verified, active member with that exact email (case ignored) gets the normal P1.7 invitation, with all its rules: not the inviter, no block either way, not on the team, nothing open, team not full. Anyone else gets nothing.
  - Every attempt goes to `email_invite_attempts` (migration `0012`) with the email as a 32-character HMAC (rate-limit secret plus its own label, no new secret), the inviter, the project and whether it matched. Admins only (database); purged daily after `EMAIL_INVITE_LOG_RETENTION_DAYS` (90, A-4).
- **Change from the plan, sequencing:** P1.7's temporary invite lookup stays until S07. The web invite dialog still uses it, and S07 replaces the dialog with people search and this email invite, so the lookup is removed there with the web change. Until then the lookup's exact-email path still shows a match, as approved in P1.7 (D-321).
- **Tests:** `projects.email-invite.test.ts` (4):
  - An eligible member invited, with a hashed log and no address.
  - Nobody, unverified, blocked, already on the team and yourself all get the identical answer and no invitation.
  - Editors get 403 before any lookup (nothing logged); the 21st attempt in a day gets 429.
  - The 90-day purge.
  - Results: shared 85, API unit 431, integration 460 pass. Lint has 0 errors, depcruise and the raw-SQL check are clean, no drift.
- **No new public text** (the web wording "Invitation sent if this address belongs to an eligible AyoungVest member" comes with S07; the daily limit uses the existing "Too many attempts" message).
- **Actual LOC:** about 145 production lines (estimate ~160).

**S06 notes (2026-11-18, project search and the Marketplace API, plan S03):**
- **Built:** `GET /search/projects` (optional sign-in, the S02 search tiers; visitors per IP).
  - **Visitors:** Public summary projects only, matched on summary fields only, and summary fields only in results: no owner or team names, no follower counts, no contacts, no snippet.
  - **Members:** Public summary and Members projects, matched also on problem, solution and target users; never a project whose owner is in a block with them (either direction). Results add the owner's name, the follower count, and a snippet from problem, solution or target users when the keyword matched there.
  - Invited, private, draft, deleted and moderated projects are never in the index (S01), so never in results.
  - Archived only with `includeArchived=true`, marked `archived` (S08 hides join and support actions).
  - Filters: types, stages, sectors (primary or extra), support needed, skills, country, city.
  - Sorts: relevance (default with a keyword; pages of 20, at most 500, total "500+"), newest (default without), most active, most followed (cursor pages).
  - The card builder keeps the hidden text separate from the summary, so it can only reach a snippet, never a visitor's result.
- **Tests:** `search.projects.test.ts` (6):
  - Visitors: only Public summary, no member fields, nothing found by a word that appears only in the problem; members find both levels and get the problem snippet.
  - A block hides the owner's projects from that member (visitors unaffected).
  - Archived only with "Include archived".
  - Every filter, including an extra sector; an unknown code is 422.
  - Most followed by cursor (22 projects, 20 + 2), newest and most active, relevance by page, a bad cursor is 422.
  - An Ethiopic title found by the word and its first letter, by members and visitors (the same test string as the people search test).
  - Results: shared 85, API unit 431, integration 466 pass. Lint has 0 errors; depcruise and the raw-SQL check are clean; no drift.
- **No public text.**
- **Actual LOC:** about 346 code lines, 409 with comments (estimate ~330).

**S07 notes (2026-11-18, web people search page, split by D-393):**
- **Built:** Network › **Find people** (`/network?tab=find`), a fifth tab.
  - A search box (accessible name "Search people"); the keyword applies 300 ms after typing stops.
  - The keyword and the page are in the URL (`q`, `page`), so a search survives a reload and can be shared; a new keyword starts again at page 1. Without a keyword the API's own order applies (D-g).
  - Result count ("2 people", "More than 500 people"), pages of 20 with Previous, Next and "Page 2 of 25".
  - Cards (D-394): photo, name (opens the profile, where Connect and Follow are), headline, place, languages with levels, "Matching skills: …", and "Connected" for connections. No buttons on the cards.
  - States through the standard boundary: loading, the approved empty state "No results" / "Try different words or remove some filters." (D-216), and errors. A search rate limit shows the search wording with the wait time ("Please wait 30 seconds and try again"); the shared error mapping now handles `SEARCH_RATE_LIMITED` with a wait time like `RATE_LIMITED`.
  - The Connections empty state gets the approved "Find people" action (D-216), opening the new tab.
  - The tab row scrolls on its own on narrow screens (five tabs are wider than a phone), not the page.
- **Changes from the plan:**
  - No separate rate-limit notice component: the standard error state shows the search wording.
  - No `/search/people` redirect: the page lives in the Network tab only.
  - `SortSelect` moves to S10 (only the Marketplace sorts).
- **Tests:** `search.test.tsx` (4): results from the URL with every card field and one "Connected"; typing applies after it stops, keeps `tab`, drops `page`; "More than 500 people", Previous disabled on page 1, Next to page 2; the empty state, and the search wording with 30 seconds on a 429.
  - Results: web 395 pass (62 files), type check and lint clean. E2E in Chrome: network, network-profile and layouts specs 25 pass, 8 skipped by design (phone runs of the specs that change accounts). The UC-02 spec comes with S08.
- **New public text (for approval):** `search:people.label` "Search people", `search:people.placeholder` "Name, skill, role or place", `search:people.count` "{{count}} person" / "{{count}} people", `search:people.countMany` "More than 500 people", `search:people.matchedSkills` "Matching skills: {{skills}}", `search:pagination.label` "Pages", `search:pagination.previous` "Previous", `search:pagination.next` "Next", `search:pagination.page` "Page {{page}} of {{pages}}". Approved and newly added to the files: `network:findPeople` and `network:tabs.find` "Find people", `common:empty.search`.
- **Actual LOC:** about 281 lines added, markup and comments included (estimate ~385).

**S08 notes (2026-11-18, people search filters, split by D-393):**
- **Built:**
  - **"Open to co-found"** beside the search box: one toggle (FD-5c). The API gets `openToCofound=true`, which matches either `co_founder` in looking for or `co_founding` in can help with. Before, filters could only be combined with AND, so this needed a small API addition (contract, service, query, MySQL note, one integration check).
  - **Filters** button (with the number chosen, "Filters (3)") opening a side panel: skills, sectors, interests, roles, looking for, can help with, country, city or town, languages, using the existing pickers and the approved profile labels. Each change applies at once; the city after typing stops. "Clear filters" and "Show results" at the bottom.
  - **Minimum level** appears only once a language is chosen ("Any level" or a proficiency) and goes away with the last language. The language picker got an option to hide its per-language level (`levels={false}`); the profile editor is unchanged.
  - **Chips** for every chosen value under the search box, each removing itself, plus "Clear filters" (the keyword stays). They wrap on narrow screens.
  - The empty state offers "Clear filters" when filters are on.
  - Every filter is in the URL, like the keyword (S07).
- **E2E (UC-02):** `find-cofounder.spec.ts`: sign in, Network › Find people, "Open to co-found", the skill "Soil science" in the panel, the match shows "Matching skills: Soil science", open the profile, Connect with a note, Pending. The e2e seed has two new accounts used only here (`e2e-cofound-seeker`, `e2e-cofounder`, the second looking for a co-founder with that skill) and now puts every seeded profile in the search index, as `search:reindex` does.
- **Tests:** `search.test.tsx` +3 (quick filter and its chip; the panel: a sector, the minimum level only after a language and removed with it; chips for each value, Filters (5), Clear filters keeps the keyword); `search.people.test.ts` + the open-to-co-found case (either tag, combined with a sector).
  - Results: shared 85, web 398, API unit 431, integration 466 pass. E2E locally in Chrome: 147 pass, 34 skipped by design; `find-cofounder.spec.ts` passes. 7 tests fail locally (admin roles, admin users, the admin routing and layout tests when run together, and the PWA install check, which Chrome refuses in a private window, `in-incognito`). The same 7 fail on main's code locally (checked in `D:/ayoung_wt/p12`), and each passes when run alone, so they are a local-run problem, not S08; main's CI is green. Lint has 0 errors; depcruise and the raw-SQL check are clean.
- **New public text (for approval):** `search:filters.button` "Filters", `search:filters.buttonCount` "Filters ({{count}})", `search:filters.title` "Filters", `search:filters.description` (screen readers only) "Choose what the people you find should have in common.", `search:filters.show` "Show results", `search:filters.openToCofound` "Open to co-found", `search:filters.minLevel` "Minimum level", `search:filters.anyLevel` "Any level", `search:filters.minLevelChip` "At least {{level}}", `search:filters.remove` (screen readers) "Remove filter: {{label}}". Approved and newly added to the files: `common:search.clearFilters` "Clear filters" (D-216).
- **Actual LOC:** about 417 lines added, markup included (443 counting the language picker's re-indent; estimate ~280).

**S09 notes (2026-11-18, the invite dialog and removal of the temporary lookup, split by D-393):**
- **Built:** the project team's "Invite member" dialog uses search instead of P1.7's temporary lookup.
  - **A name** (two characters or more) searches members with people search (S03): every eligible member, not only your connections; blocked people never appear. Each result shows the name, the headline and "Choose".
  - **An email address** goes straight to the permission step ("Inviting dawit@example.com."); sending uses the blind email invite (S05, D-d), which always answers "Invitation sent if this address belongs to an eligible AyoungVest member." The dialog then stays open with that message and Cancel becomes Close. A malformed address shows the approved "Enter a valid email address."
  - Someone already on the team or already invited is no longer flagged in the list; choosing them shows the invite's own error, as before.
- **Removed:** `GET /projects/:id/invite-lookup` with its service method, the connections-by-name repository query, the `inviteLookup` rate-limit policy, `inviteLookupSchema` and `InviteCandidateDto`, the web call, the strings "Already on the team" and "Already invited", and the lookup's integration and contract tests (D-321's interim lookup, D-385).
- **Tests:** `Team.test.tsx`: by name through people search (choose, Admin for the owner, send); by email (a malformed address refused; the constant answer; the request goes to `invitations/by-email`; Close replaces Cancel). `join-project.spec.ts`: both invite flows updated (email skips "Choose"; the answer is shown, then the dialog closes).
  - Results: shared 84 (the lookup's contract test removed), web 399, API unit 431, integration 463 (one Redis-unreachable timing test in `rate-limit.test.ts` failed in the full run and passes alone, 4 of 4), e2e for join-project, find-cofounder and projects 26 passed and 1 skipped. "Switched off, then a neutral decline" failed once in each full run, on desktop and then on mobile. It does not use the invite dialog, and it passed 6 of 6 alone (`--repeat-each=3`). This joins the known full-run failures on this PC; CI is the reference. Lint has 0 errors; depcruise and the raw-SQL check are clean.
- **Public text (for approval):** changed `projects:invite.searchHint` "Search members by name, or use their full email address." (was "Use their full email address, or a name to search your connections."), changed `projects:invite.nobody` "No members found with that name." (was "No one found. Check the email address, or connect with them first."), new `projects:invite.chosenEmail` "Inviting {{email}}.", new `projects:invite.emailSent` "Invitation sent if this address belongs to an eligible AyoungVest member." (the wording in the plan and the S05 contract). Removed "Already on the team" and "Already invited".
- **Actual LOC:** about 71 lines added and 127 removed (estimate ~130 added, ~120 removed).
**S10 notes (2026-11-20, the Marketplace, split by D-398):**
- **Built:** `/projects` is the Marketplace (`ProjectsBrowsePage`, replacing "Coming soon"), for members and visitors (PRJ-09, PRJ-06).
  - A keyword (300 ms after typing stops), a filter panel (type, stage, sectors, support needed, skills needed, country, city) with chips, "Include archived" and a sort (Best match only with a keyword, Newest, Most active, Most followed), all in the URL.
  - Results come 20 at a time with "Show more": by cursor for the sorts, by page for Best match, at most 500 ("More than 500 projects").
  - **Cards** (`ProjectResultCard`): name (opens the project page), summary, type · stage · sectors · place, support needed. Members also see the owner and the follower count, and, with a keyword, the matched hidden-field text with the words marked. Visitors get "Sign up to connect with this team" (D-b). Archived cards show "Archived" and neither support needed nor the sign-up prompt (D-c).
  - Empty state with Clear filters; the search wait message on a rate limit (shared error state).
- **Shared with Find people:** the filter panel (`FilterSheet`) and the chip list (`FilterChipList`) now serve both pages; Find people behaves as before.
- **Different from the plan:** one "Show more" list for every sort instead of numbered pages for relevance (simpler, and the same as the network lists); the support-needed line is hidden on archived cards as well as the prompts.
- **Tests:** `marketplace.test.tsx` (7): visitor and archived cards, member owner/followers/marked snippet, the sort options and URL, Include archived and chips, Show more by cursor and by page, empty and rate-limit states. `e2e/marketplace.spec.ts`: UC-03 discovery (a member filters by a skill needed, opens the project, asks to join; desktop only) and visitor vs member results (only the Public summary project for the visitor, with the sign-up prompt and no follower count; both projects for the member).
  - Results: web 406 (63 files), lint 0 errors, typecheck clean, depcruise and raw-SQL clean; e2e marketplace 4 passed and 1 skipped by design; find-cofounder and projects 18 passed, 1 skipped.
- **Public text (for approval):** `search:projects.*`: "Search projects" (screen readers), placeholder "Name, summary, sector or place", "{{count}} project" / "{{count}} projects", "More than 500 projects", "Include archived", "Sort by", "Best match", "Newest", "Most active", "Most followed", "Choose what the projects you find should have in common." (screen readers), "Sign up to connect with this team". The page title reuses "Marketplace"; filter labels reuse the approved project form labels.
- **Actual LOC:** about 640 production lines added and 47 removed (estimate ~500, D-398): over the 500 limit, mostly the page and the filter panel markup. Tests and docs not counted.
**S11 notes (2026-11-20, the admin search-abuse list, split by D-398):**
- **Built:** an admin-only console section "Search abuse" (`/admin/search-abuse`, after Featured projects in the navigation) over the existing API (`GET /admin/search-abuse`, S02): who reached a search limit, newest first, one row per account or hashed IP and hour, 50 at a time with "Show more".
  - Each row: the account name linking to its admin user page, or "Visitor <code>" with the first 8 characters of the IP hash (raw IPs are never stored); the limit tier; how many times; the hour and the last hit.
  - Read-only, as planned: the actions (an expiring IP block, a search restriction) come with P1.11. Empty state when no one reached a limit.
  - Shared types `SearchAbuseRowDto` and `SearchAbusePageDto`; the API route is typed with them.
- **Tests:** `SearchAbusePage.test.tsx` (3): account link and visitor code (the full hash never shown), tiers and counts, Show more by cursor, empty state; the sections and router tests list the new section. `e2e/admin/search-abuse.spec.ts`: the admin opens it from the console navigation and sees a seeded visitor row; a member gets no page. The e2e seed writes that one row directly (upserted), so no test has to exhaust a shared search limit (the plan suggested triggering the limit).
  - Results: web 409 (64 files), lint 0 errors, typecheck clean, depcruise and raw-SQL clean; the abuse API integration test 4 passed; e2e 5 passed.
- **Public text (for approval):** `admin:nav.searchAbuse` and `admin:searchAbuse.title` "Search abuse"; intro "Accounts and visitors who reached a search limit, newest first, one row per hour. Visitors appear only as a short code from their hashed IP address. Actions on these come later."; "Visitor {{code}}"; tiers "Visitor limit", "New account limit", "Member limit"; "{{count}} time" / "{{count}} times"; "Hour from {{time}}"; "Last: {{time}}"; empty "No one has reached a search limit".
- **Actual LOC:** about 170 production lines (estimate ~170, D-398). Tests and the seed row not counted.

### PP1.9-S03 — Project search and Marketplace API

**1. Identity**
- **Feature:** `GET /search/projects` serves both members and visitors. Members find `public_summary` and `members` projects by keyword (summary fields plus problem, solution, target users) and filters; visitors find only `public_summary` projects by summary fields, receive summary-only results without team names, member counts or contact details, and are rate-limited per IP. Filters: types, stages, sectors (any of primary + extras), country/city, support needed, skills needed, include archived (off by default). Sorts: newest, most active, most followed (cursor), or relevance for keywords (offset, capped). Snippets only from fields the viewer can see.
- **Value:** PRJ-09, PRJ-06 (no leaks), PERF-03.

**2. Traceability**
- **SRS:** PRJ-09, PRJ-06, PERF-03, SRS §7.2.
- **Plan tasks:** T4 (filters, sorts, visibility gate).
- **Inherited acceptance:** "[PRJ-09] each filter and sort; `invited`/`private` projects never returned; draft never returned; reindex on visibility change".

**3. Scope**
- **Included:**
  - `GET /search/projects?q=&types=&stages=&sectors=&country=&city=&supportNeeded=&skills=&includeArchived=&sort=newest|active|followed|relevance&cursor=&page=` (optional auth; `searchRateLimit` picks visitor tier per IP).
  - **Query** (`project-search.pg.ts`): visitor → `audience = public` only, keyword on `tsvPublic`/`publicText`; member → `audience ∈ {public, members}`, keyword on `tsvMember`/`memberText` (members can see full details of both levels, so member text is visible to them, your rule); `invited`/`private`/drafts/deleted/moderated never indexed (S01); `archived = false` unless `includeArchived=true`; blocked owners excluded for members (`BlockQuery`); filters via `project_tags` (support needed, sector extras) + `projects.primarySector`, `project_skills`, type/stage columns, country/city.
  - **Sorting:** `newest` (`publishedAt` desc), `active` (`lastActivityAt` desc), `followed` (`followersCount` desc) with keyset cursors; `relevance` (default when `q` present): `ts_rank` + trigram similarity, tie-break newest; offset pagination capped at 500.
  - **DTOs:** visitor → `ProjectSearchVisitorDTO` (summary fields only: id, title, summary, type, stage, sectors, location, support needed, cover image via the OG-image route or signed cover URL rule, published date; **no** owner/team names, member counts, contacts); member → `ProjectSummaryDTO` (+ owner display name, followers count, archived flag); `archived` results flagged so the UI hides join/support CTAs; snippets built only from the text column the viewer queried.
- **Excluded:** web (S05).
- **Behavior after:** members and visitors browse and search projects without any leakage.
- **Edge cases:** a word only in `problem` → member finds the project, visitor doesn't (test); a `members` project → never in visitor results; project switched to `invited` → gone after reindex; sector filter matching an extra sector; `includeArchived` for visitors applies to `public_summary` archived only.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/search/application/project-search.service.ts` | New | Audience rules, DTOs, sorting | T4 |
| `apps/api/src/modules/search/infrastructure/project-search.pg.ts` (+ `.mysql.md`) | New | Query | T4 |
| `apps/api/src/modules/search/http/search.routes.ts` | Existing (S02) | `GET /search/projects` | Plan |
| `packages/shared/src/schemas/search.ts` | Existing (S02) | Contracts | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `project-search.service.ts` | New | 120 |
| `project-search.pg.ts` | New | 130 |
| `search.routes.ts` | Modified | 20 |
| `schemas/search.ts` | Modified | 60 |
| **Total** | | **~330** |

**6. Implementation steps:** seeded projects fixture (all visibilities, statuses, archived, sectors, Ethiopic titles) → integration tests incl. leak tests → query → service and DTOs → route.

**7. Testing plan:** [PRJ-09] each filter and each sort (cursor stability); `invited`/`private` never returned (plan); draft never returned (plan); reindex on visibility change (plan); visitor sees only `public_summary` with summary-only DTO (no team names, counts, contacts); **a visitor searching a word that appears only in a hidden field gets no result for that project** (your decision); member finds it; snippets contain only visible-field text; include-archived off by default; blocked owner's projects absent for the member; visitor rate limit per IP; Ethiopic title search; 500 cap. Local p95 < 300 ms.

**8. Acceptance criteria:** projects are searchable per audience with all filters and sorts (PRJ-09), never revealing hidden text or non-public projects (PRJ-06).

**9. Dependencies and integration:** prerequisites S01, P1.5 (`BlockQuery`), P1.6 (projects); provides project search API; downstream S05, P1.14. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.9-S04 — Web people search and invite search

> **Split (D-393, 2026-11-18):** built as S07 (people search page: keyword, results, cards, paging, states, rate-limit notice, "Find people" tab), S08 (filter panel: pickers, language minimum, "Open to co-found", active filter chips, `find-cofounder.spec.ts`) and S09 (invite dialog with real search and the blind email invite; removal of the temporary lookup). Plan S05 (Marketplace) becomes S10.

**1. Identity**
- **Feature:** a people search page (Network › "Find people") with keyword input (300 ms debounce), a filter panel (sheet on mobile) using the P1.3 pickers (skills, sectors, interests, roles, can-help-with, looking-for, country/city, languages with a minimum level that appears after choosing a language), an "Open to co-found" quick filter, active filter chips, shareable URL state, result cards (avatar, name, headline, location, languages with levels, matched skills, "Connected" label, Connect/Follow buttons), states and the rate-limit message. The P1.7 invite dialog switches to people search plus the blind exact-email invite.
- **Value:** NET-09 and UC-02 in the UI; P1.7 commitment.

**2. Traceability**
- **SRS:** NET-09, UI-03, UI-05, ACC-A-01.
- **Plan tasks:** T6 (people page with filter panel, chips, states, debounce), `nav-items.ts` ("Network gets a 'Find people' tab").
- **Inherited acceptance:** E2E `find-cofounder.spec.ts` (UC-02 up to sending the connection request).

**3. Scope**
- **Included:** `PeopleSearchPage` (`/network?tab=find`, also `/search/people` redirect); shared `FilterPanel`, `ActiveFilterChips`, `useSearchParamsState` (URL ↔ filters), `SortSelect` (used by S05); `PeopleFilters` composition; `PersonResultCard` (P1.5 `PersonRow` + `ConnectButton` + language levels); "Open to co-found" toggle (`lookingFor=co_founder` OR `canHelpWith=co_founding`, FD-5c); results list with "500+" display and page navigation; `SearchRateLimitNotice` (translated with retry time); visitor → sign-in prompt; P1.7 `InviteMemberDialog` updated: search members via `GET /search/people`, plus an "Invite by email" field that always shows "Invitation sent if this address belongs to an eligible AyoungVest member"; strings `search.json`.
- **Excluded:** Marketplace (S05).
- **Behavior after:** members find people and invite teammates via real search.
- **Edge cases:** filters persisted in the URL survive reload and sharing; clearing all chips resets results; `en-XA` chips wrap; Ethiopic input.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/search/pages/PeopleSearchPage.tsx` | New | Page | Plan file table |
| `apps/web/src/features/search/components/{FilterPanel, ActiveFilterChips, SortSelect, PeopleFilters, PersonResultCard, SearchRateLimitNotice}.tsx` | New | Components | Plan + decisions |
| `apps/web/src/features/search/hooks.ts`, `useSearchParamsState.ts`, `api.ts` | New | Queries, URL state | Plan |
| `apps/web/src/features/projects/components/team/InviteMemberDialog.tsx` | Existing (PP1.7-S06) | Real search + email | Your decision |
| `apps/web/src/app/nav/nav-items.ts`, `features/network/pages/NetworkPage.tsx` | Existing | "Find people" tab | Plan |
| `packages/shared/locales/en/search.json` | New | Strings | C-7 |
| `apps/web/e2e/find-cofounder.spec.ts` | New (test, 0 LOC) | UC-02 | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `PeopleSearchPage.tsx` | New | 80 |
| Shared filter components + URL state | New | 140 |
| `PeopleFilters`, `PersonResultCard`, notice | New | 110 |
| API/hooks | New | 35 |
| Invite dialog changes | Modified | 30 |
| Nav/Network tab | Modified | 10 |
| `search.json` | New | 35 |
| **Total** | | **~440** |

**6. Implementation steps:** write `find-cofounder.spec.ts` and component tests → shared filter components → people page and cards → invite dialog → strings.

**7. Testing plan:** E2E (UC-02) — search "Open to co-found" + skill → open a profile → send a connection request with a note; invite dialog: search by name finds members; email invite shows the constant message whether or not the address exists. Unit — URL state round-trip, language minimum appears only after a language, chips, rate-limit notice. Axe passes; `en-XA` no overflow.

**8. Acceptance criteria:** members can find people with all filters and send connection requests (UC-02 R1 part); the invite dialog uses real search and the blind email invite.

**9. Dependencies and integration:** prerequisites S02; P1.3 pickers, P1.5 buttons, P1.7 dialog; provides shared filter components; downstream S05. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.9-S05 — Web Marketplace and admin search-abuse list

> **Split (D-398, 2026-11-18):** re-estimated at ~650 lines; built as S10 (Marketplace: keyword, filters, sorts, Include archived, visitor and archived cards, UC-03 discovery e2e) and S11 (admin search-abuse list). The P1.9 PR follows S11.

**1. Identity**
- **Feature:** `/projects` becomes the Marketplace: members and visitors browse projects with keyword search, filters (type, stage, sector, location, support needed, skills needed), "Include archived", and sorts (newest, most active, most followed, relevance). Visitor cards show summary fields only and "Sign up to connect with this team"; archived cards show "Archived" without join or support-needed CTAs. A small admin page lists search-abuse logs for P1.11's actions.
- **Value:** PRJ-09 in the UI (UC-03 discovery), your visitor and archived rules.

**2. Traceability**
- **SRS:** PRJ-09, PRJ-06, UI-03, ACC-A-01.
- **Plan tasks:** T6 (projects page = Marketplace), `nav-items.ts` ("Marketplace → `ProjectsBrowsePage`").
- **Inherited acceptance:** DoD "UC-03 discovery".

**3. Scope**
- **Included:** `ProjectsBrowsePage` (replaces "Coming soon" at `/projects`, `AdaptiveLayout`); `ProjectFilters` (reusing S04's `FilterPanel`, chips, URL state, `SortSelect`); results via `ProjectSummaryCard` (P1.6) with variants: visitor (summary only + sign-up CTA), archived (label, no CTAs); snippets with highlights; infinite list for sorts, paged for relevance; empty, loading, error and rate-limit states; `AdminSearchAbusePage` (`/admin/search-abuse`, admin section registry): table of accounts/IP hashes, hit counts, last hit, links to user detail; strings.
- **Excluded:** IP blocking actions (P1.11).
- **Behavior after:** UC-03 discovery works (filter by skills needed → open project → request to join).
- **Edge cases:** visitor applying member-only filters (none exist) → same filters available; switching sort resets the cursor; archived toggle preserved in the URL.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/search/pages/ProjectsBrowsePage.tsx` | New | Marketplace | Plan file table |
| `apps/web/src/features/search/components/{ProjectFilters, ProjectResultCard}.tsx` | New | Filters, card variants | Plan + decisions |
| `apps/web/src/features/admin/search-abuse/AdminSearchAbusePage.tsx`, `features/admin/sections.ts` | New/existing | Abuse list | Your decision |
| `apps/web/src/features/search/api.ts`, `hooks.ts` | Existing (S04) | Project queries | Wiring |
| `apps/web/src/app/nav/nav-items.ts`, `router.tsx` | Existing | Marketplace route | Plan |
| `packages/shared/locales/en/search.json`, `admin.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ProjectsBrowsePage.tsx` | New | 95 |
| `ProjectFilters.tsx`, `ProjectResultCard.tsx` | New | 140 |
| `AdminSearchAbusePage.tsx`, `sections.ts` | New/modified | 65 |
| API/hooks | Modified | 35 |
| Nav/router | Modified | 10 |
| Strings | Modified | 55 |
| **Total** | | **~400** |

**6. Implementation steps:** E2E (UC-03 discovery; visitor browse; archived toggle) and component tests → filters and cards → page → admin page → strings.

**7. Testing plan:** E2E — member filters by skills needed → opens a project → requests to join (UC-03 discovery); visitor browses Marketplace, sees summary-only cards with the sign-up CTA, no team names; archived toggle shows labelled archived projects without join CTA; sorting works; admin sees the abuse list after a test triggers search rate limits. Axe passes.

**8. Acceptance criteria:** members and visitors browse and search projects with all filters and sorts per their audience (PRJ-09); archived and visitor rules hold in the UI; admins see search-abuse logs.

**9. Dependencies and integration:** prerequisites S03, S04, P1.6-S08 (`ProjectSummaryCard`), P1.2 (admin registry); provides Marketplace page, abuse page; downstream P1.11 (actions on the list). Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

## 5. Slice dependency graph

```
P1.3 + P1.5 + P1.6 + P1.7 (+ P1.2, M0.2)
   └──▶ PP1.9-S01 (index, tiers, abuse log)
           ├──▶ PP1.9-S02 (people search API, email invite) ──▶ PP1.9-S04 (web people search, invite)
           └──▶ PP1.9-S03 (project search API) ───────────────▶ PP1.9-S05 (web Marketplace, admin abuse) ◀── S04
```

- S01: P1.3, P1.6 (P1.2)
- S02: S01, P1.5, P1.7
- S03: S01, P1.5
- S04: S02
- S05: S03, S04

No cycles. **Order:** S01 → S02 → S03 → S04 → S05. **Parallel:** S02 ‖ S03 after S01; S04 after S02 (can overlap S03). **Critical path:** S01 → S02 → S04 → S05.

---

## 6. Parallelizable slices and required execution order

| Window | Slices in parallel | Condition |
|---|---|---|
| After S01 | S02, S03 | — |
| After S02 | S04 | — |
| After S03 + S04 | S05 | Reuses S04's filter components |

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| NET-09 | Name search | S01, S02, S04 |
| NET-09 | Filters: skills, sector, location, language, role, can help with, looking for | S02, S04 (+ interests, language minimum) |
| NET-09 / UC-02 | Open to co-found | S02, S04 (FD-5c) |
| PRJ-09 | Keyword + filters | S01, S03, S05 |
| PRJ-09 | Sorts: newest, most active, most followed | S03, S05 |
| PERF-03 | ≤ 2 s p95 | S01 (indexes), S02/S03 (query design; local p95 < 300 ms); k6 in P1.14 |
| SRS §7.2 | Ethiopic search | S01 (normalization, `simple` tsvector, trigram), S02/S03 tests |
| PRF-06 / PRJ-06 | Only visible content searchable; no leaks | S01 (per-audience text), S02, S03 (leak tests) |
| TRS-02 | Blocks excluded | S02, S03 |

| Plan task | Slice(s) |
|---|---|
| T1 migration + `search.mysql.md` | S01 |
| T2 normalization + indexer | S01 (per-audience text, your decision) |
| T3 people query | S02 |
| T4 project query | S03 |
| T5 handlers + reindex CLI | S01 |
| T6 web pages | S04, S05 |

| Plan test / DoD | Verified in |
|---|---|
| [NET-09] filters, visibility, blocks, Ethiopic, UC-02 | S02 |
| [PRJ-09] filters, sorts, invited/private/draft excluded, reindex | S01, S03 |
| k6 `load/search.js` | Written in S03 (test code), run in P1.14 |
| E2E `find-cofounder.spec.ts` | S04 |
| DoD: UC-02 and UC-03 discovery; local p95 < 300 ms | S02–S05 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `search_documents` (per-audience text), normalization, indexer pattern | S01 | P1.10 (`entity_type = opportunity`), later entities |
| Index event handlers (incl. `UserStatusChanged`) | S01 | P1.11 publishes `UserStatusChanged`; P1.12 deletion |
| Search rate-limit tiers, `SEARCH_RATE_LIMITED` | S01 | P1.10 opportunity search |
| `search_abuse_events` + admin list | S01, S05 | **P1.11 must implement** temporary IP block (expiring, audited) and account search restriction (task + test, your decision) |
| People search API | S02 | S04; P2.3 (message recipient search), P2.9 (mentor directory may reuse) |
| Blind email invite | S02 | S04 (P1.7 dialog) |
| Project search API | S03 | S05; P2.7 personalization may reuse filters |
| `FilterPanel`, `ActiveFilterChips`, `SortSelect`, `useSearchParamsState` | S04 | S05; P1.10 opportunity filters |

**Boundary with P1.10:** opportunity search reuses `search_documents`, normalization, rate-limit tiers and the filter components.
**Boundary with P1.11:** add a P1.11 task and test: "Temporary IP block (expiring, audited) and account search restriction using the 'Search abuse' list"; P1.11 publishes `UserStatusChanged` (suspensions remove profiles from search) and `moderationStatus` changes trigger reindexing (projects).
**Boundary with P1.12:** account deletion removes the user's documents; abuse logs hold only hashed IPs and expire after 90 days.
**Boundary with P1.14:** run `load/search.js` (k6) for PERF-03.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~430 | Yes |
| S02 | ~410 | Yes |
| S03 | ~330 | Yes |
| S04 | ~440 | Yes |
| S05 | ~400 | Yes |
| **Total** | **~2,010** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.9; same conventions; 300–500 LOC sizing.
- D-b: members search; visitors browse the public Marketplace (stricter per-IP limits, paginated, summary-only cards without team names/counts/contacts, sign-up CTA).
- D-c: "Include archived" filter off by default; archived results labelled without join/support CTAs.
- D-d: no email matching in search; blind exact-email invite with a constant message; 20/day per inviter; logged.
- D-e: tiered rate limits (members, new accounts, visitors), 500-result cap, translated limit message, abuse logging with config values.
- D-f: per-audience keyword fields; invited/private never searchable; snippets from visible fields only; hidden-field leak tests.
- D-g: people ordering by listed signals only, no personal-attribute boosting, daily-stable shuffle among equal scores.
- D-h: optional language minimum level shown after choosing a language; levels shown in results.
- D-i: abuse logs with hashed IPs and 90-day retention now; P1.11 task and test for IP blocks and account search restriction.

**Assumptions (please confirm or correct):**
- **A-1:** profile bios are not part of the search text (only name, headline, location, skills and tag labels), to keep people search focused and reduce scraping of free text; members still see bios on profiles.
- **A-2:** the `UserStatusChanged` handler is built now; until P1.11 publishes the event, suspended users are excluded at query time by the active-status join.
- **A-3:** follower counts used for "most followed" are refreshed into the index by a job every 5 minutes rather than on every follow.
- **A-4:** email-invite attempts are logged with a hashed email (HMAC), inviter, project, matched flag and time, kept 90 days (config), visible to admins only.
- **A-5:** people search results are paged (offset, 20 per page, capped at 500); project sorts use cursors; relevance uses offset pages capped at 500.

**Risks:**
- **R-1:** trigram matching on large texts can be slow; mitigated by GIN indexes, similarity thresholds and the 500 cap; validated by the P1.14 k6 run.
- **R-2:** the `simple` text-search configuration has no stemming (English "designer" ≠ "design"); trigram fallback partially compensates; language-aware configs can be added later.
- **R-3:** keeping index and source in sync relies on outbox events; the reindex CLI repairs drift and is part of the runbook.
- **R-4:** daily shuffle may confuse users comparing results across days; it only reorders equal scores.

**Gaps:** **G-1** opportunity search (P1.10); **G-2** IP blocking and account search restriction (P1.11); **G-3** email invitations to non-members (later phase); **G-4** post search (not in R1).

**Unresolved questions:** none block S01–S05. **A-1 to A-5 confirmed by the founder (D-377, 2026-11-16).**

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.9 requirement mapped | Yes: NET-09, PRJ-09, PERF-03, SRS §7.2, plus visibility/block rules (§7) |
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7); k6 run in P1.14 as planned |
| Earlier-phase commitments fulfilled | Yes: P1.7 invite lookup replaced; P1.6 archived rule; P1.5 blocks; P1.3 members-only exclusion |
| Your decisions D-b to D-i reflected | Yes, across S01–S05 |
| Cross-phase actions recorded | Yes: P1.11 task/test for abuse actions (§8) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC methodology | Hand-written SQL counted; tests, k6, docs excluded |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; `UserStatusChanged` handled at query time until P1.11 |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; opportunity search, post search, IP blocking and suggestions excluded |
