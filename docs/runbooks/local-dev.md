# Local development runbook

How to get AyoungVest running on your machine (PM0.1-S03). Windows commands are shown for PowerShell; they also work in Git Bash unless noted.

## 1. Prerequisites

| Tool | Version | Check |
|---|---|---|
| Node.js | 24 LTS (see `.nvmrc`) | `node -v` → `v24.x` |
| npm | comes with Node 24 | `npm -v` |
| Git | any recent | `git --version` |
| Docker Desktop | with the engine running | `docker run --rm hello-world` |

## 2. First-time setup

```powershell
git clone <repository-url> ayoung_vest
cd ayoung_vest
npm ci
Copy-Item .env.example apps/api/.env     # Git Bash: cp .env.example apps/api/.env
docker compose up -d --wait              # or: npm run infra:up
npm run db:roles -w @ayoungvest/api       # restricted app role app_user (PP1.2-S01, D-251)
npm run db:roles:test -w @ayoungvest/api  # the same on the test database
npm run db:migrate -w @ayoungvest/api
npm run dev
```

The app connects as `app_user`, which may read and write ordinary tables but can never change or delete audit-log rows; migrations and `db:roles` connect as the owner (`MIGRATION_DATABASE_URL`). Both `db:roles` commands are safe to repeat. An older `apps/api/.env` without the `MIGRATION_` lines keeps working with one role, but then the audit append-only test fails: copy the four database lines from `.env.example`.

`docker compose up -d --wait` returns when every service is healthy. The first run downloads the images and can take several minutes.

Then open:

- Web app: <http://localhost:5173> — shows the "AyoungVest" placeholder page.
- API health: <http://localhost:3000/api/v1/health> — returns `{"data":{"status":"ok"}}`.

Stop the apps with `Ctrl+C`. Stop the services with `docker compose down` (or `npm run infra:down`); data is kept in Docker volumes.

## 3. Services and ports

All ports are bound to `127.0.0.1` only, so other devices on your network can't reach them. The credentials are **local Docker only** and must never be used anywhere else (D-151).

| Service | Purpose | Address | Credentials |
|---|---|---|---|
| `postgres` (17.11) | Databases `ayoungvest` (dev) and `ayoungvest_test` (integration tests) | `localhost:5433` (D-388: 5432 is left to any PostgreSQL installed on the machine) | owner `ayoungvest` / `ayoungvest`; app role `app_user` / `ayoungvest` (created by `db:roles`) |
| `redis` (7.4.11) | Cache, rate limits, job queues | `localhost:6379` | none |
| `rustfs` (1.0.1) | S3-compatible object storage (replaces MinIO, D-150) | API `localhost:9000`, console <http://localhost:9001/rustfs/console/> | access key `ayoungvest-local`, secret `ayoungvest-local-secret` |
| `storage-init` | One-shot: creates buckets `av-public` (anonymous read) and `av-private` (private), then exits 0 | — | — |
| `mailpit` (v1.31.5) | Captures all outgoing email | SMTP `localhost:1025`, UI <http://localhost:8025> | none |

Port clash with something already running? Override the host port with an environment variable before `docker compose up`, for example `$env:POSTGRES_PORT=5433` (PowerShell) or `POSTGRES_PORT=5433 docker compose up -d --wait` (Git Bash). Available: `POSTGRES_PORT`, `REDIS_PORT`, `S3_PORT`, `S3_CONSOLE_PORT`, `MAIL_SMTP_PORT`, `MAILPIT_UI_PORT`. Update the matching URL in `apps/api/.env`.

## 4. Checking the services

```powershell
docker compose ps -a                                         # long-running services "healthy"; storage-init "Exited (0)"
docker compose exec postgres psql -U ayoungvest -lqt         # lists ayoungvest and ayoungvest_test
docker compose exec redis redis-cli ping                     # PONG
curl.exe -s -o NUL -w "%{http_code}" http://localhost:9000/av-public/missing.txt   # 404 (public bucket, no such key)
curl.exe -s -o NUL -w "%{http_code}" http://localhost:9000/av-private/x            # 403 (private bucket)
```

## 5. Resetting

The test database is created only when the Postgres volume is first initialized. To start from scratch (deletes all local data):

