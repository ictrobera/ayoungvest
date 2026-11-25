# Phase P1.12 — Account deletion, data export, data-subject requests, retention: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.12 — Account deletion, data export, data-subject requests, retention" (tasks T1–T7), with §2.2, §2.6, §2.7, §12, §13.2 (D-1, D-7), §13.3 (Q-15).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.11/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.12-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.12 scope summary

**Objective (from the plan, refined by your decisions):** users delete their account (email-confirmed, hidden at once, purged after a 7-day grace period, well within 30 days), with a clear preview of what happens and the option to cancel; they export their personal data (JSON + CSV + media + README) and submit data-subject requests (restrict, object, correct, access, other) handled in an admin queue with due dates; admins can restrict processing for a user; users have self-service privacy toggles. Retention jobs enforce SRS §5.2, and a coverage test guarantees every table with personal data is handled.

**Commitments from earlier phases fulfilled here:**

| From | Commitment | Slice |
|---|---|---|
| P1.2 | Account deletion never deletes or modifies `audit_events` (no FKs; IDs only); audit UI shows "Deleted user" | S01 (retained list), S02 |
| P1.3 | Deletion sets `profiles.deleted_at` at once, deletes the avatar object, removes profile rows within 30 days; consent history retained | S02, S03 |
| P1.4 | Export includes notifications; deletion cascades from `users`; Privacy Notice states 90-day notification retention | S02, S04 |
| P1.6 | Decide owned-project handling (decided: solo projects deleted, shared per P1.7); export IP acks and revisions | S02, S04 |
| P1.7 | Account deletion calls `systemTransferOnAccountDeletion` (longest-serving admin, else archived); membership rows and team history exported and removed on purge | S02, S03 |
| P1.8 | Retention job hard-deletes deleted/removed posts, updates and comments after 30 days (unless held), with revisions and media; account deletion removes a user's content | S02, S05 |
| P1.9 | Deletion removes search documents; abuse logs already hashed and expiring | S02, S03 |
| P1.11 | Moderation evidence follows retention (not auto-deleted at 3 years until counsel confirms); deletion respects open cases (evidence kept pseudonymously, purge on time) | S02, S05 |

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.12 part |
|---|---|---|
| PRF-08 | "… confirm by email, hide the profile at once, and permanently delete personal data within 30 days, except records the law requires to keep." | Deletion request, confirm, grace period, cancel, purge |
| PRF-09 | "… a machine-readable file of their personal data within 7 days." | Export (minutes in practice) |
| SRS §5.2 | Retention table | Nightly retention job + monthly retention review |
| SRS §5.3 | Rights: informed, access, correct, erase, restrict, object, portability; requests from settings, logged, completed within counsel's timelines (target ≤ 30 days) | DSR requests, admin queue, restriction flag, self-service toggles |
| LEG-01 | Consent; lawful hosting basis | Data-hosting consent withdrawal leads into deletion |

**Your decisions for this phase (2026-10-18):**

- **Cancelling deletion:** the confirmation email has a single-use "Cancel deletion" link valid until purge. During the grace period, signing in with the **correct password** (and 2FA if it exists later) shows "Your account is scheduled for deletion on <date> — Cancel deletion?" instead of the generic error, so existence is never revealed. Cancellation sends a confirmation email and is audited; it restores hidden content and memberships but not things that expired or were withdrawn during the grace period (e.g. pending requests).
- **Solo projects are deleted** (with media and revisions). Before confirming, the deletion screen lists them and offers a data export. On purge, comments, likes and updates attached to them are deleted; links or mentions elsewhere show "This project is no longer available". Content under an open moderation case is kept only as moderation evidence and never shown.
- **Content:** posts, comments and likes are always deleted (PRF-08); replies under a deleted comment stay with "Comment deleted". Shared-project updates stay as "Former member" (no name, avatar or link), unless the user picks them for deletion before confirming (per-item picker + one-click "Delete all my project updates"). Mentions render as plain "Former member" text. Follows, connections and profile data are always deleted. The team owner can edit or remove an anonymized update later. Revision records keep only a pseudonymous ID.
- **Open moderation cases:** the purge runs on time; evidence for open cases (case, reports, frozen snapshots, actions) is retained as legally required moderation records with a pseudonymous ID; nothing else is kept.
- **Grace period 7 days (config; validation rejects values above 23).** A reminder email 48 hours before purge with the same signed cancel link; a final "Your account has been deleted" email after purge.
- **Export:** ZIP with `data.json`, CSV files for the main tables, the user's uploaded media and a `README.txt` explaining each file; only the user's own data — other people appear only as what the user saw (display name at the time), never emails or private fields; one active export and at most one new export per 24 hours (config); download requires an active session plus a signed link that expires after 7 days; the user is emailed when ready; every request and download is audited.
- **Restrict/object requests:** admin DSR queue with a 30-day due date (D-7); an admin can apply a "processing restricted" flag (removes the user from search, empty-feed picks, people suggestions and analytics/metrics; account stays usable), lifting is audited; the user is emailed when a request is received, decided, and when the flag is applied or lifted (with reason); where an objection concerns something users can switch off themselves (e.g. appearing in people search or suggestions), a self-service privacy toggle is offered; decisions on "correct" and "other" are recorded with outcome and date.
- **3-year records:** a **monthly** job lists moderation records and audit events older than 3 years in an admin "Retention review" view; each run is audited; nothing is deleted automatically; a later slice may add deletion or pseudonymization behind a config flag once counsel confirms; audit events stay append-only.
- **Hosting-consent withdrawal leads into deletion:** the withdrawal is recorded only when the user confirms deletion; cancelling during the grace period records a fresh consent with a new timestamp (history kept); the explanation names what the consent covers (where data is hosted), what will be deleted, and links to the Privacy Notice.

