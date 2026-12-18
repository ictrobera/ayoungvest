# Evidence: availability (P1.14 R3)

Decision D-615. Requirements: AVL-01, AVL-02, MNT-02. Gate A needs every row done.

| Pass item | Evidence | State (2026-12-06) |
|---|---|---|
| Uptime monitors on the API, the web and the relay, alerting | `ops/monitor` (Worker, Telegram) | Built; **Robera** sets it up (`ops/monitor/README.md`) |
| A good backup at least every 24 hours, alerting when not | `db-backup.yml` (twice a day, restore-checked, heartbeat) | Built; the heartbeat waits for the monitor |
| Backups kept 30 days | `db-backup.yml` (`retention-days: 30`) | Done |
| Restore runbook | `docs/runbooks/restore.md` | Done |
| Timed drill: RPO < 24 h, RTO < 8 h | below | **Rehearsed locally** (Yegara's scripts, D-675); on Yegara **planned**, Robera (`restore.md` A5) |
| Sentry alert received | `production-services.md` §5 step 6 | **Waiting** on the Sentry account (S00b §5), then Robera |
| Quarterly drill reminder | `restore-reminder.yml` | Done |

Two hosts until the cut-over (D-647): `db-backup.yml` and `restore.md` B serve Supabase; on Yegara
the nightly backup (`production-services.md` §4f, D-672, D-673) and `restore.md` A. The monitors
and the heartbeat are host-neutral and serve both.

## Backup gaps before R3

Hours between good backups, 2026-11-20 to 2026-12-05 (once a day at 02:00 UTC, started late by
GitHub): 7 of 15 gaps over 24 hours (24.1, 24.1, 25.7, 27.0, 29.2, 31.3; 76.5 when the Actions
minutes ran out, D-515). Hence twice a day and the heartbeat alert.

## Restore drill

On Yegara: not held yet. Record: date, people, backup file and its age at the start (RPO), the
time of each step of `restore.md` A3 (or A2), the total (RTO), findings.

**Rehearsed locally, 2026-12-14** (`node tools/release/restore-drill.mjs`, D-675; MySQL 8.0.46 in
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
daily copy may be newer.

What it doesn't time: downloads and uploads over Yegara's network, cPanel's pages, people finding
the key in Bitwarden. At pilot size the files are far smaller; even at 100 times the transfer time,
the RTO stays within hours.
