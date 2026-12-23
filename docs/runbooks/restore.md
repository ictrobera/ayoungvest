# Restore the database and the files (R3, D-615; Yegara: PP1.14-Y7, D-674, D-675; PostgreSQL: Y9, D-681)

**Targets (AVL-02):** RPO < 24 hours (at most a day of data lost), RTO < 8 hours (from "the
database is lost" to green health on the restored one).

**Two hosts until the cut-over.** Part A is Yegara, where the site runs since 2026-12-17 on
PostgreSQL 13 (D-678, D-679). Part B is the free stand-ins (Supabase) and stays until Render and
Supabase are switched off. (Y7 wrote Part A for MySQL; Yegara's "MySQL" turned out to be MariaDB,
so the MySQL path stays in the code for a MySQL 8 host but isn't the runbook any more.)

**Who:** Robera (cPanel, Bitwarden) with Sabona (SSH). Note the clock time at the start and after each
step. If data may be lost or seen by someone it shouldn't be, also follow `breach-response.md`.

# A. On Yegara (PostgreSQL 13, PP1.14-Y9, D-681)

**What there is:** **ours**: every night at 03:15 the database (`pg_dump`) and the files folder,
encrypted, kept 30 days in `~/ayoungvest-backups` (`production-services.md` §4f), plus Robera's
weekly downloads (five weeks). Jobs, counters and the cache are database rows, restored with it.
**Yegara's JetBackup** may also hold daily copies, but on 2026-12-21 the account showed no
backups through cPanel's interface and JetBackup's page wasn't reachable from it, so whether it
covers the PostgreSQL database is **not confirmed** (open: Robera looks in cPanel → JetBackup 5 for
`youngvng_ayoungvest`).

The account: user `youngvng`, the API in `~/ayoungvest-api`, the database `youngvng_ayoungvest`
with the login `youngvng_api` (one login for the app and migrations), access over SSH
(`production-services.md` §4h; this cPanel has no Terminal page).

## A1. Which backup

Ours, the newest pair before the fault, unless JetBackup has a newer good copy of the PostgreSQL
database (A2). If the server is gone, Robera's newest download.

## A2. From JetBackup (only if it lists the PostgreSQL database)

0. Over SSH, pause the tick first (A3 step 4b): this restore is in place.
1. cPanel → **JetBackup 5 → Database Backups**: `youngvng_ayoungvest`, the newest date before the
   fault → **Restore**. Then **File Backups**: `ayoungvest-files` from the same night →
   **Restore**.
2. Over SSH: `cd ~/ayoungvest-api && npm run db:migrate`, A4,
   put the tick back, `touch tmp/restart.txt`, then
   `npm run db:smoke`, and `https://ayoungvest.youngvest.net/api/v1/health` shows `db: ok`.
   **This is the RTO's end.**

## A3. From our backup

1. **On your computer**, in the repository's `apps/api`, with the key and its passphrase from
   Bitwarden (**AyoungVest backup key**): download the two files of the chosen night (File Manager
   → `ayoungvest-backups`, or `scp` over SSH, or your copies), then
   `node scripts/backup-keys.mjs open <name>.db.sql.gz.avb --key <the .pem>` and the same for
   `<name>.files.tar.gz.avb`. Each prints `opened`; a changed or cut-short file is refused.
2. cPanel → **PostgreSQL Databases**: a new database (e.g. `youngvng_ayoungvest2`); under **Add
   User to Database**, add `youngvng_api` with **All privileges**.
3. In `~/ayoungvest-api/.env`: the database name in `DATABASE_URL` and `MIGRATION_DATABASE_URL`
   becomes the new one.
4. Upload the two opened files (`.sql.gz`, `.tar.gz`) into a folder `~/ayoungvest-restore`
   (`scp`, or File Manager).
   4b. **Pause the tick**, so the deletion sweep can't email anyone before A4: `crontab -l >
   ~/crontab.saved && crontab -l | grep -v cron-tick.sh | crontab -`.
5. Over SSH: `cd ~/ayoungvest-api && npm run restore -- ~/ayoungvest-restore/<name>.db.sql.gz
   --files ~/ayoungvest-restore/<name>.files.tar.gz`. It refuses a database that has tables,
   imports the dump through `psql` in one transaction (any error undoes all of it), applies newer
   migrations, makes the app login's grants when the app has a login of its own (on Yegara it
   doesn't: one login), unpacks the files (the folders there before are moved aside, not deleted),
   and prints each step's time, the tables and accounts, and the backup's age (the RPO). Under a
   minute at pilot size.
6. A4 (the accounts deleted since the backup), then put the tick back: `crontab
   ~/crontab.saved`. `touch tmp/restart.txt`; `npm run db:smoke`;
   `https://ayoungvest.youngvest.net/api/v1/health` shows `db: ok`. **This is the RTO's end.**
7. Delete `~/ayoungvest-restore` and the opened files on your computer. Delete the old database
   and the moved-aside folders after a week of normal running.

**If the server's PostgreSQL is newer than 13** (Yegara upgraded it): the dump still restores
(plain SQL), as long as `psql` on the server is the server's version; `pg_dump` refuses a server
newer than itself, which the backup log then shows as `backup: failed: … server version mismatch`.

## A4. After a restore: what the backup didn't have

Everything after the backup's time is gone: posts, sign-ups, and **account deletions** made
since. A member who deleted their account would find it back. **Sabona's decision (2026-12-22,
D-682): delete those accounts again, at once and quietly** (no email: the member already had
theirs, and finds nothing changed).

1. cPanel → **Track Delivery**: the emails sent since the backup's time (the restore printed its
   age) with the subject `Your AyoungVest account will be deleted on …` (a deletion confirmed) or
   the final deletion email. Note each recipient address. (Check on Yegara that Track Delivery
   shows subjects; if it doesn't, the mailbox's Sent folder has them.)
