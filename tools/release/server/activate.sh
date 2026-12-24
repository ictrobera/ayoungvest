#!/usr/bin/env bash
# Activates a release on Yegara (PP1.14-Y6, D-670, D-671), pasted into cPanel → Terminal from the
# release's folder in ~/ayoungvest-releases (tools/release/release.mjs prints the command):
#   1. the runtime packages, only when the lockfile changed (npm, inside Setup Node.js App's env);
#   2. the migrations as the owner (MIGRATION_DATABASE_URL, from .env.owner since D-692), between
#      two runs of db-grants.mjs: the owner takes back what cPanel handed to the database's role,
#      gives the app login its rights, and stops the release while the app login owns anything
#      (nothing to do with one login);
#   3. the API's code swapped in (the old one kept as dist.prev), the reference data;
#   4. the site copied into public_html (assets first, .htaccess and the pages last);
#   5. Passenger restarted (tmp/restart.txt), and /api/v1/health asked for the new version.
# A failed step stops here; the site and the API keep running the previous release until step 3.
# Again for a rollback: `AV_SKIP_MIGRATIONS=1 bash ~/ayoungvest-releases/release-<previous>/deploy/activate.sh`.
# Settings: ~/ayoungvest-api/.env, and the owner's login in .env.owner, which the API never loads
# (production-services.md §4h, D-692). Overrides for a rehearsal:
# AV_APP_DIR, AV_WEB_DIR, AV_NODE_ENV_ACTIVATE, AV_SKIP_HEALTH, AV_SKIP_MIGRATIONS.
set -euo pipefail

REL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${AV_APP_DIR:-$HOME/ayoungvest-api}"
WEB_DIR="${AV_WEB_DIR:-$HOME/public_html}"
SHA="$(sed -n 's/^commit=//p' "$REL_DIR/RELEASE")"
started=$(date +%s)

say() { printf '\n== %s\n' "$*"; }
die() { printf '\nactivate: %s\n' "$*" >&2; exit 1; }

[ -n "$SHA" ] || die "no commit in $REL_DIR/RELEASE"
[ -d "$APP_DIR" ] || die "no app folder at $APP_DIR (Setup Node.js App creates it; production-services.md §4e)"
[ -f "$APP_DIR/.env" ] || die "no settings at $APP_DIR/.env (production-services.md §4e)"
[ -d "$WEB_DIR" ] || die "no site folder at $WEB_DIR"

# Node and npm of Setup Node.js App's environment (~/nodevenv/<app folder>/<version>).
if [ -z "${AV_NODE_ENV_ACTIVATE+set}" ]; then
  AV_NODE_ENV_ACTIVATE="$(ls -d "$HOME/nodevenv/$(basename "$APP_DIR")"/*/bin/activate 2>/dev/null | sort -V | tail -1 || true)"
fi
if [ -n "$AV_NODE_ENV_ACTIVATE" ]; then
  # shellcheck disable=SC1090
  source "$AV_NODE_ENV_ACTIVATE"
fi
node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
[ "$node_major" -ge 24 ] || die "Node.js 24 or newer needed (found ${node_major}); choose it in Setup Node.js App"

previous="$(sed -n 's/^commit=//p' "$APP_DIR/RELEASE" 2>/dev/null || true)"
say "Release ${SHA:0:7} (now running: ${previous:0:7})"
cd "$APP_DIR"

say "1/5 Packages"
rm -rf vendor.new && cp -R "$REL_DIR/app/vendor" vendor.new && rm -rf vendor && mv vendor.new vendor
cp "$REL_DIR/app/package.json" "$REL_DIR/app/package-lock.json" .
lock_sum="$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ "$(cat .av-lock-sha256 2>/dev/null || true)" = "$lock_sum" ] && [ -e node_modules/.bin/prisma ]; then
  echo "unchanged"
else
  # `install`, not `ci`: node_modules is Setup Node.js App's link into its environment.
  npm install --omit=dev --no-audit --no-fund
  echo "$lock_sum" > .av-lock-sha256
fi

say "2/5 Database"
rm -rf prisma && cp -R "$REL_DIR/app/prisma" prisma
cp "$REL_DIR/app/prisma.config.ts" .
mkdir -p scripts deploy && cp "$REL_DIR"/app/scripts/*.mjs scripts/
cp "$REL_DIR/deploy/cron-tick.sh" "$REL_DIR/deploy/backup.sh" deploy/
# Before the migrations, so none runs beside anything the app login made (D-692).
node scripts/db-grants.mjs
if [ "${AV_SKIP_MIGRATIONS:-0}" = 1 ]; then
  echo "migrations skipped (AV_SKIP_MIGRATIONS=1)"
else
  node scripts/start-release.mjs --migrate-only
fi
# Again for the new tables: the app login may read and write them, audit rows insert-only (D-251).
node scripts/db-grants.mjs

say "3/5 API code"
rm -rf dist.new dist.prev
cp -R "$REL_DIR/app/dist" dist.new
[ -d dist ] && mv dist dist.prev
mv dist.new dist
cp "$REL_DIR/app/app.cjs" "$REL_DIR/RELEASE" .
node --env-file=.env dist/scripts/db-seed.js

say "4/5 Site"
mkdir -p "$WEB_DIR/assets"
cp -R "$REL_DIR/web/assets/." "$WEB_DIR/assets/"
# Everything else (pages, service worker, .htaccess) once the files they point at are there.
( cd "$REL_DIR/web" && find . -mindepth 1 -maxdepth 1 ! -name assets -exec cp -R {} "$WEB_DIR/" \; )
# Old hashed files stay a month for pages still open, then go.
( cd "$REL_DIR/web" && find assets -type f ) | sort > "$APP_DIR/.av-assets"
( cd "$WEB_DIR" && find assets -type f -mtime +30 ) | sort | comm -23 - "$APP_DIR/.av-assets" \
  | while IFS= read -r old; do rm -f "$WEB_DIR/$old"; done

say "5/5 Restart"
mkdir -p tmp && touch tmp/restart.txt
if [ "${AV_SKIP_HEALTH:-0}" = 1 ]; then
  echo "health check skipped (AV_SKIP_HEALTH=1)"
else
  origin="$(sed -n 's/^APP_ORIGIN=//p' .env | tail -1)"
  origin="${origin%\"}" && origin="${origin#\"}"
  ok=0
  for _ in $(seq 1 24); do
    if curl -fsS --max-time 10 "$origin/api/v1/health" 2>/dev/null | grep -q "\"version\":\"$SHA\""; then
      ok=1 && break
    fi
    sleep 5
  done
  [ "$ok" = 1 ] || die "the API doesn't report $SHA after 2 minutes: Setup Node.js App → Restart, then stderr.log in $APP_DIR"
  echo "$origin/api/v1/health reports $SHA"
fi

# The three newest releases stay for a rollback.
( cd "$REL_DIR/.." && ls -1dt release-* 2>/dev/null | tail -n +4 | while IFS= read -r old; do
    rm -rf "$old" "ayoungvest-${old#release-}.tar.gz" "ayoungvest-${old#release-}.tar.gz.sha256"
  done ) || true

say "Done in $(( $(date +%s) - started )) s: ${SHA:0:7} is live (previous: ${previous:0:7})"
if [ -z "$previous" ]; then
  printf '\nFirst release: add the two cron jobs (cPanel → Cron Jobs, production-services.md §4e, §4f):\n  */5 * * * * bash %s/deploy/cron-tick.sh\n  15 3 * * * bash %s/deploy/backup.sh\n' "$APP_DIR" "$APP_DIR"
fi
