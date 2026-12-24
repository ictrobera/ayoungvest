#!/usr/bin/env bash
# Cron on Yegara (PP1.14-Y6b, D-673; PostgreSQL: Y9, D-681): the nightly backup, once a day at a
# quiet hour, in the account's crontab (`crontab -e` over SSH, or cPanel → Cron Jobs):
#   15 3 * * * bash /home/<cpanel-user>/ayoungvest-api/deploy/backup.sh
# Cron starts without Node on the PATH, so the Node environment is loaded here: Setup Node.js
# App's, or on Yegara our own Node.js 24 through the shim at ~/nodevenv/ayoungvest-api/24 (D-679).
# backup.mjs runs pg_dump as MIGRATION_DATABASE_URL's login; Yegara's is in /usr/bin, on
# cron's PATH. Then db-grants.mjs, also as the owner: cPanel hands our tables to the database's
# role whenever a database or login of the account is deleted, so the owner takes them back each
# night too (D-692); it never changes the backup's result. Their lines go to
# ~/logs/ayoungvest-backup.log, moved aside at 1 MB (one old file kept).
set -uo pipefail

APP_DIR="${AV_APP_DIR:-$HOME/ayoungvest-api}"
LOG="${AV_BACKUP_LOG:-$HOME/logs/ayoungvest-backup.log}"
mkdir -p "$(dirname "$LOG")"
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 1048576 ]; then mv -f "$LOG" "$LOG.1"; fi

if [ -z "${AV_NODE_ENV_ACTIVATE+set}" ]; then
  AV_NODE_ENV_ACTIVATE="$(ls -d "$HOME/nodevenv/$(basename "$APP_DIR")"/*/bin/activate 2>/dev/null | sort -V | tail -1 || true)"
fi
# shellcheck disable=SC1090
[ -n "$AV_NODE_ENV_ACTIVATE" ] && source "$AV_NODE_ENV_ACTIVATE"

cd "$APP_DIR" || exit 1
node scripts/backup.mjs >> "$LOG" 2>&1
status=$?
node scripts/db-grants.mjs >> "$LOG" 2>&1 || true
exit "$status"
