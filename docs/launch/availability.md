# Evidence: availability (P1.14 R3)

Decision D-615. Requirements: AVL-01, AVL-02, MNT-02. Gate A needs every row done.

| Pass item | Evidence | State (2026-12-06) |
|---|---|---|
| Uptime monitors on the API, the web and the relay, alerting | `ops/monitor` (Worker, Telegram) | Built; **Robera** sets it up (`ops/monitor/README.md`) |
| A good backup at least every 24 hours, alerting when not | `db-backup.yml` (twice a day, restore-checked, heartbeat) | Built; the heartbeat waits for the monitor |
| Backups kept 30 days | `db-backup.yml` (`retention-days: 30`) | Done |
| Restore runbook | `docs/runbooks/restore.md` | Done |
| A good backup at least every 24 hours on Yegara | `deploy/backup.sh` at 03:15 (`pg_dump`, D-681), in the crontab since 2026-12-21 | **Running**; the heartbeat waits for the monitor's URL |
| Timed drill: RPO < 24 h, RTO < 8 h | below | **Held on Yegara 2026-12-21** (Claude, scratch database, D-681) and rehearsed locally on PostgreSQL 13 (D-681) and MySQL (D-675); next each quarter, `restore.md` A5 |
| Sentry alert received | `production-services.md` §5 step 6 | **Waiting** on the Sentry account (S00b §5), then Robera |
| Quarterly drill reminder | `restore-reminder.yml` | Done |

Two hosts until the cut-over (D-647): `db-backup.yml` and `restore.md` B serve Supabase (it hasn't
run since 2026-12-06, the Actions minutes); on Yegara the nightly backup (`production-services.md`
§4f, D-672, D-673, on PostgreSQL since D-681) and `restore.md` A. The monitors
and the heartbeat are host-neutral and serve both.

## Backup gaps before R3

Hours between good backups, 2026-11-20 to 2026-12-05 (once a day at 02:00 UTC, started late by
GitHub): 7 of 15 gaps over 24 hours (24.1, 24.1, 25.7, 27.0, 29.2, 31.3; 76.5 when the Actions
minutes ran out, D-515). Hence twice a day and the heartbeat alert.

## Restore drill

Record each drill: date, people, backup file and its age at the start (RPO), the time of each step
of `restore.md` A3 (or A2), the total (RTO), findings.

**On Yegara, 2026-12-21** (Claude over SSH, `restore.md` A5; D-681). PostgreSQL 13.23, the live
database at pilot-test size (6 accounts, 78 tables, 16 files), into the scratch database
`youngvng_drill`; production untouched, the scratch database deleted afterwards.

| Step | Time |
|---|---|
| Nightly backup by hand (`bash deploy/backup.sh`: dump 0.1 MB, files 0.2 MB, encrypted) | 1 s |
| Download both files, open them with `backup-keys.mjs` on Sabona's computer, upload | about 1 minute |
| Scratch database and its login (cPanel → PostgreSQL Databases) | under a minute |
| Restore: import 50 s, migrations 17 s, files under 1 s | 68 s |
| **Total, backup to restored database** | **about 4 minutes** |

Backup age at the restore: 0.1 hours (RPO). Checked: every table's row count equal to the live
database except `jobs` (611 against 615: the 5-minute tick had added 4 since the backup), and all
16 files identical (SHA-256). **Finding:** the import is slow for its size: a second import with
timings showed 473 statements at about 76 ms each (36 of its 43 s inside PostgreSQL; the server's
load average was about 40). It is a fixed cost of the schema (the load-test data imports in 15 s
locally), so at pilot size a restore stays within a few minutes. Not timed: the API started on the
scratch database (production's `.env` was kept), people finding the key in Bitwarden.

**Rehearsed locally on PostgreSQL, 2026-12-21** (`node tools/release/restore-drill.mjs`, D-681;
PostgreSQL 13.23 in Docker with pg_trgm's files deleted, as on Yegara; owner and app logins
apart): the load-test data and 500 files of 200 kB, with their 500 content-type files.

| Step | Time |
|---|---|
| Nightly backup (dump 34.0 MB and files 100.1 MB, both encrypted) | 9.1 s |
| Open both files with the private key | 0.2 s |
| Restore: import 15 s, migrations 1 s, the app login's grants, files unpacked | 17.5 s |
| API started on the restored database as the app login, health `db: ok` | 1.7 s |
| **Measured RTO part** (opened backup to healthy API) | **0.4 minutes** |

All 78 tables identical (an md5 of each table's sorted rows), the app login's grants back with
the audit rows protected, no pg_trgm, all 1,000 files identical (SHA-256).

**Rehearsed locally on MySQL, 2026-12-14** (`node tools/release/restore-drill.mjs --db mysql`, D-675; MySQL 8.0.46 in
Docker, one laptop): the load-test data (10,000 accounts, 200,000 posts, 500,000 likes, 78 tables)
and 500 files of 200 kB, with their 500 content-type files.

| Step | Time |
|---|---|
| Nightly backup (dump 30.1 MB and files 100.1 MB, both encrypted) | 10 s |
| Open both files with the private key | 0.3 s |
| Restore: import 42 s, migrations 2 s, triggers, files unpacked | 44.5 s |
| API started on the restored database, health `db: ok` | 1.6 s |
| **Measured RTO part** (opened backup to healthy API) | **0.9 minutes** |

All 78 tables identical (`CHECKSUM TABLE`), the 4 audit triggers back, all 1,000 files identical
(SHA-256). RPO on Yegara: at most 24 hours (nightly at 03:15), as the target allows; JetBackup's
daily copy may be newer (whether it covers PostgreSQL is unconfirmed).

What it doesn't time: downloads and uploads over Yegara's network, cPanel's pages, people finding
the key in Bitwarden. At pilot size the files are far smaller; even at 100 times the transfer time,
the RTO stays within hours.
