# Phase P1.2 — Roles, authorization guards, audit log, admin console shell: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.2 — Roles, authorization guards, audit log, admin console shell" (tasks T1–T7), with §1.4, §1.5, §2.1, §2.2, §2.6, §2.7, §9, §12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `docs/slices/P1.1/`. These phases are planned but **not built**; their slice specs are the assumed baseline.
**Slice ID format:** `PP1.2-Sxx`.
**Sizing rule (your decision, 2026-10-17):** merge small features so each slice lands at about 300–500 production LOC.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.2 scope summary

**Objective (from the plan):** platform roles (member, curator, moderator, admin) are enforced on the server. A tamper-evident, append-only audit log records every admin and moderator action. The admin console shell (`/admin`) exists with user search and role management. Later phases add moderation (P1.11), curation (P1.10), metrics and settings (P1.13).

**What P1.2 inherits:**

- **P1.1:** `user_roles` (every user has `member`), `req.actor` with `roles` loaded on every request (PP1.1-S03), `requireAuth`, CSRF, `requireRecentAuth` (PP1.1-S08), real web session (PP1.1-S10), `withReauth`/`ReauthDialog` (PP1.1-S13), full-stack E2E harness with a seeded admin and member (PP1.1-S10).
- **M0.2:** error envelope, `validate()`, `TransactionRunner`/`Tx`, `newId()`, `Clock`, job runtime and repeatable jobs, `ErrorReporter`, cursor helpers, module convention, Render deployment with a pre-deploy migration step (PM0.2-S12).
- **M0.3:** `AdminLayout`, `RequireRole`, lazy admin chunk, NotFound page, `QueryBoundary`, `apiFetch`.

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.2 part |
|---|---|---|
| ADM-01 (part) | "The system shall provide an admin console, accessible only to admin roles, with user search, role management (member, curator, moderator, admin), the moderation queue, opportunity curation and platform settings." | Console shell with role-based sections, user search, role management. Moderation queue (P1.11), curation (P1.10), settings (P1.13) later. |
| TRS-06 | "The system shall record every admin and moderator action in a tamper-evident audit log (who, what, when, why), visible to platform admins only." | Hash-chained audit log, append-only at the database level, admin-only viewer and verification |
| C-1 | "All access rules are enforced on the server …" (FD-4 reading) | `requireRole` on the server; the UI hides but never decides |

**Your decisions for this phase (2026-10-17):**

- **The audit chain is serialized with a database chain-head row** (`audit_chain_head`, one row) locked inside the same transaction as the admin action. No Redis lock. `seq` is assigned by the application, so no non-id autoincrement is needed.
- **A signed-in user without a staff role who opens `/admin` sees NotFound** (confirms M0.3 A-7). The plan's E2E "sees the 403 page" is adapted to NotFound.
- **Append-only is enforced with two database roles:** migrations run as the owner (`MIGRATION_DATABASE_URL`, pre-deploy only); the app runs as a restricted `app_user` whose UPDATE, DELETE and TRUNCATE on `audit_events` are revoked by a migration.
- **The first admin is created by promoting an existing verified account** with `npm run admin:create -- --email <email>`, audited with actor `system`.
- **The admin user detail shows audit-derived counts now;** P1.11 adds "reports against" and moderation history.
- **Audit entries store IDs only** (no emails or names). The UI looks names up live and shows "Deleted user" after erasure. No foreign keys, so audit rows survive account deletion (P1.12).

**Phase dependants:** P1.10, P1.11, P1.12, P1.13, P2.1, P2.8, P3.x must call `AuditService.record` for every staff mutation (plan "Integration"), and add their admin sections to the nav registry.

**Out of scope for P1.2:** moderation queue and actions (P1.11), curation (P1.10), metrics and settings (P1.13), feature flags (P2.1), suspending or banning users (P1.11 — P1.2 changes roles only), audit-log retention rules (P1.12 keeps audit > 3 years, per plan §5.2 row).

---

## 2. Decomposition principles and LOC methodology

**Principles:**

1. **One cohesive feature per slice, sized 300–500 LOC** (your sizing rule). Small parts that belong to the same feature are merged: the `requireRole` guard and the audit read API live with the audit log, because the audit viewer is the first endpoint that needs them; the bootstrap CLI lives with role management, because it is the first role change.
2. **Group by feature, not by layer.** Each API slice contains its domain rule, service, repository, routes, schemas and tests; each web slice its pages, hooks and strings.
3. **TDD.** Unit tests for the hash chain; integration tests per endpoint with the plan §2.6 `[SEC-01] authorization` block (member, curator, moderator, admin, visitor); E2E on the full-stack harness from PP1.1-S10.

**LOC methodology** (same as earlier phases): counted — TypeScript/TSX under `apps/api/src/**`, `apps/web/src/**`, `packages/shared/src/**`, `schema.prisma`, **hand-written** migration SQL (the grants), seed/CLI scripts under `apps/api/prisma/seed/**`, translation JSON, CI/deploy YAML and `package.json` changes. Excluded — tests and helpers, generated migration SQL, docs and runbooks, comments, lockfiles. All numbers are **estimates**; actual LOC is measured with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.2-S01 | Tamper-evident audit log with admin read API | P1.1 (S03) | ~395 | `audit_events` + chain head, `AuditService.record`, `verifyChain`, two DB roles with revoked UPDATE/DELETE, nightly verification job, `requireRole`, `GET /admin/audit-events` and `/verify`, runbook. |
| PP1.2-S02 | Admin user search and role management API | S01, PP1.1-S08 | ~340 | `GET /admin/users`, `GET /admin/users/:id` (audit counts), `PUT /admin/users/:id/roles` (reauth, reason, last-admin guard, audited), `admin:create` CLI. |
| PP1.2-S03 | Web admin console shell and audit log viewer | S01, PP1.1-S10 | ~335 | Role-aware `/admin` with section registry, `AdminNav`, NotFound for non-staff, `AuditLogPage` with filters and "Verify chain". |
| PP1.2-S04 | Web user search and role editor | S02, S03, PP1.1-S13 | ~360 | `AdminUsersPage`, `AdminUserDetailPage`, `RoleEditor` with reason and reauth. |
| | **Total** | | **~1,430** | All four slices in the 300–500 range. |

---

## 4. Detailed slice specifications

### PP1.2-S01 — Tamper-evident audit log with admin read API

> **Added from PM0.2-S08 (founder decision 2026-10-23, D-180):** this slice (or the next P1.2 slice with admin tooling) must add an **outbox requeue command** (single event id, or all dead-lettered events), with a **required reason**, written to the audit log. **Acceptance criterion:** requeuing a dead-lettered event resets it for delivery and creates an audit entry with the operator, the event id(s) and the reason. Until then, development uses the SQL statement documented in `docs/runbooks/local-dev.md`.
>
> **Also from PM0.2-S08 (founder decision 2026-10-23):** add an **admin dead-letter metric** to the admin area (count of dead-lettered outbox events, visible to admins). S08 provides the count via a warning log and the read-only `npm run outbox:status` command until then.

