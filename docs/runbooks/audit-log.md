# Audit log runbook

The audit log (PP1.2-S01, TRS-06) records every admin, moderator, curator and system action:
who (`actor_id`, `actor_role`), what (`action`, `target_type`, `target_id`, IDs only), when
(`created_at`) and why (`reason`). It is visible to platform admins only
(`GET /api/v1/admin/audit-events`).

## 1. How tampering is detected

- Each entry stores `prev_hash` and `hash` = SHA-256 of the previous hash plus the entry's
  canonical JSON (sorted keys; `seq`, actor, role, action, target, reason, metadata, time).
  Editing a field, deleting a row or reordering rows breaks the chain from that point.
- `audit_chain_head` (one row, `id` = 1) holds the newest `seq` and hash. Every write locks it
  inside the action's own transaction, so entries are numbered 1, 2, 3 … with no gaps, and an
  action that rolls back leaves no entry. Deleting the newest rows is caught because the head
  then points past the last row.
- **Verification:** `GET /api/v1/admin/audit-events/verify` (admins) and the nightly job
  `audit.verify-chain` (02:00 UTC, D-251) re-check every entry. A broken chain returns
  `{ valid: false, firstBrokenSeq }`; the job logs it at error level and reports it to Sentry
  as `AuditChainBrokenError`.

## 2. Database roles (D-251)

| Role | Used by | May do on audit tables |
|---|---|---|
| Owner (`MIGRATION_DATABASE_URL`) | migrations, `npm run db:roles`, the owner only | everything |
| `app_user` (`DATABASE_URL`) | the API and its job ticks | `audit_events`: SELECT, INSERT; `audit_chain_head`: SELECT, UPDATE |

- **Local and CI:** `npm run db:roles -w @ayoungvest/api` (and `db:roles:test`) creates `app_user`
  with the password from `DATABASE_URL`, grants it SELECT/INSERT/UPDATE/DELETE on all tables
  (also on tables added by later migrations), and revokes UPDATE, DELETE and TRUNCATE on
  `audit_events`. The migration `0002_p1_2_audit` applies the same revoke when `app_user` already
  exists, so the order doesn't matter. The integration test "append-only at the database level"
  fails if the tests don't connect as `app_user`.
- **Hosted (Render), one role for now (D-267, R-1 open):** P1.2 goes live with the single default
  credential, so the audit log is protected by the hash chain plus nightly verification only. The
  live database blocks outside traffic, so the check waits for the replacement database (before
  2026-11-24): the founder checks that its owner may create a login role
  (`SELECT rolcreaterole FROM pg_roles WHERE rolname = current_user;`). If it does: create
  `app_user` with a generated password, run `node scripts/db-roles.mjs --allow-remote` once with
  `MIGRATION_DATABASE_URL` (owner) and `DATABASE_URL` (app_user) set in a local shell, point the
  services' `DATABASE_URL` at `app_user`, and give the API service `MIGRATION_DATABASE_URL`
  (secret) for its start-time migrations (`scripts/start-release.mjs`). If it doesn't: production
  keeps one role and relies on the hash chain plus nightly verification (as now, D-267).
- MySQL equivalent: `apps/api/prisma/migrations/0002_p1_2_audit/migration.mysql.md`.

## 3. When verification fails

1. **Freeze staff actions:** tell admins and moderators to stop until the cause is known.
2. **Snapshot** the database (Render backup, or `pg_dump` of `audit_events` and
   `audit_chain_head`) before changing anything.
3. **Investigate** from `firstBrokenSeq`: compare the row with backups; check who had owner
   credentials and when (`pg_stat_activity` history, Render access logs). The app role can't
   change rows, so a break points to owner-level access or a bug.
4. **Report:** if personal data may be affected, follow the PRIV-03 breach steps.
5. **Never "repair" the chain** by recomputing hashes: keep the broken rows as evidence, and
   record what happened as a decision.

## 4. Writing audit entries (for later phases)

Call `auditService(container).record(tx, entry)` inside the same transaction as the staff
action. `action` is `<domain>.<object>.<verb>` (e.g. `user.roles.set`); `metadata` holds
non-personal values only: the keys `email`, `name`, `displayName` and `phone` are rejected at any
depth (D-251 A-3). Tests check entries with `expectAudited(container, action, targetId)`
(`apps/api/test/helpers/audit.ts`).