```powershell
docker compose down -v
docker compose up -d --wait        # or: npm run infra:reset
```

## 6. Troubleshooting

- **`docker` not found / cannot connect:** start Docker Desktop and wait until it says the engine is running.
- **A service stays "starting" or "unhealthy":** `docker compose logs <service>`.
- **`storage-init` failed:** `docker compose logs storage-init`, then re-run `docker compose up -d --wait` (it's idempotent).
- **Bucket names change:** update both `docker-compose.yml` (`storage-init`) and `.env.example` (`S3_BUCKET_*`).
- **Fallback storage:** if RustFS can't be used, SeaweedFS is the documented fallback (D-150).

### Outbox (PM0.2-S08, D-180)

- **Status (read-only):** `npm run outbox:status -w @ayoungvest/api` prints `{"pending":…,"dead":…}`. Pending events wait for delivery or a retry; dead events failed 10 times and are no longer retried. The dispatcher also logs `outbox event dead-lettered` (with the current count) at `warn`, and `outbox has dead-lettered events` at most hourly while any exist.
- **Requeue dead-lettered events (PP1.2-S02, D-180, D-252):** check `last_error` first and fix the cause, then run `npm run outbox:requeue -w @ayoungvest/api -- --id <event id> --reason "<why>"` (or `--all-dead` instead of `--id`, at most 500 events per run). It resets the events for delivery and writes one audit entry (`outbox.events.requeue`, actor `system`, the event ids). Use it everywhere, including hosted databases; don't change `outbox_events` by hand.
- **First admin (PP1.2-S02, T7):** sign up and confirm the email, then `npm run admin:create -w @ayoungvest/api -- --email <email>`. Audited as `system` ("bootstrap first admin"); further roles are changed in the admin console.

## 7. Previews and branch protection

### API previews on Render (D-157)

`render.yaml` (Blueprint) defines the `ayoungvest-api` web service: free plan, region Frankfurt (EU), build `npm ci && npm run build -w @ayoungvest/shared -w @ayoungvest/api`, start `npm run start -w @ayoungvest/api`, health check `/api/v1/health/live` (liveness only, D-179; `/api/v1/health` reports database and Redis status and returns 503 when one is down), deploys of `main` only after GitHub checks pass (`autoDeployTrigger: checksPass`), and automatic pull-request previews.

One-time setup (founder, in the Render dashboard):

1. Sign up at <https://dashboard.render.com> (GitHub sign-in is fine).
2. **Connect GitHub with access to the `ayoungvest` repository only:** when GitHub asks where to install the Render app, choose your account, select **Only select repositories**, pick `ictrobera/ayoungvest`, and install.
3. **New → Blueprint**, choose `ictrobera/ayoungvest`, branch `main`. Render reads `render.yaml` and shows the `ayoungvest-api` service (free, Frankfurt). Click **Apply / Deploy Blueprint**.
4. Open the service → **Previews** tab and check that pull-request previews are **Automatic** (set by `previews.generation: automatic`).
5. Open the service URL `https://<service>.onrender.com/api/v1/health/live` → `{"data":{"status":"ok"}}`.

Every pull request then gets its own preview service with its own URL (linked from the PR); it's deleted when the PR is closed or merged.

**Rules for previews:**

- Synthetic or seed data only — never real user data — and no production secrets (none exist yet).
- Previews are disposable. Free instances sleep after 15 minutes without traffic and take about a minute to wake up; all free services share 750 instance hours per month. Render free databases, if used for previews later, expire 30 days after creation (14-day grace period, then deleted), are limited to 1 GB and one per workspace; free Key Value (Redis-compatible) doesn't persist data across restarts. Render says free instances must not be used for production.

#### Changing the health check path

PR previews use the **live service's** settings, and the Blueprint sync applies a changed `healthCheckPath` from `render.yaml` by redeploying the **currently live commit** first. So if one PR adds a new route and points `healthCheckPath` at it, the sync redeploys the old commit (which doesn't have the route yet) and that deploy fails ("Timed out … waiting for internal health check"); the next deploy with the new code then goes live. This happened on 2026-10-22 with PR #22 (`/api/v1/health/live`). Render keeps the previous version running, so nothing goes down, but in future do it in two PRs:

