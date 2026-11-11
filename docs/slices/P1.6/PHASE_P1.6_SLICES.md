# Phase P1.6 — Projects core: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.6 — Projects core" (tasks T1–T8), with §1.4, §2.1–§2.4, §2.6, §2.7, §12, §13.3 (Q-10).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.5/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.6-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.6 scope summary

**Objective (from the plan, refined by your decisions):** verified members create projects as private drafts with the required fields, enrich them (problem, solution, target users, evidence, location, sectors, impact tags, support needed, skills needed, links, images and documents), and publish them by choosing one of four visibility levels. Each viewer sees only what they may see; visitors get one identical response for every non-public project. The IP-disclosure notice follows a three-level rule with recorded acknowledgements. Drafts autosave every 30 s with per-section conflict detection. Edits are recorded as append-only revisions for the R2 history view. Public-summary projects get link previews. Projects can be archived, deleted (restorable for 30 days) and restored. No badges and no investment features.

**What P1.6 inherits:** `socialAction` guard and `VerifyEmailPrompt` (P1.5); `ProjectVisibilityQuery` port and the project follow branch stub, `FollowQuery.followerIds` (P1.5); `upload()` middleware, `ImageProcessor` pattern, `Cache` port, meta + edge-injection pattern (P1.3); skills table and `SkillAutocomplete`, `TagPicker`, `CountrySelect`, sector vocabulary (P1.3); notification engine and type registry (P1.4); `legal_documents` with the `ip_notice` type (P1.1) and the IP notice + IP guidance documents (PM0.4-S02); private bucket and signed URLs (PM0.2-S09); audit not needed (no staff actions here).

**Requirements in scope:**

| SRS ID | Text (Edited SRS, abridged) | P1.6 part |
|---|---|---|
| PRJ-01 | Verified member creates a project with title, one-line summary, type, stage and sector, saved as a draft until published | Create (private draft), publish validation |
| PRJ-02 | Project types | `projectTypes` vocabulary |
| PRJ-03 | Stages labelled "stage as described by the team" | `projectStages` vocabulary + disclaimer |
| PRJ-04 | Problem, solution, target users, location, evidence and validation, media (≤ 10 images, 3 documents, 10 MB each), links, impact tags | Details, media, links, impact tags |
| PRJ-05 | Support needed list | `supportNeeded` vocabulary |
| PRJ-06 | Four visibility levels; show only what each viewer may see | Policy, projection, identical visitor responses, signed media URLs |
| PRJ-07 | IP notice on publish or change to public, with link to IP guidance | Three-level IP rule, recorded acknowledgements |
| PRJ-13 (R2, data only) | Version history visible to the team | Revisions recorded now (your decision); UI in P2.6 |
| PRJ-14 | No quality badges | DTO allow-list test |
| PRJ-15 | No prices, share offers, valuations, "invest now" | DTO allow-list test |
| UI-05 | Inline validation, keep data on error, autosave drafts every 30 s | Autosave with IndexedDB backup and conflict handling |
| ACC-03 | Unverified cannot publish | `socialAction` + "Verify your email to publish" |
| SI-03 | Storage with signed URLs | Project media in the private bucket |
| NET-04 | Follow projects | Project follow branch enabled (T8) |

**Your decisions for this phase (2026-10-17):**

- **Visibility table (Q-10) + sign-in prompt.** Keep the plan's table. Visitors opening a `members`, `invited`, `private` or nonexistent project get an **identical** response (status, body, timing) and see "Sign in to view this project"; after sign-in they return to the link and normal rules apply. Signed-in members without access get "This project is private" with **no project fields, not even the title**. Non-public projects get `noindex` and no Open Graph details.
- **Default: private until chosen.** Drafts are always private. The publish dialog requires choosing a visibility level with nothing preselected, one plain-language line per level. The chosen level and timestamp are recorded; visibility can be changed any time; lowering it takes effect immediately (including preview cache invalidation).
- **IP notice rule (final):** Private = no notice; Invited = notice shown for information plus an NDA tip when inviting people outside the team (P1.7); Members and Public summary = notice plus a required, recorded acknowledgement (user, project, level, notice version, timestamp). If the notice version changes, the owner is asked again at the next visibility change, not retroactively. The dialog links both the IP notice and the IP guidance (PM0.4 decision).
- **Sectors:** one required primary sector plus up to 2 more from the same controlled list as profiles; filters match any sector; sorting, summaries and later matching use the primary first; max 3 and no duplicates enforced on the server.
- **Link previews in P1.6** for published `public_summary` projects: title, summary, primary sector, stage and cover image (or a default AyoungVest image); never team names, evidence or contact details; HTML-escaped; same timeout and fail-open-to-generic behavior as profiles; identical generic responses for every non-public case; cache invalidated on edits to those fields, unpublish, visibility change or deletion.
- **Edit conflicts: version check per section.** Saves send the section version they started from; conflicts return 409; autosave stops for that section and shows a side-by-side "theirs / yours" review with "Keep mine", "Keep theirs", "Copy text"; the local draft is kept until resolved. The "also editing" presence notice is left for later (no realtime in R1). Every saved change is recorded in the revision history with the editor.
- **Revisions recorded now, UI in P2.6:** append-only (no edit/delete paths), text fields and media references only (no files), purged with the project after 30 days, kept on restore, visible only to the team when the UI arrives.
- **Archive and delete:** archive = read-only, visible per its visibility, labelled "Archived", hidden from browse/search by default, unarchivable (owner and admins); delete = owner only, confirmation by typing the project name, hidden immediately everywhere (profiles, feeds, search, previews), restorable by the owner for 30 days (config), then purged with media; team members are notified of archive, delete and restore; archived projects stay on team profiles labelled "Archived"; a project under an open report or moderation action is not purged until the case is closed.

**Phase dependants:** P1.7 (teams, invitations, join requests; `membership`/`hasInvite` in the policy; admins/editors; profile project lists), P1.8 (project updates, feed), P1.9 (indexing published projects; archived/deleted excluded), P1.11 (reports, `moderation_status`, moderation hold), P1.12 (deletion/export), P2.4 (TRS-07 text scanning), P2.6 (history UI, sharing), P3.2 (Lab), P3.11.

**Out of scope:** team management and invitations (P1.7), project updates (P1.8), search/browse (P1.9), reports (P1.11), history UI (P2.6), presence ("also editing") notices (realtime, P2.3+), slugs for project URLs (A-1).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; the model and policy first (everything depends on the projection rules); authoring separate from publishing/lifecycle; media and previews together (both about what leaves the app); web split into form, edit infrastructure (autosave, conflicts, media manager), publishing/lifecycle, and the project page. TDD: exhaustive unit tests for the projection table, publish and IP rules, media rules, DTO allow-list; integration tests per endpoint with the `[SEC-01] authorization` block (owner, other member, visitor, blocked member, unverified; P1.7 adds team roles); E2E for UC-01 and the two SRS scenarios.

**LOC methodology** (unchanged): counted — TS/TSX under `apps/api/src`, `apps/web/src`, `apps/web/middleware.ts`, `packages/shared/src`; `schema.prisma`; vocab and translation JSON; config. Excluded — tests, fixtures, generated SQL, docs (incl. legal Markdown), binary assets, comments. All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,fixtures <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.6-S01 | Project model, vocabularies and visibility policy | P1.3, P1.5 | ~470 | Vocabularies, shared schemas, migration `p1_6_projects` (incl. IP acks, revisions, section versions), projection policy, publish/IP/media rules, DTO allow-list. |
| PP1.6-S02 | Project authoring API | S01 | ~470 | Create (private draft), get with projection, per-section update with version check, revision recording, `GET /me/projects`, `ProjectVisibilityQuery`, project follows and owner's followers list. |
| PP1.6-S03 | Publishing, visibility and lifecycle API | S02 | ~380 | Publish with visibility choice and IP rules, visibility change, unpublish, archive/unarchive, delete/restore, purge with moderation hold, team notifications, events. |
| PP1.6-S04 | Project media and share previews | S02, S03 | ~350 | Image/document upload and validation, counts, order, cover, signed URLs, `GET /projects/:id/meta`, OG image redirect, edge injection for `/projects/:id`. |
| PP1.6-S05 | Project create and edit form | S02, P1.3-S05 | ~420 | `/projects/new` (required fields), `/projects/:id/edit` sections, stage disclaimer, sector, support and impact pickers, skills, links. |
| PP1.6-S06 | Autosave, conflict resolution and media manager | S04, S05 | ~450 | `useAutosave` (30 s, blur, leave, IndexedDB backup), save indicator, per-section conflict review, `MediaManager`. |
| PP1.6-S07 | Publishing and project lifecycle UI | S03, S05 | ~400 | Publish dialog (level choice, IP notice/ack), visibility change, verify prompt, unpublish/archive/delete (typed confirmation)/restore, `MyProjectsPage`. |
| PP1.6-S08 | Project page | S02–S04 | ~330 | `/projects/:id` summary/full rendering, visitor sign-in prompt with return, "This project is private", media gallery, documents, follow, archived label, robots. |
| | **Total** | | **~3,270** | All eight in range. |

---

## 4. Detailed slice specifications

### PP1.6-S01 — Project model, vocabularies and visibility policy

**1. Identity**
- **Feature:** the project data model and the rules every project feature uses: vocabularies (types, stages, support needed, impact tags; sectors reused from P1.3), shared request/response schemas, the `p1_6_projects` migration, the projection policy that decides `none | summary | full | private` per viewer, publish rules, the IP-notice rule, media rules, and the DTO allow-list that keeps badges and investment fields out.
- **Value:** PRJ-01–06, PRJ-14, PRJ-15 enforced in one place; the foundation for S02–S08 and P1.7.

**2. Traceability**
- **SRS:** PRJ-01–07, PRJ-13 (data), PRJ-14, PRJ-15.
- **Plan tasks:** T1 (vocab, schemas), T2 (migration), T3 (projection table test, publish rules, media rules). Files `packages/shared/src/vocab/{projectTypes, projectStages, supportNeeded, impactTags}.ts`, `packages/shared/src/schemas/projects.ts`, `modules/projects/domain/{project.ts, project.policy.ts, project-media-rules.ts, publish-rules.ts}`.
- **Inherited acceptance:** "projection policy with an exhaustive table test (4 visibilities × 5 viewer kinds × draft/published × blocked)"; "DTO allow-list (fails if a key like `verified`, `badge`, `price`, `valuation` or `investNow` appears)".

**3. Scope**
- **Included:**
  - **Vocabularies:** `projectTypes` (7 codes, PRJ-02), `projectStages` (9 codes in order, PRJ-03), `supportNeeded` (11 codes, PRJ-05), `impactTags` (17 SDG-based codes per PM0.4 A-5, to confirm in PM0.4-S12); English labels in `vocab.json`; `projects:stageDisclaimer`.
  - **Limits** (`limits.project`): title ≤ 120, summary ≤ 160, problem/solution/target users ≤ 2,000, evidence ≤ 3,000, city ≤ 100, links ≤ 10, sectors 1 primary + ≤ 2 extra (no duplicates), support needed ≤ 11, impact tags ≤ 5 (A-2), skills needed ≤ 20 (A-2), images ≤ 10, documents ≤ 3, file size ≤ 10 MB.
  - **Schemas** (`packages/shared/src/schemas/projects.ts`): `createProjectSchema` (title, summary, type, stage, primarySector), per-section patch schemas (`basics`, `details`, `location`, `tags`, `skills`, `links`) each with `expectedVersion`; `publishSchema` (`visibility`, `ipNoticeAcknowledged?`); `ProjectDTO`, `ProjectSummaryDTO`, `ProjectPrivateDTO` (no fields), `ProjectMetaDTO`.
  - **Migration `p1_6_projects`:**
    - `projects`: `id`, `ownerId`, `title`, `summary`, `type`, `stage`, `primarySector`, `status ProjectStatus { draft, published, archived }`, `visibility ProjectVisibility { public_summary, members, invited, private }` default `private`, `visibilitySetAt?`, `problem?`, `solution?`, `targetUsers?`, `evidence?`, `countryCode?`, `city?`, `coverMediaId?`, `publishedAt?`, `lastActivityAt`, `followersCount` (default 0), `moderationStatus ModerationStatus { visible, hidden, removed }` default `visible`, `sectionVersions` (Json, opaque map section → integer; read/written whole under a row lock, A-3), `createdAt`, `updatedAt`, `deletedAt?`; indexes (`status`, `visibility`, `publishedAt`), (`ownerId`), (`deletedAt`).
    - `project_tags`: `projectId`, `kind { support_needed, impact, sector }` (extra sectors), `code`; PK (all three); index (`kind`, `code`).
    - `project_skills` (`projectId`, `skillId`) PK; `project_links` (`id`, `projectId`, `label`, `url`, `position`).
    - `project_media`: `id`, `projectId`, `kind { image, document }`, `storageKey`, `filename`, `mime`, `sizeBytes`, `width?`, `height?`, `position`, `uploadedBy`, `createdAt`.
    - `project_members` (owner row only here; P1.7 extends): `projectId`, `userId`, `permission { owner, admin, editor, member }`, `roleTitle?`, `contribution?`, `joinedAt`; PK (`projectId`, `userId`).
    - `project_ip_acks` (your decision): `id`, `projectId`, `userId`, `visibility`, `noticeVersion`, `createdAt`; index (`projectId`, `createdAt`).
    - `project_revisions` (your decision, append-only): `id`, `projectId`, `editorId`, `section`, `changedFields` (Json: field → `{ before, after }` for text fields; media as IDs), `createdAt`; index (`projectId`, `createdAt`). Cascade only via the purge job (no app delete path).
  - **Domain:**
    - `project.policy.ts` — `view(viewer, project, ctx: { membership, hasInvite, blocked })` → `'full' | 'summary' | 'private' | 'none'`: team (any `project_members` row) → `full` (also for drafts, archived, deleted-but-restorable for owner listing only); deleted → `none` for everyone except the owner's restore view; draft → `none` for non-team; blocked (viewer ↔ owner) → `none`; `moderationStatus` `hidden|removed` → `none` for non-team (P1.11 refines); published: `public_summary` → visitor `summary`, member `full`; `members` → visitor `none`, member `full`; `invited` → `full` if `hasInvite`, member `private`, visitor `none`; `private` → member `private`, visitor `none`. `canEdit(section)`, `canChangeVisibility`, `canPublish`, `canArchive` (owner/admin), `canDelete`/`canRestore` (owner) — the matrix used by P1.7 when admins/editors exist.
    - `publish-rules.ts` — required fields (`title`, `summary`, `type`, `stage`, `primarySector`) → `PROJECT_INCOMPLETE` with missing fields; visibility must be chosen (`VISIBILITY_REQUIRED`).
    - `ipNoticeRule(level)` → `'none' | 'info' | 'ack_required'` (private / invited / members + public_summary); `ackSatisfied(acks, level, currentNoticeVersion)` → an ack for this project at a level requiring it and the current notice version.
    - `project-media-rules.ts` — count limits, allowed types per kind.
  - **DTO allow-list test** (next to the mapper in S02, but the allow-list constant lives here): forbidden key patterns (`verified`, `badge`, `recommended`, `price`, `valuation`, `share`, `equity`, `invest*`).
