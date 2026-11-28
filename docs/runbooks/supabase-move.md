---
title: Moving the database from Render to Supabase
decision: D-386, D-387 (2026-11-17)
target: done by 2026-11-21 (the Render free database expires 2026-11-24)
status: Approved (D-387). P1.8 merged and live first (481d02a). Ops branch chore/supabase-db.
---

# Moving the database from Render to Supabase

## 0. What changes and what doesn't

- **Changes:** PostgreSQL moves from Render's free database (reachable only inside Render) to a
  **Supabase free project in Frankfurt (eu-central-1)**. The database becomes **reachable from the
  internet**, protected by a strong generated password and SSL. The API and Redis stay on Render.
- **Data:** test data only, so nothing is copied. The database is built from our Prisma
  migrations and seeded. One encrypted export of the Render database is kept.
- **No e2e accounts on the live database** (their password is in the repo, D-387): the founder's
  admin account, and later the two colleagues', are created with the local helper (§5).
- **Free tier:** 500 MB, no backups (ours: §7), and **the project pauses after 7 days without
  activity** (resume by hand in the dashboard). **Before the pilot we need Pro, about $25/month**
  (no pause, daily backups).

## 1. Supabase project (the founder clicks; nobody else sees the password)

1. supabase.com → **Sign up** (GitHub sign-in is fine) → create an **organization** (Free plan).
2. **New project**:
   - Name `ayoungvest`; **Database password → Generate a password**, saved straight into your
     password manager as "AyoungVest Supabase owner".
   - **Region: Central EU (Frankfurt), eu-central-1.**
   - If the form shows security options: turn **Enable Data API** off and untick
     **Automatically expose new tables** (labels may differ slightly).
3. Wait until the project is healthy. Don't connect anything yet.

## 2. Close the Data API before any data goes in

1. **Integrations → Data API** (or **Project Settings → Data API**): **Enable Data API** off.
   (If you keep it on: remove `public` from **Exposed schemas** and **Extra search path**, and turn
   off **Automatically expose new tables**.)
2. **Database → Extensions:** **pg_graphql** off.
3. **SQL Editor**, run and confirm "no rows":
   `select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated');`
4. Second lock, applied automatically in §5 (and needed: on 2026-11-17 "Automatically expose new tables" was greyed out but ticked): `app_user` setup revokes everything in `public` from
   `anon`, `authenticated` and `service_role`, now and for future tables. The founder also ran the
   revokes by hand in the SQL Editor on 2026-11-17 (default grants had `Dxtm` for all three); the
   check afterwards showed only `postgres`.

## 3. SSL

- **Database → Settings → SSL Configuration:** **Enforce SSL on incoming connections** on, then
  **Download certificate** and save it as `D:\ayoung_wt\p12\apps\api\certs\supabase-ca.crt` (public,
  not a secret; Claude commits it).
- The API verifies the server with it (`NODE_EXTRA_CA_CERTS` in `render.yaml`); the smoke check
  (§5) refuses an unencrypted connection.

## 4. Connections (shared pooler, no direct IPv6 host)

**Connect** (top of the project page) → **Connection string** → **Shared pooler**:

| Render variable | Pooler mode | Port | Login | Used by |
|---|---|---|---|---|
| `DATABASE_URL` | Transaction | 6543 | `app_user.<project-ref>` | the API and its in-process worker |
| `MIGRATION_DATABASE_URL` | Session | 5432 | `postgres.<project-ref>` | migrations at start |

