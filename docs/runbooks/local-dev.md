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
npm run dev
```

`docker compose up -d --wait` returns when every service is healthy. The first run downloads the images and can take several minutes.

Then open:

- Web app: <http://localhost:5173> — shows the "AyoungVest" placeholder page.
- API health: <http://localhost:3000/api/v1/health> — returns `{"data":{"status":"ok"}}`.

Stop the apps with `Ctrl+C`. Stop the services with `docker compose down` (or `npm run infra:down`); data is kept in Docker volumes.

## 3. Services and ports

All ports are bound to `127.0.0.1` only, so other devices on your network can't reach them. The credentials are **local Docker only** and must never be used anywhere else (D-151).

| Service | Purpose | Address | Credentials |
|---|---|---|---|
| `postgres` (17.11) | Databases `ayoungvest` (dev) and `ayoungvest_test` (integration tests) | `localhost:5432` | user `ayoungvest`, password `ayoungvest` |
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