2. Over SSH, while the tick is still paused (A3 step 4b):
   `cd ~/ayoungvest-api && npm run privacy:redelete -- --email <address> --email <address> …
   --operator "<your name>, restore of <date>" --dry-run` lists what it would delete; run it again
   without `--dry-run`. Each account is purged now as the sweep would purge it, without the final
   email, and audited as the system with your note (`account.deletion.restore_redo`). An address
   with no account left prints `nothing to do`. Updates the member had chosen to delete on shared
   projects are kept under the pseudonym (the restore can't know that choice).
3. Put the tick back (A3 step 6). Other members may get the usual notices again (for example
   "you now own this project" when a deleted member's shared project is passed on): the restore
   undid those changes too, so they are true again.

## A5. The drill on Yegara (each quarter; the reminder opens an issue)

A3 steps 1, 2, 4 and 5 (not 4b: production's tick keeps running) into a **scratch** database
(`youngvng_drill`) and folder, production
untouched: instead of step 3, a file `~/ayoungvest-api/.env.drill` (permissions `600`) with the
scratch database's `DATABASE_URL` and `MIGRATION_DATABASE_URL` and
`STORAGE_DIR=/home/youngvng/ayoungvest-drill-files`, and in step 5
`node --env-file=.env.drill scripts/backup-restore.mjs …` (the scratch values win, the rest comes
from `.env`). Record in `docs/launch/availability.md` the backup's age, each step's time and the
total, then delete the scratch database (cPanel → PostgreSQL Databases), the folder, `.env.drill`
and the opened files. Rehearsed locally by `node tools/release/restore-drill.mjs` on PostgreSQL
13 without pg_trgm (D-681) and by `tools/release/rehearse.mjs` (the same `.env.drill` steps on
a release folder); first held on Yegara on 2026-12-21 (`availability.md`).

# B. Until the cut-over: Supabase

**What a backup holds:** the `public` schema of the Supabase database, taken twice a day by
`db-backup.yml` (encrypted, kept 30 days as GitHub artifacts) and checked by a restore every time.
Files in R2 aren't in it and don't need restoring (D-615 Q-5).

Commands run in PowerShell from `apps/api`.

## B1. Recover

0. If data may be lost or seen by someone it shouldn't be, also follow
   `docs/runbooks/breach-response.md`.
1. **The newest backup.** GitHub → Actions → **db-backup** → the newest green run → Artifacts →
   download, then unzip it. You get `ayoungvest-<date>T<time>Z.dump.gpg`. (Or the newest file in
   `Documents/ayoungvest-backups/supabase` if Actions was down, D-519.)
2. **A new Supabase project:** Frankfurt, a generated password saved in Bitwarden, then
   `supabase-move.md` §1–3 (Data API off, SSL enforced). Note its **ref** (the 20 characters in
   the dashboard address). If **Connect → Session pooler** shows a host other than
   `aws-1-eu-central-1.pooler.supabase.com`, add `--host <that host>` to the next commands.
3. **Restore:** `npm.cmd run db:remote -- restore <the .dump.gpg file> --ref <ref>`. It asks for
   the new project's password and the backup passphrase, refuses a project that already has
   tables, and prints the tables, the migrations, its time and how old the backup was.
4. **The app's login:** `npm.cmd run db:remote -- roles --ref <ref>`. It creates `app_user`,
   checks it, then hands Render's `DATABASE_URL` and `MIGRATION_DATABASE_URL` over the clipboard,
   one at a time.
5. **Deploy:** Render → `ayoungvest-api` → Manual Deploy → Deploy latest commit. Then
   `https://ayoungvest-api.onrender.com/api/v1/health` shows `db: ok`, and
   `npm.cmd run db:remote -- signin` signs in. **This is the RTO's end.**
6. **Afterwards:** Claude's PR puts the new ref in `scripts/db-url.mjs`;
   `npm.cmd run db:remote -- secrets --ref <ref>` saves the backup secrets for the new project; run db-backup
   by hand (both jobs green). Delete the old project only once everything works. Write what
   happened and the times in `docs/launch/availability.md`.

## B2. The drill (each quarter; the reminder opens an issue)

Steps 1 to 4 against a **scratch** project, with `roles --ref <ref> --drill` (it stops after
checking `app_user`; nothing goes to Render). Step 5 isn't run: production stays as it is, and
Render's last deploy time (Events) stands in for it. Then:

- Record in `docs/launch/availability.md`: the backup's age (RPO) and the time of each step, and
  their total plus the deploy time (RTO).
- Delete the scratch project and the downloaded `.dump.gpg` file.