- `MIGRATION_DATABASE_URL` is what the plan called `DIRECT_URL` (the repo's name since D-251).
- The worker runs inside the API (D-178) and uses no session-only features (checked), so it shares
  the transaction pooler; only migrations need session mode.
- **Previews:** the start script now drops `MIGRATION_DATABASE_URL` in PR previews; `DATABASE_URL`
  was already replaced there.
- **Never run the integration tests against Supabase:** they empty every table. The read-only
  smoke check (§5) is the pre-deploy proof instead.

## 5. Helpers on this PC (in your own PowerShell window, not in Claude's terminal)

**Run every command from `D:\ayoung_wt\p12\apps\api`** (not the repository root). The Supabase
address is fixed in `apps/api/scripts/db-url.mjs` (D-399): each task first **shows the host, user
and database** it will use (`aws-1-eu-central-1.pooler.supabase.com`, `postgres.<project-ref>` on
5432, `postgres`), goes on only after you type `yes`, then asks for **one thing: the password**. SSL (D-400): URLs read by Node's pg use `sslmode=verify-full` with our CA; Prisma's migration engine and pg_dump use `require` (they don't understand verify-full yet),
without showing it. Passwords stay in memory only and are never printed. PowerShell with **`npm.cmd`**
(D-389): extra line breaks in a paste are ignored, the rest of a multi-line paste is dropped, a URL
is refused at a password prompt and a password at a URL prompt (never shown), and a wrong answer
is asked again (three tries). **If a helper stops, paste nothing more into that window.**

| Command | What it does |
|---|---|
| `npm.cmd run db:remote -- secrets` | Shows the owner login to confirm, asks for the database password (percent-encoded here), **tests the login**, then the backup passphrase twice; saves `BACKUP_DATABASE_URL` and `BACKUP_PASSPHRASE` in GitHub with `gh secret set`. Nothing printed, nothing on the clipboard. Every task that needs the owner (migrate, roles, seed, account) asks the same way and tests the login once (repeated wrong passwords can get this PC's address blocked by Supabase for a while). |
| `npm.cmd run db:remote -- migrate` | Asks for the owner password. Runs our Prisma migrations on the new database, so the tables exist before `app_user`. |
| `npm.cmd run db:remote -- roles` | Asks for the owner password. Creates `app_user` with a new random password, the grants (audit rows insert-only), and revokes `anon`/`authenticated`/`service_role`. Runs the smoke check with the new login, then hands over the two Render values one at a time on the clipboard (kept out of Windows clipboard history): `DATABASE_URL` (`app_user`, transaction pooler) and `MIGRATION_DATABASE_URL` (owner, session pooler). After each, type `done` (a bare Enter or anything pasted there is ignored and never shown); the clipboard is then cleared, also on Ctrl+C or an error. Running it again makes a new `app_user` password. Also answers R-1 (the owner may create roles). |
| `npm.cmd run db:remote -- owner-url` | Only the owner URL (session pooler, `sslmode=require`) on the clipboard again, for Render's `MIGRATION_DATABASE_URL`; `app_user` is not touched (D-401). Type `again` if a paste comes out empty, `done` when saved. |
| `npm.cmd run db:remote -- signin` | The sign-in check while no web app is hosted (D-402): your AyoungVest email and password (not the database one), then sign in, session, profile, following, followers, admin user list, sign out on the live API. Prints status codes, your name and roles only. |
| `npm.cmd run db:remote -- db-check` | Read-only (D-404): connections to Supabase by login, users-table reads, accounts and sessions; type `again` for a second snapshot after the live API has been used. Shows whether the live API reads Supabase. |
| `npm.cmd run db:remote -- account-check` | Read-only (D-403): for one email, whether the account exists, its status, whether the email is confirmed, its roles and whether it has a password. |
| `npm.cmd run db:remote -- account-password` | A new password for an existing account (twice, not shown; never the database password); its sessions end (D-403). |
| `npm.cmd run db:remote -- seed` | Reference data (the legal documents). |
| `npm.cmd run db:remote -- account --admin` | Your verified admin account: asks for email, name and password (twice). Records the consents a sign-up records. Without `--admin`: a normal verified account (the colleagues, later). Refuses e2e test addresses. |
| `npm.cmd run db:remote -- smoke` | Also run by `roles`. On its own it shows the `app_user` login (transaction pooler, 6543) and asks for the `app_user` password (the one in Render's `DATABASE_URL`). Read-only: correct login over SSL, parallel reads, a transaction, audit rows protected. |
| `npm.cmd run db:remote -- backup` | The backup by hand from this PC (D-518; daily while GitHub Actions is unavailable). Shows the owner login to confirm, asks for the owner password and `BACKUP_PASSPHRASE` (twice), nothing stored. Same dump and gpg encryption as the nightly workflow, through pipes only; decrypts it again and lists it with `pg_restore` before saving to `Documents/ayoungvest-backups/supabase/`. Deletes files there older than 30 days. Needs Docker running. |

## 6. Secrets and `render.yaml`

- Passwords: the owner password from Supabase's generator and the `app_user` password from the
  helper. Both live only in your password manager and Render's environment. **Never in chat,
  files, Git or screenshots.**
- `render.yaml` (ops PR): no `databases:` block (a Blueprint sync never deletes the old database);
  `DATABASE_URL` and `MIGRATION_DATABASE_URL` are `sync: false` (a sync keeps the values already
  set, so the API stays on Render's database until you switch them); `NODE_EXTRA_CA_CERTS` added.

## 7. Nightly backup and restore check

- `.github/workflows/db-backup.yml`, at 02:00 UTC (and by hand: Actions → db-backup → Run workflow):
  - **backup:** `pg_dump` (PostgreSQL 17.11) of the `public` schema, compressed, encrypted with
    AES-256 (gpg), kept 30 days as an artifact.
  - **restore-check:** decrypts that file, restores it into a throwaway PostgreSQL 17.11, and checks
    the tables and the migration history. **This is the restore test, every night;** the first
    run happens before 2026-11-21.
- **GitHub secrets**, saved by `npm.cmd run db:remote -- secrets` (§5; the founder runs it):
  - `BACKUP_DATABASE_URL`: the owner URL, **session pooler (5432)**.
  - `BACKUP_PASSPHRASE`: generate a long passphrase in your password manager and save it there as
    **"AyoungVest backup encryption key"**. Without it no backup can be opened, so it must stay in
    the password manager (not only in GitHub, which can't show it again).
- About 4 Actions minutes a night (≈ 120 of the 2,000 free minutes a month).
- **When Actions is unavailable** (minutes used up, D-515): run `npm.cmd run db:remote -- backup` (§5) once a day instead. Its files open with the same `gpg --decrypt` as below.
- **Restore by hand** (if ever needed): download the artifact; `gpg --decrypt` with the passphrase;
  `pg_restore --no-owner --no-privileges` into the target database (after `CREATE EXTENSION pg_trgm`).

## 8. Order of the cut-over

1. **Render export: skipped (D-390).** The Render database holds test data only and nothing is
   copied. If an export is ever wanted before the Render database is deleted: add this PC's IP in
   Render → `ayoungvest-db` → **Access control**, run `npm.cmd run db:remote -- export`, and remove
   the IP the same day.
2. Founder: §1–3, the two GitHub secrets (§7).
3. Claude: ops PR (`render.yaml`, start script, `db-roles`, helpers, backup workflow, certificate,
   this runbook) → CI → the founder's OK → merge. The API keeps running on Render's database.
4. On this PC, in your window, one step at a time (Claude waits for each result, D-390):
   `npm.cmd run db:remote -- migrate`, then `-- seed`, then `-- account --admin`, then `-- roles`.
   `roles` creates `app_user`, runs the smoke check, then hands over the two Render values one at a
   time: the `app_user` URL for `DATABASE_URL`, then the owner URL for `MIGRATION_DATABASE_URL`.
   For each, paste it in Render → `ayoungvest-api` → **Environment**, then type `done` in the
   helper; it clears the clipboard. After both, Render saves and deploys (Claude gives the exact
   click). The start finds no pending migrations and serves from Supabase.
5. **Verify:** health shows the commit with `db: ok`, `redis: ok`; you sign in; the network pages
   work. Claude reports each check. Run the backup workflow by hand once; both jobs green. (D-412: the restore check drops Supabase's `pg_attver` column options, which standard PostgreSQL rejects.) **Render tip (D-409):** to replace a hidden value, reveal it with the eye first, clear it, paste, save; pasting into the dots doesn't take. Then reload and check the start of the value. Proof that the app reads Supabase: `db-check` shows app_user connections (D-404).
6. **Rollback:** put Render's old internal URL back into `DATABASE_URL`, remove
   `MIGRATION_DATABASE_URL`, redeploy (the Render database still exists).
7. When you're satisfied, **you delete the Render database** in the dashboard (before 2026-11-24).

## 9. Timing (target 2026-11-21)

| Day | Who | What |
|---|---|---|
| Mon 17 | Founder | §1–3; save the certificate; add the GitHub secrets. |
| Mon 17–Tue 18 | Claude | Ops PR, CI; the founder's OK to merge. |
| Tue 18 | Founder | GitHub secrets saved (08:10Z). Render export skipped (D-390). |
| Wed 19 | Both | Merge PR #74 (approved), then §8.4–8.6: migrate, `app_user`, seed, admin, smoke, switch, verify. |
| Thu 20 | Claude | Nightly backup and restore check green; report. |
| By 24 | Founder | Delete the Render database. |
