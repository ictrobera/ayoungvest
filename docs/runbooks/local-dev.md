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
| `mailpit` (v1.31.5) | Captures all outgoing email | SMTP `localhost:1025`, UI <http://localhost:8025> | none |

Uploaded files need no service: the API keeps them in a folder on disk, as on Yegara (`STORAGE_DIR`,
`apps/api/.storage` with `.env.example`'s value; gitignored), and serves them under
`/api/v1/files` (PP1.14-Y1; the only storage since Y11, D-684). Delete the folder to start over.
Integration tests use a fresh temporary folder for each test file, the browser tests one under the
system's temp folder.

Port clash with something already running? Override the host port with an environment variable before `docker compose up`, for example `$env:POSTGRES_PORT=5433` (PowerShell) or `POSTGRES_PORT=5433 docker compose up -d --wait` (Git Bash). Available: `POSTGRES_PORT`, `MAIL_SMTP_PORT`, `MAILPIT_UI_PORT`. Update the matching URL in `apps/api/.env`.

## 4. Checking the services

```powershell
docker compose ps -a                                         # both services "healthy"
docker compose exec postgres psql -U ayoungvest -lqt         # lists ayoungvest and ayoungvest_test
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
- **Containers left from before Y11** (`mysql`, `rustfs`, `storage-init`, `redis`): `docker compose up -d --wait --remove-orphans` stops and removes them; `docker volume rm ayoungvest_mysql-data ayoungvest_rustfs-data` frees their space.
- **`apps/api/.env` from before Y11** still has `S3_*`, `MAIL_PROVIDER` and `MYSQL_*` lines: they are ignored, but the API now needs `STORAGE_DIR` and `STORAGE_URL_SECRET` (copy both from `.env.example`).

### Outbox (PM0.2-S08, D-180)

- **Status (read-only):** `npm run outbox:status -w @ayoungvest/api` prints `{"pending":…,"dead":…}`. Pending events wait for delivery or a retry; dead events failed 10 times and are no longer retried. The dispatcher also logs `outbox event dead-lettered` (with the current count) at `warn`, and `outbox has dead-lettered events` at most hourly while any exist.
- **Requeue dead-lettered events (PP1.2-S02, D-180, D-252):** check `last_error` first and fix the cause, then run `npm run outbox:requeue -w @ayoungvest/api -- --id <event id> --reason "<why>"` (or `--all-dead` instead of `--id`, at most 500 events per run). It resets the events for delivery and writes one audit entry (`outbox.events.requeue`, actor `system`, the event ids). Use it everywhere, including hosted databases; don't change `outbox_events` by hand.
- **First admin (PP1.2-S02, T7):** sign up and confirm the email, then `npm run admin:create -w @ayoungvest/api -- --email <email>`. Audited as `system` ("bootstrap first admin"); further roles are changed in the admin console.

## 7. Previews and branch protection

### Previews

There are none: the site runs only on Yegara (Y11, D-684), and a change is tried locally and in the
release rehearsal (`tools/release/rehearse.mjs`) before it goes live.

### Branch protection — deferred (D-155)

GitHub Free doesn't allow branch protection or rulesets on private repositories. Until then the working rule is: one branch per slice (`slice/<slice-id>`), a pull request, all CI checks green, and founder approval before merge; no direct pushes to `main` except an agreed docs commit bundled with a slice merge. **Before a second developer or contractor gets write access:** upgrade to GitHub Pro (or Team) and enable protection on `main` (pull request required, the 10 CI checks required — `install`, `lint`, `typecheck`, `depcruise`, `unit`, `build`, `integration`, `e2e`, `gitleaks`, `vite-env` — no force pushes, no deletion).

## 8. Logs

The API writes one JSON object per line to stdout (pino). To read them comfortably in a terminal: `npm run dev -w @ayoungvest/api | npx pino-pretty` (pino-pretty is not a project dependency).

- Every request has an `X-Request-Id` (yours, if valid, or a generated UUID); the request log line carries it as `reqId`.
- Never logged: request/response bodies, query strings, cookies, `Authorization`, CSRF tokens, passwords, tokens, email fields, message contents (D-168). Email-like text in messages is replaced by `[email]`; IP addresses are shortened (IPv4 /24, IPv6 /48); the user ID is logged once sessions exist (P1.1).
- **Retention (D-170):** policy is 30 days (or the counsel-approved value) where logs are stored. On Yegara the API's log is a file of at most 10 MB plus one older file (`LOG_FILE`, D-683), so it keeps as many days as fit in that.

## 9. Component gallery (PM0.3-S11, D-209)

- **Open it:** `npm run dev -w @ayoungvest/web`, then <http://localhost:5173/dev/components>. It shows every shared primitive (variants, sizes, disabled and error states), the loading, empty and error states, `QueryBoundary` in each state, the navigation pieces and an Ethiopic sample. Theme and `en`/`en-XA` switches are in its header.
- **Dev and test builds only.** Production builds have no `/dev` route and no gallery code; the CI prod-bundle scan fails if the markers `__AV_DEV_ONLY__` or `dev/components` appear. The browser tests run the accessibility scan on it in light and dark mode.
- **Labels are developer text:** not translated and not public text (D-209).
- **When you add a shared component**, add it to the matching section in `apps/web/src/dev/sections/` and give it a doc comment (`/** … */`).
- **Not yet in it:** colour tokens, type scale and spacing ("Foundations"). PM0.4-S44–S46 add them with the final palette and typography.
