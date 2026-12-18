#!/usr/bin/env bash
# cPanel cron on Yegara (PP1.14-H1, Y6; D-618, D-670): one job tick, every CRON_TICK_MINUTES.
#   */5 * * * * bash ~/ayoungvest-api/deploy/cron-tick.sh
# Cron starts without Setup Node.js App's environment, so it is loaded here. The tick's log lines
# go to ~/logs/ayoungvest-tick.log, moved aside at 5 MB (one old file kept).
set -uo pipefail

APP_DIR="${AV_APP_DIR:-$HOME/ayoungvest-api}"
LOG="${AV_TICK_LOG:-$HOME/logs/ayoungvest-tick.log}"
mkdir -p "$(dirname "$LOG")"
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 5242880 ]; then mv -f "$LOG" "$LOG.1"; fi

if [ -z "${AV_NODE_ENV_ACTIVATE+set}" ]; then
  AV_NODE_ENV_ACTIVATE="$(ls -d "$HOME/nodevenv/$(basename "$APP_DIR")"/*/bin/activate 2>/dev/null | sort -V | tail -1 || true)"
fi
# shellcheck disable=SC1090
[ -n "$AV_NODE_ENV_ACTIVATE" ] && source "$AV_NODE_ENV_ACTIVATE"

cd "$APP_DIR" || exit 1
exec node --env-file=.env dist/tick.js >> "$LOG" 2>&1