- **Excluded:** services and routes (S02–S04).
- **Behavior after:** schema applied; rules importable and exhaustively tested.
- **Edge cases:** same sector as primary and extra → rejected; owner blocked by a viewer → viewer gets `none`; draft with `public_summary` visibility set from an earlier publish → still `none` for non-team while a draft (unpublish keeps the chosen level, A-4).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/vocab/{projectTypes,projectStages,supportNeeded,impactTags}.ts` | New | Code lists | T1 |
| `packages/shared/locales/en/vocab.json`, `projects.json` | Existing/new | Labels, disclaimer | T1 |
| `packages/shared/src/constants/limits.ts` | Existing | `limits.project` | Plan + your decisions |
| `packages/shared/src/schemas/projects.ts` | New | Contracts | T1 |
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables | T2 |
| `apps/api/src/modules/projects/domain/{project.ts, project.policy.ts, publish-rules.ts, project-media-rules.ts, dto-allow-list.ts}` | New | Rules | T3 |
| `apps/api/src/modules/projects/index.ts`, `src/modules/index.ts` | New/existing | Module | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Four vocab files | New | 55 |
| `vocab.json`, `projects.json` | Modified/new | 65 |
| `limits.ts` | Modified | 15 |
| `schemas/projects.ts` | New | 110 |
| `schema.prisma` | Modified | 125 |
| Domain files | New | 90 |
| `index.ts`, `modules/index.ts` | New/modified | 10 |
| **Total** | | **~470** |

**6. Implementation steps:** vocab tests (labels for every code) → vocab and labels → policy table test (4 visibilities × viewer kinds {visitor, member, invited, team, blocked} × {draft, published, archived, deleted} → expected projection) → policy → publish and IP rule tests → rules → migration (no drift; applies on a P1.5 database) → schema integration test (cascades from `projects`, unique keys).

**7. Testing plan**
- **Unit:** exhaustive projection table; `canEdit` matrix for owner/admin/editor/member (ready for P1.7); publish rules; IP rule and `ackSatisfied` (version change requires a new ack); media rules; sector duplication; DTO allow-list helper.
- **Integration:** schema constraints; default `visibility = private`.

**8. Acceptance criteria**
- The migration applies cleanly; new projects default to private drafts.
- The projection table, IP rule and publish rules pass exhaustive tests; forbidden DTO keys are detected.

**9. Dependencies and integration**
- **Prerequisites:** P1.3 (skills, sectors, limits pattern), P1.5 (`BlockQuery`), P1.1 (`legal_documents` for the notice version).
- **Contracts provided:** vocabularies, `limits.project`, schemas, projection policy and permission matrix, IP rule, DTO allow-list.
- **Downstream:** all other slices; P1.7 (policy `membership`/`hasInvite`), P1.9 (vocab filters), P1.10 (sector reuse).
- **Parallel:** no; first slice.
- **Unresolved:** A-2, A-3, A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S01 notes (2026-11-10, built as split by D-296):**
- **Built:** `vocab/projects.ts` (`PROJECT_TYPES` 7, `PROJECT_STAGES` 9 in order, `SUPPORT_NEEDED` 11, `IMPACT_TAGS` 17 SDGs), registered in `VOCABS` with the approved English labels (D-220) in `vocab.json`; `limits.project` (title 120, summary 160, problem/solution/target users 2,000, evidence 3,000, city 100, links 10, 2 extra sectors, support 11, impact 5, skills 20, images 10, documents 3, 10 MB); `schemas/projects.ts`: visibility levels and statuses, the six sections, `createProjectSchema`, one schema per section (extra sectors never repeat the primary one; caps and duplicates refused), `sectionUpdateSchema` (`expectedVersion` + fields), `publishSchema`, and the DTO types (full, summary, private with no fields, meta); `projects.json` with the stage disclaimer.
- **Tests:** `vocab.test.ts` (labels for every project code, the approved counts and order); `projects.test.ts` (5: creation, sectors, tags caps and duplicates, details/skills/links, section versions, publish levels).
- **Approved (D-297):** with the stage disclaimer.
- **Actual LOC:** about 280 production lines (201 in new files without comments or blank lines, 77 in changed files incl. 48 label lines), slightly below 300: the split (D-296) left this half smaller than estimated.

**S02 notes (2026-11-10, built as split by D-296):**
- **Built:** migration `0006_p1_6_projects` (`projects`, `project_tags`, `project_skills`, `project_links`, `project_media`, `project_members`, `project_ip_acks`, `project_revisions`; enums for status, visibility, moderation status, tag kind, media kind, permission). Domain: `project.policy.ts` (`view` → full / summary / private / none per the plan's table; `visitorSees` gives visitors one answer for everything but a public summary; `can` = the team matrix), `publish-rules.ts` (required fields, chosen level, the IP rule, `needsAck` per notice version), `project-media-rules.ts` (types, 10 MB, counts, macro extensions refused, download disposition), `dto-allow-list.ts` (`forbiddenKeys`). The module has no routes yet (S03).
- **Changes from the plan, for review:** eight tables (the plan's list counts seven, but names eight); `project_skills` keeps a position like profile skills; documents accepted are PDF and the Office Open XML formats (Word, Excel, PowerPoint); the module is not yet in the HTTP module list (no routes).
- **Tests:** `project.test.ts` (14: the full who-sees-what table for four levels × five viewers, drafts/hidden/deleted, archived, the single visitor answer, the team matrix, publish checks, the IP rule and versions, files incl. macros and the download name, the allow-list); `projects.schema.test.ts` (3: defaults, purge cascade, account deletion). No drift on the test database.
- **Approved (D-298).**
- **Actual LOC:** about 310 production lines (124 in new domain files without comments or blank lines, 188 in the schema).

---

### PP1.6-S02 — Project authoring API

**1. Identity**
- **Feature:** verified members create projects (always a private draft with the owner as the only team member), read projects with the viewer's projection, and edit them section by section with a version check that returns 409 on conflicting edits. Every successful save appends a revision. Members list their own projects. The project branch of follows is enabled through `ProjectVisibilityQuery`, and owners can list their project's followers.
- **Value:** PRJ-01–06, UI-05 (server side of autosave and conflicts), PRJ-13 data, NET-04 for projects.

**2. Traceability**
- **SRS:** PRJ-01, PRJ-02, PRJ-03, PRJ-04, PRJ-05, PRJ-06, PRJ-13 (data), PRJ-14, PRJ-15, NET-04, ACC-03.
- **Plan tasks:** T4 (`create`, `update` with permission matrix, `get`; `ProjectUpdated` event), T6 (routes, mapper, DTO allow-list test), T8 (enable project follows). API rows `POST /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `GET /me/projects`. Files `project.service.ts`, `project-visibility.query.ts`, `prisma-project.repository.ts`, `projects.routes.ts`, `project.mapper.ts`.
- **Inherited acceptance:** "[PRJ-01] create without a sector → 422; the new project is `draft`; unverified create/publish → 403"; "[PRJ-02/03] invalid type or stage → 422"; "[PRJ-05] invalid support code → 422"; "[PRJ-06] … Abel not invited → 403 `PROJECT_PRIVATE` and the body contains no title or summary; visitor on `members` → 404; visitor on `public_summary` → only summary keys"; "Second-user edit → 404/403".

**3. Scope**
- **Included:**
  - `POST /projects` (`socialAction`): validates `createProjectSchema`; creates `status: draft`, `visibility: private`, owner row in `project_members`, initial `sectionVersions`; first revision (`section: 'create'`); 201 `ProjectDTO`.
  - `GET /projects/:id` (optional auth) via the policy:
    - `full` → `ProjectDTO`; `summary` → `ProjectSummaryDTO` (summary fields: id, title, summary, type, stage, primary sector (+ extra sectors), country, city, support needed, cover media id, owner display name, published date — per plan);
    - `private` (signed-in member without access) → 403 `PROJECT_PRIVATE` with **no fields** (your decision);
    - `none` → 404 `PROJECT_NOT_FOUND`; for visitors the 404 body, headers and query path are identical for nonexistent, draft, deleted, `members`, `invited` and `private` projects (the service always loads by id and evaluates the policy, then returns the same constant response, A-5);
    - `X-Robots-Tag: noindex` on everything except `summary`/`full` responses of published `public_summary` projects.
  - `PATCH /projects/:id/sections/:section` (`socialAction`, team permission per section via the policy matrix): body `{ expectedVersion, … }`; in one transaction lock the project row, compare `sectionVersions[section]` → mismatch → 409 `EDIT_CONFLICT` with `{ current: <section values>, currentVersion, updatedBy, updatedAt }`; apply; bump the section version; update `lastActivityAt`; append a revision per the revision policy (A-6); publish `ProjectUpdated { projectId, sections }` (search indexing, preview cache).
  - **Revision policy (A-6):** a revision is appended when the save is marked `checkpoint: true` (manual save, section blur, route leave, publish) or when the editor's last revision for that section is older than 10 minutes; plain autosaves inside the 10-minute window update the project but do not append (keeps the log append-only without a row per 30 s autosave).
  - `GET /me/projects?status=` → projects where the user is on the team (owner only until P1.7), incl. drafts, archived, and the owner's deleted-but-restorable projects (flagged).
  - **`ProjectVisibilityQuery`** (exported): `canView(viewer, projectId)` and `visibleProjectIds(viewer, ids)` (batched), used by follows, feed (P1.8), search (P1.9) and AI (P3.11). The composition root injects it into P1.5's `FollowService`, switching the project branch from 422 to working (T8).
  - **Project followers list** `GET /projects/:id/followers?cursor=` (owner now; project admins in P1.7) — on `FollowQuery.followerIds`, block-aware, paginated (P1.5 decision).
  - Mapper with owner/team vs viewer projections; DTO allow-list test on every DTO.
  - Error codes `PROJECT_NOT_FOUND`, `PROJECT_PRIVATE`, `EDIT_CONFLICT`.
- **Excluded:** publish/visibility/lifecycle (S03); media and previews (S04).
- **Behavior after:** projects can be created, read with correct projections, edited safely, and followed.
- **Edge cases:** a section patch with an unknown section → 422; a patch that changes nothing → 200 without a version bump or revision; extra sector equal to the primary → 422; editing an archived project → 409 `PROJECT_ARCHIVED` (read-only); editing a deleted project → 404.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/ports.ts` | New | Repositories, `BlockQuery`, `FollowQuery` | Layering |
| `apps/api/src/modules/projects/application/project.service.ts` | New | Create, get, section update, list | T4 |
| `apps/api/src/modules/projects/application/project-revisions.ts` | New | Revision policy and append | Your decision |
| `apps/api/src/modules/projects/application/project-visibility.query.ts` | New | Exported visibility query | T8, plan integration |
| `apps/api/src/modules/projects/infrastructure/prisma-project.repository.ts` | New | Persistence, row lock, sections | T4 |
| `apps/api/src/modules/projects/http/projects.routes.ts`, `project.mapper.ts` | New | Routes, projections, allow-list | T6 |
| `apps/api/src/container.ts` | Existing | Inject `ProjectVisibilityQuery` into follows | T8 |
| `packages/shared/src/errors/codes.ts`, `errors.json` | Existing | Codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ports.ts` | New | 25 |
| `project.service.ts` | New | 140 |
| `project-revisions.ts` | New | 40 |
| `project-visibility.query.ts` | New | 30 |
| `prisma-project.repository.ts` | New | 110 |
| `projects.routes.ts`, `project.mapper.ts` | New | 95 |
| `container.ts`, `index.ts` | Modified | 12 |
| `codes.ts`, `errors.json` | Modified | 18 |
| **Total** | | **~470** |