**Counsel review items (founder action):**
1. Confirm that anonymized shared-project updates (kept as "Former member") satisfy PRF-08 and Proclamation 1321/2024, and that the 30-day purge removes all other personal data.
2. Confirm the final retention period for moderation records and audit events (currently: listed after 3 years, never auto-deleted).
3. Confirm the retention period for personal data in reports and appeals (reporter account IDs, report details, appeal messages, appellant IDs), and how it applies when the reporter or appellant deletes their account (P1.11, D-447).

**Note from P1.11 (D-457, D-458):** the purge of content its owner deleted (posts, updates, comments; `REMOVED_CONTENT_HOLD_DAYS`, not built in P1.8) must skip items with an open moderation case, using P1.11's `ModerationHoldQuery.hasOpenCase(targetType, id)`; frozen evidence (frozen versions, images copied to the private evidence folder) is kept until this phase's retention rules.

**Note from P1.11 (D-447):** reports, moderation actions and appeals store reporters, actors and appellants as plain account IDs with no database link to users, so account deletion is never blocked by them. P1.12 must decide, with counsel item 3: on deletion, whether report details and appeal messages are kept (as evidence, pseudonymous) or erased, and whether the IDs are replaced by a pseudonym; and when retention removes them.

**Phase dependants:** P1.13 (metrics exclude restricted users), P1.14 (privacy review, backups 30 days), every later phase that adds personal data must add erase/export adapters (coverage test), P2.3 (messages retention), P3.10+ (AI conversations retention).

**Out of scope:** backup configuration (30-day backups, PM0.4-S05 / P1.14), messages and AI conversation retention (their phases), automatic deletion of 3-year records (later slice after counsel).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; the privacy model, ports and the coverage test first (they guard every later phase); module adapters keep table knowledge inside each module; deletion, export, and DSR/restriction/retention as separate API features; two web slices (deletion flow; privacy settings, export, DSR and admin views). TDD: unit tests for retention cutoffs and deletion plans; the DMMF coverage test; integration tests per flow with `[SEC-01] authorization`; E2E `delete-account.spec.ts`.

**LOC methodology** (unchanged). All numbers are **estimates**; measure with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.12-S01 | Privacy model, ports, retention rules and coverage test | P1.1–P1.11 | ~360 | Migration, `PersonalDataEraser`/`Exporter` ports, deletion-plan registry, retention cutoff rules, DMMF coverage test with an explicit retained list. |
| PP1.12-S02 | Module erase and export adapters | S01 | ~390 | Adapters for identity, profiles, network, projects (solo deletion, shared transfer, update selection), teams, content, opportunities, notifications, search, moderation (pseudonymize). |
| PP1.12-S03 | Account deletion flow API | S01, S02 | ~460 | Preview, request + email confirm, hide at once, cancel link + sign-in prompt, reminder, purge job, final email, consent withdrawal/re-grant. |
| PP1.12-S04 | Data export API | S01, S02 | ~350 | Export request limits, ZIP job (JSON + CSV + media + README), ready email, session + signed-link download, audit, expiry. |
| PP1.12-S05 | Data-subject requests, processing restriction and retention jobs | S01–S03 | ~460 | DSR API + admin queue + emails, restriction flag effects, self-service privacy toggles, nightly retention job, monthly retention review. |
| PP1.12-S06 | Web account deletion flow | S03, S04 | ~420 | Delete-account page (consequences, solo projects, update picker, export offer, consent explanation), confirm and cancel pages, scheduled-deletion sign-in prompt. |
| PP1.12-S07 | Web privacy settings, export, requests and admin views | S04, S05 | ~480 | Privacy settings (toggles, consent), export page, data-requests page, admin DSR queue, restriction actions, retention review. |
| | **Total** | | **~2,920** | All seven in range. |

---

## 4. Detailed slice specifications

### PP1.12-S01 — Privacy model, ports, retention rules and coverage test

**1. Identity**
- **Feature:** the privacy module's data and contracts: tables for exports, data-subject requests, account deletions and processing restrictions; the `PersonalDataEraser` and `PersonalDataExporter` ports with a declarative deletion plan; pure retention rules producing cutoff dates; and a coverage test that fails whenever a Prisma model with a user reference is neither covered by an adapter nor on an explicit "retained" list.
- **Value:** PRF-08/PRF-09/§5.2 foundations; the guard every later phase depends on (plan: "This test guards every later phase").

**2. Traceability**
- **SRS:** PRF-08, PRF-09, SRS §5.2, §5.3.
- **Plan tasks:** T1 (migration, retention rules), T2 (ports; coverage test reading Prisma DMMF).
- **Inherited acceptance:** "A test asserts that every Prisma model with a user FK is covered by an adapter or an explicit 'retained' list (`privacy/coverage.test.ts` reads Prisma DMMF)."

**3. Scope**
- **Included:**
  - **Migration `p1_12_privacy`:**
    - `data_exports`: `id`, `userId`, `status { queued, running, ready, failed, expired }`, `storageKey?`, `requestedAt`, `readyAt?`, `expiresAt?`.
    - `data_export_downloads`: `id`, `exportId`, `userId`, `createdAt` (audit-backed log of downloads, A-1).
    - `data_subject_requests`: `id`, `userId?` (pseudonymous after deletion), `type { restrict, object, correct, access, erase, other }`, `details`, `status { open, in_progress, completed, rejected }`, `dueAt`, `handledBy?`, `resolution?`, `createdAt`, `closedAt?`.
    - `account_deletions`: `id`, `userId`, `requestedAt`, `confirmedAt?`, `purgeAfter?`, `cancelTokenHash?`, `cancelledAt?`, `reminderSentAt?`, `purgedAt?`, `selection` (Json: update IDs chosen for deletion), `status { requested, scheduled, cancelled, purged }`.
    - `user_processing_restrictions`: `userId` PK, `reason`, `appliedBy`, `appliedAt`.
    - `retention_review_runs`: `id`, `ranAt`, `moderationCount`, `auditCount`.
  - **Config:** `DELETION_GRACE_DAYS=7` (validated 1–23), `DELETION_REMINDER_HOURS=48`, `EXPORT_COOLDOWN_HOURS=24`, `EXPORT_LINK_TTL_DAYS=7`, `DSR_DUE_DAYS=30`, retention values (exports 7 d, auth tokens 30 d, dispatched outbox 30 d, soft-deleted content 30 d, closed opportunities 3 y, review threshold 3 y).
  - **Ports** (`privacy/application/ports.ts`): `PersonalDataEraser { module, plan(userId) → ErasePreview, erase(tx, userId, options) }` (idempotent, resumable), `PersonalDataExporter { module, export(userId, viewerContext) → { json, csv[], files[] } }`; `DeletionPlanRegistry` (ordered modules).
  - **Retention rules** (`domain/retention-rules.ts`): cutoffs per rule from `now`.
  - **Coverage test** (`privacy/coverage.test.ts`): reads the Prisma DMMF; for every model with a relation or column referencing users (FK or known user-id columns such as `authorId`, `actorId`, `reporterId`), asserts an adapter claims it or it is on `RETAINED_MODELS` with a reason (e.g. `audit_events` — append-only legal record; `moderation_actions`, `reports`, `moderation_cases`, `appeals` — legally retained, pseudonymized; `consents` — legal record; `project_ip_acks` — legal record of disclosure acknowledgements, A-2; `data_subject_requests` — legal record).
