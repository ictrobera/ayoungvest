# Deployment runbook (Render)

How AyoungVest's API is hosted after PM0.2-S12, and how to reproduce, check and recover it. Decisions: D-157 (Render, Frankfurt), D-178 (in-process worker), D-179 (health checks), D-182 (env var rollout), D-189 (free plan, preview mode, migrations at start), D-190 (TRUST_PROXY, preview secrets).

## 1. What runs where

Everything is defined in `render.yaml` (a Render Blueprint) and runs on the **free plan in Frankfurt (EU)**:

| Resource | Blueprint name | Notes |
|---|---|---|
| API web service | `ayoungvest-api` | Express API. Also runs the background jobs and the outbox as short ticks over the database (`JOB_TICK=timer`: every minute and after requests that queued work; PP1.14-H1, D-618). On Yegara shared hosting `JOB_TICK=cron` and a cPanel cron runs `npm run tick` every 5 minutes. Sleeps after 15 minutes without traffic; jobs only run while it's awake. |
| PostgreSQL 17 | `ayoungvest-db` | Free: 1 GB, **expires 30 days after creation** (see §5). Internal access only (`ipAllowList: []`). |
| Key Value (Redis) | `ayoungvest-redis` | Free: 25 MB, in memory only (lost on restart; the outbox can rebuild important jobs, D-178). `maxmemoryPolicy: noeviction` (BullMQ). Internal access only. |

Health checks: Render checks `GET /api/v1/health/live` (process alive). `GET /api/v1/health` reports `db` and `redis` as `ok`/`down` (200/503) for monitoring (D-179).

**Before any real users** (R1 pilot / P1.14): the move to Yegara shared cPanel hosting (D-616, D-618). Present a cost estimate to the founder first (D-178/D-189 revisit trigger).

## 2. Deploys and migrations

- A merge to `main` deploys after all GitHub checks pass (`autoDeployTrigger: checksPass`). Blueprint changes (new resources, env vars) sync from `render.yaml`.
- The API starts with `npm run start:release -w @ayoungvest/api` (`apps/api/scripts/start-release.mjs`):
  1. `prisma migrate deploy` applies pending migrations. Logs list migration names only.
  2. If a migration fails, the process exits with an error naming the failed migration and never serves a half-migrated database. The new deploy fails its health check, and Render keeps the previous version serving.
  3. Then the API starts.
- **Migrations must be backward-compatible** (add first, remove later): if a deploy fails after its migration ran, the previous version keeps serving on the new schema.
- The free plan has no pre-deploy step. Revisit when moving to a paid plan or running more than one API instance (D-189).

## 3. Pull-request previews (off since D-421)

**Off** (`previews.generation: off`, D-421): on the free plan every preview is one more free web service drawing on the workspace's 750 free instance hours a month, and the monitor (`ops/monitor/README.md`, formerly the keep-alive) needs about 744 of them for the live API. If Render runs out, it suspends every free service until the 1st. Turning them back on needs the founder's decision, normally after the API moves to a paid plan. CI's jobs (unit, integration, e2e) still run on every PR.

What follows is how previews behave when they're on. A preview **copies all env vars of the live service**, including the database URL and secrets. Render sets `IS_PULL_REQUEST=true` on previews, and the API then:

- replaces the database, Redis, S3, SMTP/Resend and Sentry settings with obvious placeholders;
- replaces `SESSION_SECRET` and `RATE_LIMIT_PEPPER` with fresh random values (never logged);
- skips migrations and doesn't start job workers;
- logs `preview mode: data services disabled`.

So a preview **never touches live data, never sends real email and never uses live storage**. Expected preview results: `/api/v1/health/live` → 200; `/api/v1/health` → 503 with `db` and `redis` `down`. Database code is covered by CI's integration job.

If previews ever need real checks, present a shared preview database (about $6/month) to the founder first (D-189 revisit trigger).

**Existing previews keep the settings they were created with.** After changing a setting, open a fresh PR or update the preview service (see `local-dev.md` §7).

## 4. Environment variables