**1. Identity**
- **Feature:** an append-only, hash-chained audit log that every staff action writes inside its own transaction, protected at the database level (the app's DB role cannot update or delete rows), verified nightly and on demand, and readable only by admins through a paginated API. It includes the `requireRole` guard that the audit API (and every later staff endpoint) uses.
- **Value:** TRS-06 ("tamper-evident … who, what, when, why … visible to platform admins only"); the contract every later staff mutation must call.

**2. Traceability**
- **SRS:** TRS-06, C-1 (server-side role checks), ADM-01 (admin-only access).
- **Plan tasks:** P1.2 T1 (migration, canonical JSON, hash), T2 (`record`, `verifyChain`, concurrency test), T3 (`requireRole`), T5 (audit routes and nightly verify job). Files `modules/audit/{domain/audit-chain.ts, application/audit.service.ts, application/ports.ts, infrastructure/prisma-audit.repository.ts, http/audit.routes.ts, index.ts}`, `shared/http/middleware/require-role.ts`, `worker.ts` (job), `docs/runbooks/audit-log.md`. API rows `GET /admin/audit-events`, `GET /admin/audit-events/verify`.
- **Inherited acceptance:** T1 "deterministic hash, tamper detection"; T2 "100 concurrent records produce a valid chain with no seq gaps in hash linkage"; test "[TRS-06] the chain verifies; editing a row directly in the DB makes `verify` return `firstBrokenSeq`"; DoD "the chain verifies in CI; the runbook is written". Integration: "A shared test helper `expectAudited(action, targetId)` is available."

**3. Scope**
- **Included:**
  - **Schema (migration `p1_2_audit`):**
    - `AuditEvent` (`audit_events`): `id` (UUIDv7), `seq` (`BigInt` `@unique`, assigned by the service), `actorId?` (string, **no FK**; null for `system`), `actorRole` (string: `admin | moderator | curator | system`), `action` (string, e.g. `user.roles.set`), `targetType`, `targetId`, `reason?`, `metadata` (`Json`, non-personal only), `createdAt`, `prevHash` (64 hex), `hash` (64 hex); indexes (`targetType`, `targetId`) and (`actorId`, `createdAt`).
    - `AuditChainHead` (`audit_chain_head`): `id` (always `1`), `lastSeq` (`BigInt`), `lastHash`, `lockedAt`; seeded by the migration with `0` and the genesis hash (64 zeros).
  - **Domain `audit-chain.ts`:** `canonicalJson(value)` (sorted keys, no whitespace, `BigInt` as string, dates as ISO-8601 with milliseconds, `undefined` omitted); `computeHash(prevHash, entry)` = SHA-256 hex of `prevHash + canonicalJson({ seq, actorId, actorRole, action, targetType, targetId, reason, metadata, createdAt })` (A-1: `actorRole` is included, the plan's field list omits it); `GENESIS_HASH`; `verifyRows(rows, expectedStart)` → `{ valid, firstBrokenSeq? }` (checks `prevHash` linkage, recomputed hash, and no `seq` gaps).
  - **`AuditService.record(tx, entry)`** with `entry = { actor: Actor | 'system', action, targetType, targetId, reason?, metadata? }`:
    1. Lock the head row: `UPDATE audit_chain_head SET locked_at = now WHERE id = 1` (takes a row lock on both PostgreSQL and MySQL InnoDB; portable; holds until the surrounding transaction ends).
    2. Read `lastSeq`, `lastHash`.
    3. Build the row (`seq = lastSeq + 1`, `createdAt = clock.now()`, `actorRole` = the highest staff role of the actor, A-2), compute `hash`.
    4. Insert the row; update the head (`lastSeq`, `lastHash`).

    Concurrent writers queue on the head lock, so the chain is linear and gap-free. If the surrounding transaction rolls back, the entry and the head update roll back together. A metadata guard rejects keys named `email`, `name`, `displayName`, `phone` (A-3, your IDs-only decision).
  - **`AuditService.verifyChain()`**: streams rows by `seq` in batches of 1,000 and runs `verifyRows`; also checks that the head's `lastSeq`/`lastHash` match the last row (detects deletion of the newest rows).
  - **Two DB roles (your decision):**
    - Config: `MIGRATION_DATABASE_URL` (owner; used only by `db:deploy` and `db:migrate`) and `DATABASE_URL` (restricted `app_user`, used by the API and worker). Locally and in CI both exist; in production `MIGRATION_DATABASE_URL` is a `sync: false` secret on the API service's pre-deploy command.
    - Hand-written SQL in `p1_2_audit` (created with `--create-only`): when the role `app_user` exists, `REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM app_user; GRANT SELECT, INSERT ON audit_events TO app_user;` and `GRANT SELECT, UPDATE ON audit_chain_head TO app_user;`. A sibling note `migration.mysql.md` gives the MySQL equivalent (plan §2.2).
    - One-time role setup (runbook, and the Docker/CI init script): `CREATE ROLE app_user LOGIN …; GRANT CONNECT, USAGE; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES …; ALTER DEFAULT PRIVILEGES FOR ROLE <owner> GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;`.
    - `docker/postgres/init/02-app-user.sql` (dev and test DBs) and the CI integration job create `app_user`; the integration tests run the app as `app_user` and migrations as the owner, mirroring production.
  - **Nightly job** `audit.verify-chain` (repeatable, 02:00 UTC) registered in `src/jobs/index.ts`: runs `verifyChain`; on failure logs at `error` and reports to Sentry with `firstBrokenSeq`.
  - **`requireRole(...roles)`** in `shared/http/middleware/require-role.ts`: anonymous → 401; signed in without any listed role → 403 `FORBIDDEN` (API errors stay 403; the web shows NotFound per your decision).
  - **Audit API** (`modules/audit/http/audit.routes.ts`, all `requireAuth` + `requireRole('admin')`):
    - `GET /admin/audit-events?actorId=&targetType=&targetId=&action=&cursor=&limit=` → newest first, keyset on `seq`; each item `{ seq, createdAt, actor: { id, displayName | null } | null, actorRole, action, target: { type, id, label | null }, reason, metadata }`. Display names are looked up live from `profiles` (A-4); a missing profile yields `null` ("Deleted user" in the UI).
    - `GET /admin/audit-events/verify` → `{ valid, firstBrokenSeq? , checkedCount }`.
  - Shared contracts in `packages/shared/src/schemas/admin.ts` (audit list query and item, verify response).
  - Test helper (test code): `test/helpers/audit.ts` `expectAudited(action, targetId, { reason? })`.
  - `docs/runbooks/audit-log.md` (docs): role setup, grants, how verification works, what to do when it fails (freeze admin actions, snapshot, investigate, report under PRIV-03 if personal data is affected).
- **Excluded:** user and role endpoints (S02); web pages (S03); audit-log export (not in the plan); retention (P1.12).
- **Behavior after:** any service can call `auditService.record(tx, …)`; admins can list and verify the chain; the app DB role cannot modify audit rows.
- **Edge cases:**
  - 100 concurrent `record` calls in separate transactions → seq 1..100, valid chain (T2).
  - A transaction that records and then rolls back → no row, head unchanged.
  - Editing `reason` of row 5 directly (as owner) → verify returns `firstBrokenSeq: 5`; deleting row 7 → `firstBrokenSeq: 8` (gap); deleting the last row → head mismatch reported as `firstBrokenSeq = lastSeq`.
  - `metadata` with nested objects and arrays hashes identically regardless of key order.
  - Very large logs: verification streams in batches; the nightly job's duration is logged.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` | Existing | `AuditEvent`, `AuditChainHead` | T1 |
| `apps/api/prisma/migrations/<ts>_p1_2_audit/migration.sql` | New (generated + hand-written grants) | Tables, head seed, grants | T1, your decision |
| `apps/api/prisma/migrations/<ts>_p1_2_audit/migration.mysql.md` | New (docs, 0 LOC) | MySQL equivalent | Plan §2.2 |
| `apps/api/src/modules/audit/domain/audit-chain.ts` | New | Canonical JSON, hash, row verification | T1 |
| `apps/api/src/modules/audit/application/ports.ts` | New | `AuditRepository` | Plan file table |
| `apps/api/src/modules/audit/application/audit.service.ts` | New | `record`, `verifyChain`, `list` | T2 |
| `apps/api/src/modules/audit/infrastructure/prisma-audit.repository.ts` | New | Head lock, insert, batch reads, live name lookup | T2 |
| `apps/api/src/modules/audit/http/audit.routes.ts` | New | Two admin routes | T5 |
| `apps/api/src/modules/audit/index.ts` | New | Exports `AuditService`; `register` | Plan integration |
| `apps/api/src/modules/index.ts` | Existing | Register `audit` after `identity` | Wiring |
| `apps/api/src/shared/http/middleware/require-role.ts` | New | Role guard | T3 |
| `apps/api/src/jobs/audit-verify-chain.ts`, `src/jobs/index.ts` | New/existing | Nightly job | T5 |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | `MIGRATION_DATABASE_URL` | Your decision |
| `apps/api/package.json` | Existing | `db:deploy`/`db:migrate` use the owner URL | Your decision |
| `render.yaml` | Existing (PM0.2-S12) | Pre-deploy uses `MIGRATION_DATABASE_URL` (secret) | Your decision |
| `docker/postgres/init/02-app-user.sql` | New | `app_user` for dev/test | Your decision |
| `.github/workflows/ci.yml` | Existing | Integration job creates `app_user`, runs app as it | Your decision |
| `packages/shared/src/schemas/admin.ts` | New | Audit contracts | Plan file table |
| `packages/shared/src/errors/codes.ts` | Existing | (uses existing `FORBIDDEN`) | — |
| `apps/api/test/helpers/audit.ts` | New (test, 0 LOC) | `expectAudited` | Plan integration |
| `docs/runbooks/audit-log.md` | New (docs, 0 LOC) | Runbook | Plan file table |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 28 |
| Migration grants (hand-written SQL) | New | 15 |
| `domain/audit-chain.ts` | New | 50 |
| `application/ports.ts` | New | 15 |
| `application/audit.service.ts` | New | 80 |
| `infrastructure/prisma-audit.repository.ts` | New | 60 |
| `http/audit.routes.ts` | New | 35 |
| `audit/index.ts`, `modules/index.ts` | New/modified | 16 |
| `require-role.ts` | New | 15 |
| `jobs/audit-verify-chain.ts`, `jobs/index.ts` | New/modified | 20 |
| `env.ts`, `.env.example`, `package.json`, `render.yaml` | Modified | 14 |
| `02-app-user.sql` | New | 10 |
| `ci.yml` | Modified | 12 |
| `schemas/admin.ts` | New | 25 |
| **Total** | | **~395** |

**6. Implementation steps**
1. Write `audit-chain.test.ts` first: canonical JSON is key-order independent; hash is deterministic; changing any field changes the hash; `verifyRows` detects an edited row, a gap and a broken link.
2. Implement `audit-chain.ts`.
3. Add the models; generate `p1_2_audit` with `--create-only`, append the grants SQL and the head seed; write `migration.mysql.md`.
4. Add `MIGRATION_DATABASE_URL`, switch the migration scripts to it, add `02-app-user.sql`, update the CI integration job (owner runs `db:deploy`, tests run as `app_user`), and update `render.yaml`.
5. Write `audit.record.test.ts` (integration, cases in §7), then implement the repository and `AuditService`.
6. Implement `requireRole` with unit tests (anonymous 401; wrong role 403; any listed role passes).
7. Write `audit.routes.test.ts` with the `[SEC-01]` block; implement the routes and schemas.
8. Implement the nightly job with a test that a broken chain reports to the `ErrorReporter` fake.
9. Write `test/helpers/audit.ts` and the runbook.

**7. Testing plan**
- **Unit:** canonical JSON and hash (deterministic, tamper-sensitive); `verifyRows` cases; `requireRole`; metadata PII-key guard.
- **Integration (`audit.record.test.ts`):**
  - [TRS-06] 100 concurrent `record` calls in separate transactions → seq 1..100, `verifyChain` valid (T2).
  - Record inside a transaction that throws → no row, head unchanged.
  - [TRS-06] owner connection edits row `reason` → verify returns `firstBrokenSeq`; delete a middle row → gap detected; delete the last row → head mismatch detected.
  - **Append-only:** as `app_user`, `UPDATE audit_events …` and `DELETE FROM audit_events …` fail with a permission error; `INSERT` via the service works.
- **Integration (`audit.routes.test.ts`):** list newest first with cursor; filters by actor, target and action; names resolved live and `null` after the profile is deleted; verify endpoint returns `valid: true`.
- **`[SEC-01] authorization`:** visitor → 401; member, curator, moderator → 403 on both routes; admin → 200 (TRS-06 "visible to platform admins only").
- **Job:** nightly job reports a broken chain once.
- **Regression risk:** later phases forgetting to audit; `expectAudited` is used in every staff mutation test (P1.10+), and P1.14's security review checks it.

**8. Acceptance criteria**
- Every audit entry is hash-chained, gap-free under concurrency, and written in the caller's transaction.
- Direct edits or deletions are detected by `GET /admin/audit-events/verify` and by the nightly job.
- The application's database role cannot update or delete audit rows (integration test as `app_user`).
- Only admins can read the log; the runbook exists.

**9. Dependencies and integration**
- **Prerequisites:** PP1.1-S03 (`req.actor` with roles, `requireAuth`). M0.2 (S05 `TransactionRunner`, S06 jobs, S03 errors, S12 deployment).
- **Contracts provided:** `AuditService.record(tx, entry)` and `verifyChain()` (exported from `modules/audit/index.ts`); `requireRole(...roles)`; audit list/verify API; `expectAudited` helper; the two-role DB setup (`MIGRATION_DATABASE_URL`, `app_user`).
- **Downstream:** S02, S03; P1.10, P1.11, P1.12, P1.13, P2.1, P2.8, P3.x (must audit); P1.12 (account deletion must not touch audit rows — no FKs).
- **Parallel:** with S03's layout work (S03 needs the API to finish its audit page).
- **R-1:** resolved on 2026-12-24: production's API runs on a rows-only login, the migrations
  and backups on the owner (D-692).

**10. Definition of done:** global DoD (plan §2.7) plus the acceptance criteria. Actual LOC: about 590 production lines without comments and blank lines (617 counted, of which about 27 are generated migration SQL), above the ~395 estimate and the 300–500 range; see the notes.

**Implementation notes (2026-11-05)**
- **Branch:** `slice/pp1.2-s01` from `slice/pp1.1-s13` (P1.2 needs P1.1); not committed until approved.
- **Built as specified:** `audit_events` + `audit_chain_head` (migration `0002_p1_2_audit` with the head seed and a guarded grants block, plus `migration.mysql.md`); `audit-chain.ts` (canonical JSON, hash incl. `actorRole`, `verifyRows`, the personal-data key check, highest staff role); `AuditService.record/verifyChain/list`; `requireRole`; `GET /admin/audit-events` (keyset on seq, live names) and `/verify`; nightly `audit.verify-chain`; `expectAudited`; `docs/runbooks/audit-log.md`.
- **Deviations:** (1) the role setup is a Node script `scripts/db-roles.mjs` (`npm run db:roles`, `db:roles:test`) instead of a Docker init SQL file: init files run only on a new volume, the script also fixes existing volumes and runs in CI the same way, and it re-applies the audit revoke so the order of roles and migrations doesn't matter. (2) `MIGRATION_DATABASE_URL` is read only by the Prisma CLI config, `with-test-db.mjs` and the script, not by `env.ts`: the app never needs owner access. (3) `render.yaml` is unchanged until the founder checks Render (R-1, D-251); the runbook has the steps. (4) The head lock is a Prisma `update` of the head row (a row lock on PostgreSQL and InnoDB), so no raw SQL. (5) Display names come through a new `DisplayNames` port on the container (implemented in identity), like `emailRecipients`. (6) `ScheduleSpec` accepts `tz`, so 02:00 is UTC on any server. (7) A malformed cursor returns 422 `VALIDATION_FAILED` like every other validation error (the spec didn't say).
- **Test changes outside the slice:** `truncateAll` runs as the owner (the app role can't truncate) and resets the chain head; the existing truncate test reads `_prisma_migrations` as the owner, because the app role has no access to it now.
- **Local setup:** `.env.example` now has `app_user` URLs and the two `MIGRATION_` lines; the founder's `apps/api/.env` needs the same four lines (an old one keeps working with one role, but the append-only test then fails). CI uses the same layout and creates `app_user` before migrating.
- **Results (local):** format, lint, typecheck, architecture and raw-SQL checks, unit and tool tests, build pass; integration 151 passed (17 files; new: record 8, routes 10, truncate 1); Playwright 91 passed, 14 skipped, 2 local-only PWA failures (as in S13). The 100-concurrent-writer test passes.
- **Why it is larger than planned:** the role script (~80 lines vs ~10 for an init file) and the service (~130 vs ~80: the list mapping with live names and the verification count) grew; splitting would separate the guard from the first route that needs it.

---

### PP1.2-S02 — Admin user search and role management API

**1. Identity**
- **Feature:** staff can find users and admins can change their roles. `GET /admin/users` searches by email prefix, display name or id with role and status filters (admins and moderators); `GET /admin/users/:id` returns the user's basics and audit-derived counts; `PUT /admin/users/:id/roles` (admins, after recent re-authentication) sets the roles with a required reason, always keeps `member`, refuses to remove the last admin, and writes the audit entry in the same transaction. A CLI promotes the first admin.
- **Value:** ADM-01 user search and role management; TRS-06 coverage of role changes.

**2. Traceability**
- **SRS:** ADM-01, TRS-06, C-1.
- **Plan tasks:** P1.2 T4 (search, role set, audit in the same transaction, `LAST_ADMIN`), T5 (admin routes), T7 (`create-admin` CLI). API rows `GET /admin/users`, `GET /admin/users/:id`, `PUT /admin/users/:id/roles`. Files `modules/admin/{application/admin-users.service.ts, http/admin-users.routes.ts, index.ts}`, `apps/api/prisma/seed/create-admin.ts`.
- **Inherited acceptance:** tests "[ADM-01] member → 403 on all `/admin/*`; curator → 403 on users/roles; moderator can search users but not change roles; admin can change roles; the change is audited with a reason", "Missing reason → 422", "Last-admin guard"; DoD "every role change appears in the audit log".

**3. Scope**
- **Included:**
  - `GET /admin/users?q=&role=&status=&cursor=&limit=` (`requireRole('admin','moderator')`): `q` matching — a UUID → exact id; contains `@` → `email_normalized` starts with the lower-cased query; otherwise case-insensitive `display_name` contains (A-5 portability note). Filters `role`, `status`. Keyset on (`created_at`, `id`), newest first. Items `{ id, email, displayName, roles, status, createdAt, emailVerified }`.
  - `GET /admin/users/:id` (`admin`, `moderator`): basics plus `counts: { auditActionsOnUser, auditActionsByUser }` (your decision) and `lastActiveAt`. Unknown id → 404.
  - `PUT /admin/users/:id/roles` (`requireRole('admin')` + `requireRecentAuth` + CSRF): body `{ roles: Role[], reason: string(5–500) }`.
    1. In one transaction: take the audit head lock first (`auditService.lockForWrite(tx)` exposed by S01, so concurrent role changes serialize — this also makes the last-admin check race-free); load the target; normalize roles (add `member`, dedupe).
    2. Target must be `active` and verified to receive any staff role, else 409 `USER_NOT_ELIGIBLE` (A-6).
    3. If the change removes `admin` and the target is the only remaining admin → 409 `LAST_ADMIN` (covers self-demotion of the last admin, plan T4).
    4. No change → 200 with current roles and no audit entry (A-7).
    5. Otherwise replace `user_roles`, then `auditService.record(tx, { action: 'user.roles.set', targetType: 'user', targetId, reason, metadata: { before, after } })`.
    6. Response `{ data: { id, roles } }`. The target's next request sees the new roles (roles load per request, PP1.1-S03).
  - `apps/api/prisma/seed/create-admin.ts` + script `admin:create` (`npm run admin:create -- --email <email>`): finds a verified, active user by normalized email; grants `admin` in a transaction with an audit entry (actor `system`, action `user.roles.set`, reason "bootstrap first admin"); exits non-zero with a clear message if the user is missing, unverified or already admin.
  - Shared contracts in `schemas/admin.ts` (users query, list item, detail, set-roles body); error codes `LAST_ADMIN`, `USER_NOT_ELIGIBLE` with messages in `errors.json`.
- **Excluded:** suspending or banning (P1.11); editing user profiles (not in the plan); user detail "reports against" (P1.11).
- **Behavior after:** admins manage roles via the API; every change is audited with its reason.
- **Edge cases:** `roles: []` → becomes `['member']`; unknown role value → 422; reason of 4 or 501 characters → 422; an admin removing their own admin role while another admin exists → allowed; two admins demoting each other at the same time → the second sees `LAST_ADMIN` (serialized by the head lock).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/admin/application/ports.ts` | New | `AdminUserQuery`, `UserRoleRepository` | Layering |
| `apps/api/src/modules/admin/application/admin-users.service.ts` | New | Search, detail, set roles | T4 |
| `apps/api/src/modules/admin/infrastructure/prisma-admin-user.query.ts` | New | Search and counts | T4 |
| `apps/api/src/modules/admin/infrastructure/prisma-user-role.repository.ts` | New | Replace roles; count admins | T4 |
| `apps/api/src/modules/admin/http/admin-users.routes.ts` | New | Three routes | T5 |
| `apps/api/src/modules/admin/index.ts`, `src/modules/index.ts` | New/existing | Register after `audit` | Wiring |
| `apps/api/src/modules/audit/application/audit.service.ts` | Existing (S01) | Expose `lockForWrite(tx)` | Race-free guard |
| `apps/api/prisma/seed/create-admin.ts`, `apps/api/package.json` | New/existing | CLI and script | T7 |
| `packages/shared/src/schemas/admin.ts` | Existing (S01) | User contracts | Plan file table |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | Two codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `admin/application/ports.ts` | New | 18 |
| `admin/application/admin-users.service.ts` | New | 105 |
| `prisma-admin-user.query.ts` | New | 55 |
| `prisma-user-role.repository.ts` | New | 25 |
| `admin/http/admin-users.routes.ts` | New | 45 |
| `admin/index.ts`, `modules/index.ts` | New/modified | 14 |
| `audit.service.ts` | Modified | 6 |
| `create-admin.ts`, `package.json` | New/modified | 40 |
| `schemas/admin.ts` | Modified | 25 |
| `codes.ts`, `errors.json` | Modified | 7 |
| **Total** | | **~340** |

**6. Implementation steps**
1. Write `admin.users.test.ts` (integration, cases in §7), using `expectAudited`. It fails.
2. Implement ports, repositories, query and service (head lock first in `setRoles`).
3. Implement routes with `validate`, `requireRole`, `requireRecentAuth`.
4. Write `create-admin.test.ts` (runs the script function against the test DB), then the CLI.
5. Add codes and messages.

**7. Testing plan**
- **Integration (`admin.users.test.ts`):**
  - Search by email prefix, by name fragment (case-insensitive), by id; filters role and status; cursor pagination.
  - Detail returns counts that match seeded audit rows; unknown id → 404.
  - [ADM-01] admin sets `['member','curator']` with a reason → 200; `expectAudited('user.roles.set', targetId, { reason })`; metadata has before/after roles and no email or name.
  - Missing reason → 422; reason too short/long → 422; unknown role → 422.
  - Without recent reauth → 403 `REAUTH_REQUIRED`.
  - Last admin removing their own admin role → 409 `LAST_ADMIN`; with a second admin → 200.
  - Concurrent mutual demotion of the only two admins → exactly one succeeds, the other gets `LAST_ADMIN`.
  - Granting `moderator` to an unverified or suspended user → 409 `USER_NOT_ELIGIBLE`.
  - No-op role set → 200, no audit entry.
  - After a role change, the target's next request has the new roles (e.g. a new curator still gets 403 on users routes; a new admin gets 200).
- **`[SEC-01] authorization`:** visitor → 401; member → 403 on all three; curator → 403 on all three (plan); moderator → 200 on search and detail, 403 on roles; admin → 200.
- **CLI:** promotes a verified user and audits as `system`; missing/unverified/already-admin → non-zero exit with a message.

**8. Acceptance criteria**
- Admins can search users and change roles; moderators can search but not change roles; others get 403 (ADM-01, C-1).
- Every role change is audited in the same transaction with a reason and before/after roles (TRS-06).
- The last admin cannot be removed; the first admin can be bootstrapped from the CLI.

**9. Dependencies and integration**
- **Prerequisites:** S01 (`AuditService`, `requireRole`); PP1.1-S08 (`requireRecentAuth`).
- **Contracts provided:** admin users API; `user.roles.set` audit action; `admin:create` CLI (used in deploy runbook and E2E seed).
- **Downstream:** S04 (web), P1.11 (adds moderation counts and actions to the detail), P1.10 (curators exist), P1.13.
- **Parallel:** with S03.
- **Unresolved:** A-5, A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 549 production lines without comments and blank lines, above the ~340 estimate and the 300–500 range: the outbox requeue command (D-180, D-252, about 120 lines with the shared CLI setup) was added to this slice.

**Implementation notes (2026-11-05)**
- **Branch:** `slice/pp1.2-s02` from `slice/pp1.2-s01`; not committed until approved.
- **Built as specified:** module `admin` (`AdminUsersService`, `PrismaAdminUserQuery`, `PrismaUserRoleRepository`, three routes); `AuditService.lockForWrite` and `countsForUser`; `LAST_ADMIN` and `USER_NOT_ELIGIBLE` (English messages approved by the founder on 2026-11-05, D-192).
- **D-252 applied:** moderators get `email: null` and "@" queries match names for them; `npm run outbox:requeue` (one id or `--all-dead`, reason 5–500 characters, at most 500 events, one audit entry `outbox.events.requeue` with the ids).
- **Deviations:** (1) the CLIs live in `src/scripts/` (`create-admin.ts`, `outbox-requeue.ts`, shared `cli.ts`) next to `outbox-status.ts`, not in `prisma/seed/`: they are operator commands, not seed data. (2) The last-admin rule counts **active** admins other than the target, so a suspended second admin doesn't count. (3) Only newly added staff roles need an eligible account (A-6): removing a role from a suspended user is allowed. (4) Unknown users return the standard 404 `NOT_FOUND`. (5) `auditService()` and `adminUsersService()` take only the database, transactions, names and clock, so the CLIs build them without Redis.
- **Results (local):** format, lint, typecheck, architecture and raw-SQL checks, unit and tool tests, build pass; integration 181 passed (19 files; new: admin users 25, CLI 5). Both commands were run once against the test database (usage and missing-account errors, exit 1). No web change, so the browser tests were not rerun.

---

### PP1.2-S03 — Web admin console shell and audit log viewer

**1. Identity**
- **Feature:** `/admin` becomes a role-aware console. Staff (admin, moderator, curator) see `AdminNav` with only the sections their roles allow, driven by a section registry that later phases extend; `/admin` redirects to the first available section, or shows "No sections available yet" (curators until P1.10). Signed-in users without a staff role see NotFound (your decision). Admins get the audit log viewer: a filterable, paginated table of entries (who, what, when, why) with "Deleted user" for erased accounts and a "Verify chain" action that shows the result.
- **Value:** ADM-01 console shell; TRS-06 "visible to platform admins only" in the UI.

**2. Traceability**
- **SRS:** ADM-01, TRS-06, C-1 (the UI hides, the server decides), UI-03 (states).
- **Plan tasks:** P1.2 T6 (nav sections by role, audit log table). Files `apps/web/src/features/admin/{layout/AdminNav.tsx, audit/pages/AuditLogPage.tsx}`, `locales/en/admin.json`.
- **Inherited acceptance:** plan E2E "a non-admin visiting `/admin` sees the 403 page" → adapted to NotFound by your decision.

**3. Scope**
- **Included:**
  - `features/admin/sections.ts`: registry `AdminSection = { id, labelKey, path, roles, available }`. P1.2 entries: Users (`admin`, `moderator`; S04), Audit log (`admin`; this slice). Declared but `available: false` until their phases: Moderation (`moderator`, `admin`; P1.11), Opportunities (`curator`, `admin`; P1.10), Metrics and Settings (`admin`; P1.13). Unavailable sections are hidden, not "Coming soon" (A-8).
  - `RequireRole` (M0.3) extended to accept a list of roles; `/admin/*` guarded by `RequireRole(['admin','moderator','curator'])`; each section route guarded by its own roles; failure → NotFound.
  - `features/admin/layout/AdminNav.tsx` (in `AdminLayout`): visible sections for the actor's roles; active state; mobile: a select/sheet of sections.
  - `features/admin/pages/AdminHomePage.tsx`: redirect to the first visible section, or an `EmptyState`.
  - `features/admin/audit/pages/AuditLogPage.tsx` (`/admin/audit`, admin only): `QueryBoundary` with an infinite list (cursor); columns time (via `useFormat`), actor (name or "Deleted user" or "System") and role, action (translated label `admin:audit.actions.<action>` with the raw code as fallback), target (type + name/id), reason, metadata (expandable); filters actor id, target type, target id, action (URL query params, shareable); "Verify chain" button → result banner ("Chain valid — N entries checked" or "Chain broken at entry #N", with a link to the runbook).
  - `features/admin/api.ts`, `hooks.ts` (audit list, verify).
  - Strings: `packages/shared/locales/en/admin.json` (new namespace, plan §2.5): nav, audit page, action labels.
- **Excluded:** user pages (S04); later sections' pages.
- **Behavior after:** admins see Users and Audit log; moderators see Users; curators see the empty state; members and visitors get NotFound / sign-in redirect.
- **Edge cases:** a staff user losing their role while on the page → next API call returns 403 → page shows `ErrorState`, and navigation re-renders without the section (session refetch); long metadata JSON is collapsed; `en-XA` table layout scrolls horizontally inside its container on mobile (no page overflow).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/sections.ts` | New | Section registry | T6 |
| `apps/web/src/features/admin/layout/AdminNav.tsx` | New | Role-aware nav | Plan file table |
| `apps/web/src/features/admin/pages/AdminHomePage.tsx` | New | Redirect / empty state | T6 |
| `apps/web/src/features/admin/audit/pages/AuditLogPage.tsx` | New | Audit viewer | Plan file table |
| `apps/web/src/features/admin/api.ts`, `hooks.ts` | New | Audit calls | Wiring |
| `apps/web/src/app/guards/RequireRole.tsx` | Existing (PM0.3-S06) | Accept a role list | T6 |
| `apps/web/src/app/layouts/AdminLayout.tsx` | Existing (PM0.3-S05) | Render `AdminNav` | T6 |
| `apps/web/src/app/router.tsx` | Existing | `/admin`, `/admin/audit` | Wiring |
| `packages/shared/locales/en/admin.json` | New | Strings | Plan file table |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `sections.ts` | New | 30 |
| `layout/AdminNav.tsx` | New | 55 |
| `pages/AdminHomePage.tsx` | New | 20 |
| `audit/pages/AuditLogPage.tsx` | New | 125 |
| `api.ts`, `hooks.ts` | New | 35 |
| `RequireRole.tsx` | Modified | 10 |
| `AdminLayout.tsx` | Modified | 8 |
| `router.tsx` | Modified | 12 |
| `locales/en/admin.json` | New | 40 |
| **Total** | | **~335** |

**6. Implementation steps**
1. Write `e2e/admin/shell.spec.ts` (cases in §7) and unit tests for `sections.ts` visibility and `RequireRole` with a list. They fail.
2. Implement the registry, guard change, `AdminNav`, `AdminHomePage`, routes.
3. Write `AuditLogPage.test.tsx` (renders rows, "Deleted user", filters in URL, verify banner), then implement the page and hooks.
4. Add strings; run E2E with axe on both viewports.

**7. Testing plan**
- **Unit:** visible sections per role combination; `RequireRole(['admin','moderator','curator'])` passes for each and fails for member; audit page states.
- **E2E (full stack):** admin opens `/admin` → redirected to the first section, sees Users and Audit log; audit page lists the entry created by the E2E seed (`admin:create` bootstrap); "Verify chain" shows valid; member opens `/admin` → NotFound (adapted plan E2E); visitor → sign-in redirect; axe passes.
- **Regression risk:** a later phase adding a section without roles; the registry type requires `roles`.

**8. Acceptance criteria**
- Only staff can open the console; non-staff signed-in users see NotFound; each role sees only its sections.
- Admins can browse, filter and verify the audit log in the UI; erased users appear as "Deleted user".

**9. Dependencies and integration**
- **Prerequisites:** S01 (audit API); PP1.1-S10 (real session, E2E harness); M0.3 (`AdminLayout`, `RequireRole`, `QueryBoundary`).
- **Contracts provided:** the admin section registry (P1.10, P1.11, P1.13, P2.1, P2.8 add sections); `RequireRole` with role lists; `admin` namespace.
- **Downstream:** S04; later admin phases.
- **Parallel:** with S02.
- **Unresolved:** A-8.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: 500 production lines without comments and blank lines, including 71 lines of strings (first build 544; split by D-254: "Verify chain" and the dead-letter warning moved to S04).

**Implementation notes (2026-11-05, after the D-254 review)**
- **Branch:** `slice/pp1.2-s03` from `slice/pp1.2-s02`.
- **Built:** `features/admin/sections.ts` (only the audit log is available; Users, Moderation, Opportunities, Metrics and Settings stay hidden until built, D-253, D-254), `RequireRole` with a role list (and `bare` inside the admin frame), `AdminNav`, `AdminHomePage` (first section or an empty state), `AuditLogPage` (filters in the URL, "Load more", "Deleted user"/"System", labels with the raw code as fallback, collapsed details, date and time), namespace `admin`; an "Admin console" link in the account menu for staff; `formatTime`.
- **Section nav (D-254):** one row of links that scrolls sideways; a fade on the side with more to scroll to (hidden from screen readers), a focused link scrolls into view, a labelled `nav` landmark with a list. Unit tests cover the landmark, both fades, no fade when it fits, and focus scrolling.
- **Moved to S04 (D-254):** "Verify chain" (button and result line), the dead-letter warning and `GET /admin/system/status`, with their strings and tests (kept for S04).
- **Flaky test (D-254):** the 100-writer audit test uses a test-only transaction runner with a 30-second wait for a connection and for the transaction; production keeps `PrismaTransactionRunner`'s defaults. It passed three times in a row while the unit suite ran alongside.
- **PWA in CI (D-254):** the last `main` CI run (`18812cc`) ran the PWA spec with 61 passed, 7 skipped and 0 failed; the 2 installability tests fail only locally ("in-incognito"). To confirm again on the first P1.x PR run.
- **Copy:** approved (D-254) with plural forms (`_one`/`_other` keys).
- **Other deviations:** unknown `/admin/*` paths show "Page not found"; the browser-test seed makes the e2e admin through `bootstrapAdmin` so the log has a real entry.
- **Results (local):** format, lint, typecheck, architecture checks, unit (web 193) and tool tests, build, prod-bundle scan, size about 182 kB; integration 181 passed; Playwright 97 passed, 16 skipped, 2 local-only PWA failures; axe passes on the admin pages.
---

### PP1.2-S04 — Web user search and role editor

> **Split (D-255, 2026-11-05):** this slice now builds the Users list and the user detail (read-only for everyone; moderators see no emails, D-252), plus "Verify chain" and the dead-letter warning moved from S03 (D-254). The `RoleEditor`, its unit tests and the E2E "grants curator" move to **PP1.2-S05** (below). A-9 confirmed: moderators see the Users section read-only.

**1. Identity**
- **Feature:** staff search users at `/admin/users` (query, role and status filters, paginated) and open a user at `/admin/users/:id` (basics, roles, verification, status, last active, audit counts with a link to the filtered audit log). Admins edit roles with `RoleEditor` (checkboxes for curator, moderator and admin; member always on and disabled; a required reason), wrapped in the re-authentication dialog; moderators see the page read-only.
- **Value:** ADM-01 user search and role management in the console; completes the plan's E2E "admin signs in, finds a user and grants curator".

**2. Traceability**
- **SRS:** ADM-01, TRS-06 (reason captured), SEC-03 (re-authentication), UI-03, UI-05.
- **Plan tasks:** P1.2 T6 (users list and detail, role editor with a reason field and reauth dialog). Files `features/admin/users/pages/{AdminUsersPage, AdminUserDetailPage}.tsx`, `users/components/RoleEditor.tsx`.
- **Inherited acceptance:** plan E2E "admin signs in, finds a user and grants curator".

**3. Scope**
- **Included:**
  - `AdminUsersPage` (`/admin/users`, `admin` + `moderator`): search input (debounced 300 ms), role and status filters, results list with email, name, roles, status, verified badge; filters in URL params; `QueryBoundary` with empty state "No users match".
  - `AdminUserDetailPage` (`/admin/users/:id`): basics, roles, status, `lastActiveAt` via `useFormat`, counts, link "View audit entries" → `/admin/audit?targetId=<id>`; `RoleEditor` for admins only.
  - `RoleEditor`: React Hook Form; checkboxes; reason textarea (5–500, counter); submit via `withReauth` (PP1.1-S13); `LAST_ADMIN` and `USER_NOT_ELIGIBLE` messages; success toast; refetch detail and list.
  - API/hooks: `searchUsers`, `getUser`, `setUserRoles`.
  - Strings in `admin.json`.
  - Users section `available: true` in the registry.
  - **Moved from S03 (D-254):** "Verify chain" on the audit log page (button, result line "Chain valid: 1 entry / N entries checked" or "Chain broken at entry #N…"), and the dead-letter warning (shown only when above 0, plural forms) with `GET /admin/system/status` (admin only), their strings and tests.
- **Excluded:** moderation actions on the user (P1.11).
- **Behavior after:** an admin finds a user and grants a role with a reason; the audit log shows it.
- **Edge cases:** an admin editing their own roles sees a warning that removing `admin` ends their access; after a successful self-demotion, the session refetch hides the console; the reason field keeps its value on server errors.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/users/pages/AdminUsersPage.tsx` | New | Search | Plan file table |
| `apps/web/src/features/admin/users/pages/AdminUserDetailPage.tsx` | New | Detail | Plan file table |
| `apps/web/src/features/admin/users/components/RoleEditor.tsx` | New | Role editing | Plan file table |
| `apps/web/src/features/admin/api.ts`, `hooks.ts` | Existing (S03) | User calls | Wiring |
| `apps/web/src/features/admin/sections.ts` | Existing (S03) | Users available | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Two routes | Wiring |
| `packages/shared/locales/en/admin.json` | Existing (S03) | Strings | C-7 |
| `apps/web/e2e/admin/users.spec.ts` | New (test, 0 LOC) | Plan E2E | Plan tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `AdminUsersPage.tsx` | New | 110 |
| `AdminUserDetailPage.tsx` | New | 95 |
| `RoleEditor.tsx` | New | 85 |
| `api.ts`, `hooks.ts` | Modified | 35 |
| `sections.ts`, `router.tsx` | Modified | 8 |
| `locales/en/admin.json` | Modified | 30 |
| **Total** | | **~360** |

**6. Implementation steps**
1. Write `e2e/admin/users.spec.ts` (plan E2E and cases in §7) and unit tests for `RoleEditor`. They fail.
2. Implement API calls and hooks, the two pages and `RoleEditor`; enable the section; add routes and strings.
3. Run E2E with axe and `en-XA`.

**7. Testing plan**
- **E2E (full stack):** admin searches the seeded member by email prefix → opens detail → grants curator with a reason → reauth dialog → success; the audit log page shows `user.roles.set` with the reason (plan E2E); the member (in a second context) still gets NotFound on `/admin/users` but sees the console's empty state as a curator; moderator (seeded) sees the user detail without `RoleEditor`; last-admin attempt shows the `LAST_ADMIN` message.
- **Unit:** `RoleEditor` validation (reason length), member checkbox disabled, error messages, values kept on error.
- **Accessibility:** checkboxes labelled; axe passes on both pages.

**8. Acceptance criteria**
- Admins can find users and change their roles with a reason and re-authentication; moderators can search and view only (ADM-01).
- The change appears in the audit log viewer (TRS-06).

**9. Dependencies and integration**
- **Prerequisites:** S02 (API), S03 (shell, registry, `admin.json`), PP1.1-S13 (`withReauth`).
- **Contracts provided:** user detail page layout that P1.11 extends (reports, moderation history, actions).
- **Downstream:** P1.11.
- **Parallel:** no (last slice).
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: 463 production lines without comments and blank lines, including 46 lines of strings (split by D-255; the role editor is S05).

**Implementation notes (2026-11-05)**
- **Branch:** `slice/pp1.2-s04` from `slice/pp1.2-s03`.
- **Built:** `/admin/users` (search 300 ms after typing, role and status filters, all in the URL; rows with name, email for admins, role, status and email badges; "Load more"; empty state) and `/admin/users/:id` (basics, joined, last active, audit counts, account ID; "View entries about this user" to the filtered audit log, for admins only, since moderators can't open the log). Users section `available: true` for admins and moderators; `/admin` now opens Users first.
- **Moved in from S03 (D-254):** "Verify chain" and the dead-letter warning with `GET /admin/system/status`, unchanged from the reviewed S03 code, with their tests.
- **Deviations:** native `<select>` elements (styled like the app's select) for the two filters; the moderator search hint omits email ("Search by name or account ID.", D-252); the plan's moderator E2E moves to S05 with the moderator test account.
- **Copy:** the new users strings were approved by the founder on 2026-11-05 (D-192).
- **Results (local):** format, lint, typecheck, architecture checks, unit (web 202) and tool tests, build, prod-bundle scan, size 182.47 kB; integration 183 passed; Playwright 109 passed, 16 skipped, 2 local-only PWA failures; axe passes on the users pages on both viewports.

---

### PP1.2-S05 — Web role editor (split from S04, D-255)

- **Feature:** on `/admin/users/:id`, admins edit roles with `RoleEditor`: checkboxes for curator, moderator and admin (member always on and disabled), a required reason (5–500, counter), submitted through `withReauth` (PP1.1-S13); `LAST_ADMIN` and `USER_NOT_ELIGIBLE` messages; a warning when admins edit their own roles; success message; detail and list refetched. Moderators never see it.
- **Tests:** unit (reason length, member disabled, errors, values kept on error); E2E "admin finds a user and grants curator" with the reason in the audit log, moderator sees no editor, last-admin message; axe.
- **Dependencies:** S02 (API), S04 (detail page), PP1.1-S13 (`withReauth`).
- **Actual LOC:** 183 production lines including 11 lines of strings: below the 300–500 range, because only the editor stayed here after the D-255 split.

**Implementation notes (2026-11-05)**
- **Branch:** `slice/pp1.2-s05` from `slice/pp1.2-s04`.
- **Built:** `RoleEditor` on the user detail for admins only (member checked and disabled; curator, moderator, admin; reason 5–500 with a counter; `withReauth`; `LAST_ADMIN` and `USER_NOT_ELIGIBLE` shown with the approved messages; typed values kept on error; "Roles saved."; a warning when admins untick their own Admin). `setUserRoles` and `useSetUserRoles` (refetch the admin lists, the user and the session).
- **Bug found by the browser test (fixed):** opening a search result within 300 ms of typing let the waiting search fire while the detail page loaded and pulled the page back to the list; opening a result now cancels it (unit test added).
- **Test accounts:** `e2e-roles@example.com` (gets roles in the role spec only) and `e2e-moderator@example.com` (member and moderator). The role spec runs on desktop only, because it changes shared accounts; it reads the newest log entry, since the log keeps entries from earlier runs.
- **Copy:** the editor strings were approved by the founder on 2026-11-05 (D-192).
- **Results (local):** format, lint, typecheck, architecture checks, unit (web 210) and tool tests, build, prod-bundle scan, size 182.7 kB; integration 183 passed; Playwright 112 passed, 19 skipped, 2 local-only PWA failures; axe passes on the editor.

---

## 5. Slice dependency graph

```
P1.1 (S03 sessions, S08 reauth, S10 web session, S13 withReauth)
   └──▶ PP1.2-S01 (audit log + requireRole + audit API)
           ├──▶ PP1.2-S02 (admin users + roles API + CLI) ──┐
           └──▶ PP1.2-S03 (web console shell + audit viewer) ┴──▶ PP1.2-S04 (web users + role editor)
```

- S01: PP1.1-S03 (M0.2 baseline)
- S02: S01, PP1.1-S08
- S03: S01, PP1.1-S10
- S04: S02, S03, PP1.1-S13

No circular dependencies. **Order:** S01 → S02 → S03 → S04. **Parallel:** S02 and S03 after S01. **Critical path:** S01 → S02 → S04 (S03 in parallel).

---

## 6. Parallelizable slices and required execution order

| Window | Slices in parallel | Condition |
|---|---|---|
| Start | S01 | Needs PP1.1-S03 |
| After S01 | S02, S03 | S02 also needs PP1.1-S08; S03 needs PP1.1-S10 |
| After S02 + S03 | S04 | Needs PP1.1-S13 |

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs:**

| Requirement | Part | Slice(s) |
|---|---|---|
| ADM-01 | Console accessible only to admin roles | S01 (`requireRole`), S03 (web guard, NotFound) |
| ADM-01 | User search | S02 (API), S04 (UI) |
| ADM-01 | Role management (member, curator, moderator, admin) | S02 (API, CLI), S04 (UI) |
| ADM-01 | Moderation queue / opportunity curation / platform settings | P1.11 / P1.10 / P1.13 (sections declared in S03's registry) |
| TRS-06 | Records every admin and moderator action | S01 (`AuditService`), S02 (role changes); later phases call it |
| TRS-06 | Tamper-evident | S01 (hash chain, head row, nightly verify, DB grants) |
| TRS-06 | Who, what, when, why | S01 (actor, action/target, time, reason) |
| TRS-06 | Visible to platform admins only | S01 (admin-only API), S03 (admin-only page) |
| C-1 / FD-4 | Server-side role checks; UI hides only | S01, S02, S03 |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| T1: migration, canonical JSON, hash | S01 |
| T2: `record`, `verifyChain`, concurrency test | S01 (head-row lock, your decision) |
| T3: `requireRole`, roles in `Actor` | S01 (roles already loaded by PP1.1-S03) |
| T4: search, role set, audit in tx, `LAST_ADMIN` | S02 |
| T5: admin routes, nightly verify job | S01 (audit routes, job), S02 (user routes) |
| T6: web shell, sections by role, users, role editor, audit table | S03, S04 |
| T7: `admin:create` CLI | S02 (promote existing user, your decision) |
| Runbook `docs/runbooks/audit-log.md` | S01 |

**Plan tests and DoD:**

| Plan item | Verified in |
|---|---|
| [TRS-06] chain verifies; direct edit → `firstBrokenSeq` | S01 |
| 100 concurrent records → valid chain | S01 |
| [ADM-01] role-based access matrix | S01 (audit routes), S02 (user routes) |
| Missing reason → 422 | S02 |
| Last-admin guard | S02 |
| E2E admin grants curator | S04 |
| E2E non-admin at `/admin` | S03 (NotFound, your decision) |
| DoD: admin can manage roles; every role change in the audit log | S02, S04 |
| DoD: chain verifies in CI | S01 (integration tests in CI) |
| DoD: runbook written | S01 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `AuditService.record(tx, { actor, action, targetType, targetId, reason?, metadata? })` — IDs only, non-personal metadata | S01 | S02; P1.10, P1.11, P1.12, P1.13, P2.1, P2.8, P3.x |
| `AuditService.lockForWrite(tx)` (serializes staff mutations that need race-free invariants) | S01/S02 | S02; P1.11 (e.g. concurrent moderation actions) |
| `verifyChain()`, nightly `audit.verify-chain` job | S01 | Operations; P1.14 security review |
| `requireRole(...roles)` | S01 | S02; every staff endpoint in later phases |
| `expectAudited(action, targetId)` test helper | S01 | Every staff mutation test |
| Two DB roles: `MIGRATION_DATABASE_URL` (owner), `DATABASE_URL` (`app_user`) | S01 | All deployments; M0.2-S12 pre-deploy; local and CI |
| Audit action naming `<domain>.<object>.<verb>` (e.g. `user.roles.set`) and `admin:audit.actions.<action>` labels | S01, S03 | Later phases add actions and labels |
| Admin users API and `user.roles.set` | S02 | S04; P1.11 extends user detail |
| `admin:create` CLI | S02 | Deploy runbook; E2E seed |
| Admin section registry (`features/admin/sections.ts`), `RequireRole` with role lists | S03 | P1.10, P1.11, P1.13, P2.1, P2.8 |
| User detail page structure | S04 | P1.11 (reports, moderation history, actions) |

**Boundary with P1.11:** P1.11 adds suspension/ban (setting `users.status`, revoking sessions via `SessionService.revokeAll`), moderation records, "reports against" counts on the user detail, and the Moderation section. All its actions call `AuditService.record`.

**Boundary with P1.12:** account deletion must not delete or modify `audit_events` (no FKs; IDs only). The audit UI shows "Deleted user" when the profile is gone.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Note |
|---|---|---|---|
| S01 | ~395 | Yes | Audit core, DB roles, `requireRole` and the audit read API merged per the sizing rule |
| S02 | ~340 | Yes | Role management API and the bootstrap CLI |
| S03 | ~335 | Yes | Console shell and audit viewer |
| S04 | ~360 | Yes | Users pages and role editor |
| **Total** | **~1,430** | All in range | No exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.2, same conventions; slices sized 300–500 LOC by merging small features.
- D-b: audit chain serialized by a DB chain-head row inside the action's transaction (no Redis lock).
- D-c: non-staff signed-in users at `/admin` see NotFound (confirms M0.3 A-7; plan E2E adapted).
- D-d: append-only enforced with two DB roles (owner for migrations; restricted `app_user` for the app).
- D-e: first admin created by promoting an existing verified account via the CLI.
- D-f: user detail shows audit-derived counts now; reports and moderation counts in P1.11.
- D-g: audit entries store IDs only; names are looked up live; no FKs.

**Assumptions (please confirm or correct):**
- **A-1:** the hash also covers `actorRole` (the plan's hashed field list omits it, which would leave it editable without detection).
- **A-2:** `actorRole` records the actor's highest staff role at the time of the action (`admin` > `moderator` > `curator`), or `system` for the CLI and jobs.
- **A-3:** `AuditService.record` rejects metadata keys that usually hold personal data (`email`, `name`, `displayName`, `phone`), enforcing your IDs-only decision in code.
- **A-4:** audit list responses include current display names looked up at read time (not stored), `null` when the profile no longer exists.
- **A-5:** name search uses case-insensitive "contains" on `display_name` (PostgreSQL `mode: 'insensitive'`; MySQL's default collation is case-insensitive) — no full-text index in P1.2.
- **A-6:** staff roles can be granted only to active, verified accounts (409 `USER_NOT_ELIGIBLE` otherwise).
- **A-7:** setting the same roles again returns 200 without writing an audit entry.
- **A-8:** admin sections of later phases are hidden until their phase ships (not shown as "Coming soon").
- **A-9:** moderators see the Users section read-only (the plan's T6 lists Users under "admin", but its API and tests let moderators search users; the UI follows the API).
- **A-10:** the nightly verification runs at 02:00 UTC.

**Risks:**
- **R-1:** Render's managed PostgreSQL must allow creating an extra login role (`app_user`) with the provided owner credentials. Mitigation: verify during S01; if not possible, fall back to the runbook-only enforcement (the plan's original approach) and rely on the hash chain plus nightly verification, and record it.
- **R-2:** the head-row lock serializes all audited actions. At R1 staff volumes this is negligible; if staff actions become very frequent (imports in P3.5), batch auditing may be needed.
- **R-3:** someone with owner DB access could rewrite the whole chain consistently (including the head). Mitigation: the runbook restricts owner credentials to deploys; optional future step — periodically export the head hash to an external store (not in the plan).
- **R-4:** role changes take effect on the target's next request; an open admin page of a demoted user keeps showing data it already loaded until refetch (no new data is served).

**Gaps:**
- **G-1:** "reports against" and moderation history on the user detail (P1.11).
- **G-2:** moderation queue, curation, metrics and settings sections (P1.10, P1.11, P1.13).
- **G-3:** audit-log export or external anchoring of the chain head (not in the plan; see R-3).

**Unresolved questions:** none block S01–S04. A-1 to A-10 are open for your confirmation.

**Answers (D-251, 2026-11-05):** A-1, A-2, A-10 confirmed. A-3 confirmed (those four keys, at any depth). R-1: build both roles for local and CI now; the founder checks Render before launch (revisit trigger). D-180: the requeue command goes into S02, the dead-letter count into S03. A-4 to A-9 are still open (asked at S02–S04).

**Answers (D-252, 2026-11-05, S02):** A-5, A-6, A-7 confirmed. Moderators see no email addresses (null; "@" queries match names only for them). The outbox requeue is a CLI only (`npm run outbox:requeue`), one audit entry per run, at most 500 events. A-8 and A-9 are asked at S03/S04.

**Answers (D-253, 2026-11-05, S03):** A-8 confirmed (unbuilt sections hidden). The dead-letter count comes from `GET /admin/system/status` and shows as a warning on the audit log page only when above 0.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.2 requirement mapped | Yes: ADM-01 (part), TRS-06, C-1 (§7) |
| Every plan task T1–T7 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7), with the NotFound adaptation |
| Your decisions D-b to D-g reflected | Yes: S01 (head row, two DB roles, IDs only), S02 (CLI promotes, audit counts), S03 (NotFound) |
| Each slice implements one cohesive feature | Yes: audit log / role management API / console shell + audit viewer / users UI |
| Slices sized 300–500 LOC | Yes, all four (§9) |
| Each slice has a clear scope boundary | Yes |
| Production LOC excludes tests, generated SQL and docs | Yes (§2) |
| File paths new or created by earlier slices | Yes |
| Valid dependency order, no cycles | Yes (§5) |
| No reliance on unimplemented functionality | Yes (P1.1 and M0.x baselines stated) |
| Acceptance criteria are observable | Yes |
| No scope leakage | Yes; moderation, curation, metrics, settings, suspensions excluded |