- **Excluded:** adapters (S02), flows (S03–S05).
- **Behavior after:** the model exists; adding a personal-data table without an adapter fails CI.
- **Edge cases:** grace config of 24 → startup validation error; a new table with only an indirect user link (via profile) is still detected through relations.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables | T1 |
| `apps/api/src/modules/privacy/domain/{retention-rules.ts, deletion-plan.ts, export-manifest.ts}` | New | Rules | T1 |
| `apps/api/src/modules/privacy/application/ports.ts`, `deletion-plan.registry.ts` | New | Ports, registry | T2 |
| `apps/api/src/modules/privacy/retained-models.ts` | New | Explicit retained list with reasons | T2 |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Config | Your decisions |
| `apps/api/src/modules/privacy/index.ts`, `src/modules/index.ts` | New/existing | Module | Wiring |
| `apps/api/src/modules/privacy/coverage.test.ts` | New (test, 0 LOC) | Coverage guard | T2 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 85 |
| Domain files | New | 110 |
| Ports + registry | New | 70 |
| Retained list | New | 40 |
| Config | Modified | 30 |
| Module wiring | New/modified | 25 |
| **Total** | | **~360** |

**6. Implementation steps:** retention-rule unit tests → rules → ports and registry → retained list → coverage test (initially failing for all R1 models until S02) → migration.

**7. Testing plan:** unit — retention cutoffs per rule (fake clock), grace config validation; coverage — every user-referencing model mapped (passes once S02 lands).

**8. Acceptance criteria:** schema applied; retention rules tested; the coverage test enumerates all user-referencing models and fails for unmapped ones.

**9. Dependencies and integration:** prerequisites P1.1–P1.11 (all R1 tables); provides ports, registry, retained list, coverage guard; downstream all slices and every later phase. Unresolved: A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S02 — Module erase and export adapters

**1. Identity**
- **Feature:** every R1 module implements erase and export for its own tables: identity, profiles, network (connections, follows, blocks), projects (solo projects deleted; shared projects transferred via P1.7; the user's updates anonymized as "Former member" or deleted per the user's selection; IP acks retained), teams, content (posts, comments, likes deleted; replies stay with "Comment deleted"; mentions render "Former member"), opportunities (saved), notifications, search documents, moderation (retained rows pseudonymized), plus the export side for each.
- **Value:** PRF-08 purge completeness and PRF-09 export completeness; earlier-phase commitments.

**2. Traceability**
- **SRS:** PRF-08, PRF-09.
- **Plan tasks:** T2 (module adapters for all R1 modules). Files `modules/{profiles,content,network,projects,opportunities,notifications,identity}/privacy-adapter.ts` (+ teams, search, moderation).
- **Inherited acceptance:** "[PRF-08] … after the purge job: no PII rows remain (coverage test + DB assertions), retained tables keep pseudonymous rows; a project with other members transfers ownership".

**3. Scope**
- **Included (per adapter `plan`, `erase`, `export`):**
  - **identity:** sessions and auth tokens deleted; `users` row → `status = deleted`, email `deleted+<id>@invalid`, password hash null, locale/theme reset; roles removed; `user_activity_days` deleted; consents retained (legal record; withdrawal recorded by S03).
  - **profiles:** profile, entries, tags, languages, skills links, links deleted; avatar object deleted.
  - **network:** connections, request log, follows (both directions), blocks deleted.
  - **projects + teams:** owned projects — solo (no other members) → deleted with media and revisions (P1.6 purge path, immediate) and their comments/likes/updates; shared → `OwnershipService.systemTransferOnAccountDeletion` (P1.7: longest-serving admin, else archived, team notified); memberships, invitations, join requests, ownership offers deleted; the user's project updates in shared projects → author pseudonymized ("Former member") unless selected for deletion (deleted with media); revisions → `editorId` pseudonymized; `project_ip_acks` retained with pseudonymous user ID.
  - **content:** posts and comments deleted (hard) with media and revisions (except frozen evidence for open cases → moderation retention); replies under deleted comments stay with "Comment deleted"; likes deleted with counters adjusted; mentions of the user → stored mention rows deleted and rendering shows plain "Former member" (renderer change: unresolved mention IDs render as "Former member").
  - **opportunities:** saved items deleted; listings created as curator keep `createdBy` pseudonymized.
  - **notifications:** user's notifications and `user_preferences` deleted; `notification_actors` rows for the user deleted (groups recount).
  - **search:** documents removed (immediately at confirm, S03).
  - **moderation:** reports filed by the user, cases about the user, actions and appeals retained with pseudonymous IDs (open-case evidence kept); `My reports` entries deleted.
  - **Exports:** each adapter returns its section (JSON objects + CSV rows + file references) with other people represented only by the display name the user saw (no emails or private fields), e.g. connection names, comment thread authors.
  - **Pseudonymization:** a stable pseudonymous ID per deleted user (`pseudo:<hash(userId, server salt)>`, A-3) used in retained rows.