**6. Implementation steps:** integration tests first (`projects.authoring.test.ts`, §7) → ports, repository → service and revisions → visibility query → routes and mapper with the allow-list test → container wiring (update P1.5 follow tests: project follows now work).

**7. Testing plan**
- **Integration:**
  - [PRJ-01] create without a sector → 422; created project is `draft` + `private`; unverified → 403 `EMAIL_NOT_VERIFIED`.
  - [PRJ-02/03/05] invalid type, stage or support code → 422; 4 sectors or duplicate → 422.
  - [PRJ-06] (with S03 for publishing; until then via direct DB setup) Liya's project `invited`, Abel not invited → 403 `PROJECT_PRIVATE`, body has no `title`/`summary` (SRS scenario); visitor on `members` → 404; visitor on `public_summary` → only summary keys; visitor responses for nonexistent, draft, members, invited, private → byte-identical (except `requestId`).
  - Section update: version match → 200 and version bump; stale version → 409 with current values; concurrent saves of different sections → both succeed; same section → one 409.
  - Revisions: checkpoint save appends; autosaves within 10 minutes don't; after 10 minutes the next autosave appends; no API path updates or deletes revisions.
  - Project follow: follow a public project as a member → OK; follow a project the viewer can't see → 404; owner sees followers list; non-owner → 403.
  - DTO allow-list: all DTOs pass; a test DTO with `badge` fails.
