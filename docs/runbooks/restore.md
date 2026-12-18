# Restore the database and the files (R3, D-615; Yegara: PP1.14-Y7, D-674, D-675)

**Targets (AVL-02):** RPO < 24 hours (at most a day of data lost), RTO < 8 hours (from "the
database is lost" to green health on the restored one).

**Two hosts until the cut-over.** Part A is Yegara (from the cut-over, D-647). Part B is the free
stand-ins (Supabase, PostgreSQL) and stays until Render and Supabase are switched off.

**Who:** Robera (cPanel, Bitwarden) with Sabona. Note the clock time at the start and after each
step. If data may be lost or seen by someone it shouldn't be, also follow `breach-response.md`.

# A. On Yegara

**What there is:** Yegara's **JetBackup** copies (daily, the host's) and **ours**: every night the
database and the files folder, encrypted, kept 30 days in `~/ayoungvest-backups`
(`production-services.md` §4f), plus Robera's weekly downloads (five weeks). Jobs, counters and
the cache are database rows, restored with it.

## A1. Which backup

JetBackup first: it is the newest and restores in place. Ours when JetBackup has nothing good
(too new a fault, a damaged copy, the account itself lost): the newest pair on the server, or, if
the server is gone, Robera's newest download.

## A2. From JetBackup

1. cPanel → **JetBackup 5 → Database Backups**: the database, the newest date before the fault →
   **Restore**. Then **File Backups**: the files folder (`ayoungvest-files`) from the same night →
   **Restore**.
2. Terminal: `cd ~/ayoungvest-api && npm run db:migrate && npm run db:audit-triggers && touch
   tmp/restart.txt`, then `npm run db:smoke` and `https://<domain>/api/v1/health` shows
   `db: ok`. **This is the RTO's end.**

## A3. From our backup

1. **On your computer**, in the repository's `apps/api`, with the key and its passphrase from
   Bitwarden (**AyoungVest backup key**): download the two files of the chosen night (File Manager
   → `ayoungvest-backups`, or your copies), then
   `node scripts/backup-keys.mjs open <name>.db.sql.gz.avb --key <the .pem>` and the same for
   `<name>.files.tar.gz.avb`. Each prints `opened`; a changed or cut-short file is refused.
2. cPanel → **MySQL Databases**: a new database (e.g. `ayoungvest2`); add the owner with ALL
   PRIVILEGES and the app user with SELECT, INSERT, UPDATE, DELETE, as in
   `production-services.md` §4b.
3. In `~/ayoungvest-api/.env`: the database name in `DATABASE_URL` and `MIGRATION_DATABASE_URL`
   becomes the new one.
4. File Manager: a folder `ayoungvest-restore` in your home folder; upload the two opened files
   (`.sql.gz`, `.tar.gz`) into it.
5. Terminal: `cd ~/ayoungvest-api && npm run restore -- ~/ayoungvest-restore/<name>.db.sql.gz
   --files ~/ayoungvest-restore/<name>.files.tar.gz`. It refuses a database that has tables,
   imports, applies newer migrations, makes the audit triggers, unpacks the files (the folders
   there before are moved aside, not deleted), and prints each step's time, the tables and
   accounts, and the backup's age (the RPO). About a minute at pilot size.
6. `touch tmp/restart.txt`; `npm run db:smoke`; `https://<domain>/api/v1/health` shows
   `db: ok`. **This is the RTO's end.**
7. Delete `~/ayoungvest-restore` and the opened files on your computer. Delete the old database
   and the moved-aside folders after a week of normal running.

## A4. After a restore: what the backup didn't have

Everything after the backup's time is gone: posts, sign-ups, and **account deletions** made
since. A member who deleted their account would find it back. cPanel → **Track Delivery** lists
the emails sent since then; the subject `Your AyoungVest account will be deleted on …` marks a
deletion that is now undone (check on Yegara that Track Delivery shows subjects). Send Sabona the
list; nothing is deleted or announced before Sabona decides.

## A5. The drill on Yegara (each quarter; the reminder opens an issue)

A3 steps 1, 2 and 4 to 5 into a **scratch** database (`ayoungvest_drill`) and folder, production
untouched: instead of step 3, a file `~/ayoungvest-api/.env.drill` (permissions `600`) with the
scratch database's `DATABASE_URL` and `MIGRATION_DATABASE_URL` and
`STORAGE_DIR=/home/<cpanel-user>/ayoungvest-drill-files`, and in step 5
`node --env-file=.env.drill scripts/backup-restore.mjs …` (the scratch values win, the rest comes
from `.env`). Record in `docs/launch/availability.md` the backup's age, each step's time and the
total, then delete the scratch database, the folder, `.env.drill` and the opened files. Rehearsed
locally by `node tools/release/restore-drill.mjs` (D-675).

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