- **Excluded:** orchestration (S03, S04).
- **Behavior after:** each module can erase and export its data; the coverage test passes.
- **Edge cases:** a shared project where every other member is blocked by the user → still transferred (system path); a reply chain where the parent and the user's replies are deleted; counts (followers, likes, comments) updated in the same transaction.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/{identity,profiles,network,projects,content,opportunities,notifications,search,moderation}/privacy-adapter.ts` | New | Erase/export per module | T2 |
| `apps/api/src/modules/projects/team-privacy-adapter.ts` | New | Teams part | T2 |
| `packages/shared/src/content/mentions.ts` + renderers | Existing (PP1.8-S01) | "Former member" rendering | Your decision |
| `apps/api/src/container.ts` | Existing | Register adapters in plan order | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Ten adapters | New | 350 |
| Mention renderer | Modified | 15 |
| Container registration | Modified | 25 |
| **Total** | | **~390** |

**6. Implementation steps:** per-module contract tests (seed a user with data in that module → erase → assert no PII rows, retained rows pseudonymized; export section shape) → adapters → registration → coverage test green.

**7. Testing plan:** contract test per adapter; solo project deleted with media and revisions; shared project transferred (or archived without admins); updates anonymized vs selected-for-deletion; mentions render "Former member"; replies stay with "Comment deleted"; open-case frozen evidence kept; exports never include others' emails or private fields; coverage test passes.

**8. Acceptance criteria:** every R1 personal-data table is erased or explicitly retained (pseudonymized) and exported, per your content rules.

**9. Dependencies and integration:** prerequisites S01, P1.7 (system transfer), P1.6 (project purge), P1.8 (content), P1.11 (moderation); provides adapters; downstream S03, S04. Unresolved: A-3.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S03 — Account deletion flow API

**1. Identity**
- **Feature:** a signed-in user (after re-authentication) previews the deletion (solo projects to be deleted, shared-project updates with a picker and "delete all", export offer), requests deletion and confirms through a 24-hour email link. On confirmation the account is hidden at once (profile, content, search), sessions are revoked and the data-hosting consent withdrawal is recorded; the purge is scheduled after the grace period. A single-use cancel link (and a post-password sign-in prompt) cancels during the grace period. A reminder goes out 48 hours before purge; the purge job runs the deletion plan and sends a final email.
- **Value:** PRF-08; Q-15 resolved; LEG-01 consent handling.

**2. Traceability**
- **SRS:** PRF-08, LEG-01.
- **Plan tasks:** T3 (request, confirm, purge job — idempotent, resumable per module). API rows `POST /me/account/delete-request`, `POST /account/delete-confirm`.
- **Inherited acceptance:** "[PRF-08] after confirm, profile → 404 for others immediately, sign-in impossible, search removed; after the purge job … a project with other members transfers ownership".

**3. Scope**
- **Included:**
  - `GET /me/account/deletion-preview` (auth): solo projects, shared projects (transfer target or "will be archived"), the user's shared-project updates (selectable), counts of posts/comments/likes to be deleted, open-case notice, export availability.
  - `POST /me/account/delete-request` (`requireRecentAuth`) `{ selection: { deleteUpdateIds[], deleteAllUpdates } }` → `account_deletions` (`requested`), `account_delete` token (24 h, P1.1 token rules), confirmation email; 202.
  - `POST /account/delete-confirm` `{ token }` (no session): status `pending_deletion`, `profiles.deletedAt = now`, content hidden from others (posts/comments `hiddenBy = account_deletion`), memberships suspended from display, search documents removed (`UserStatusChanged`), sessions revoked, pending outgoing requests withdrawn, consent withdrawal recorded for `data_hosting` and the account (your decision), `purgeAfter = now + DELETION_GRACE_DAYS`, cancel token (single-use, valid until purge) emailed; audited.
  - **Cancel:** `POST /account/delete-cancel` `{ token }` or signed-in path after correct password: status `active`, hidden content and memberships restored (not expired/withdrawn items), fresh `data_hosting` consent with a new timestamp, confirmation email, audited.
  - **Sign-in prompt:** P1.1 sign-in returns, only after the correct password, 403 `ACCOUNT_DELETION_SCHEDULED` with `{ purgeAfter, cancelAvailable }` and a short-lived cancel capability token; wrong passwords still get the generic error (no existence leak).
  - **Reminder job:** 48 hours before `purgeAfter` → email with the same cancel link (once, `reminderSentAt`).
  - **Purge job** `account.purge` (scheduled per deletion; idempotent; resumable per module with progress recorded): runs the registry in order with the stored selection; marks `purged`; final email "Your account has been deleted" sent to the address captured before erasure (kept only in the job payload until sent, A-4); audited as `system`.
