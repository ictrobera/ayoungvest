# Restore the database and the files (R3, D-615; Yegara: PP1.14-Y7, D-674, D-675; PostgreSQL: Y9, D-681)

**Targets (AVL-02):** RPO < 24 hours (at most a day of data lost), RTO < 8 hours (from "the
database is lost" to green health on the restored one).

**One host.** The site runs only on Yegara, on PostgreSQL 13 (D-678, D-679; since Y11, D-684,
nothing runs on the earlier stand-ins and the MySQL path is gone from the code). Their restore
steps are in this file's history.

**Who:** Sabona (cPanel, Bitwarden, SSH). Note the clock time at the start and after each
step. If data may be lost or seen by someone it shouldn't be, also follow `breach-response.md`.

# A. On Yegara (PostgreSQL 13, PP1.14-Y9, D-681)

**What there is:** **ours**: every night at 03:15 the database (`pg_dump`) and the files folder,
encrypted, kept 30 days in `~/ayoungvest-backups` (`production-services.md` §4f), plus the
weekly downloads (five weeks). Jobs, counters and the cache are database rows, restored with it.
**Yegara's JetBackup** may also hold daily copies, but on 2026-12-21 the account showed no
backups through cPanel's interface and JetBackup's page wasn't reachable from it, so whether it
covers the PostgreSQL database is **not confirmed** (open: Sabona looks in cPanel → JetBackup 5 for
`youngvng_ayoungvest`).

The account: user `youngvng`, the API in `~/ayoungvest-api`, the database `youngvng_ayoungvest`
with two logins (D-692): `youngvng_api`, the owner, whose URL is in `.env.owner` (the restore runs
as it), and `youngvng_app`, the API's, in `.env`; access over SSH (`production-services.md` §4h;
this cPanel has no Terminal page).

## A1. Which backup

Ours, the newest pair before the fault, unless JetBackup has a newer good copy of the PostgreSQL
database (A2). If the server is gone, the newest weekly download.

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
   User to Database**, add `youngvng_api` and `youngvng_app`, each with **All privileges**.
3. In `~/ayoungvest-api`: the database name in `DATABASE_URL` (`.env`) and in
   `MIGRATION_DATABASE_URL` (`.env.owner`) becomes the new one.
4. Upload the two opened files (`.sql.gz`, `.tar.gz`) into a folder `~/ayoungvest-restore`
   (`scp`, or File Manager).
   4b. **Pause the tick**, so the deletion sweep can't email anyone before A4: `crontab -l >
   ~/crontab.saved && crontab -l | grep -v cron-tick.sh | crontab -`.
5. Over SSH: `cd ~/ayoungvest-api && npm run restore -- ~/ayoungvest-restore/<name>.db.sql.gz
   --files ~/ayoungvest-restore/<name>.files.tar.gz`. It refuses a database that has tables,
   imports the dump through `psql` in one transaction (any error undoes all of it), applies newer
   migrations, makes the app login's grants (`youngvng_app`: the dump has none), unpacks the files
   (the folders there before are moved aside, not deleted),
   and prints each step's time, the tables and accounts, and the backup's age (the RPO). Under a
   minute at pilot size. It stops before the migrations, which run as the owner, if the backup
   holds anything the app login owns (D-692): look at it in the new database as `youngvng_app`,
   drop what isn't ours, then `npm run db:migrate`, `npm run db:grants`, and unpack the files
   archive into the folder `STORAGE_DIR` names (`tar -xzf <name>.files.tar.gz -C <folder>`).
6. A4 (the accounts deleted since the backup), then put the tick back: `crontab
   ~/crontab.saved`. `touch tmp/restart.txt`; `npm run db:smoke`;
   `https://ayoungvest.youngvest.net/api/v1/health` shows `db: ok`. **This is the RTO's end.**
7. Delete `~/ayoungvest-restore` and the opened files on your computer. Delete the old database
   and the moved-aside folders after a week of normal running, then run `npm run db:grants`:
   deleting a database makes cPanel hand our tables to the database's role, which the app login
   holds too, until the owner takes them back (`production-services.md` §4h, D-692).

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
(`youngvng_drill`, both logins added in step 2) and folder, production untouched: instead of step
3, a file `~/ayoungvest-api/.env.drill` (permissions `600`) with the scratch database's
`DATABASE_URL` (`youngvng_app`) and `MIGRATION_DATABASE_URL` (`youngvng_api`) and
`STORAGE_DIR=/home/youngvng/ayoungvest-drill-files`, and in step 5
`node --env-file=.env.drill scripts/backup-restore.mjs …` (the scratch values win over
`.env.owner` and `.env`, which give the rest; D-692). The restore refuses a database that has
tables, so a `.env.drill` that missed a line can't restore over production. Record in
`docs/launch/availability.md` the backup's age, each step's time and the total, then delete the
scratch database (cPanel → PostgreSQL Databases), the folder, `.env.drill` and the opened files,
and run `cd ~/ayoungvest-api && npm run db:grants`: deleting the scratch database hands
production's tables to its database's role too (`production-services.md` §4h). Rehearsed locally by `node tools/release/restore-drill.mjs` on PostgreSQL
13 without pg_trgm (D-681) and by `tools/release/rehearse.mjs` (the same `.env.drill` steps on
a release folder); first held on Yegara on 2026-12-21 (`availability.md`).