| Variable | Source on Render | Notes |
|---|---|---|
| `DATABASE_URL`, `MIGRATION_DATABASE_URL` | `sync: false`, set by the founder (Supabase, D-386) | The app's pooler URL and the owner's session URL |
| `REDIS_URL` | `fromService: ayoungvest-redis` | |
| `SESSION_SECRET`, `RATE_LIMIT_PEPPER`, `IP_HASH_SALT` | `generateValue: true` (Render generates and hides them) | Secrets in prep PRs always use `generateValue` (D-182) |
| `PSEUDONYM_SECRET`, `WEB_PROXY_SECRETS` | `sync: false`, set by the founder | D-517, D-416 |
| `APP_ENV` | `preview` | Allows placeholders. Becomes `production` in its own PR after `production-services.md` §1–§6 (D-592); production requires Resend and `SENTRY_DSN` and refuses placeholders. |
| `NODE_ENV`, `LOG_LEVEL`, `JOB_TICK`, `TRUST_PROXY`, `S3_FORCE_PATH_STYLE` | values in `render.yaml` | `TRUST_PROXY=1` (Render's load balancer), see §6 |
| `S3_*` (the rest) | `sync: false`, set by the founder (`production-services.md` §4) | Placeholders until then: uploads fail with "storage not configured" |
| `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM` | `sync: false`, set by the founder (`production-services.md` §2) | Placeholders until then: sending fails with "email not configured". `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` are deleted by hand when switching to Resend |
| `SENTRY_DSN` | `sync: false`, set by the founder (`production-services.md` §5) | Error reporting off until then; required in production |

`sync: false` values are never overwritten by a Blueprint sync, and variables `render.yaml` no
longer lists stay in the dashboard until deleted by hand.
| `RATE_LIMIT_OVERRIDES` | optional, set in the dashboard if needed | JSON, validated at boot; overridden policies are logged (D-188) |

A missing or invalid required variable stops the API at boot with a readable message naming it (visible in the Render logs).

**Never paste secrets into chat, commits or `render.yaml`.** The founder sets real secrets in the Render dashboard (Environment tab).

## 5. Free Postgres expiry and recreate

The free database expires **30 days after creation**, and Render deletes it 14 days later.

- Expiry date: **recorded in the S12 notes when the database is created.** Reminder: 7 days before (decision log revisit trigger).
- To recreate (or upgrade instead):
  1. In the Render dashboard, delete or upgrade `ayoungvest-db`. Upgrading keeps the data; recreating loses it, which is acceptable only while there are no real users.
  2. If recreated, re-sync the Blueprint (or let the next deploy create it).
  3. The next API start applies all migrations automatically (§2).
  4. Seed synthetic data. There is no seed script yet; P1.1 adds one (`npm run db:seed`).
  5. Check `GET /api/v1/health` → `db: ok`, then record the new expiry date in the S12 notes and the reminder.

## 6. TRUST_PROXY verification (D-190, D-596)

`TRUST_PROXY=1` assumes exactly one proxy (Render's load balancer) between the client and the API. It matters for direct calls to the API; the web relay sends the visitor's IP in its own header with a shared secret (D-416). Verify it after each topology change (S12, the M0.3 Vercel rewrite, and P1.14-S03):

1. Claude sends two requests to the live API from one network and gives the founder their request IDs (each answer's `X-Request-Id`):

   ```sh
   curl -sI https://ayoungvest-api.onrender.com/api/v1/health/live | grep -i x-request-id
   curl -sI -H 'X-Forwarded-For: 203.0.113.99' https://ayoungvest-api.onrender.com/api/v1/health/live | grep -i x-request-id
   ```

2. The founder finds the two `request completed` lines in **Render → `ayoungvest-api` → Logs** (search for each request ID) and sends back `clientIp` and `xffCount` from each. Raw IP headers are never logged; `clientIp` has its last part zeroed.
3. Expected: the plain request shows `xffCount: 1`; the second shows `xffCount: 2` (or `1`, if Render drops a caller's own header). What decides it: **both show the same `clientIp`, and neither shows `203.0.113.0`** (a made-up address a caller can't make the API believe). If not, **stop and ask** before changing `TRUST_PROXY`. Record the result as a D-number.

## 7. External accounts (set up before P1.1)

Before P1.1 starts, set these up (the founder does it; secrets go only into the Render dashboard). Each step ends with a check.

### Cloudflare R2 (file storage)

1. Cloudflare dashboard → R2 → enable R2 (the free tier covers 10 GB).
2. Create bucket `av-public` (location hint Europe). Under Settings → Public access, connect a custom domain or enable the `r2.dev` URL. This is `S3_PUBLIC_BASE_URL`.
3. Create bucket `av-private` and keep it private.
4. R2 → Manage API tokens → create a token with **Object Read & Write** on these two buckets only. Note the Access Key ID, the Secret Access Key and the S3 endpoint (`https://<account-id>.r2.cloudflarestorage.com`).
5. Render → `ayoungvest-api` → Environment: set `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_PUBLIC=av-public`, `S3_BUCKET_PRIVATE=av-private`, `S3_PUBLIC_BASE_URL`, `S3_REGION=auto`, `S3_FORCE_PATH_STYLE=false`. Save; Render redeploys.
6. Check: the storage contract test passes against R2 (to be run with the founder).

### Resend (email)

1. Create a Resend account, then Domains → add the sending domain and add its DNS records (SPF/DKIM) at the DNS provider; wait for "Verified".
2. API Keys → create a key with "Sending access" for that domain.
3. Render: set `MAIL_PROVIDER=resend`, `RESEND_API_KEY`, `MAIL_FROM=AyoungVest <no-reply@<domain>>`. Save.
4. Check: an `email.send` test job delivers to the founder's inbox.

### Sentry (error tracking)

1. Create a Sentry project (platform Node.js, EU data region if offered).
2. Copy the DSN.
3. Render: set `SENTRY_DSN`. Save.
4. Check: the real-account test event (M0.4-S11 / P1.14 checklists) shows up, with no email addresses or IPs.

Then set `APP_ENV=production` (placeholders are refused from then on) and check `/api/v1/health` → 200.

## 8. Web app on Cloudflare Pages and the same-site `/api` relay (D-414, D-416)

The browser always calls `/api/*` on the web app's own origin, so session cookies stay first-party (plan §1.6).

- **Local:** the Vite dev and preview servers forward `/api` to the API on `http://localhost:3000` (`apps/web/vite.config.ts`). Start the API (`npm run dev:api -w @ayoungvest/api`) and the web app (`npm run dev -w @ayoungvest/web`); `http://localhost:5173/api/v1/health/live` answers from the API.
- **Hosted: Cloudflare Pages (Free), production only.** Automatic preview deployments are off (D-414), so no preview reaches the live API (D-189). Per-PR previews come later, through GitHub Actions.
  - **Pages Functions** live in `functions/` at the repository root, the project's root directory. The logic is in `apps/web/edge/edge.ts`, with unit tests:
    - `functions/api/[[path]].ts` relays `/api/*` to `API_ORIGIN`, with the method, headers (cookies included) and body. Redirects are passed back, not followed, and answers are sent with `Cache-Control: no-store` unless the API set one. With no origin configured, it answers 502 with the error envelope (`UPSTREAM_UNAVAILABLE`).
    - `functions/u/[id].ts` and `functions/projects/[id].ts` add the link-preview tags for public profiles and Public summary projects, and `noindex` for everything else. Other single-segment project paths (`/projects/new`, `/projects/mine`) go to the app.
  - `apps/web/public/_routes.json` runs Functions only for `/api/*`, `/u/*` and `/projects/*`. Everything else is a static file, which is free and doesn't count towards the 100,000 Function requests a day. Unknown paths get the app (Pages' default single-page fallback).
  - **Visitor IP (D-196):** the relay sends `X-AV-Proxy-Secret` (the Pages variable `WEB_PROXY_SECRET`) and `X-AV-Client-IP` (from Cloudflare's `CF-Connecting-IP`).
    - The API uses that IP only when the secret matches one of `WEB_PROXY_SECRETS` (constant-time). It removes both headers before anything logs them.
    - Without a match, Render's own chain (`TRUST_PROXY`) decides, as before. A browser's own copies of these headers are dropped by the relay.
    - **Rotation:** add the new secret to Render's `WEB_PROXY_SECRETS` (`new,old`), deploy, change the Pages variable, then remove the old one.
  - **Settings** (server-side only, never `VITE_*`):

    | Where | Key | Value |
    |---|---|---|
    | Cloudflare Pages → Settings → Variables (production, encrypted) | `API_ORIGIN` | `https://ayoungvest-api.onrender.com` |
    | Cloudflare Pages (encrypted) | `WEB_PROXY_SECRET` | a generated secret of 40+ characters, from Bitwarden |
    | Render → ayoungvest-api → Environment | `WEB_PROXY_SECRETS` | the same secret |
    | Render → ayoungvest-api → Environment | `APP_ORIGIN` | `https://<project>.pages.dev` |

  - **Build settings** (Cloudflare Pages → the project → Settings → Build): root directory empty (the repository root), build command `npm run build -w @ayoungvest/shared && npm run build -w @ayoungvest/web`, output directory `apps/web/dist`. Node comes from `.nvmrc`. Dependencies are installed by Pages; check the first build log that it ran `npm ci` at the root.
- **After the first deploy, verify:**
  1. `https://<project>.pages.dev/api/v1/health` returns the API's health JSON, version included.
  2. After signing in, the session cookie is listed under the pages.dev origin, not the API's.
  3. The API's request log for that sign-in shows a shortened visitor IP, not a Render or Cloudflare address.
  4. `/u/<id>` of a public profile has its `og:title` in the page source; `/projects/new` opens the app.
- **Options compared:** `docs/hosting/web-hosting-comparison.md`.

## 9. Service worker (PWA) and its kill switch (PM0.3-S09, D-205)

**What it does:**
- The web app's service worker caches **only the static app shell**: the built JS, CSS, HTML and icons. The Ethiopic font is left out, so it still loads only when needed (plan M0.3 T4). It never caches `/api/*` or any user data: no runtime caching, and `/api/` is excluded from the offline fallback.
- It registers only in production builds. Dev builds have none, and test builds have one only when a browser test opens a page with `?sw=1`.
- After a deploy, an open tab shows "A new version of AyoungVest is available" with Reload and Later. Nothing reloads without the user's choice.

**Installing:**
- Chrome and Android offer "Install app".
- iOS Safari has no install prompt: use **Share → Add to Home Screen**. The manifest and `apple-touch-icon` apply.
- A first visit while offline shows the browser's own offline page, because no service worker is installed yet.

**Kill switch: when a bad service worker is stuck on users' devices.** Use it if a deployed version keeps serving a broken shell, e.g. users stay on an old build even after Reload.
1. Set `PWA_KILL_SWITCH=true` in the hosting provider's **build** environment and redeploy the web app.
   - That build ships a *self-destroying* service worker (`vite-plugin-pwa` `selfDestroying`).
   - When a browser next checks for an update (on the next visit or navigation, and at least every 24 hours), it installs that worker. The worker unregisters itself, deletes its caches and reloads open pages from the network.
   - The app keeps working, just without offline support.
2. Check:
   - **Locally first:** in a browser's DevTools → Application → Service workers, no worker is registered after a reload, and Cache Storage is empty.
   - **Then on the live site,** the same check.
3. Fix the underlying problem. Keep the kill switch on for at least two weeks, so devices that open the app rarely also pick it up.
4. Then remove `PWA_KILL_SWITCH` (or set it to `false`) and redeploy to turn the service worker back on.

**When web hosting is set up:** serve `sw.js` with `Cache-Control: no-cache` (browsers already skip the HTTP cache for the worker script, but a CDN cache could still hold an old one), so a fix or the kill switch reaches users on their next visit.

**Test the kill switch before relying on it.** Build locally with `PWA_KILL_SWITCH=true npm run build -w @ayoungvest/web`: the generated `dist/sw.js` must contain the self-unregister code and no precache list.

## 10. Reference data seed (PP1.1-S01)

- **What:** `npm run db:seed -w @ayoungvest/api` inserts reference data every environment needs. Today that's the published legal documents (version 0 drafts of the Terms, Privacy Notice, Code of Conduct and IP Notice).
- **When:** after migrations, on each deploy that adds seed data. It's idempotent: existing rows and their publication dates are left alone.
- **Render:** Shell tab of `ayoungvest-api` → `npm run db:seed -w @ayoungvest/api`. Running it from the start command is a later decision.
- **Legal versions (D-229):** v0 rows exist everywhere, but the web app shows v0 drafts only in dev and test builds. Production shows "Page not found" for a legal page until a v1 row and its Markdown file are published, and public sign-up waits for v1.


## 11. Operator commands (PP1.2-S02)

Run in the API service's shell (Render dashboard → Shell), which has the service's environment:

- **First admin:** after the founder's own account has signed up and confirmed its email,
  `npm run admin:create -w @ayoungvest/api -- --email <email>`. It refuses a missing, unverified or
  already-admin account, and is audited as `system` ("bootstrap first admin"). Further role
  changes go through the admin console (re-authentication and a reason required).
- **Dead-lettered outbox events:** `npm run outbox:status -w @ayoungvest/api` counts them; after
  fixing the cause, `npm run outbox:requeue -w @ayoungvest/api -- --id <event id> --reason "<why>"`
  (or `--all-dead`, at most 500 per run) resets them and writes an audit entry. Never update
  `outbox_events` by hand on a hosted database.
- Both write to the audit log (`docs/runbooks/audit-log.md`).