- **Excluded:** web (S06).
- **Behavior after:** deletion works end to end with cancellation and timely purge.
- **Edge cases:** confirm link reused → 400; cancel after purge → 410; a deletion requested twice → the latest request replaces the pending one; user under suspension can still delete (purge on time, evidence kept).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/privacy/application/account-deletion.service.ts` | New | Preview, request, confirm, cancel | T3 |
| `apps/api/src/modules/privacy/infrastructure/prisma-deletion.repository.ts` | New | Persistence | T3 |
| `apps/api/src/modules/privacy/http/deletion.routes.ts` | New | Routes | Plan |
| `apps/api/src/jobs/account-purge.ts`, `account-deletion-reminder.ts` | New | Jobs | T3 + decision |
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing | Scheduled-deletion prompt | Your decision |
| `apps/api/src/modules/privacy/email/*.ts` | New | Confirm, scheduled+cancel, reminder, cancelled, final emails | Your decisions |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `account-deletion.service.ts` | New | 170 |
| Repository | New | 50 |
| Routes | New | 55 |
| Jobs | New | 70 |
| Auth change | Modified | 25 |
| Email templates + strings | New | 60 |
| Codes | Modified | 30 |
| **Total** | | **~460** |

**6. Implementation steps:** integration tests (`privacy.deletion.test.ts`) → repository → service → routes → auth change → jobs → emails.

**7. Testing plan:** [PRF-08] after confirm: profile 404 for others, sign-in shows the scheduled prompt only after the correct password (generic error otherwise), search removed (plan); cancel via link and via sign-in → restored, fresh consent recorded, emails sent, audited; cancel token single-use and invalid after purge; reminder at 48 h; purge after 7 days (fake clock) → no PII rows (coverage + DB assertions), retained rows pseudonymized, shared project transferred, solo projects deleted, selected updates deleted, others anonymized; final email sent; purge resumable after a simulated failure mid-way; grace config validation.

**8. Acceptance criteria:** deletion is email-confirmed, hides at once, can be cancelled during 7 days without revealing account existence, and purges all personal data on time except legally retained, pseudonymized records (PRF-08).

**9. Dependencies and integration:** prerequisites S01, S02, P1.1 (tokens, mail, auth); provides deletion API and jobs; downstream S06. Unresolved: A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S04 — Data export API

**1. Identity**
- **Feature:** a signed-in user (after re-authentication) requests a data export (one active, one per 24 hours); a job builds a ZIP with `data.json`, CSV files for the main tables, their uploaded media and a `README.txt`; the user is emailed when it's ready; downloads need an active session plus a signed link (7 days); requests and downloads are audited; expired exports are deleted.
- **Value:** PRF-09 (minutes in practice, ≤ 7 days by rule), SRS §5.3 access and portability.

**2. Traceability**
- **SRS:** PRF-09, SRS §5.3.
- **Plan tasks:** T4 (export job with `archiver`, email, download endpoint). API rows `POST /me/data-exports`, `GET /me/data-exports`, `GET /me/data-exports/:id/download`.
- **Inherited acceptance:** "[PRF-09] the export contains the expected sections; another user cannot download it (404); it expires after 7 days".

**3. Scope**
- **Included:** `POST /me/data-exports` (`requireRecentAuth`): 409 `EXPORT_ACTIVE` if one is queued/running/ready-unexpired; 429 `EXPORT_COOLDOWN` within 24 h; creates `queued`, logs an `access` DSR row (plan), audited. Job `privacy.export`: runs each adapter's `export`, writes `data.json` (sections per module), CSV files (profile, entries, posts, comments, connections, follows, projects, updates, saved opportunities, notifications, consents, reports filed), media files (originals stored by the platform: avatar, post and update images, project media uploaded by the user), `README.txt` (file descriptions, date, scope, how other people are represented); streams the ZIP with `archiver` to `exports/<userId>/<id>.zip` in the private bucket; `ready` + `expiresAt = +7 days`; ready email with the link. `GET /me/data-exports` lists statuses. `GET /me/data-exports/:id/download` (auth, owner only, not expired) → audit + `data_export_downloads` row → 302 to a short-lived signed URL. Failures → `failed`, user notified, retry allowed.
- **Excluded:** web (S07).
- **Behavior after:** users get a complete, readable export quickly.
- **Edge cases:** large media sets → streaming, no memory blow-up; export during a pending deletion → allowed until purge (A-5); ZIP names safe for all OSes.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/privacy/application/data-export.service.ts` | New | Requests, listing, download | T4 |
| `apps/api/src/modules/privacy/infrastructure/zip-writer.ts`, `csv-writer.ts`, `readme.ts` | New | ZIP, CSV, README | T4 + decision |
| `apps/api/src/jobs/data-export.ts` | New | Job | T4 |
| `apps/api/src/modules/privacy/http/exports.routes.ts` | New | Routes | Plan |
| `apps/api/src/modules/privacy/email/export-ready.ts` | New | Email | Your decision |
| `apps/api/package.json` | Existing | `archiver` | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `data-export.service.ts` | New | 90 |
| ZIP/CSV/README writers | New | 110 |
| Job | New | 60 |
| Routes | New | 45 |
| Email, codes, package | New/modified | 45 |
| **Total** | | **~350** |

**6. Implementation steps:** integration tests (`privacy.export.test.ts`) → writers → service → job → routes → email.

**7. Testing plan:** [PRF-09] export contains every expected section and CSV, media and README; another user → 404 (plan); expiry after 7 days (plan) and file deleted by retention; one active export and 24-hour cooldown; download requires session + valid link; requests and downloads audited; other people only as display names (no emails/private fields).

**8. Acceptance criteria:** users receive a complete, machine-readable export within minutes (≤ 7 days by rule), downloadable only by them (PRF-09).

**9. Dependencies and integration:** prerequisites S01, S02, M0.2 storage, P1.1 mail; provides export API; downstream S06 (export offer), S07. Unresolved: A-5.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S05 — Data-subject requests, processing restriction and retention jobs

**1. Identity**
- **Feature:** users submit data-subject requests (restrict, object, correct, access, other) and see their status; admins handle them in a queue with 30-day due dates, recording decisions; users are emailed on receipt, decision and restriction changes. Admins apply or lift a "processing restricted" flag that removes the user from search, empty-feed picks, suggestions and metrics. Users get self-service privacy toggles ("Show me in people search", "Show me in suggestions"). A nightly retention job enforces §5.2 rules; a monthly job lists 3-year-old moderation and audit records for review.
- **Value:** SRS §5.3, §5.2, LEG-01.

**2. Traceability**
- **SRS:** SRS §5.2, §5.3, LEG-01.
- **Plan tasks:** T5 (DSR requests and admin handling), T6 (retention job). API rows `POST/GET /me/data-requests`, `GET/PATCH /admin/data-requests`.
- **Inherited acceptance:** "[§5.3] a DSR is created and appears in the admin list with `due_at` = +30 days"; "Retention: fake-clock tests per rule".

**3. Scope**
- **Included:**
  - `POST /me/data-requests` `{ type, details }` (auth; types restrict/object/correct/other; `access` and `erase` are logged automatically by S03/S04) → `dueAt = +30 days`, email "request received", audited; `GET /me/data-requests`.
  - `GET /admin/data-requests?status=&overdue=` and `PATCH /admin/data-requests/:id` `{ status, resolution }` (admin; audited; email "decision" to the user).
  - **Restriction flag:** `PUT /admin/users/:id/processing-restriction` `{ reason }` / `DELETE` (admin; audited; email with reason) → `user_processing_restrictions`; effects: search documents removed (P1.9 indexer checks the flag), excluded from P1.8 picks and suggestions, excluded from P1.13 metrics (read port `ProcessingRestrictionQuery`).
  - **Self-service toggles:** `PATCH /me/privacy` `{ showInPeopleSearch, showInSuggestions }` (stored in `user_preferences.settings`) → indexer and picks honor them.
  - **Nightly `retention.run`** (batched): delete export files and rows older than 7 days; `auth_tokens` older than 30 days; dispatched `outbox_events` older than 30 days; hard-delete soft-deleted or owner-removed posts/updates/comments older than 30 days with revisions and media, unless `ModerationHoldQuery` holds (P1.8 commitment); closed opportunities older than 3 years (P1.10 data) deleted with tags and saved rows; each run audited with counts.
  - **Monthly `retention.review`:** counts moderation records and audit events older than 3 years, stores a `retention_review_runs` row, audited; `GET /admin/retention-review` lists runs and record ranges (no deletion).
- **Excluded:** web (S07); messages/AI rules (later phases).
- **Behavior after:** rights requests and retention are operational.
- **Edge cases:** DSR from a user who later deletes their account → kept with pseudonymous `userId`; overdue requests highlighted; restriction on a user who also hides from search → both honored.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/privacy/application/dsr.service.ts`, `restriction.service.ts`, `privacy-settings.service.ts` | New | DSR, restriction, toggles | T5 + decisions |
| `apps/api/src/modules/privacy/http/{dsr.routes.ts, admin-dsr.routes.ts, privacy-settings.routes.ts}` | New | Routes | Plan |
| `apps/api/src/jobs/{retention.ts, retention-review.ts}` | New | Jobs | T6 + decision |
| `apps/api/src/modules/search/...`, `content/application/picks.service.ts` | Existing (P1.9, P1.8) | Honor flags/toggles | Your decision |
| `apps/api/src/modules/privacy/email/{dsr-received, dsr-decided, restriction-changed}.ts` | New | Emails | Your decision |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Services (3) | New | 140 |
| Routes (3) | New | 85 |
| Retention + review jobs | New | 120 |
| Search/picks integration | Modified | 35 |
| Emails, codes | New/modified | 50 |
| Schemas | Modified | 30 |
| **Total** | | **~460** |

**6. Implementation steps:** integration tests (`privacy.dsr.test.ts`, `privacy.retention.test.ts`) → services → routes → integrations → jobs → emails.

**7. Testing plan:** [§5.3] DSR created with `dueAt = +30 days` and listed for admins (plan); emails on receipt and decision; restriction removes the user from search and picks and is excluded from metrics (port); lifting audited and emailed; toggles honored; retention per rule with fake clock (plan) incl. moderation hold preventing content purge; monthly review run recorded and audited, nothing deleted; `[SEC-01]` non-admin cannot list or patch DSRs.

**8. Acceptance criteria:** data-subject requests are logged, tracked to due dates and decided with notifications; restriction and toggles take effect; retention jobs run on schedule with audit.

**9. Dependencies and integration:** prerequisites S01–S03, P1.8, P1.9, P1.10, P1.11; provides DSR API, restriction port, retention jobs; downstream S07, P1.13 (metrics exclusion). Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S06 — Web account deletion flow

**1. Identity**
- **Feature:** `/settings/delete-account` explains the consequences (what's deleted, what stays as "Former member", what's retained by law, the 7-day grace period), lists solo projects that will be deleted, lets the user pick shared-project updates to delete (or "Delete all my project updates"), offers a data export first, explains the hosting-consent withdrawal with a link to the Privacy Notice, and requires re-authentication. Pages for the email confirmation, cancellation, and the scheduled-deletion sign-in prompt complete the flow.
- **Value:** PRF-08 in the UI; your consent and cancellation decisions.

**2. Traceability**
- **SRS:** PRF-08, LEG-01, UI-05.
- **Plan tasks:** T7 (explain consequences; reauth dialog). Files `DeleteAccountPage.tsx`, `auth/pages/DeleteConfirmPage.tsx`.
- **Inherited acceptance:** E2E `delete-account.spec.ts`.

**3. Scope**
- **Included:** `DeleteAccountPage` (preview from the API; `SoloProjectsList`; `UpdatesPicker` with select-all; export CTA; consent explanation; final confirmation with typed "DELETE" (A-6) + `withReauth`); `CheckEmailForDeletion` state; `DeleteConfirmPage` (`/account/delete-confirm?token=`); `CancelDeletionPage` (`/account/delete-cancel?token=`); sign-in handling of `ACCOUNT_DELETION_SCHEDULED` (prompt with date and "Cancel deletion"); "Former member" rendering already handled by shared renderers; strings.
- **Excluded:** privacy settings and export pages (S07).
- **Behavior after:** users can delete and cancel deletion entirely in the UI.
- **Edge cases:** token expired → clear message; cancellation after purge → "already deleted" page.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/settings/pages/DeleteAccountPage.tsx` + `components/{SoloProjectsList, UpdatesPicker}.tsx` | New | Deletion flow | Plan + decisions |
| `apps/web/src/features/auth/pages/{DeleteConfirmPage, CancelDeletionPage}.tsx`, `SignInPage.tsx` | New/existing | Confirm, cancel, prompt | Plan + decision |
| `apps/web/src/features/settings/sections.ts`, router, API/hooks, strings | Existing | Wiring | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `DeleteAccountPage.tsx` + components | New | 210 |
| Confirm + cancel pages | New | 80 |
| Sign-in prompt | Modified | 35 |
| Wiring, API/hooks | Modified | 45 |
| Strings | Modified | 50 |
| **Total** | | **~420** |

**6. Implementation steps:** write `delete-account.spec.ts` → components → pages → sign-in prompt → strings.

**7. Testing plan:** E2E — user with a solo project and a shared-project update: sees both in the preview, picks the update for deletion, exports first, re-authenticates, confirms via Mailpit link → profile hidden from another user; signs in → scheduled prompt → cancels → restored; repeats and lets the purge run (fake clock in test env) → final email; shared project transferred; solo project gone. Axe passes.

**8. Acceptance criteria:** the deletion flow explains consequences, honors the user's choices and supports cancellation as decided.

**9. Dependencies and integration:** prerequisites S03, S04, P1.1-S13 (`withReauth`); provides deletion UI. Unresolved: A-6.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.12-S07 — Web privacy settings, export, requests and admin views

**1. Identity**
- **Feature:** `/settings/privacy` (self-service toggles for people search and suggestions; consents with dates; "Withdraw hosting consent" leading into the deletion flow), `/settings/data-export` (request, status, download, cooldown), `/settings/data-requests` (submit, list with status and due date); admin pages: Data requests queue (filters, overdue, decide), processing-restriction actions on the user detail, and the Retention review view.
- **Value:** SRS §5.3 and §5.2 in the UI; PRF-09 UI.

**2. Traceability**
- **SRS:** PRF-09, SRS §5.2, §5.3, LEG-01.
- **Plan tasks:** T5 (admin handling UI), T7 (settings pages, export status). Files `PrivacySettingsPage.tsx`, `DataExportPage.tsx`, `DataRequestsPage.tsx`, `admin/privacy/pages/DataRequestsAdminPage.tsx`.
- **Inherited acceptance:** plan UI for DSRs and exports.

**3. Scope**
- **Included:** `PrivacySettingsPage` (toggles, consent list, withdraw → deletion page); `DataExportPage` (status polling, download, cooldown message); `DataRequestsPage` (form + list); admin `DataRequestsAdminPage` (+ decide dialog), `ProcessingRestrictionDialog` on user detail (P1.2/P1.11 page), `RetentionReviewPage`; settings and admin sections; strings.
- **Excluded:** deletion flow (S06).
- **Behavior after:** all privacy self-service and admin handling are available in the UI.
- **Edge cases:** export failed → retry; overdue requests flagged; restricted user sees nothing different except search/suggestion absence.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/settings/pages/{PrivacySettingsPage, DataExportPage, DataRequestsPage}.tsx` | New | Settings | Plan |
| `apps/web/src/features/admin/privacy/pages/{DataRequestsAdminPage, RetentionReviewPage}.tsx` + `components/{DecideRequestDialog, ProcessingRestrictionDialog}.tsx` | New | Admin | Plan + decisions |
| `apps/web/src/features/admin/users/pages/AdminUserDetailPage.tsx`, sections, router, API/hooks, strings | Existing | Wiring | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Three settings pages | New | 210 |
| Admin pages + dialogs | New | 170 |
| Wiring, API/hooks | Modified | 50 |
| Strings | Modified | 50 |
| **Total** | | **~480** |

**6. Implementation steps:** component tests and E2E → settings pages → admin pages → wiring → strings.

**7. Testing plan:** E2E — request an export → ready email (Mailpit) → download while signed in; second request within 24 h shows cooldown; submit a restrict request → admin sees it with a due date → applies restriction → user disappears from people search; toggle "Show me in people search" off → not found by search; withdraw hosting consent → lands on the deletion page; admin opens retention review. Axe passes.

**8. Acceptance criteria:** users manage exports, requests and privacy toggles; admins handle requests, restrictions and retention reviews in the console.

**9. Dependencies and integration:** prerequisites S04, S05, P1.2/P1.11 user detail; provides privacy UI. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

## 5. Slice dependency graph

```
P1.1–P1.11
   └──▶ PP1.12-S01 (model, ports, rules, coverage test)
           └──▶ PP1.12-S02 (module adapters)
                   ├──▶ PP1.12-S03 (deletion flow API) ──┐
                   └──▶ PP1.12-S04 (export API) ─────────┼──▶ PP1.12-S06 (web deletion flow)
                              S01–S03 ──▶ PP1.12-S05 (DSR, restriction, retention) ──┐
                                             S04 + S05 ──▶ PP1.12-S07 (web privacy, export, DSR, admin)
```

- S01: P1.1–P1.11
- S02: S01
- S03: S01, S02
- S04: S01, S02
- S05: S01–S03
- S06: S03, S04
- S07: S04, S05

No cycles. **Order:** S01 → S02 → S03 → S04 → S05 → S06 → S07. **Parallel:** S03 ‖ S04 after S02; S06 after S03+S04; S07 after S05. **Critical path:** S01 → S02 → S03 → S05 → S07.

---

## 6. Parallelizable slices and required execution order

| Window | Slices in parallel | Condition |
|---|---|---|
| After S02 | S03, S04 | — |
| After S03 | S05 | — |
| After S03 + S04 | S06 | — |
| After S04 + S05 | S07 | — |

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| PRF-08 | Confirm by email | S03, S06 |
| PRF-08 | Hide at once | S03 |
| PRF-08 | Delete personal data within 30 days (7-day grace) | S02, S03 |
| PRF-08 | Except records the law requires | S01 (retained list), S02 (pseudonymization) |
| PRF-09 | Machine-readable export within 7 days | S04, S07 |
| SRS §5.2 | Retention rules | S01 (cutoffs), S05 (nightly job, monthly review) |
| SRS §5.3 | Access, correct, erase, restrict, object, portability; logged; ≤ 30 days | S03, S04, S05, S07 |
| LEG-01 | Consent withdrawal | S03, S06, S07 |

| Plan task | Slice(s) |
|---|---|
| T1 migration, retention rules | S01 |
| T2 ports, adapters, coverage test | S01, S02 |
| T3 deletion request, confirm, purge | S03 |
| T4 export job, email, download | S04 |
| T5 DSR and admin UI | S05, S07 |
| T6 retention job | S05 |
| T7 web settings pages | S06, S07 |

| Plan test / DoD | Verified in |
|---|---|
| [PRF-08] hide, sign-in, search; purge leaves no PII; retained pseudonymous; shared transfer | S02, S03 |
| [PRF-09] sections, 404 for others, 7-day expiry | S04 |
| [§5.3] DSR with due date in admin list | S05 |
| Retention fake-clock per rule | S05 |
| E2E delete-account | S06 |
| DoD: coverage test passes; export downloadable; retention scheduled | S01–S02, S04, S05 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `PersonalDataEraser` / `PersonalDataExporter` ports, `DeletionPlanRegistry`, `RETAINED_MODELS`, **coverage test** | S01 | **Every later phase** adding personal data (P2.x, P3.x) must add adapters or justify retention |
| Pseudonymous ID scheme | S02 | Retained records across modules |
| "Former member" rendering for mentions and anonymized authors | S02 | Feed, projects, comments, notifications |
| Deletion events (`AccountDeletionScheduled`, `AccountDeletionCancelled`, `AccountPurged`) + `UserStatusChanged` | S03 | P1.9 index, P1.3 meta, P1.13 metrics |
| `ProcessingRestrictionQuery`, privacy toggles | S05 | P1.9 search, P1.8 picks, P1.13 metrics, P3.8 suggestions |
| Retention job (§5.2) | S05 | P2.3 (messages rule), P3.10+ (AI conversations rule) add their rules |

**Boundary with P1.13:** metrics exclude restricted users and count deletions/DSRs.
**Boundary with P1.14:** privacy review; backups kept 30 days (SRS §5.2) configured with hosting plans (PM0.4-S05); Privacy Notice items (export, retention, deletion grace period, 90-day notifications) checked against PM0.4-S01.
**Boundary with P2.3 / P3.10:** add retention rules for messages (until both delete) and AI conversations (12 months or earlier on request) to the retention job, plus adapters.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~360 | Yes |
| S02 | ~390 | Yes |
| S03 | ~460 | Yes |
| S04 | ~350 | Yes |
| S05 | ~460 | Yes |
| S06 | ~420 | Yes |
| S07 | ~480 | Yes |
| **Total** | **~2,920** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: target phase P1.12; same conventions; 300–500 LOC sizing.
- D-b: cancellation via single-use email link and a post-password sign-in prompt; confirmation email and audit on cancel; restores hidden content and memberships but not expired/withdrawn items.
- D-c: solo projects deleted (listed before confirming with an export offer); their attached content deleted; dangling links show "no longer available"; open-case content kept only as evidence.
- D-d: posts, comments, likes always deleted; shared-project updates kept as "Former member" unless picked for deletion (picker + delete all); mentions render "Former member"; follows, connections, profile always deleted; owners can edit/remove anonymized updates; revisions pseudonymous.
- D-e: purge on time; open-case evidence retained pseudonymously.
- D-f: 7-day grace (config ≤ 23), 48-hour reminder, final deletion email.
- D-g: export ZIP (JSON + CSV + media + README), own data only, others as seen display names, one active and one per 24 h, session + signed 7-day link, ready email, audited requests and downloads.
- D-h: DSR queue with 30-day due dates, emails at each step, processing-restriction flag with stated effects, self-service toggles, recorded decisions.
- D-i: monthly 3-year review listing (no deletion), audited runs, later slice after counsel; audit append-only.
- D-j: hosting-consent withdrawal leads into deletion; recorded on confirmation; fresh consent on cancellation.

**Counsel review items (founder action):** (1) anonymized shared-project updates vs PRF-08 / Proclamation 1321/2024; (2) final retention period for moderation records and audit events; (3) retention of personal data in reports and appeals (D-447).

**Assumptions (please confirm or correct):**
- **A-1:** export downloads are recorded both in the audit log and in a small `data_export_downloads` table for the user's own export page.
- **A-2:** `project_ip_acks` are retained (pseudonymized) as legal records of IP-disclosure acknowledgements.
- **A-3:** retained records use a stable pseudonymous ID derived from the user ID with a server-side secret salt, so related records stay linkable without identifying the person.
- **A-4:** the user's email address is kept only inside the purge job's payload until the final "Your account has been deleted" email is sent, then discarded.
- **A-5:** exports can still be requested and downloaded during the grace period (the account is pending deletion but the user may cancel).
- **A-6:** the final deletion confirmation requires typing "DELETE" (translated keyword) in addition to re-authentication.
- **A-7:** self-service toggles are "Show me in people search" and "Show me in suggestions" (empty-feed picks now; people suggestions in R3); both default on.

**Risks:**
- **R-1:** a missed adapter would leave personal data behind; mitigated by the DMMF coverage test that fails CI.
- **R-2:** long purges for heavy users; mitigated by resumable per-module steps and batching.
- **R-3:** backups retain deleted data for up to 30 days (SRS §5.2); must be stated in the Privacy Notice (PM0.4-S01).
- **R-4:** anonymized updates may still identify a person through content; mitigated by the per-item picker and "delete all" option, plus counsel review.

**Gaps:** **G-1** messages and AI retention rules (P2.3, P3.10+); **G-2** automatic deletion/pseudonymization of 3-year records (after counsel); **G-3** backup configuration (PM0.4-S05 / P1.14).

**Unresolved questions:** none block S01–S07. A-1 to A-7 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.12 requirement mapped | Yes: PRF-08, PRF-09, SRS §5.2, §5.3, LEG-01 (§7) |
| Every plan task T1–T7 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Earlier-phase commitments fulfilled | Yes: P1.2, P1.3, P1.4, P1.6, P1.7, P1.8, P1.9, P1.11 (§1 table) |
| Your decisions D-b to D-j reflected | Yes, across S01–S07 |
| Counsel items recorded | Yes (§1, §10) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests and generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; messages/AI retention, backups and 3-year auto-deletion excluded |