1. Add the new route and merge; confirm it answers on the live URL.
2. Change `healthCheckPath` in `render.yaml` and merge.

**Existing PR previews keep the settings they were created with.** A preview service copies the live service's settings (including the health check path) once, when its PR first gets a preview, and doesn't pick up later changes. After changing `healthCheckPath`, any PR whose preview was created before the change keeps checking the old path (on 2026-10-22, PR #21's preview kept checking `/api/v1/health` and failed). Fix: open a fresh PR from the same branch (close the old one with a link), or update the health check path on each existing preview service in the dashboard and redeploy it.

#### Adding a required environment variable (D-182)

Previews copy env vars from the live service, and the API refuses to start without a required variable. So: (1) a prep PR adds only an obviously fake placeholder to `render.yaml` (marked "replace in M0.2-S12"), merged once CI and its preview pass; (2) then the slice makes the variable required. A **secret** in a prep PR uses `generateValue: true` (Render generates it and hides it in the dashboard), never a placeholder. Real values and secrets never go in `render.yaml` (use `sync: false` or `generateValue` in M0.2-S12) and need the founder's explicit approval.

### Web previews on Vercel — deferred (D-156)

`apps/web/vercel.json` is ready (monorepo install from the repo root, builds shared then web, output `dist`, SPA fallback to `/index.html`) but no Vercel project is connected yet: Vercel's free Hobby plan is non-commercial only. Revisit before M0.3's Edge Middleware needs a real Vercel deployment or before showing previews to testers or partners — verify on the free Pro trial, then subscribe to Pro. Setup then: Vercel → **Add New → Project** → import `ictrobera/ayoungvest` → **Root Directory** `apps/web` (settings come from `vercel.json`).

### Branch protection — deferred (D-155)

GitHub Free doesn't allow branch protection or rulesets on private repositories. Until then the working rule is: one branch per slice (`slice/<slice-id>`), a pull request, all CI checks green, and founder approval before merge; no direct pushes to `main` except an agreed docs commit bundled with a slice merge. **Before a second developer or contractor gets write access:** upgrade to GitHub Pro (or Team) and enable protection on `main` (pull request required, the 10 CI checks required — `install`, `lint`, `typecheck`, `depcruise`, `unit`, `build`, `integration`, `e2e`, `gitleaks`, `vite-env` — no force pushes, no deletion).

## 8. Logs

The API writes one JSON object per line to stdout (pino). To read them comfortably in a terminal: `npm run dev -w @ayoungvest/api | npx pino-pretty` (pino-pretty is not a project dependency).

- Every request has an `X-Request-Id` (yours, if valid, or a generated UUID); the request log line carries it as `reqId`.
- Never logged: request/response bodies, query strings, cookies, `Authorization`, CSRF tokens, passwords, tokens, email fields, message contents (D-168). Email-like text in messages is replaced by `[email]`; IP addresses are shortened (IPv4 /24, IPv6 /48); the user ID is logged once sessions exist (P1.1).
- **Retention (D-170):** policy is 30 days (or the counsel-approved value) where logs are stored. Current gap: Render's Hobby plan keeps logs for 7 days (Pro 14, Scale/Enterprise 30); verified at the P1.14 release.

## 9. Component gallery (PM0.3-S11, D-209)

- **Open it:** `npm run dev -w @ayoungvest/web`, then <http://localhost:5173/dev/components>. It shows every shared primitive (variants, sizes, disabled and error states), the loading, empty and error states, `QueryBoundary` in each state, the navigation pieces and an Ethiopic sample. Theme and `en`/`en-XA` switches are in its header.
- **Dev and test builds only.** Production builds have no `/dev` route and no gallery code; the CI prod-bundle scan fails if the markers `__AV_DEV_ONLY__` or `dev/components` appear. The browser tests run the accessibility scan on it in light and dark mode.
- **Labels are developer text:** not translated and not public text (D-209).
- **When you add a shared component**, add it to the matching section in `apps/web/src/dev/sections/` and give it a doc comment (`/** … */`).
- **Not yet in it:** colour tokens, type scale and spacing ("Foundations"). PM0.4-S44–S46 add them with the final palette and typography.