- **`[SEC-01] authorization`:** visitor → 401 on create/patch; second member patching → 404 (can't see) or 403 (can see but not on team); blocked member → 404.

**8. Acceptance criteria**
- Projects are created as private drafts and returned per the projection table, with identical visitor responses for all non-public cases and no fields in "private" responses (PRJ-01, PRJ-06).
- Concurrent edits to the same section are detected (409) and every checkpoint save is recorded as a revision.
- Project follows work through `ProjectVisibilityQuery`.

**9. Dependencies and integration**
- **Prerequisites:** S01; P1.5 (follows, `BlockQuery`), P1.3 (skills).
- **Contracts provided:** authoring API, `EDIT_CONFLICT` payload, `ProjectVisibilityQuery`, `ProjectUpdated` event, revision policy, project followers list.
- **Downstream:** S03–S08; P1.7, P1.8, P1.9, P2.6.
- **Parallel:** no.
- **Unresolved:** A-5, A-6.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S03 notes (2026-11-10, built as split by D-299; this section's heading is the plan's S02):**
- **Built:** `POST /projects` (verified members; a private draft with the owner on the team, every section at version 0, a first revision), `GET /projects/:id` (always loads and runs the policy: full; summary for visitors of public-summary projects; 403 `PROJECT_PRIVATE` with no fields; one constant 404 `PROJECT_NOT_FOUND` for every other case incl. non-UUID ids; `noindex` unless published public summary; section versions for the owner only), `GET /me/projects` (my projects incl. drafts and deleted ones flagged). `ProjectVisibilityQuery` (`visibleProjectIds`, `canView`). Project follows now work for projects the member may see (404 otherwise), through a follow-target registry the network module offers (`registerFollowTarget`) so neither module imports the other's internals.
- **Changes from the plan, for review:** the summary answer carries the plan's summary fields (location, support needed, owner name; cover image with media, S06), so the shared types moved them from the full answer into the summary; `followersCount` on projects isn't kept up to date yet (the followers list in S04 counts live); the P1.5 test now expects project follows to work.
- **Tests:** `projects.read.test.ts` (8): create and read a draft (noindex, revision), refusals (unverified, missing fields, extra fields); a draft is not found for others and visitors get one identical answer for draft, unknown and non-UUID ids; members-only/invited/private views incl. 403 with no title; public summary for visitors (indexable, no detail fields) and full for members (no section versions), with the allow-list; blocked and deleted; My projects; following projects.
- **Approved (D-300).**
- **Actual LOC:** about 415 production lines (363 in new files without comments or blank lines, about 53 net in changed files).

**S04 notes (2026-11-10, split by D-299):**
- **Built:** `PATCH /projects/:id/sections/:section` with `{ expectedVersion, fields, checkpoint? }`: under the row lock, team permission (others 404), archived → 409 `PROJECT_ARCHIVED`, deleted → 404, a stale version → 409 `EDIT_CONFLICT` with the current values and version; only changed fields are written; a save that changes nothing keeps the version; lists (extra sectors, support, impact, skills, links) are replaced whole; skills share the skills table with profiles (same normalised names). History (A-6): an entry with before/after per changed field on a checkpoint, or when that editor's last entry for that section is over 10 minutes old. `ProjectUpdated` is published. `GET /projects/:id/followers` for the owner (project admins in P1.7): live total and a page, people in a block with the owner left out; others 404. The network module's followers query takes a target type and is exported as `followQuery`.
- **Tests:** `projects.sections.test.ts` (7): save and version bump with history and the event; a stale version → 409 with the current values; no change → same version; the 10-minute history rule and checkpoints; basics, tags, skills (duplicates by name merged) and links; unknown section 422; team only, archived 409, deleted 404; the followers list.
- **Approved (D-301).**
- **Actual LOC:** about 390 production lines (99 in the new service without comments or blank lines, about 290 net in changed files: repository, routes, network follower query, contracts and messages).

---

### PP1.6-S03 — Publishing, visibility and lifecycle API

**1. Identity**
- **Feature:** owners publish a draft by choosing a visibility level (with the IP notice rule applied and acknowledgements recorded), change visibility later (same rule; lowering takes effect immediately), unpublish back to draft, archive and unarchive, delete (soft, hidden everywhere at once) and restore within 30 days. A nightly job purges deleted projects with their media and revisions, except projects under an open moderation case. Team members are notified of archive, delete and restore.
- **Value:** PRJ-01 (draft until published), PRJ-06, PRJ-07, ACC-03, your lifecycle decisions.

**2. Traceability**
- **SRS:** PRJ-01, PRJ-06, PRJ-07, ACC-03, PRF-08 alignment (deletion), SI-03 (media purge).
- **Plan tasks:** T4 (`publish` with IP ack, `unpublish`, `archive`, `delete`; `ProjectPublished` event). API rows `POST /projects/:id/publish`, `/unpublish`, `/archive`, `DELETE /projects/:id`; your decisions add unarchive, restore, visibility change endpoint, purge, notifications.
- **Inherited acceptance:** "[PRJ-07] publish without ack → 422; with ack → published and `ip_notice_ack_at` set; changing `members→public_summary` without ack → 422" (adapted: acks recorded in `project_ip_acks`); "Editor cannot change visibility (403)" (verified when editors exist in P1.7; the matrix is tested here); "unverified create/publish → 403".

**3. Scope**
- **Included:**
  - `POST /projects/:id/publish` (`socialAction`, owner/admin): body `{ visibility, ipNoticeAcknowledged? }`; publish rules → 422 `PROJECT_INCOMPLETE` (missing fields) / `VISIBILITY_REQUIRED`; IP rule: `members`/`public_summary` require `ipNoticeAcknowledged: true` → else 422 `IP_NOTICE_REQUIRED`; record `project_ip_acks` (user, project, level, current `ip_notice` version from `legal_documents`, timestamp); `invited` → no ack (notice is informational in the UI); `private` → nothing. Sets `status: published`, `publishedAt` (first time), `visibility`, `visibilitySetAt`; appends a checkpoint revision; publishes `ProjectPublished`.
  - `PUT /projects/:id/visibility` (owner/admin, published projects): same IP rule — an ack is required when moving to `members`/`public_summary` unless an ack exists for this project at a level requiring it **and** for the current notice version (asks again only when the version changed, your decision); records the change; publishes `ProjectVisibilityChanged { projectId, from, to }` → preview cache and search invalidation (S04 handler, P1.9).
  - `POST /projects/:id/unpublish` (owner/admin) → `draft` (keeps the chosen visibility for the next publish, A-4); `ProjectUnpublished`.
  - `POST /projects/:id/archive` / `unarchive` (owner/admin) → `status: archived` / previous status (`published`); `ProjectArchived`/`ProjectUnarchived`.
  - `DELETE /projects/:id` (owner only): body `{ confirmTitle }` must equal the title (case-sensitive, trimmed) → else 422 `CONFIRMATION_MISMATCH`; sets `deletedAt`; publishes `ProjectDeleted` (consumers: preview cache, P1.8 feed hide, P1.9 index removal, P1.7 profile lists).
  - `POST /projects/:id/restore` (owner only, within `PROJECT_RESTORE_DAYS` = 30, config) → clears `deletedAt`; revisions intact; `ProjectRestored`; after the window → 410 `RESTORE_EXPIRED`.
  - **Purge job** `projects.purge` (nightly, batched): projects with `deletedAt` older than the window and `ModerationHoldQuery.hasOpenCase('project', id) === false` (port; stub returns false until P1.11) → delete media objects from storage, then rows (project, tags, skills, links, media, members, IP acks, revisions, follows of the project).
  - **Notifications:** new types `project.archived`, `project.deleted`, `project.restored` in the P1.4 registry (+ i18n keys in S07); handlers notify all team members except the actor (owner only until P1.7, so effectively none in P1.6; covered by tests with seeded members, A-7).
  - Error codes `PROJECT_INCOMPLETE`, `VISIBILITY_REQUIRED`, `IP_NOTICE_REQUIRED`, `CONFIRMATION_MISMATCH`, `RESTORE_EXPIRED`, `PROJECT_ARCHIVED`.
- **Excluded:** UI (S07); media/previews (S04); moderation actions (P1.11).
- **Behavior after:** the full publish and lifecycle is available through the API.
- **Edge cases:** publish twice → 409 `ALREADY_PUBLISHED`; changing visibility on a draft → 409 (choose it at publish); restoring a project whose title is now duplicated → allowed (titles aren't unique); purge of a project with media already missing → logs and continues.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/project-lifecycle.service.ts` | New | Publish, visibility, unpublish, archive, delete, restore | T4 + your decisions |
| `apps/api/src/modules/projects/application/ports.ts` | Existing | `ModerationHoldQuery` (stub), `LegalNoticeVersionQuery` | Your decisions |
| `apps/api/src/modules/projects/infrastructure/prisma-project.repository.ts` | Existing | IP acks, lifecycle updates, purge queries | T4 |
| `apps/api/src/modules/projects/http/project-lifecycle.routes.ts` | New | Seven routes | Plan API + decisions |
| `apps/api/src/modules/projects/notifications.ts` | New | Team notification handlers | Your decision |
| `apps/api/src/jobs/projects-purge.ts`, `jobs/index.ts` | New/existing | Purge | Your decision |
| `packages/shared/src/notifications/types.ts` | Existing (PP1.4-S01) | Three types | Notifications |
| `apps/api/src/config/env.ts` | Existing | `PROJECT_RESTORE_DAYS` | Your decision |
| `packages/shared/src/errors/codes.ts`, `errors.json` | Existing | Codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `project-lifecycle.service.ts` | New | 150 |
| `ports.ts` | Modified | 12 |
| `prisma-project.repository.ts` | Modified | 55 |
| `project-lifecycle.routes.ts` | New | 60 |
| `notifications.ts` | New | 30 |
| `projects-purge.ts`, `jobs/index.ts` | New/modified | 35 |
| `types.ts`, `env.ts` | Modified | 10 |
| `codes.ts`, `errors.json` | Modified | 28 |
| **Total** | | **~380** |

**6. Implementation steps:** integration tests first (`projects.lifecycle.test.ts`, §7) → ports and stubs → lifecycle service → routes → notification handlers → purge job.

**7. Testing plan**
- **Integration:**
  - [PRJ-07] publish as `members` or `public_summary` without ack → 422 `IP_NOTICE_REQUIRED`; with ack → published, ack row with level and notice version; publish as `invited` or `private` → no ack needed, none recorded; `members → public_summary` with an existing ack at the current notice version → allowed without a new ack; after a new IP notice version is seeded → the next change to `members`/`public_summary` requires a new ack; earlier acks untouched.
  - Publish without choosing visibility → 422 `VISIBILITY_REQUIRED`; missing required fields → 422 `PROJECT_INCOMPLETE` listing them.
  - [ACC-03] unverified publish → 403 (SRS scenario: project stays unpublished).
  - Lowering visibility (`public_summary → private`) → a visitor's next GET is the generic 404 immediately; `ProjectVisibilityChanged` published.
  - Unpublish → draft, hidden from non-team; archive → read-only (patch → 409 `PROJECT_ARCHIVED`), still viewable per visibility, `status: archived`; unarchive → published.
  - Delete with wrong confirmation → 422; correct → hidden from everyone incl. owner's normal GET (owner sees it in `GET /me/projects` as restorable); restore within 30 days → back with revisions; at 30 d + 1 s → 410.
  - Purge: after the window, project, media objects (checked in MinIO), revisions and follows are gone; with `ModerationHoldQuery` stub returning true → not purged.
  - Notifications: seeded team member receives `project.archived`/`deleted`/`restored`; actor does not.
- **`[SEC-01] authorization`:** non-owner delete/restore → 404/403; editor (seeded row) cannot publish, change visibility, archive, delete (403); visitor → 401.

**8. Acceptance criteria**
- Projects are published only with a chosen visibility and the IP notice acknowledgement where required, recorded with the notice version (PRJ-07, ACC-03).
- Visibility changes take effect immediately; archive, delete (typed confirmation), restore and purge behave as specified, with the moderation hold respected.

**9. Dependencies and integration**
- **Prerequisites:** S02; P1.1 (`legal_documents` `ip_notice` version); P1.4 (notification types).
- **Contracts provided:** lifecycle API; events `ProjectPublished`, `ProjectVisibilityChanged`, `ProjectUnpublished`, `ProjectArchived`/`Unarchived`, `ProjectDeleted`, `ProjectRestored`; `ModerationHoldQuery` port (P1.11 implements); `project_ip_acks`.
- **Downstream:** S04 (cache invalidation), S07; P1.7, P1.8, P1.9, P1.11, P1.12.
- **Parallel:** no.
- **Unresolved:** A-4, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S05 notes (2026-11-10, built as split by D-302; this section's heading is the plan's S03):**
- **Built:** `POST /projects/:id/publish` (owner; required fields → 422 `PROJECT_INCOMPLETE` with the missing ones; a level is required; Members and Public summary → 422 `IP_NOTICE_REQUIRED` with the current notice version until `ipNoticeAcknowledged: true`, then an acceptance is recorded with that version; already published → 409; archived → 409; the first publish date is kept), `PUT /projects/:id/visibility` (published only, else 409 `PROJECT_NOT_PUBLISHED`; the same IP rule, so a new notice version asks again at the next change only; `ProjectVisibilityChanged`), `POST /projects/:id/unpublish` (back to draft, the level kept, A-4). Each step adds a history entry and an event (`ProjectPublished`, `ProjectVisibilityChanged`, `ProjectUnpublished`). The current IP notice version comes from the legal documents (`currentLegalVersion`, exported by the identity module; version 0 is the placeholder, D-295).
- **Tests:** `projects.publish.test.ts` (5): a level is required, Private/Invited need no acceptance, publishing twice 409; Members needs the acceptance (recorded with version 0), a move to Public summary under the same version needs none; a new notice version asks again only at the next change; unpublishing keeps the level, then republishing keeps the first publish date; only the owner, archived read-only.
- **Approved (D-303).**
- **Actual LOC:** about 280 production lines (149 in the new service without comments or blank lines, about 131 net in changed files and messages), slightly below 300.

**S06 notes (2026-11-10, built as split by D-302; the rest of this section's heading):**
- **Built:** `POST /projects/:id/archive` and `/unarchive` (owner or admin; a published project only, else 409 `PROJECT_NOT_PUBLISHED`; repeating does nothing), `DELETE /projects/:id` with `{confirmTitle}` (owner; the title typed exactly, spaces around it ignored, else 422 `CONFIRMATION_MISMATCH`; hidden from everyone at once, still listed in `GET /me/projects` with `deleted: true`), `POST /projects/:id/restore` (owner; within `PROJECT_RESTORE_DAYS`, default 30, else 410 `RESTORE_EXPIRED`). Events `ProjectArchived`, `ProjectUnarchived`, `ProjectDeleted`, `ProjectRestored` carry the team at that moment.
- **Purge:** the nightly job `projects.purge` (02:45 UTC, batches of 100) removes projects deleted more than 30 days ago: their private files, then their follows (network `deleteFollowsOf`), then the project (members, media, revisions and the rest cascade). `ModerationHoldQuery` is a stub that never holds until P1.11.
- **Notifications (A-7):** `project.archived`, `project.deleted`, `project.restored` go to everyone on the team except whoever acted; the link goes to the project while the reader may see it. Wired outside the projects index (like network) to avoid an import cycle. Unarchiving notifies nobody.
- **Tests:** `projects.lifecycle.test.ts` (6): archive needs a published project, archived is read-only, unarchive works; editors 403, outsiders 404, visitors refused; delete needs the exact title, hides the project, My projects still lists it; restore works at 29 days, 410 at 31; purge waits 30 days and for a hold, then removes files, follows and members; the team member gets the three notifications, the owner and outsiders none.
- **Known limit:** if a whole batch of 100 were on hold, the job would not reach later projects that night. Holds start in P1.11, which should skip held projects in the query.
- **Approved (D-304).**
- **Actual LOC:** about 360 lines added, about 300 without comments and blank lines.

---

### PP1.6-S04 — Project media and share previews

> **Split (D-305, 2026-11-10):** built as S07 (media API: upload, checks, re-encode, delete, order, cover, signed URLs) and S08 (previews: meta, OG image, invalidation, edge middleware, `og-default.png` as a plain brand-colour placeholder). A-9 and A-10 confirmed.

**1. Identity**
- **Feature:** editors upload up to 10 images (JPEG/PNG/WebP, ≤ 10 MB, re-encoded to WebP ≤ 1600 px with metadata stripped) and 3 documents (PDF, DOCX, PPTX, XLSX, ≤ 10 MB, checked by magic bytes and OOXML content types) into the private bucket; reorder, delete and choose a cover; viewers get 10-minute signed URLs after a policy check (`full`, or `summary` for the cover). Published `public_summary` projects get link previews: a meta endpoint (title, summary, primary sector, stage, cover) with identical generic responses otherwise, an OG-image redirect that serves the cover or a default image, and edge injection on `/projects/:id`.
- **Value:** PRJ-04 media, SI-03, PRJ-06 (signed URLs enforce visibility), your preview decision.

**2. Traceability**
- **SRS:** PRJ-04, PRJ-06, SI-03, SEC-04, PRIV-01 (EXIF stripped).
- **Plan tasks:** T5 (upload with `file-type`, `sharp` re-encode, document magic bytes, signed URL with policy check). API rows `POST /projects/:id/media`, `DELETE …/media/:mediaId`, `PUT …/media/order`, `GET …/media/:mediaId/url`. Your decision: previews (P1.3 pattern).
- **Inherited acceptance:** "[PRJ-04] the 11th image → 409; the 4th document → 409; an 11 MB document → 413; an EXE renamed `.pdf` → 415"; "signed URL for media refused for Abel"; DoD "signed URLs are enforced".

**3. Scope**
- **Included:**
  - `POST /projects/:id/media` (team with content permission, `socialAction`, `rateLimit('upload')`, `upload({ maxBytes: 10 MB, allowed: images + documents })`): images → `sharp` `.rotate()`, `resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })`, WebP (quality 80), metadata dropped; documents → `%PDF` magic or OOXML zip containing `[Content_Types].xml` with the expected main content type (Word, PowerPoint, Excel) — else 415 `UNSUPPORTED_TYPE`; macros-enabled variants (`.docm`, `.xlsm`, `.pptm` content types) rejected (A-8); counts checked in the transaction → 409 `MEDIA_LIMIT`; stored at `projects/<projectId>/<uuid>.<ext>` in the private bucket; `ProjectUpdated { sections: ['media'] }` and a media revision (IDs only).
  - `DELETE /projects/:id/media/:mediaId` (deletes the object after commit; clears cover if needed); `PUT /projects/:id/media/order` (ids must match); `PUT /projects/:id/cover` (`{ mediaId }`, image only).
  - `GET /projects/:id/media/:mediaId/url` → `{ url, expiresAt }` (signed, 10 minutes) if the viewer's projection is `full`, or `summary` and the media is the cover; otherwise the same 404 as the project (no leak).
  - **Preview meta** `GET /projects/:id/meta` (public): published `public_summary`, visible, not archived? (archived allowed — still visible per visibility) → `{ indexable: true, title, summary, primarySector, stage, imageUrl }` (labels resolved in English for scrapers, A-9); every other case → identical `{ indexable: false }`; cached `project-meta:<id>` 5 minutes; invalidated by handlers on `ProjectUpdated` (basics or cover), `ProjectVisibilityChanged`, `ProjectUnpublished`, `ProjectDeleted`, `ProjectArchived`.
  - **OG image** `GET /projects/:id/og-image` (public): for preview-eligible projects with a cover → 302 to a fresh signed URL; otherwise 302 to the default image (`/og-default.png` on the web origin). Scrapers fetch it later, so a stable URL is used in the tags rather than a 10-minute signed URL (A-10).
  - **Edge middleware** (`apps/web/middleware.ts`): matcher adds `/projects/:id` (excluding `/projects/new` and `/projects/:id/edit`); same flow as profiles (1 s timeout, HTML-escaped values, generic tags + `X-Robots-Tag: noindex` for non-indexable or on failure); `og:image` points to the API OG-image URL.
  - `apps/web/public/og-default.png` (placeholder asset; replaced by PM0.4-S08).
- **Excluded:** media manager UI (S06); gallery (S08).
- **Behavior after:** media are stored privately and served only to permitted viewers; public projects show rich previews.
- **Edge cases:** an image upload over the count while another upload is in flight → one 409; HEIC → 415; a 1600 × 1600-px-limited panorama keeps its aspect ratio; a PDF with JavaScript is stored as is (served as download with `Content-Disposition: attachment`, A-8); deleting the cover falls back to no cover.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/project-media.service.ts` | New | Upload, delete, order, cover, signed URL | T5 |
| `apps/api/src/modules/projects/infrastructure/sharp-media.processor.ts` | New | Image re-encode | T5 |
| `apps/api/src/modules/projects/infrastructure/document-validator.ts` | New | PDF and OOXML checks | T5 |
| `apps/api/src/modules/projects/http/project-media.routes.ts` | New | Media routes | Plan API |
| `apps/api/src/modules/projects/application/project-meta.service.ts`, `handlers.ts` | New | Meta + cache; invalidation | Your decision |
| `apps/api/src/modules/projects/http/project-meta.routes.ts` | New | Meta, OG image | Your decision |
| `apps/web/middleware.ts` | Existing (PP1.3-S04) | `/projects/:id` injection | Your decision |
| `apps/web/public/og-default.png` | New (asset, 0 LOC) | Default preview image | Your decision |
| `apps/api/test/fixtures/projects/*` | New (fixtures) | EXE-as-PDF, DOCX, DOCM, 11 MB file, images | Tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `project-media.service.ts` | New | 100 |
| `sharp-media.processor.ts` | New | 25 |
| `document-validator.ts` | New | 40 |
| `project-media.routes.ts` | New | 45 |
| `project-meta.service.ts`, `handlers.ts` | New | 55 |
| `project-meta.routes.ts` | New | 30 |
| `middleware.ts` | Modified | 40 |
| `index.ts` | Modified | 15 |
| **Total** | | **~350** |

**6. Implementation steps:** fixtures → validator and processor unit tests → media service, routes, integration tests → meta service, cache, handlers, OG redirect → middleware tests → manual preview check in a link debugger.

**7. Testing plan**
- **Unit:** document validator (PDF ok, DOCX ok, DOCM rejected, EXE-as-PDF rejected, zip without content types rejected); image processor (≤ 1600 px, WebP, no EXIF).
- **Integration:** [PRJ-04] 11th image → 409; 4th document → 409; 11 MB document → 413; EXE renamed `.pdf` → 415 (plan); signed URL for Abel (not invited, `invited` project) → 404 like the project (plan "refused"); visitor on `public_summary` gets the cover URL but not other media; team gets all; URL expires after 10 minutes (signature check against MinIO); meta: identical generic bodies for all non-eligible cases; invalidation after visibility change, unpublish and deletion; OG image redirects to the cover or the default.
- **`[SEC-01] authorization`:** uploads by non-team → 404/403; delete media by non-team → same; rate limit applies.

**8. Acceptance criteria**
- Media limits, types and sizes are enforced on the server; files live in the private bucket and are only reachable through short-lived signed URLs after a policy check (PRJ-04, SI-03, PRJ-06).
- Published public-summary projects show previews with only the allowed fields; all other projects reveal nothing and are `noindex`.

**9. Dependencies and integration**
- **Prerequisites:** S02 (policy in service), S03 (events for invalidation); P1.3 (`upload()`, `Cache`, middleware pattern); PM0.2-S09 (storage).
- **Contracts provided:** media API; signed-URL policy; project meta/OG endpoints and edge pattern (reused by P2.6 sharing).
- **Downstream:** S06, S08; P1.8 (update media may reuse the processor), P3.2.
- **Parallel:** with S05.
- **Unresolved:** A-8, A-9, A-10.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S07 notes (2026-11-10, the media half of this section, split by D-305):**
- **Built:** `POST /projects/:id/media` (team with edit rights; one file, 10 MB, the upload rate limit; JPEG, PNG or WebP re-encoded to WebP within 1600 px, EXIF dropped; PDF by its header; Word, Excel and PowerPoint by the main part named in the zip's `[Content_Types].xml`, read with Node's zlib, no new dependency; macro-enabled files and macro file names → 415; counts checked under the row lock → 409 `MEDIA_LIMIT`), `DELETE /projects/:id/media/:mediaId` (clears the cover; the object is deleted after the commit), `PUT /projects/:id/media/order` (every file, once), `PUT /projects/:id/cover` (an image, or null), `GET /projects/:id/media/:mediaId/url` (`{url, expiresAt}`, 10 minutes, after the project's own check; visitors of a public summary get the cover only; documents always download). Each change adds a `media` history entry (IDs only) and `ProjectUpdated { sections: ['media'] }`. Full project answers list `media` (no links); both answers carry `coverMediaId`.
- **Shared changes:** the upload middleware also accepts PDF and zip containers, passes the file name, and reads names as UTF-8 (busboy's default Latin-1 turned "é" into two characters; found by the tests). `Storage.getSignedUrl` takes an optional download name.
- **Keys:** `projects/<projectId>-<uuid>.<ext>` (the storage key format allows one folder level).
- **Tests:** unit `project-media.test.ts` (5): PDF and the three Office types, stored entries, macro content types, plain and broken zips; 1600-px fit keeping the shape, WebP without EXIF, no enlarging, undecodable → 415. Integration `projects.media.test.ts` (7): 11th image and 4th document → 409; 11 MB → 413; EXE as `.pdf`, macro content, macro name and HEIC → 415; stored WebP without EXIF, history and event; order, cover (images only), delete clearing the cover and removing the object; links of 600 s, downloads with the name, visitors the cover only after publishing, members the rest; invited-only → 403 like the project; outsiders 404, visitors refused, archived 409.
- **Approved (D-306).**
- **Actual LOC:** about 575 lines added, about 490 without comments and blank lines: above the ~330 estimate (the media service carries the upload, order, cover and link rules in one place), still within 500.

**S08 notes (2026-11-10, the previews half of this section, split by D-305):**
- **Built:** `GET /projects/:id/meta` (public, `noindex`): a published Public summary project that a visitor could open (archived too) → `{indexable: true, title, summary, primarySector, stage, imageUrl}` with English labels from the shared vocabulary (A-9) and `imageUrl` = the stable `<API_ORIGIN>/api/v1/projects/:id/og-image` (A-10); every other case, unknown and malformed ids included → one identical generic body. Cached 5 minutes as `project-meta:<id>`; cleared by outbox handlers on `ProjectUpdated`, `ProjectPublished`, `ProjectVisibilityChanged`, `ProjectUnpublished`, `ProjectArchived`, `ProjectUnarchived`, `ProjectDeleted`, `ProjectRestored`. `GET /projects/:id/og-image` → 302 to a fresh 10-minute cover link, else to `<APP_ORIGIN>/og-default.png` (`Cache-Control: public, max-age=300`, shorter than the link's life).
- **Edge middleware:** the matcher adds `/projects/:id` for UUID ids only (so `/projects/new`, `/projects/mine` and the edit pages are not matched); profiles and projects now share one tagged-page flow (1 s timeout, escaped values, `noindex` unless previewable). Project tags: title "<title> — AyoungVest", description "<summary> (<sector>, <stage>)", `og:image` the stable link, `twitter:card` `summary_large_image`.
- **Placeholder:** `apps/web/public/og-default.png`, 1200 × 630, plain brand green (#17643f), no text (D-305); replaced in PM0.4-S08. It is also precached by the PWA (11 kB).
- **Tests:** `projects.meta.test.ts` (5): identical generic answers (draft, Members, unknown, malformed); the Public summary body with English labels and the stable link; the cache cleared after a level change, unpublishing and deletion (stale until the handler runs); the default image for drafts, bad ids and no cover; a fresh 600-s cover link that serves the WebP. Web `middleware.test.ts` (+3): project tags escaped with the stable image link; generic tags and `noindex` when not previewable or on an API error; the matcher.
- **Not done here:** the manual check in a link debugger needs a hosted web origin (hosting undecided, D-156, D-200).
- **Approved (D-307).**
- **Actual LOC:** about 240 lines added, about 190 without comments and blank lines (below 300: the second half of a split slice, D-305).

---

### PP1.6-S05 — Project create and edit form

> **Split (D-308, 2026-11-10):** built as S09 (create page, edit page shell, Basics with `StageSelect` and `SectorPicker`, API hooks, routes) and S10 (Details, Location, Support and impact tags, Skills, Links). Product inputs read at S09 start (voice and tone, action labels, empty states, design references, project-creation UX).

**1. Identity**
- **Feature:** `/projects/new` asks for the required fields first (title, one-line summary, type, stage with the "Stage as described by the team" disclaimer, primary sector) and creates a private draft; `/projects/:id/edit` presents the project in sections — Basics (incl. up to 2 extra sectors), Details (problem, solution, target users, evidence), Location, Support needed and impact tags, Skills needed, Links — each validated inline with the shared schemas, keeping entered data on error. The "Post a project" button routes to `/projects/new`.
- **Value:** PRJ-01–05 entry; UI-05 (inline validation, keep data); USE-01 (fast first project).

**2. Traceability**
- **SRS:** PRJ-01, PRJ-02, PRJ-03, PRJ-04 (text, location, links, impact), PRJ-05, UI-05, ACC-A-01, USE-01.
- **Plan tasks:** T7 (create flow with required fields first, edit page with sections). Files `features/projects/pages/{ProjectCreatePage, ProjectEditPage}.tsx`, `components/{ProjectForm (sections), StageSelect (with disclaimer), SupportNeededPicker}`, `app/nav/PostProjectButton.tsx`.
- **Inherited acceptance:** E2E UC-01 steps "create → fill".

**3. Scope**
- **Included:** `ProjectCreatePage` (`/projects/new`, `RequireAuth`; `VerifyEmailPrompt` around submit; on success → edit page); `ProjectEditPage` (`/projects/:id/edit`, team only; shows status badge Draft/Published/Archived, read-only when archived); `ProjectForm` with section components (`BasicsSection`, `DetailsSection` with counters, `LocationSection` (CountrySelect + city), `TagsSection` (TagPicker for support needed and impact tags), `SkillsSection` (SkillAutocomplete), `LinksSection`); `StageSelect` (ordered stages + disclaimer text); `SectorPicker` (primary + up to 2 extras, no duplicates); each section has its own React Hook Form instance and `expectedVersion` from the loaded project; explicit "Save section" (checkpoint) — autosave added in S06; 422 → `applyServerErrors`; `api.ts`/`hooks.ts` for create, get, patch section; strings in `projects.json`; `PostProjectButton` → `/projects/new`.
- **Excluded:** autosave, conflict view and media (S06); publishing (S07).
- **Behavior after:** a member creates a draft and fills every section.
- **Edge cases:** leaving with unsaved changes (until S06) → browser confirm; `en-XA` long labels; Ethiopic text in fields.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/pages/ProjectCreatePage.tsx`, `ProjectEditPage.tsx` | New | Pages | Plan file table |
| `apps/web/src/features/projects/components/form/{BasicsSection, DetailsSection, LocationSection, TagsSection, SkillsSection, LinksSection}.tsx` | New | Sections | Plan (ProjectForm sections) |
| `apps/web/src/features/projects/components/{StageSelect, SectorPicker}.tsx` | New | Pickers | Plan + your decision |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | New | Calls | Wiring |
| `apps/web/src/app/nav/PostProjectButton.tsx`, `router.tsx` | Existing | Routes | Plan |
| `packages/shared/locales/en/projects.json` | Existing (S01) | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Two pages | New | 110 |
| Six section components | New | 170 |
| `StageSelect`, `SectorPicker` | New | 50 |
| `api.ts`, `hooks.ts` | New | 45 |
| `PostProjectButton.tsx`, `router.tsx` | Modified | 8 |
| `projects.json` | Modified | 37 |
| **Total** | | **~420** |

**6. Implementation steps:** component tests (required fields, disclaimer, sector rules, error mapping) → pages and sections → routes → strings → E2E part of UC-01 (create + fill) with axe.

**7. Testing plan**
- **Unit:** create form requires all five fields; stage disclaimer shown; sector picker prevents duplicates and > 3; sections keep values on 422.
- **E2E:** create from "Post a project" → edit page → fill every section and save → reload shows values; axe passes; `en-XA` no overflow.

**8. Acceptance criteria**
- Members create a draft with the required fields and fill every section with inline validation that keeps their input on errors (PRJ-01–05, UI-05).

**9. Dependencies and integration**
- **Prerequisites:** S02; P1.3-S05 (pickers); P1.5-S04 (`VerifyEmailPrompt`).
- **Contracts provided:** section components and per-section form pattern (S06 adds autosave on top).
- **Downstream:** S06, S07.
- **Parallel:** with S04.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S09 notes (2026-11-10, the first half of this section, split by D-308):**
- **Built:** `/projects/new` (signed in; the five required fields with inline errors from the shared schema or the server, typed values kept; members without a confirmed email get the verify prompt instead of "Save draft"; on success → the editor); `/projects/:id/edit` (status badge Draft, Published or Archived; read-only with the archived message when archived; anyone outside the team, a hidden or a private project → "Page not found", like the API) with the Basics section (the required fields plus up to 2 other sectors as toggle chips, never the main sector; saved from its loaded version with a checkpoint; a conflict shows the approved message and keeps the values, S11 adds the review). Native selects for type, stage and main sector (`VocabSelect`, like the country select, D-260); the stage note is linked to the stage field (`aria-describedby`). Closing or reloading with unsaved changes asks first (`beforeunload`) until autosave (S11). "Post a project" now opens the real page.
- **Strings:** 21 new keys in `projects.json` (the archived message reuses the approved `PROJECT_ARCHIVED` error; "Save draft", "Post a project" and "Edit project" are approved labels, D-216).
- **Tests:** web `ProjectPages.test.tsx` (10): all five fields required before sending, then the editor opens; the stage note; a server field error at the field with values kept; the verify prompt for an unconfirmed email; Basics sends the loaded version and never the main sector twice, the 3rd other sector is disabled; a conflict message with values kept; archived read-only; outsiders, hidden and private → not found. E2E `projects.spec.ts` (phone and desktop, with axe): "Post a project" → required errors → draft → editor → Basics saved → still there after a reload. The test i18n setup now loads `projects.json`.
- **Screenshots:** `docs/screenshots/pp1.6/` create page with errors and the editor's Basics, desktop light and dark, mobile light. The pseudo-locale (`en-XA`) overflow check is still to do: the saved language choice did not apply to a signed-in session in the capture script; the check runs in S10's screenshots.
- **Bundle:** 187.86 kB of 250 kB (the pages are lazy chunks).
- **Approved (D-309).**
- **Actual LOC:** about 550 lines added, about 470 without comments and blank lines (estimate ~450), within 500.

**S10 notes (2026-11-10, the second half of this section, split by D-308):**
- **Built:** five more editor sections, each its own form saved from its own version: Details (problem, solution, who it's for, evidence so far, with character counters; empty clears), Location (country and city or town), Support and impact (support needed, all 11 allowed, and up to 5 Sustainable Development Goals as chips; "Interest from investors" is the approved vocabulary label, informational only, PRJ-15), Skills (up to 20, the profile's skill input with suggestions) and Links (up to 10, the profile's links editor; errors at their field). The save, reset, error and unsaved-changes logic moved into one shared section form (`section-form.tsx`), which Basics now uses too.
- **Reused texts:** "Country" and "City or town" (onboarding and profile), the links editor's labels, "Save changes", "Changes saved." and the error messages are already approved.
- **Tests:** web `ProjectPages.test.tsx` (+6, 16 in all): the six sections in order; Details counts characters and sends empty text as null from its own version; Location and Support saved; impact goals stop at five; a skill added with Enter; a bad web address caught at its field, a good one sent without row keys. E2E `projects.spec.ts` now fills every section on phone and desktop and checks all values after a reload (axe passes).
- **Screenshots:** `edit-all-sections-*` desktop light and dark, mobile light and mobile `en-XA`, plus `create-errors-mobile-en-XA` (the S09 check): no horizontal overflow in any view (measured 0 px).
- **Known detail:** the Links section shows "Links" twice (the section heading and the reused editor's own label). Left as is to keep the profile editor unchanged; a one-line option can hide the editor's label if wanted.
- **Approved (D-310).** The duplicate "Links" label was not answered; unchanged.
- **Answer (D-318, 2026-11-11):** hide the shared links editor's own "Links" label in the project editor (an option on that editor); profiles unchanged.
- **Bundle:** 187.88 kB of 250 kB.
- **Actual LOC:** about 390 lines added and 50 removed (Basics moved onto the shared form), about 340 net without comments and blank lines (estimate ~400).

---

### PP1.6-S06 — Autosave, conflict resolution and media manager

> **Split (D-311, 2026-11-10):** built as S11 (autosave, save status, on-device backup and restore, offline retry, conflict review) and S12 (media manager). `idb-keyval` 6.3.0 approved and pinned.

**1. Identity**
- **Feature:** the edit page saves itself: every dirty section autosaves every 30 seconds, on blur and on route leave, with a visible status ("Saving…", "Saved 10:42", "Offline — saved on this device"); a local copy is kept in IndexedDB and restored after a crash or offline period. When the server reports a conflict, autosave stops for that section and a side-by-side review offers "Keep mine", "Keep theirs" and "Copy text". The media manager uploads images and documents with progress, shows counts against the limits, reorders, deletes and sets the cover.
- **Value:** UI-05 ("autosave project drafts every 30 seconds", keep data), your conflict decision, PRJ-04 media in the UI.

**2. Traceability**
- **SRS:** UI-05, PRJ-04 (media), SEC-04 (server validation surfaced), ACC-A-01.
- **Plan tasks:** T7 (autosave hook: 30 s when dirty, plus blur and route leave; IndexedDB backup via `idb-keyval`); file `components/useAutosave.ts`, `components/MediaManager`. Your decision: conflict review.
- **Inherited acceptance:** E2E UC-01 "autosave indicator".

**3. Scope**
- **Included:**
  - `useAutosave(section)`: tracks dirty state; timers (30 s), blur and route-leave triggers (`useBlocker` + `pagehide`/`visibilitychange` flush with `keepalive`); sends `expectedVersion`; `checkpoint: true` on blur/leave/manual save (revision policy, S02); stores a local copy in IndexedDB (`idb-keyval`, key `project:<id>:<section>`) on every change; on load, offers "Restore unsaved changes from this device?" if the local copy is newer than the server version; clears the local copy after a successful save.
  - Status indicator per page (aggregated) with `aria-live`.
  - Conflict handling: on 409 `EDIT_CONFLICT`, stop autosave for that section, open `ConflictReviewDialog` showing theirs (from the 409 payload, with "updated by" and time) and yours side by side per field; actions "Keep mine" (re-save with the new version), "Keep theirs" (replace the form values), "Copy text" (copy your version to the clipboard); the local copy stays until resolved.
  - Offline: saves queue in memory and retry when back online (`useOnlineStatus`, M0.3); local copy protects against tab close.
  - `MediaManager`: upload images and documents (multipart via the P1.3 XHR helper with progress), client hints for type and size, counts ("4 of 10 images"), server errors mapped (409 limit, 413, 415), drag-and-drop reorder with Up/Down buttons, delete with confirm, "Set as cover"; thumbnails via signed URLs.
  - Dependency `idb-keyval` (plan-proposed).
- **Excluded:** the "also editing" presence notice (left for later, your decision); history UI (P2.6).
- **Behavior after:** edits are never lost silently; conflicts surface for review; media are manageable.
- **Edge cases:** two tabs of the same user editing the same section → second gets a conflict (versions); network flapping → indicator shows offline and recovers; IndexedDB unavailable (private mode) → autosave still works, local backup disabled with a one-time notice.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/components/useAutosave.ts` | New | Autosave + local backup | Plan file table |
| `apps/web/src/features/projects/components/SaveStatus.tsx` | New | Indicator | UI-05 |
| `apps/web/src/features/projects/components/ConflictReviewDialog.tsx` | New | Theirs/yours review | Your decision |
| `apps/web/src/features/projects/components/MediaManager.tsx` | New | Media UI | Plan file table |
| `apps/web/src/features/projects/components/form/*` | Existing (S05) | Wire autosave | Integration |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | Existing | Media calls | Wiring |
| `apps/web/package.json` | Existing | `idb-keyval` | Plan |
| `packages/shared/locales/en/projects.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `useAutosave.ts` | New | 120 |
| `SaveStatus.tsx` | New | 25 |
| `ConflictReviewDialog.tsx` | New | 90 |
| `MediaManager.tsx` | New | 130 |
| Section wiring | Modified | 30 |
| `api.ts`, `hooks.ts` | Modified | 25 |
| `package.json`, `projects.json` | Modified | 30 |
| **Total** | | **~450** |

**6. Implementation steps:** unit tests for `useAutosave` with fake timers (30 s cadence only when dirty; blur and leave flush; checkpoint flags; local copy written/cleared; conflict stops autosave) → hook → status and conflict dialog → media manager with component tests → E2E.

**7. Testing plan**
- **Unit:** autosave cadence and triggers; restore prompt when local is newer; conflict dialog actions; media manager limits and error mapping; reorder by keyboard.
- **E2E (full stack):** type in Details, wait → "Saved" indicator (UC-01); two browser contexts editing the same section → the second sees the conflict dialog, "Keep mine" saves, "Keep theirs" replaces; go offline, type, reload → restore prompt brings the text back; upload 10 images → the 11th shows the limit message; reorder and set cover; axe passes (dialog focus trap).

**8. Acceptance criteria**
- Dirty sections autosave every 30 s and on blur/leave, entered data survives errors, offline periods and tab closes (UI-05).
- Conflicting edits are never overwritten silently; the user resolves them in a side-by-side review.
- Media can be uploaded, ordered, deleted and set as cover within the limits.

**9. Dependencies and integration**
- **Prerequisites:** S05 (form), S04 (media API), S02 (versions, conflicts).
- **Contracts provided:** `useAutosave` and `ConflictReviewDialog` (reusable for Lab documents in P3.2); `MediaManager`.
- **Downstream:** S07 (publish from the edit page); P3.2.
- **Parallel:** with S07 once S05 is merged.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S11 notes (2026-11-10, the autosave half of this section, split by D-311):**
- **Built:** autosave in the shared section form: every 30 seconds while a section has changes (no history checkpoint), when focus leaves the section, when the page is hidden and when leaving the editor (checkpoints, sent with `keepalive`). A copy of the changes is written to this device (`idb-keyval`, key `project:<id>:<section>`) half a second after typing and removed once the server has them; on the next visit the section offers "Restore changes" or "Discard them". Offline saves fail fast, show the offline status and retry when the connection returns. A 409 conflict stops autosave for that section and opens the side-by-side review (only the fields that differ, yours and the saved version; vocabulary codes and countries shown as names): "Keep mine" saves over the new version, "Keep saved version" replaces the form, "Copy my version" copies yours to the clipboard. One status line for the page (`aria-live`), pinned under the top bar with the title so it stays in view: conflict, then error, offline, saving, otherwise "Saved at <time>".
- **Bugs found while testing, fixed:** (1) the schema turns empty text into null before sending, so "did typing go on during the save?" compared different shapes: the form never reset, the device copy was never removed and autosave kept re-saving; now the form's own values are compared (unit test added: no second save at the next tick). (2) TanStack Query pauses mutations while the browser is offline, so saves hung at "Saving…" instead of showing the offline status; section saves now use `networkMode: 'always'` (found by the full-stack offline test). (3) The status line was out of view below the first section; it is now pinned.
- **Not in the API, so not shown:** who saved the other version and when (the 409 answer carries only the values and the version).
- **Tests:** web `ProjectPages.test.tsx` (+5, 21 in all): the review with both versions and "Keep mine" sending the new version; "Keep saved version" replacing the form; the 30-second cadence only with changes and without a checkpoint, then nothing at the next tick; a checkpoint save when focus leaves the section; offline status, the device copy kept, the retry when back online and the copy removed; the restore offer. E2E `projects.spec.ts` (+3, phone and desktop, axe): leaving a field saves and shows the time; two tabs, the second gets the review and "Keep mine" wins; offline typing in a closed tab is offered back. A full browser run had 3 failures: the 2 known local `in-incognito` PWA checks and a network test that timed out under load and passes alone.
- **Dependency:** `idb-keyval` 6.3.0 (D-311), in the editor's lazy chunk; first load 187.9 kB of 250 kB.
- **Screenshots:** `autosave-status-*`, `autosave-offline-*`, `autosave-restore-*`, `conflict-review-*` (desktop light and dark, mobile light).
- **Approved (D-312).**
- **Actual LOC:** about 490 lines added and 30 removed, about 430 without comments and blank lines (estimate ~400), within 500.

**S12 notes (2026-11-10, the media half of this section, split by D-311):**
- **Built:** the "Images and documents" section of the editor: images and documents listed separately with their counts ("Images (2 of 10)"), thumbnails from 10-minute links (fetched again every 5 minutes, outside the project's cache key so a change doesn't fetch every link again), the cover marked; "Add images or documents" takes several files and uploads them one after another with a progress bar; type, size and count are checked before uploading (the server checks again); Move up and Move down (the approved entry labels, with the file name; the new position is announced); "Set as cover" for images; delete after a confirmation that names the file. After each change the project is fetched again. Archived projects show the files without any controls.
- **Message:** the shared `FILE_TOO_LARGE` text says "under 5 MB" (written for profile photos), so files over 10 MB here get their own message.
- **Tests:** web `ProjectPages.test.tsx` (+4, 25 in all): counts and the cover; Move up sends the full new order, Set as cover, delete after the confirmation; wrong type, over 10 MB and the document limit are stopped before uploading; archived without controls. E2E `projects.spec.ts` (+1, phone and desktop, axe): three files uploaded, cover set, an image moved, the PDF deleted, ten images reached and the eleventh stopped, all still there after a reload. In repeated runs the upload allowance (60 an hour per member) ran out after 66 uploads; one normal run uses 22 and the seed resets the limits each run.
- **Screenshots:** `media-manager-*` and `media-delete-*` (desktop light and dark, mobile light); on phones the buttons move under the file name so names aren't cut short.
- **Approved (D-313).**
- **Actual LOC:** about 340 production lines (estimate ~280), within 500.

---

### PP1.6-S07 — Publishing and project lifecycle UI

> **Split (D-314, 2026-11-10):** built as S13 (publish dialog, visibility change, unpublish) and S14 (archive, delete, restore, My projects at `/projects/mine`, A-11). The dialog links only to the IP notice; no IP guidance page until counsel's document exists (G-6).

**1. Identity**
- **Feature:** a publish dialog that requires choosing a visibility level (nothing preselected, one plain-language line per level), shows the IP notice per your rule (none for Private; information for Invited; notice + required checkbox for Members and Public summary) with links to the IP notice and the IP guidance, and blocks unverified users with "Verify your email to publish". The same rules apply when changing visibility later. Owners and admins unpublish, archive and unarchive; owners delete (typing the project name) and restore deleted projects within 30 days from **My projects**, which lists drafts, published, archived and restorable projects.
- **Value:** PRJ-06, PRJ-07, ACC-03 (SRS scenario), UC-01 publish step, your lifecycle decisions.

**2. Traceability**
- **SRS:** PRJ-01 (draft until published), PRJ-06, PRJ-07, ACC-03, UI-05.
- **Plan tasks:** T7 (publish button with the IP notice dialog; unverified state "Verify your email to publish" + resend). Files `components/{IpNoticeDialog, VisibilitySelect}`, `pages/MyProjectsPage.tsx`.
- **Inherited acceptance:** E2E "`project-publish.spec.ts` (UC-01): … publish with IP notice → public page visible logged out (`public_summary`)"; "`unverified-publish.spec.ts` (SRS scenario)".

**3. Scope**
- **Included:**
  - `PublishDialog` (from the edit page): radio group of the four levels with descriptions (e.g. "Members only: any signed-in AyoungVest member can see full details"), nothing preselected; on Invited, an information panel with the notice text and links; on Members/Public summary, the notice plus a required checkbox ("I understand that public disclosure may affect patent rights"); links to `/legal/ip` and the IP guidance page; submit → `POST /publish`; errors `PROJECT_INCOMPLETE` (list of missing fields with links to sections), `IP_NOTICE_REQUIRED`, `EMAIL_NOT_VERIFIED`.
  - `VisibilitySelect` (published projects, owner/admin): same descriptions and IP behavior (re-ack only when the server requires it, i.e. when the notice version changed or no qualifying ack exists).
  - Unverified: the Publish button is wrapped in `VerifyEmailPrompt` with the text "Verify your email to publish" and the resend link (SRS scenario).
  - Lifecycle actions menu: Unpublish, Archive/Unarchive (owner/admin), Delete (owner; `DeleteProjectDialog` requires typing the exact title), with success toasts.
  - `MyProjectsPage` (`/me/projects` web route `/projects/mine`, A-11): tabs Drafts, Published, Archived, Deleted (restorable, with days left and "Restore"); `PersonRow`-like project rows; empty states.
  - IP guidance page rendering at `/legal/ip-guidance` from `content/legal/ip-guidance.md` (placeholder until PM0.4-S02), using the P1.1 legal page component (unversioned variant).
  - Notification i18n keys for `project.archived`, `project.deleted`, `project.restored`.
- **Excluded:** inviting people (P1.7; the NDA tip appears there).
- **Behavior after:** owners publish and manage the lifecycle entirely in the UI.
- **Edge cases:** publish while unsaved autosave changes exist → flush first, then publish; restoring after the window → message from `RESTORE_EXPIRED`; deleting from My projects removes it from the list and shows it under Deleted.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/components/PublishDialog.tsx` | New | Publish with level + IP rule | Plan (IpNoticeDialog) + decisions |
| `apps/web/src/features/projects/components/VisibilitySelect.tsx` | New | Change visibility | Plan file table |
| `apps/web/src/features/projects/components/{ProjectActionsMenu, DeleteProjectDialog}.tsx` | New | Lifecycle actions | Your decisions |
| `apps/web/src/features/projects/pages/MyProjectsPage.tsx` | New | My projects | Plan file table |
| `apps/web/src/features/legal/pages/LegalDocumentPage.tsx` | Existing (PP1.1-S01) | Unversioned IP guidance variant | Plan (ip-guidance.md) |
| `apps/web/src/content/legal/ip-guidance.md` | New (content, 0 LOC) | Placeholder | Plan |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | Existing | Lifecycle calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Routes | Wiring |
| `packages/shared/locales/en/projects.json`, `notifications.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `PublishDialog.tsx` | New | 110 |
| `VisibilitySelect.tsx` | New | 45 |
| `ProjectActionsMenu.tsx`, `DeleteProjectDialog.tsx` | New | 70 |
| `MyProjectsPage.tsx` | New | 85 |
| `LegalDocumentPage.tsx` | Modified | 10 |
| `api.ts`, `hooks.ts` | Modified | 30 |
| `router.tsx` | Modified | 8 |
| Strings | Modified | 42 |
| **Total** | | **~400** |

**6. Implementation steps:** E2E specs first (UC-01 publish part, unverified scenario, lifecycle) and component tests → dialog, select, actions, delete dialog → My projects page → IP guidance route → strings.

**7. Testing plan**
- **E2E (full stack):** UC-01: sign up → verify → skip onboarding → create → fill → autosave indicator → publish as Public summary with the IP checkbox → open the project URL signed out → summary visible (plan); unverified scenario (seeded unverified session): Publish shows "Verify your email to publish" with resend and the project stays unpublished (SRS); publish as Invited shows the notice without a checkbox; archive → read-only edit page with "Archived"; delete with a wrong name → button disabled; correct → listed under Deleted → Restore → back.
- **Unit:** dialog requires a level; checkbox required only for Members/Public summary; error mapping; delete confirmation exact match.
- **Accessibility:** radio group labelled; dialog focus management; axe passes.

**8. Acceptance criteria**
- Publishing requires an explicit visibility choice, applies the IP notice rule exactly as decided, and is blocked for unverified users with the SRS wording (PRJ-07, ACC-03).
- Owners can unpublish, archive/unarchive, delete with typed confirmation and restore within 30 days.

**9. Dependencies and integration**
- **Prerequisites:** S03 (API), S05 (edit page); P1.5-S04 (`VerifyEmailPrompt`); PP1.1-S01 (legal page component).
- **Contracts provided:** publish and visibility UI (P1.7 adds team-related notices such as the NDA tip on invite).
- **Downstream:** S08; P1.7.
- **Parallel:** with S06.
- **Unresolved:** A-11.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S13 notes (2026-11-11, the publishing half of this section, split by D-314):**
- **Built:** a publishing bar on the edit page: drafts get "Publish project"; published projects show "Visible to: <level>" with "Change visibility" and "Unpublish" (back to a private draft, the level kept). Members whose email isn't confirmed see "Verify your email to publish" with the resend button instead (`VerifyEmailPrompt` takes a specific line now). One dialog publishes or changes the level: four levels, most private first, one plain line each, nothing preselected when publishing; Private shows nothing more; Invited, Members and Public summary show the IP notice line and a link to `/legal/ip` (opens in a new tab); Members and Public summary need the checkbox when publishing; when changing later the checkbox appears only after the server answers `IP_NOTICE_REQUIRED` (a new notice version, or never accepted at that level). `PROJECT_INCOMPLETE` names the missing fields. The confirm button waits while any section is saving.
- **Level descriptions:** written to match the visibility rules exactly, including what a visitor's summary contains and that other members with the link see only that an Invited or Private project is private. Inviting people arrives in P1.7, so Invited means the team only until then.
- **No IP guidance link** (D-314, G-6).
- **Tests:** web `ProjectPages.test.tsx` (+5, 30 in all): a level is required and nothing is preselected, Private sends no acknowledgement; Invited shows the notice without a checkbox, Members needs it ticked and sends the acknowledgement; missing fields named; the verify line for an unconfirmed email; changing the level asks for the checkbox only after the server does, then unpublish. E2E `projects.spec.ts` (+1, phone and desktop, axe): publish as Invited (a visitor still gets 404), change to Public summary (the server asks for the notice, the checkbox appears, then a visitor gets the summary), unpublish (404 again). The signed-out project page is S15, so the visitor's view is checked through the API. The unverified case is covered by the unit test: an unverified member can't create a project to publish.
- **Screenshots:** `publish-bar-draft-*`, `publish-dialog-*`, `publish-dialog-ip-*`, `publish-bar-published-*` (desktop light and dark, mobile light).
- **Approved (D-315).** Counsel review: the IP notice line and the checkbox wording.
- **Actual LOC:** about 285 production lines (estimate ~380), within the range.

**S14 notes (2026-11-11, the lifecycle half of this section, split by D-314):**
- **Built:** on the edit page, for the owner (admins too once P1.7 adds roles): "Archive" for published projects and "Unarchive" for archived ones; "Delete project" opens a dialog that asks for the project name typed exactly (the button stays disabled until it matches, spaces around it ignored like the server), then opens My projects on the Deleted tab. A "My projects" link on the edit page. `/projects/mine` (A-11): tabs Drafts, Published (with the level), Archived and Deleted; deleted rows show the days left and "Restore"; a restore after the window shows the approved `RESTORE_EXPIRED` message; each empty tab says what will appear there; "Post a project" at the top.
- **API:** `GET /me/projects` rows now carry `restoreUntil` (deleted time plus `PROJECT_RESTORE_DAYS`), so the days left come from the server's setting; shared type `MyProjectDto`.
- **Not added:** a nav entry for My projects (only the edit-page link and the redirect after deleting); the profile's Projects section is P1.7.
- **Tests:** API `projects.lifecycle.test.ts` checks `restoreUntil`. Web `ProjectPages.test.tsx` (+5, 35 in all): only the owner sees the actions, archive sent; delete needs the exact name and opens the Deleted tab; tabs by status, days left and Restore; an expired restore shows the reason; empty tabs. E2E `projects.spec.ts` (+1, phone and desktop, axe): archive makes the editor read-only, unarchive; a wrong name keeps the button disabled; delete, "30 days left to restore", Restore, back under Published.
- **Screenshots:** `delete-project-*`, `my-projects-deleted-*`, `my-projects-drafts-*` (desktop light and dark, mobile light).
- **Approved (D-316).** No menu entry for My projects (question not answered).
- **Answer (D-318, 2026-11-11):** My projects gets an entry in the account menu, above Settings (the account menu has no Profile item).
- **Actual LOC:** about 345 production lines (estimate ~330), within the range.

---

### PP1.6-S08 — Project page

**1. Identity**
- **Feature:** `/projects/:id` shows the project per the viewer's projection: the full page (summary block, stage with disclaimer, sectors, location, support needed, skills needed, details, impact tags, links, image gallery, downloadable documents, owner) or the public summary (for visitors on public-summary projects). Visitors on any other or unknown project see "Sign in to view this project" and return to the link after sign-in; signed-in members without access see "This project is private" with no details. The page has Follow, an "Archived" label when archived, an Edit button for the team, `noindex` for non-public projects, and placeholders for the team (P1.7) and updates (P1.8).
- **Value:** PRJ-06 in the UI (SRS scenario), PRJ-03 disclaimer, PRJ-04 display, PRJ-14/15 (no badges or investment UI), NET-04 (follow project).

**2. Traceability**
- **SRS:** PRJ-03, PRJ-04, PRJ-06, PRJ-14, PRJ-15, NET-04, UI-03.
- **Plan tasks:** T7 (project page with summary/full rendering; "This project is private" screen). Files `pages/ProjectPage.tsx`, `components/{ProjectSummaryCard, ProjectPrivateNotice}`.
- **Inherited acceptance:** E2E "`private-project.spec.ts` (SRS scenario)"; UC-01 "public page visible logged out (`public_summary`)".

**3. Scope**
- **Included:** `ProjectPage` (in `AdaptiveLayout`); `ProjectSummaryCard` (also reused by P1.9 browse and profiles in P1.7); full sections; `MediaGallery` (images via signed URLs, lightbox, lazy loading with width/height per PERF-04); `DocumentList` (download via signed URL, `attachment`); `ProjectSignInPrompt` (visitor + 404 → same prompt for all cases; sign-in link with `next`); `ProjectPrivateNotice` (403 `PROJECT_PRIVATE`); member + 404 → NotFound page; `FollowButton` reuse (P1.5) for projects; "Archived" banner; Edit button for team; `PageMeta` title for viewable projects; `<meta robots noindex>` unless the response is a published `public_summary` project; placeholders "Team" (P1.7) and "Updates" (P1.8); no badge or investment elements anywhere (UI review checklist in the PR template, PRJ-14/15).
- **Excluded:** team and updates content (P1.7, P1.8); share button (P2.6).
- **Behavior after:** each viewer sees exactly their projection; private projects reveal nothing.
- **Edge cases:** signed URL expired while the page is open → images re-request URLs on error; deleted project visited by its owner → NotFound with a link to My projects › Deleted; blocked owner → NotFound.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/pages/ProjectPage.tsx` | New | Page | Plan file table |
| `apps/web/src/features/projects/components/{ProjectSummaryCard, ProjectPrivateNotice, ProjectSignInPrompt, MediaGallery, DocumentList, ProjectDetails}.tsx` | New | Rendering | Plan + your decisions |
| `apps/web/src/features/network/components/FollowButton.tsx` | Existing (PP1.5-S04) | Project target support | NET-04 |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | Existing | Media URL calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | `/projects/:id` | Wiring |
| `packages/shared/locales/en/projects.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ProjectPage.tsx` | New | 75 |
| Six components | New | 185 |
| `FollowButton.tsx` | Modified | 8 |
| `api.ts`, `hooks.ts` | Modified | 20 |
| `router.tsx` | Modified | 5 |
| `projects.json` | Modified | 37 |
| **Total** | | **~330** |

**6. Implementation steps:** E2E `private-project.spec.ts` and page component tests → components → page and route → strings → axe and `en-XA`.

**7. Testing plan**
- **E2E (full stack):** SRS scenario: Liya's project set to Invited; Abel (signed in, not invited) opens the link → "This project is private", and the network response contains no project details (asserted on the API response); visitor opens the same link → "Sign in to view this project"; after signing in as Abel → returned to the link → private notice; visitor on a Public summary project → summary only (no details, no documents); member → full page with gallery and documents (signed URLs); follow/unfollow the project; archived label.
- **Unit:** rendering per projection; no forbidden UI elements (snapshot of action buttons).
- **Accessibility:** gallery keyboard navigation and alt texts (filename fallback); axe passes.

**8. Acceptance criteria**
- The page shows exactly the viewer's projection; "This project is private" shows no details, and visitors can't tell non-public projects from nonexistent ones (PRJ-06, SRS scenario).
- Media are displayed and downloaded only via signed URLs; no badge or investment UI appears (PRJ-14, PRJ-15).

**9. Dependencies and integration**
- **Prerequisites:** S02, S03, S04; P1.5-S04 (`FollowButton`).
- **Contracts provided:** `ProjectSummaryCard` (P1.7 profile project lists, P1.9 browse), page placeholders for P1.7/P1.8.
- **Downstream:** P1.7, P1.8, P1.9, P2.6.
- **Parallel:** no; last slice.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S15 notes (2026-11-11, built as the plan's S08, renumbered by D-314):**
- **Built:** `/projects/:id` outside the sign-in guard (the signed-in project pages win by route rank). Visitors: the summary of a published Public summary project (cover, name, summary, type, stage with the note, sectors, location, support needed, owner) with "Sign in to see the full project, its files and links."; one identical "Sign in to view this project" for any other or unknown project, with the link back after sign-in. Members without access: "This project is private" and nothing else. Unknown, deleted or blocked: not found. The full page adds the details, impact goals, skills, links (`rel="noopener noreferrer nofollow ugc"`, new tab), an image gallery with a larger view (Previous and Next) and document downloads, all through 10-minute links fetched again if expired; Follow for signed-in members (the verify prompt if unconfirmed), Edit project for the team; the Archived label. `noindex` unless the project is published at Public summary.
- **API:** the full answer carries `following` for signed-in viewers (network `followQuery().isFollowing`, one row lookup); tested.
- **Not shown:** the team (P1.7) and updates (P1.8): no placeholders, so nothing looks like a feature that doesn't work yet.
- **Reusable:** `ProjectSummaryCard` for P1.7 profile lists and P1.9 browse.
- **Tests:** web `ProjectPages.test.tsx` (+5, 40 in all): the visitor prompt with the return link and `noindex`; the visitor summary, indexable, no Follow; the private notice with nothing else; not found for members; the full page with details, files, nofollow links, Follow sent, no badge or investment words, Edit for the team. API `projects.read.test.ts`: `following` before and after following. E2E `projects.spec.ts` (+1, phone and desktop): the SRS scenario with the admin account as a second member (private notice, and the API answer doesn't contain the title), the visitor prompt, then Public summary: the visitor sees the summary without the details, the member the full page and follows; the run ends on the owner's project page so the accessibility scan covers it. Full browser run: 144 passed, 2 failed (the known local `in-incognito` PWA checks); an earlier run had one more failure that didn't recur and wasn't identified.
- **Screenshots:** `project-full-*` (desktop light and dark, mobile), `project-summary-mobile-light`, `project-private-desktop-light`, `project-sign-in-mobile-light`.
- **Approved (D-317).**
- **Actual LOC:** about 475 production lines (estimate ~450), close to the 500 limit.

---

## 5. Slice dependency graph

```
P1.3 (skills, pickers, upload, Cache, middleware) + P1.5 (follows, BlockQuery, socialAction) + P1.4 + P1.1
   └──▶ PP1.6-S01 (model, vocab, policy)
           └──▶ PP1.6-S02 (authoring API)
                   ├──▶ PP1.6-S03 (publish + lifecycle API) ──┐
                   │                                          ├──▶ PP1.6-S04 (media + previews)
                   └──▶ PP1.6-S05 (create/edit form)          │
                            ├──▶ PP1.6-S06 (autosave, conflicts, media manager) ◀── S04
                            └──▶ PP1.6-S07 (publish + lifecycle UI) ◀── S03
   S02 + S03 + S04 ──▶ PP1.6-S08 (project page)
```

- S01: P1.1, P1.3, P1.4, P1.5
- S02: S01
- S03: S02
- S04: S02, S03
- S05: S02 (P1.3-S05, P1.5-S04)
- S06: S04, S05
- S07: S03, S05
- S08: S02, S03, S04

No cycles.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S05 → S04 → S06 → S07 → S08.

| Window | Slices in parallel | Condition |
|---|---|---|
| After S02 | S03, S05 | — |
| After S03 | S04, S07 (needs S05) | — |
| After S04 + S05 | S06 | — |
| After S04 | S08 | — |

**Critical path:** S01 → S02 → S03 → S04 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| PRJ-01 | Required fields; verified; draft until published | S01 (schema, rules), S02 (create), S03 (publish), S05 (form) |
| PRJ-02 / PRJ-03 | Types; stages with disclaimer | S01 (vocab), S05 (StageSelect), S08 (display) |
| PRJ-04 | Details, location, evidence, links, impact tags | S01, S02, S05, S08 |
| PRJ-04 | Media ≤ 10 images / 3 documents / 10 MB | S04 (API), S06 (manager), S08 (gallery) |
| PRJ-05 | Support needed | S01, S05 |
| PRJ-06 | Four levels; only permitted content | S01 (policy), S02 (projection, identical visitor responses, no-field private), S03 (changes immediate), S04 (signed URLs, previews only for public), S08 (UI) |
| PRJ-07 | IP notice and guidance link | S01 (rule), S03 (acks with notice version), S07 (dialog) |
| PRJ-13 | Version history (R2) | S02 (append-only revisions now); UI in P2.6 |
| PRJ-14 / PRJ-15 | No badges; no investment UI | S01/S02 (DTO allow-list), S08 (UI checklist) |
| UI-05 | Inline validation; keep data; autosave 30 s | S05, S06 |
| ACC-03 | Publish blocked when unverified | S02/S03 (`socialAction`), S07 (SRS wording) |
| SI-03 | Private storage with signed URLs | S04 |
| NET-04 | Follow projects | S02 (`ProjectVisibilityQuery` enables follows), S08 (button) |

| Plan task | Slice(s) |
|---|---|
| T1: vocab, schemas | S01 |
| T2: migration | S01 (+ IP acks, revisions, section versions, primary sector) |
| T3: projection table, publish rules, media rules | S01 |
| T4: create/update/publish/unpublish/archive/delete/get; events | S02 (create/update/get), S03 (rest) |
| T5: media service, signed URLs | S04 |
| T6: routes, mapper, DTO allow-list | S02, S03, S04 |
| T7: web create/edit/autosave/IndexedDB/publish/unverified/page/private screen | S05, S06, S07, S08 |
| T8: enable project follows | S02 |

| Plan test / DoD | Verified in |
|---|---|
| Unit: projection table, publish rules, DTO allow-list | S01, S02 |
| [PRJ-01], [PRJ-02/03], [PRJ-05] | S02 |
| [PRJ-04] media limits and types | S04 |
| [PRJ-06] Liya/Abel scenario; visitor rules; signed URL refused | S02, S04, S08 |
| [PRJ-07] ack rules | S03 |
| Editor cannot change visibility; second-user edit | S02, S03 (matrix with seeded roles) |
| E2E UC-01 | S05 + S06 + S07 + S08 |
| E2E unverified publish | S07 |
| E2E private project | S08 |
| DoD: signed URLs enforced | S04 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Project vocabularies, `limits.project`, schemas, DTO allow-list | S01 | Web; P1.9 filters; P2.4 scanning |
| Projection policy and permission matrix (`view`, `canEdit`, `canPublish`, `canArchive`, `canDelete`) | S01 | P1.7 supplies `membership`/`hasInvite`, admins/editors |
| `ProjectVisibilityQuery` (`canView`, `visibleProjectIds`) | S02 | P1.5 follows (enabled), P1.8 feed, P1.9 search, P3.11 |
| Section versions + `EDIT_CONFLICT` payload | S02 | S06; P1.7 editors |
| Revisions (append-only; IDs for media) | S02 | P2.6 history UI (team only) |
| Lifecycle events (`ProjectPublished`, `ProjectUpdated`, `ProjectVisibilityChanged`, `ProjectUnpublished`, `ProjectArchived`/`Unarchived`, `ProjectDeleted`, `ProjectRestored`) | S02, S03 | S04 (preview cache), P1.7 (profile lists), P1.8 (feed), P1.9 (index), P1.13 (metrics) |
| `ModerationHoldQuery` port (stub) | S03 | P1.11 implements |
| `project_ip_acks` with notice version | S03 | Audit trail for PRJ-07; P1.12 export |
| Notification types `project.archived/deleted/restored` | S03 | P1.4 registry; S07 keys |
| Media API, signed-URL rule, document validator, image processor | S04 | P1.8 updates media, P3.2 Lab files |
| Project meta / OG-image endpoints and edge pattern | S04 | P2.6 sharing |
| `useAutosave`, `ConflictReviewDialog` | S06 | P3.2 Lab documents |
| `ProjectSummaryCard` | S08 | P1.7 profiles, P1.9 browse |

**Boundary with P1.7:** adds team members (admin, editor, member), invitations (`hasInvite`) and join requests; extends `GET /me/projects` to team projects, the project followers list to admins, team notifications to real recipients, and the NDA tip when inviting people outside the team; deletes invitations/join requests on `UserBlocked`.
**Boundary with P1.11:** implements `ModerationHoldQuery`, sets `moderationStatus`, and adds report actions; hidden/removed projects follow the policy's `none` for non-team.
**Boundary with P1.12:** account deletion handles owned projects (transfer or delete — decided in P1.12) and includes IP acks and revisions in exports.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~470 | Yes |
| S03 | ~380 | Yes |
| S04 | ~350 | Yes |
| S05 | ~420 | Yes |
| S06 | ~450 | Yes |
| S07 | ~400 | Yes |
| S08 | ~330 | Yes |
| **Total** | **~3,270** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.6; same conventions; 300–500 LOC sizing.
- D-b: plan visibility table + identical visitor sign-in prompt for all non-public/nonexistent projects, return after sign-in, `noindex`/no OG for non-public, no fields at all in "private" responses.
- D-c: drafts always private; visibility chosen at publish with nothing preselected; level and timestamp recorded; lowering immediate with cache invalidation.
- D-d: IP rule: Private none; Invited information + NDA tip on invite; Members/Public summary notice + required recorded ack (with notice version; re-ask only at the next change after a version change).
- D-e: one primary sector + up to 2 extra, same list as profiles, server-enforced.
- D-f: link previews for public-summary projects in P1.6 with the stated fields and safeguards.
- D-g: per-section version check, autosave stops on conflict, side-by-side review with three actions, local draft kept; presence notice deferred; every saved change recorded.
- D-h: revisions recorded now (append-only, text + media IDs, purged with the project, kept on restore, team-only when the UI arrives).
- D-i: archive read-only and visible per visibility (owner/admin), delete owner-only with typed name, 30-day restore (config), team notified, profiles show archived/hide deleted, moderation hold blocks purge, purge removes media.

**Assumptions (please confirm or correct):**
- **A-1:** project URLs are `/projects/:id` (UUID); like profiles, the route is designed so slugs could be added later without breaking ID links.
- **A-2:** caps not given by the plan: impact tags ≤ 5, skills needed ≤ 20, support needed ≤ 11 (the whole list).
- **A-3:** per-section versions are stored in one opaque `sectionVersions` JSON column, read and written whole under a row lock (portable; never queried by content, plan §2.2).
- **A-4:** unpublishing returns the project to draft but keeps the chosen visibility as the default for the next publish (the publish dialog still requires confirming a level).
- **A-5:** the identical visitor response is a constant 404 body produced after a normal id lookup and policy evaluation, so timing does not depend on why the project is hidden.
- **A-6:** revision rows are appended on checkpoint saves (manual save, section blur, route leave, publish) and on autosaves when the editor's last revision of that section is older than 10 minutes; other autosaves update the project without a revision (keeps the log append-only without a row every 30 s).
- **A-7:** in P1.6 the team is only the owner, so archive/delete/restore notifications reach nobody until P1.7 adds members; the handlers and tests (with seeded members) are in place now.
- **A-8:** macro-enabled Office formats (`.docm`, `.xlsm`, `.pptm`) are rejected; documents are always served with `Content-Disposition: attachment` and never rendered inline.
- **A-9:** preview meta resolves vocabulary labels (sector, stage) in English for scrapers.
- **A-10:** Open Graph tags use a stable API URL (`/projects/:id/og-image`) that redirects to a fresh signed cover URL or the default image, because signed URLs expire in 10 minutes.
- **A-11:** "My projects" lives at the web route `/projects/mine` (the API is `GET /me/projects`).

**Risks:**
- **R-1:** autosave + per-section versions + IndexedDB add client complexity; mitigated by unit tests with fake timers and the conflict E2E.
- **R-2:** OOXML validation edge cases (e.g. files saved by non-Microsoft tools); validator checks the main content type only; false rejections show a clear 415 message.
- **R-3:** the revision table grows with editing activity; checkpoint-based appends keep it moderate; purge removes it with the project.
- **R-4:** scrapers following the OG-image redirect to a signed URL must accept redirects (common); fallback is the default image.

**Gaps:** **G-1** team, invitations, join requests (P1.7); **G-2** updates and feed (P1.8); **G-3** search/browse (P1.9); **G-4** history UI (P2.6); **G-5** presence ("also editing") notice — deferred until realtime exists (your decision); **G-6** real IP guidance and notice texts (PM0.4-S02).

**Unresolved questions:** none block S01–S08. A-1 to A-11 are open for your confirmation.

**Answers (D-295, 2026-11-10):** each slice is re-estimated when it starts and split if over 500 lines; the publish flow is built on the placeholder IP notice (version 0), with owners asked again after counsel's version; A-1, A-2, A-3 and A-8 confirmed as written. A-4 to A-7 and A-9 to A-11 are asked when their slices start. Note: P1.5 did not add a `ProjectVisibilityQuery`; the authoring API slice adds it.

**Split (D-296, 2026-11-10):** the plan's S01 is built as **S01** (vocabularies, limits, shared contracts) and **S02** (migration, policy and rules); the plan's S02–S08 become S03–S09. The sections below keep their original headings.

**Split and answers (D-299, 2026-11-10):** the plan's S02 is built as **S03** (create, read with views, My projects, visibility query, project follows) and **S04** (section saves with version checks, revisions, project followers); the plan's S03–S08 become S05–S10. A-5 and A-6 confirmed as written.

**Split and answers (D-302, 2026-11-10):** the plan's S03 is built as **S05** (publish, visibility, unpublish) and **S06** (archive, delete, restore, purge, team notifications); the plan's S04–S08 become S07–S11. A-4 and A-7 confirmed as written.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.6 requirement mapped | Yes: PRJ-01–07, PRJ-14, PRJ-15, UI-05, ACC-03, SI-03, NET-04 (projects), PRJ-13 data (§7) |
| Every plan task T1–T8 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Your decisions D-b to D-i reflected | Yes: S01 (table, IP rule, sectors), S02 (identical responses, conflicts, revisions), S03 (default private, acks, lifecycle), S04 (previews), S06 (conflict UI), S07 (publish dialog, delete/restore), S08 (prompts) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests, fixtures, generated SQL, content | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; `ModerationHoldQuery` stub until P1.11; team-only owner until P1.7 |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; teams, updates, search, reports, history UI and presence excluded |
