# Deployment runbook (Yegara)

Since Y11 (D-684) the site runs only on Yegara shared hosting; the free stand-ins it used before
(Render, Supabase, Cloudflare Pages and R2, Redis) are gone from the code and the docs. Their old
steps are in this file's history and in the decision log (D-362 to D-421, D-616 to D-683).

## 1. What runs where

| | Where |
|---|---|
| Site and API | `https://ayoungvest.youngvest.net`, one origin: LiteSpeed serves the built web app and runs the API under `/api` with our own Node.js 24 (D-679) |
| Database | PostgreSQL 13 on the same server (D-678) |
| Uploaded files | A folder on the server's disk outside the web root, served by the API (Y1, D-646) |
| Email | The account's mailbox `no-reply@youngvest.net` over SMTP with TLS (Y4, Y10) |
| Background jobs | After requests, and a cron tick every 5 minutes (H1, Y6a) |
| Backups | A nightly encrypted `pg_dump` and files archive at 03:15 (Y9, D-681) |

What is where on the server, and how it was set up: `production-services.md` §4h.

## 2. Releases and migrations

1. Build on this machine from a commit on `main`: `node tools/release/release.mjs --out .release`
   (Yegara's process and memory limits make building there a risk).
2. Upload the archive and its `.sha256` to `~/ayoungvest-releases` (scp with the deploy key, or
   cPanel's File Manager).
3. Activate over SSH: `production-services.md` §4h step 5. `activate.sh` installs packages only when
   the lockfile changed, runs the migrations as the owner (`.env.owner`, D-692; one retry when a
   run fails without a Prisma error, Y11) between two runs of `db:grants` (the app login's grants;
   it stops the release while the app login owns anything, `production-services.md` §4h), swaps the
   code in (the old one kept as `dist.prev`), seeds the reference data, copies the site, restarts
   the API and waits for `/api/v1/health` to report the commit.
4. The smoke check: `production-services.md` §6.

Migrations must be backward-compatible (add first, remove later): a failed step leaves the previous
release serving. **Order:** activate the release first, then change `.env` (§7 there). Rollback:
`AV_SKIP_MIGRATIONS=1` with the previous release's `activate.sh`. Rehearse a release locally with
`tools/release/rehearse.mjs` before trying something new on the server.

## 3. TRUST_PROXY verification (D-190, D-596, D-683)

`TRUST_PROXY=1` assumes exactly one proxy (LiteSpeed) between the visitor and the API. Check it
after any change in front of the API:

1. Two requests from one network, each with its `X-Request-Id`:

   ```sh
   curl -sI https://ayoungvest.youngvest.net/api/v1/health/live | grep -i x-request-id
   curl -sI -H 'X-Forwarded-For: 203.0.113.99' https://ayoungvest.youngvest.net/api/v1/health/live | grep -i x-request-id
   ```

2. Over SSH, find the two `request completed` lines in `~/logs/ayoungvest-api.log` by request ID
   and read `clientIp` and `xffCount`. Raw IP headers are never logged; `clientIp` has its last part
   zeroed.
3. Expected: both show the same `clientIp`, and neither shows `203.0.113.0` (a made-up address a
   caller can't make the API believe). If not, **stop and ask** before changing `TRUST_PROXY`, and
   record the result as a D-number. Last checked 2026-12-22 (D-683): right.

## 4. Service worker (PWA) and its kill switch (PM0.3-S09, D-205)

**What it does:**
- The web app's service worker caches **only the static app shell**: the built JS, CSS, HTML and icons. The Ethiopic font is left out, so it still loads only when needed (plan M0.3 T4). It never caches `/api/*` or any user data: no runtime caching, and `/api/` is excluded from the offline fallback.
- It registers only in production builds. Dev builds have none, and test builds have one only when a browser test opens a page with `?sw=1`.
- After a deploy, an open tab shows "A new version of AyoungVest is available" with Reload and Later. Nothing reloads without the user's choice.

**Installing:**
- Chrome and Android offer "Install app".
- iOS Safari has no install prompt: use **Share → Add to Home Screen**. The manifest and `apple-touch-icon` apply.
- A first visit while offline shows the browser's own offline page, because no service worker is installed yet.

**Kill switch: when a bad service worker is stuck on users' devices.** Use it if a deployed version keeps serving a broken shell, e.g. users stay on an old build even after Reload.
1. Build a release with `PWA_KILL_SWITCH=true` in the environment (`PWA_KILL_SWITCH=true node tools/release/release.mjs …`) and activate it.
   - That build ships a *self-destroying* service worker (`vite-plugin-pwa` `selfDestroying`).
   - When a browser next checks for an update (on the next visit or navigation, and at least every 24 hours), it installs that worker. The worker unregisters itself, deletes its caches and reloads open pages from the network.
   - The app keeps working, just without offline support.
2. Check:
   - **Locally first:** in a browser's DevTools → Application → Service workers, no worker is registered after a reload, and Cache Storage is empty.
   - **Then on the live site,** the same check.
3. Fix the underlying problem. Keep the kill switch on for at least two weeks, so devices that open the app rarely also pick it up.
4. Then build the next release without `PWA_KILL_SWITCH` to turn the service worker back on.

The generated `.htaccess` serves `sw.js` with `Cache-Control: no-cache`, so a fix or the kill switch reaches users on their next visit.

**Test the kill switch before relying on it.** Build locally with `PWA_KILL_SWITCH=true npm run build -w @ayoungvest/web`: the generated `dist/sw.js` must contain the self-unregister code and no precache list.

## 5. Reference data seed (PP1.1-S01)

- **What:** the reference data every environment needs. Today that's the published legal documents (version 0 drafts of the Terms, Privacy Notice, Code of Conduct and IP Notice).
- **When:** each activation runs it (`dist/scripts/db-seed.js`); locally `npm run db:seed -w @ayoungvest/api`. It's idempotent: existing rows and their publication dates are left alone.
- **Legal versions (D-229):** v0 rows exist everywhere, but the web app shows v0 drafts only in dev and test builds. Production shows "Page not found" for a legal page until a v1 row and its Markdown file are published, and public sign-up waits for v1.

## 6. Operator commands (PP1.2-S02)

Over SSH, in `~/ayoungvest-api` (the release's `package.json` has the scripts; they read `.env`):

- **First admin:** after the account exists and has confirmed its email,
  `npm run admin:create -- --email <email>`. It refuses a missing, unverified or already-admin
  account, and is audited as `system` ("bootstrap first admin"). Further role changes go through the
  admin console (re-authentication and a reason required). Test accounts: `create-account.js`
  (`dist/scripts/create-account.js`, the password in `ACCOUNT_PASSWORD`).
- **Dead-lettered outbox events:** `npm run outbox:status` counts them. Requeue them (after fixing
  the cause) with `node --env-file=.env dist/scripts/outbox-requeue.js --id <event id> --reason "<why>"`
  (or `--all-dead`, at most 500 per run); it writes an audit entry. Never update `outbox_events` by
  hand on the live database.
- **Accounts a restore brought back:** `npm run privacy:redelete` (D-682, `restore.md` A4).
- All of them write to the audit log (`docs/runbooks/audit-log.md`).
