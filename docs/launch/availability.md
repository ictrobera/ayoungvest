# Evidence: availability (P1.14 R3)

Decision D-615. Requirements: AVL-01, AVL-02, MNT-02. Gate A needs every row done.

| Pass item | Evidence | State (2026-12-06) |
|---|---|---|
| Uptime monitors on the API, the web and the relay, alerting | `ops/monitor` (Worker, Telegram) | Built; **Robera** sets it up (`ops/monitor/README.md`) |
| A good backup at least every 24 hours, alerting when not | `db-backup.yml` (twice a day, restore-checked, heartbeat) | Built; the heartbeat waits for the monitor |
| Backups kept 30 days | `db-backup.yml` (`retention-days: 30`) | Done |
| Restore runbook | `docs/runbooks/restore.md` | Done |
| Timed drill: RPO < 24 h, RTO < 8 h | below | **Planned**, with Robera (scratch Supabase project) |
| Sentry alert received | `production-services.md` §5 step 6 | **Waiting** on the Sentry account (S00b §5), then Robera |
| Quarterly drill reminder | `restore-reminder.yml` | Done |

Interim (D-616): the backup and restore tooling is for Supabase/PostgreSQL; the monitors and the
heartbeat are host-neutral and carry over to Yegara shared hosting (MySQL).

## Backup gaps before R3

Hours between good backups, 2026-11-20 to 2026-12-05 (once a day at 02:00 UTC, started late by
GitHub): 7 of 15 gaps over 24 hours (24.1, 24.1, 25.7, 27.0, 29.2, 31.3; 76.5 when the Actions
minutes ran out, D-515). Hence twice a day and the heartbeat alert.

## Restore drill

Not held yet. Record: date, people, backup file and its age at the start (RPO), the time of each
step of `restore.md` §1 (1 to 4), Render's last deploy time, the total (RTO), findings.
