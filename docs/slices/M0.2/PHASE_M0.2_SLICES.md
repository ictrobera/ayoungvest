# Phase M0.2 — API foundation: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §4 "M0.2 — API foundation" (tasks T1–T13), with §1.1, §1.2, §1.4, §1.5, §1.6, §2.1, §2.2, §2.4, §2.6, §2.7 and §12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decomposition:** `docs/slices/M0.1/PHASE_M0.1_SLICES.md` (M0.1 is planned but **not built**; its slice specs are treated as the delivered baseline).
**Slice ID format:** `PM0.2-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase M0.2 scope summary

**Objective (from the plan):** a production-shaped API skeleton. It has validated config, structured logs, an error envelope, validation, a Prisma connection, Redis, a BullMQ worker, an outbox, storage, a mailer, rate limiting and the integration test harness. Feature modules plug into it without touching the plumbing.

**Current codebase:** there is none. `D:\ayoung_vest` contains only `docs/`. Every path below is a **proposed new file**, or a file created by an M0.1 slice (marked *existing (PM0.1-Sxx)*). Nothing in M0.2 depends on code beyond what the M0.1 slice specs deliver.

**What M0.2 inherits from M0.1** (contracts listed in M0.1 §8):

- npm workspaces, root scripts (`dev`, `build`, `test`, `test:int`, `db:migrate`, `db:seed`, `depcruise`, …), strict `tsconfig.base.json`, ESLint, Prettier and Vitest (PM0.1-S01).
- `apps/api` with `createApp()` in `src/app.ts`, `src/main.ts` listening on `$PORT`, an inline `GET /api/v1/health → {data:{status:'ok'}}`, and `start = node dist/main.js` (PM0.1-S02).
- Docker Compose services (`postgres:5432` with `ayoungvest` and `ayoungvest_test`, `redis:6379`, `minio:9000` with `av-public`/`av-private`, `mailpit:1025/8025`) and `.env.example` (PM0.1-S03).
- Layer rules R1–R4 enforced by `npm run depcruise`, including the `*.pg.ts` + `*.mysql.md` raw-SQL convention (PM0.1-S04).
- CI jobs `lint`, `typecheck`, `depcruise`, `unit`, `integration` (with postgres, redis, MinIO; empty-pass until now), `e2e`, `build`, `gitleaks`, `vite-env` (PM0.1-S05/S06).
- `render.yaml` with the `ayoungvest-api` web service and PR previews (PM0.1-S07).

**Requirements in scope.** Only IDs that exist in the Edited SRS are used (the M0.1 rule). Several of them still describe Supabase in the SRS text. They are read through the plan's founder decisions FD-3/FD-4 (plan §0.3), and the column "M0.2 reading" says how.

| SRS ID | Text (Edited SRS) | M0.2 reading (FD-3/FD-4) | M0.2 part |
|---|---|---|---|
| C-1 | "All access rules are enforced on the server through Row Level Security and server functions, never only in the interface." | Server-side enforcement in the API (policy checks, validation) | Validation middleware, domain error types, the error envelope and the `Actor` type. Session, CSRF and guards are **P1.1/P1.2** (your decision). |
| C-2 | "No secret keys (database service role, AI keys) may appear in client code." | Same | Secrets read only by the API's validated config. Render secrets are `sync: false`. |
| SEC-02 | "Secrets live only in server environment variables; no service-role or AI key ships in client code." | Same | Same as C-2, plus redaction of secrets in logs and error reports. |
| SEC-04 | "All inputs are validated on the server; rich text is sanitized; uploads are type- and size-checked." | Same | Zod `validate()` middleware, JSON body size limit and malformed-body handling. Uploads go to **P1.3** (your decision). Rich text is not accepted in R1–R2 (plan §2.4). |
| SEC-05 | "Rate limits apply to sign-in, sign-up, posting, comments, connection requests, messages, reports and AI use." | Same | Rate-limit infrastructure and the policy table. Attaching policies to routes happens in each feature phase. |
| MNT-02 | "Errors are tracked with alerts; logs exclude passwords, tokens and message contents." | Same | pino redaction, Sentry error capture. Alert rules are configured in M0.4 / P1.14. |
| COM-01 | "All traffic uses HTTPS with TLS 1.2 or higher." | Same | HSTS via helmet. TLS itself is terminated by the hosting platform. |
| SI-02 | "Supabase PostgreSQL — all application data …" | PostgreSQL via Prisma, kept portable (plan §0.3 FD-3, matrix row M0.2 T5) | Prisma setup, transaction runner, first migration. |
| SI-03 | "Supabase Storage — public bucket … and private bucket … with signed URLs" | S3-compatible storage with API-signed URLs | `Storage` port and S3 adapter. |
| SI-04 | "Supabase Edge Functions — notifications, moderation actions, rate limits, …" | Express API + BullMQ worker (matrix rows M0.2 T6, T7) | Redis, job queue, worker process, outbox. |
| SI-05 | "Transactional email provider — verification, password reset, digests, deadline alerts" | Same | `Mailer` port, SMTP and Resend adapters, template rendering. |
| SI-09 | "Error monitoring and analytics — error tracking and privacy-friendly product analytics …" | Same | Sentry error tracking. Analytics is P1.14 T18. |

The plan's M0.2 header lists C-1, C-2, SEC-04, SEC-05, MNT-02, COM-01, SI-03, SI-05 and SI-09. SI-02 and SI-04 are added because the plan's own traceability matrix (§11.2) assigns them to M0.2 T5, T6 and T7.

**Your scope decisions for this phase (2026-10-17):**

- Session middleware, CSRF, `requireAuth`, `requireVerified` and `requireRole` are **deferred to P1.1/P1.2**. M0.2 defines only the `Actor` type and `anonymousActor`.
- The upload middleware (multer + `file-type` + size cap) and image processing are **deferred to P1.3**. M0.2 delivers only the `Storage` port and adapter.
- M0.2 **owns** `packages/shared/locales/en/email.json` and a small server-side lookup, with no dependency on M0.3.
- M0.2 **includes** the Render worker service, managed PostgreSQL, Render Key Value (Redis) and env wiring in `render.yaml`.
- The outbox uses a **`locked_until` lease column** (a small deviation from the plan's data model).
- `GET /api/v1/health` returns **503 with per-check status** when a dependency is down.
- The `Cache` port is **excluded** until a phase needs it.
- Malformed JSON → **400 `INVALID_JSON`**. A body over the limit → **413 `PAYLOAD_TOO_LARGE`**.

**Phase dependants (not decomposed here):** P1.1 needs M0.2 (and M0.3). Every later API phase consumes the M0.2 contracts listed in §8.

**Out of scope for M0.2 (belongs to later phases):**

- Sessions, CSRF, auth guards and `req.actor` resolution (P1.1, P1.2).
- Upload middleware, magic-byte checks, `sharp` image processing (P1.3).
- Feature tables and migrations beyond `outbox_events` (P1.x).
- Email templates for verification and reset (P1.1 T11). M0.2 ships the rendering mechanism and layout strings only.
- The `Cache` port.
- Sentry alert rules, uptime monitoring, Plausible (M0.4 T5, P1.14 T18).
- The web app, i18n loader and `apps/web` API client (M0.3).
- Retention purge of dispatched outbox rows (P1.12 §5.2 job).
- Attaching rate-limit policies to feature routes (each feature phase; verified in P1.14 T8).

**Follow-ups carried from M0.1 (founder decisions, 2026-10-20):**
- **Typecheck test files:** M0.1 `typecheck` doesn't cover `*.test.ts(x)` (the build tsconfigs exclude them so they don't land in `dist/`). M0.2, which owns the Vitest config, adds test-file typechecking (e.g. a test tsconfig per workspace included in `npm run typecheck`).
- **`app.ts` exists already:** `createApp()` was created in M0.1 (D-148); M0.2 extends it to `createApp(container)`.
- **Storage contract test (D-150) — acceptance criterion of PM0.2-S09:** the `Storage` adapter gets a contract test — upload, download, public vs private access, signed URLs — run against the local RustFS service (not MinIO); code uses only the standard S3 API.
- **Refuse local credentials outside development (D-151) — acceptance criterion of PM0.2-S01:** `env.ts` makes the API refuse to start in staging or production if any local-only value from `.env.example` (e.g. `ayoungvest-local`, `ayoungvest-local-secret`, the local Postgres password) or `change-me` is configured, with a clear error.

---

## 2. Decomposition principles and LOC methodology

**Principles applied:**

1. **One feature per slice.** Each slice delivers one infrastructure capability that can be verified on its own, for example "the API refuses to start with bad config", "every response carries a request ID and logs are redacted", or "an event published in a transaction is delivered exactly once to its handler".
2. **Group by feature, not by layer.** A capability's port, adapter, container wiring and tests stay together. For example, the `Storage` port, the S3 adapter and its MinIO test form one slice.
3. **Shared foundations only where they are reused.** The error envelope (S03), persistence (S05) and the job runtime (S06) are separate slices because several later slices and every feature phase consume them.
4. **No artificial padding.** M0.2 is infrastructure, and most capabilities are compact. Slices under 300 LOC are justified in §9 instead of being merged into unrelated capabilities.
5. **TDD.** Every slice lists the tests to write first. Unit tests use Vitest with in-memory fakes. Integration tests use Vitest + Supertest against the real Docker / CI services (plan §2.6).

**LOC counting methodology** (same as M0.1):

- **Counted as production LOC:**
  - executable TypeScript under `apps/api/src/**` and `packages/shared/src/**`,
  - the Prisma schema (`schema.prisma`) and `prisma.config.ts`,
  - runtime and deployment configuration that is a deliverable of the slice: `package.json` changes, `.env.example`, `render.yaml`, CI workflow YAML,
  - runtime content files consumed by code (`packages/shared/locales/en/email.json`).
- **Excluded:**
  - tests (`*.test.ts`), test helpers under `apps/api/test/**`, and the Vitest configs (`vitest.config.ts`, `vitest.integration.config.ts`), which are test-only tooling,
  - generated SQL in `prisma/migrations/**` (produced by `prisma migrate dev`) and the generated Prisma client,
  - Markdown docs (runbooks, `*.mysql.md` notes),
  - comments and blank lines,
  - lockfiles.
- **All numbers are estimates.** No code exists yet. Actual LOC is measured at implementation time with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,migrations <changed paths>` (or `git diff --numstat` for modified files). Record it in the slice's "Actual LOC" field (§10 of each slice).

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PM0.2-S01 | Validated configuration and composition root | — (M0.1 baseline) | ~235 | `env.ts` parses and validates every variable. The API exits with a readable error on bad config. `container.ts`, `createApp(container)` and graceful shutdown exist. |
| PM0.2-S02 | Request tracing and redacted structured logging | S01 | ~125 | Every response has `X-Request-Id`. Logs are JSON (pino) with the §2.4 redaction paths. No bodies are logged. |
| PM0.2-S03 | Error envelope, request validation and error tracking | S02 | ~380 | Domain errors, shared error codes, `validate()` (422), JSON 404, `errorHandler` per §2.1 (with 400/413), response and cursor helpers, `Actor` type, Sentry reporter. |
| PM0.2-S04 | HTTP security baseline | S03 | ~70 | helmet (HSTS, `default-src 'none'`), CORS limited to `APP_ORIGIN` with credentials, 100 kb JSON limit, `trust proxy` from config. |
| PM0.2-S05 | Persistence foundation and integration test harness | S01, S02 | ~125 | Prisma schema and `0000_init` (`outbox_events` with `locked_until`), `PrismaTransactionRunner`, `newId()`, `Clock`, integration harness, and CI `prisma migrate deploy`. |
| PM0.2-S06 | Background job runtime and worker process | S02, S03 | ~225 | Redis connections, the BullMQ `JobQueue` adapter, the worker factory, the job registry and `src/worker.ts`. `npm run dev` runs the API and the worker. |
| PM0.2-S07 | Health check with dependency status and module registration | S03, S05, S06 | ~120 | `modules/health` with `register(container, router)`. `GET /api/v1/health` returns 200 with DB and Redis checks, or 503 when degraded. |
| PM0.2-S08 | Transactional outbox | S03, S05, S06 | ~200 | `EventPublisher.publish(tx, event)`, the typed event map, and the dispatcher with lease claim, retry and dead-letter after 10 attempts, running in the worker. |
| PM0.2-S09 | Object storage | S01, S03 | ~110 | `Storage` port and S3 adapter (`put`, `delete`, `getSignedUrl`, `publicUrl`), verified against MinIO. |
| PM0.2-S10 | Transactional email delivery | S03, S06 | ~240 | `Mailer` port, SMTP and Resend adapters, template rendering from `email.json`, the `email.send` job processor and the fake mailer. |
| PM0.2-S11 | Rate limiting | S03, S06 | ~165 | `rateLimit(policyName)` middleware with a Redis store, the §2.4 policy table, and the `RateLimiter` port with a Redis adapter. Returns 429 with `Retry-After`. |
| PM0.2-S12 | Render deployment for API, worker and data services | S05, S06, S07 | ~65 | `render.yaml` adds managed PostgreSQL, Key Value, the `ayoungvest-worker` service, a pre-deploy migration step and env wiring. |
| | **Total** | | **~2,060** | |

---

## 4. Detailed slice specifications

### PM0.2-S01 — Validated configuration and composition root

**1. Identity**
- **Feature:** the API reads all configuration once, through one Zod-validated `env.ts`. It refuses to start with a readable error when a variable is missing or invalid. A composition root (`container.ts`) builds the dependencies, `createApp(container)` receives them, and `main.ts` shuts down gracefully on `SIGTERM`/`SIGINT`.
- **Value:** misconfiguration fails at boot instead of at the first request. The container is the single place where later slices and phases plug in adapters (plan §1.3, §12 "files touched by several phases"). Secrets are read only on the server (C-2, SEC-02).

**2. Traceability**
- **SRS:** C-2, SEC-02 (secrets only in server env).
- **Plan tasks:** M0.2 T1. File table rows `src/config/env.ts`, `src/main.ts`, `src/container.ts`, `src/app.ts` (signature change).
- **Inherited acceptance:**
  - T1: "Unit test: missing `DATABASE_URL` throws with the variable named."
  - File table: "process exits with a readable error if invalid"; `main.ts` "Builds the container, starts HTTP, graceful shutdown".

**3. Scope**
- **Included:**
  - `src/config/env.ts`: a Zod schema with every variable in `.env.example` (PM0.1-S03): `DATABASE_URL`, `DATABASE_URL_TEST`, `REDIS_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_FORCE_PATH_STYLE`, `MAIL_PROVIDER`, `MAIL_SMTP_HOST`, `MAIL_SMTP_PORT`, `MAIL_FROM`, `APP_ORIGIN`, `API_ORIGIN`, `PORT`, `SESSION_SECRET`, `SESSION_COOKIE_NAME`, `SENTRY_DSN`. It adds `NODE_ENV` (`development | test | production`), `LOG_LEVEL` and `APP_VERSION`.
  - `loadConfig(source = process.env)`: parses once and returns a frozen, typed `Config`. On failure it throws `ConfigError`, whose message lists every invalid variable by name and reason, never by value.
  - Production-only refinements: `APP_ORIGIN` and `API_ORIGIN` must be `https://`, and `SESSION_SECRET` must be at least 32 characters.
  - `APP_VERSION` resolution: the `APP_VERSION` env var, else `RENDER_GIT_COMMIT` (set by Render), else `"dev"`.
  - `src/container.ts`: a `Container` type and `buildContainer(config)`. It holds only `config` in this slice; each later slice adds its adapter.
  - `src/shared/infrastructure/lifecycle.ts`: `Lifecycle` with `onShutdown(name, fn)` (run in reverse order) and `shutdown(timeoutMs = 10_000)`. Used by `main.ts` now and by `worker.ts` in S06.
  - `src/app.ts`: the signature becomes `createApp(container)`. The inline health route stays until S07.
  - `src/main.ts`: `loadConfig()` → `buildContainer()` → `createApp()` → `listen(PORT, '0.0.0.0')`. On `SIGTERM`/`SIGINT`: stop accepting connections, run the shutdown hooks, exit 0; exit 1 if the timeout is hit. A config error prints the message to stderr and exits 1.
  - `apps/api/vitest.config.ts` (unit config; test tooling, 0 LOC), as M0.1 A-1 expects.
  - Dev and start scripts load `apps/api/.env` with Node's built-in `--env-file-if-exists` (no `dotenv` dependency).
- **Excluded:**
  - Logging (S02): this slice keeps `console.error` only for the fatal config message, because no logger exists before config is valid.
  - Adapters (S05–S11).
  - Variables introduced by later slices (each adds its own: `TRUST_PROXY` in S04, `S3_PUBLIC_BASE_URL` in S09, `RESEND_API_KEY`, `MAIL_SMTP_USER`, `MAIL_SMTP_PASS` in S10).
- **Behavior after:**
  - `npm run dev` with a valid `apps/api/.env` starts the API as before.
  - Removing `DATABASE_URL` makes the API exit 1 with `Invalid configuration: DATABASE_URL — Required`.
  - `kill -TERM <pid>` stops the API cleanly within 10 s.
- **Edge cases:**
  - Several invalid variables → all are listed in one message.
  - Numeric and boolean strings are coerced (`PORT=3000`, `S3_FORCE_PATH_STYLE=true`). `"false"` must parse as `false` (do not use `z.coerce.boolean`, which treats any non-empty string as true).
  - Secret values must never appear in the error message.
  - `SENTRY_DSN` empty string is treated as unset.
  - A second `SIGTERM` during shutdown does not start a second shutdown.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/config/env.ts` | New | Schema, `loadConfig`, `ConfigError`, `Config` type | T1 |
| `apps/api/src/container.ts` | New | `Container` type; `buildContainer(config)` | Composition root (plan §1.3) |
| `apps/api/src/shared/infrastructure/lifecycle.ts` | New | Ordered shutdown hooks with timeout | Graceful shutdown for API now, worker in S06 |
| `apps/api/src/app.ts` | Existing (PM0.1-S02) | `createApp(container)` signature | Container injection |
| `apps/api/src/main.ts` | Existing (PM0.1-S02) | Rewritten bootstrap with config and shutdown | Plan file table |
| `apps/api/package.json` | Existing (PM0.1-S02) | `zod` dependency; `dev`/`start` with `--env-file-if-exists=.env` | Config loading |
| `.env.example` | Existing (PM0.1-S03) | Add `NODE_ENV`, `LOG_LEVEL`, `APP_VERSION` with comments | Env contract |
| `apps/api/vitest.config.ts` | New (test tooling, 0 LOC) | Unit test config (`src/**/*.test.ts`) | Unit tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/config/env.ts` | New | 110 |
| `apps/api/src/container.ts` | New | 20 |
| `apps/api/src/shared/infrastructure/lifecycle.ts` | New | 35 |
| `apps/api/src/app.ts` | Modified | 8 |
| `apps/api/src/main.ts` | Modified (rewrite) | 45 |
| `apps/api/package.json` | Modified | 8 |
| `.env.example` | Modified | 9 |
| `apps/api/vitest.config.ts` | New | 0 (test tooling) |
| **Total** | | **~235** |

**6. Implementation steps**
1. Add `apps/api/vitest.config.ts` (node environment, `include: ['src/**/*.test.ts']`).
2. Write `src/config/env.test.ts` (cases in §7). It fails because `env.ts` does not exist.
3. Implement `env.ts`:
   - one `z.object` with the variables above,
   - a `boolFromString` helper (`'true' | 'false' | '1' | '0'`),
   - `.superRefine` for the production-only rules,
   - `loadConfig(source)`, which uses `safeParse`, maps `error.issues` to `NAME — reason` lines and throws `ConfigError`,
   - `Object.freeze` on the result.
4. Implement `lifecycle.ts` and its unit test (hooks run in reverse order; a hook that throws does not stop the others; the timeout rejects).
5. Implement `container.ts` (`{ config, lifecycle }`).
6. Change `createApp()` to `createApp(container)`. Update the PM0.1-S02 `app.test.ts` to build a test container.
7. Rewrite `main.ts` as described in §3. Catch `ConfigError` at the top level, print to stderr and set exit code 1.
8. Update the `dev` script to `tsx watch --conditions=development --env-file-if-exists=.env src/main.ts` and `start` to `node --env-file-if-exists=.env dist/main.js`.
9. Add the new variables to `.env.example`.
10. Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run depcruise`.

**7. Testing plan**
- **Unit (`env.test.ts`):**
  - A complete valid source → typed config. `PORT` is a number and `S3_FORCE_PATH_STYLE` is a boolean.
  - Missing `DATABASE_URL` → throws, and the message contains `DATABASE_URL` (T1 acceptance).
  - Two missing variables → both are named in one message.
  - `S3_FORCE_PATH_STYLE=false` → `false`.
  - `NODE_ENV=production` with `APP_ORIGIN=http://…` → throws, naming `APP_ORIGIN`.
  - `NODE_ENV=production` with a 10-character `SESSION_SECRET` → throws. The secret value does not appear in the message.
  - `SENTRY_DSN=""` → `undefined`.
  - `APP_VERSION` falls back to `RENDER_GIT_COMMIT`, then to `"dev"`.
  - The returned object is frozen.
- **Unit (`lifecycle.test.ts`):** reverse order, error isolation, timeout.
- **Process-level check (manual, recorded in the PR):** start with `DATABASE_URL` removed → exit code 1 and the readable message.
- **Regression risk:** the M0.1 health test must still pass with `createApp(container)`.

**8. Acceptance criteria**
- With `DATABASE_URL` removed from `apps/api/.env`, `npm run dev -w @ayoungvest/api` exits 1 and prints a message naming `DATABASE_URL` and no secret values.
- With a valid `.env`, `curl localhost:3000/api/v1/health` still returns 200 `{"data":{"status":"ok"}}`.
- Sending `SIGTERM` to the running API makes it exit 0 within 10 s.
- **(D-151, required)** With `NODE_ENV=production` (and likewise staging), the API refuses to start, exits non-zero and names the offending variable (without printing its value) when any local-only value from `.env.example` (`ayoungvest-local`, `ayoungvest-local-secret`, the local Postgres password `ayoungvest`) or `change-me` is configured; unit tests cover each case. In development and test those values are accepted.
- `npm test`, `npm run typecheck`, `npm run lint` and `npm run depcruise` exit 0.

**9. Dependencies and integration**
- **Prerequisites:** M0.1 baseline (PM0.1-S01, S02, S03).
- **Contracts provided:**
  - `Config` type and `loadConfig(source)`.
  - `Container` and `buildContainer(config)`. Every later slice adds one field.
  - `Lifecycle.onShutdown(name, fn)`.
  - `createApp(container)`, used by tests and by the S05 harness.
- **Downstream:** every other M0.2 slice; P1.1+ (`container.ts` grows each phase).
- **Parallel:** no. It is the root of M0.2.
- **Unresolved:** none.

**10. Definition of done:** global DoD (plan §2.7), plus the acceptance criteria above. Actual LOC: **~290** (`env.ts` 148, `lifecycle.ts` 43, `main.ts` 50, `app.ts` 15, `container.ts` 12, `.env.example` +12, scripts/deps ~4, ESLint rule 2; tests excluded). Above the ~235 estimate because of the D-161/D-163 rules (APP_ENV, local-value refusal, value-free messages). Implemented 2026-10-21 on `slice/pm0.2-s01`.

**Founder decisions before implementation (2026-10-21)**
- **APP_ENV (D-161):** `development | test | preview | staging | production`, default `development`; `NODE_ENV` stays the Node flag. Render service + PR previews use `APP_ENV=preview`. All hosted environments (preview, staging, production) require `https://` `APP_ORIGIN`/`API_ORIGIN` and `SESSION_SECRET` ≥ 32 characters. Refusing local Docker values and `change-me` applies to staging and production; obviously fake placeholders like `preview-placeholder` are allowed in preview only. This replaces the slice text's "production-only refinements" keyed on `NODE_ENV`.
- **Render until S12 (D-162):** `render.yaml` sets `APP_ENV=preview`; `SESSION_SECRET` via Render `generateValue: true` (never committed); all other placeholders obviously fake and marked "replace in M0.2-S12". Before merging, prove the PR preview starts and `/api/v1/health` returns ok.
- **Required variables (D-163):** all `.env.example` variables except `DATABASE_URL_TEST` (only in test) and `SENTRY_DSN` (optional, empty = unset); `LOG_LEVEL` default `info`. Errors name missing/invalid variables and the expected format, never any value (not even partially); a unit test proves secrets never appear in error output.
- **Render previews copy env from the live service (checked 2026-10-21, render.com/docs/service-previews: "Preview instances copy all of their settings over from their base service when they're first created … This includes environment variables").** Founder decision: a separate **env-only PR first** on `slice/pm0.2-s01-env-prep` (D-164) adds the placeholder `envVars` to `render.yaml`; today's code ignores them. After approval and merge, confirm the live service is still Live and `/api/v1/health` returns ok, and confirm in the Render dashboard (or API) that `SESSION_SECRET` was generated and isn't visible in the repo. Then the S01 PR's preview copies the variables and the before-merge preview proof (D-162) can be done. **Env-prep PR #13** (render.yaml only): 10/10 checks; founder approved 2026-10-21; merged (`271e195`); Render redeployed `main` (GitHub deployment "main - ayoungvest-api": success) and `/api/v1/health` → 200.
- **Amended acceptance (founder, D-166):** with an invalid config, `npm start` (compiled, what Render runs) exits 1; `npm run dev` (watch mode) prints the same error plus "Fix your .env and save; dev will restart automatically." and keeps watching.

**Implementation notes (2026-10-21)**
- **`env.ts`:** one Zod schema (zod 4.6.7, added to `apps/api`) + a table of expected formats; error lines are built from that table (`NAME — missing|invalid|refused (expected …)`), never from Zod's messages (which can echo received values). Booleans accept `true/false/1/0`; ports are integers 1–65535; URLs are checked by protocol (`postgresql:`, `redis:/rediss:`, `http(s):`). `MAIL_PROVIDER` = `smtp | resend`; `LOG_LEVEL` = pino levels, default `info`. Local values refused in staging/production: anything containing `ayoungvest-local`, `change-me` or `preview-placeholder`, and a `DATABASE_URL(_TEST)` whose password is `ayoungvest`.
- **`Lifecycle`:** hooks run once in reverse order, a failing hook doesn't stop the others (reported in `failed`), `shutdown(timeoutMs)` rejects on timeout; a second call returns the same promise.
- **`main.ts`:** `loadConfig()` → `buildContainer()` → `createApp(container)` → `listen(PORT, '0.0.0.0')`; the HTTP server close is the first shutdown hook; SIGTERM/SIGINT → shutdown → exit 0 (1 on timeout); a repeated signal is ignored. Config errors print to stderr with exit code 1 (plus the D-166 dev hint under `npm run dev`).
- **Scripts:** `dev` = `tsx watch --conditions=development --env-file-if-exists=.env src/main.ts`; `start` = `node --env-file-if-exists=.env dist/main.js` (Node's built-in env-file loading, no dotenv).
- **ESLint (my choice):** `@typescript-eslint/no-unused-vars` with `argsIgnorePattern: '^_'`, so `createApp(_container)` can accept the container before any slice uses it.
- **Tests:** `env.test.ts` (28 incl. hosted/local-value cases and the value-leak test using random tokens checked in 4-character pieces), `lifecycle.test.ts` (4), `app.test.ts` updated to a test container (3), `main.process.test.ts` (config error → exit 1 with message, no value; SIGTERM → exit 0 within 10 s, runs on Linux/CI, skipped on Windows). Local: 38 passed, 1 skipped.
- **Manual checks (Windows):** with `DATABASE_URL` removed, `npm start` prints `Invalid configuration: - DATABASE_URL — missing (expected a postgresql:// URL)` and exits 1; `npm run dev` prints the same plus the restart hint; with a valid `.env`, `/api/v1/health` → 200.
- **PR #14 results:** all 10 CI checks pass; on Linux CI the process test "shuts down with exit 0 within 10 s on SIGTERM" passed (348 ms). First run: `gitleaks` flagged the deliberately random fake `SESSION_SECRET` in `main.process.test.ts` (generic-api-key) — fixed with a single-line `// gitleaks:allow` marker and an amended commit (force-with-lease on the PR branch only).
- **Render preview proof (D-162, before merge):** GitHub deployment "slice/pm0.2-s01 - ayoungvest-api PR #14" → `success`, <https://ayoungvest-api-pr-14.onrender.com>; `GET /api/v1/health` → **200** `{"data":{"status":"ok"}}` — the preview started with the strict config (`APP_ENV=preview` and placeholders copied from the live service).
- **Founder checks (2026-10-21):** Render dashboard — service Live, `SESSION_SECRET` generated and hidden, `APP_ENV=preview`, `NODE_ENV=production`, other values placeholders. PR #14 approved; merged into `main`.

---

### PM0.2-S02 — Request tracing and redacted structured logging

**1. Identity**
- **Feature:** every request gets a request ID (reused from a valid incoming `X-Request-Id`, otherwise generated) that is echoed in the response header and included in every log line for that request. The API logs JSON through pino, with the plan §2.4 redaction paths, and never logs request or response bodies.
- **Value:** MNT-02 ("logs exclude passwords, tokens and message contents"). Request IDs let support match a user's error report (S03 puts the ID in the error envelope) to the logs.

**2. Traceability**
- **SRS:** MNT-02 (log redaction); SEC-02 (no secrets in logs).
- **Plan tasks:** M0.2 T2 and T11.
- **Inherited acceptance:**
  - T2: "Unit test: logging `{ password: 'x', req: { headers: { cookie: 'c' } } }` outputs `[Redacted]`."
  - T11: "uses an incoming `X-Request-Id` or generates one, echoed in the response. pino-http uses it."
  - DoD: "Logs are JSON and redacted."

**3. Scope**
- **Included:**
  - `shared/infrastructure/logger.ts`: `createLogger(config)` returns a pino logger with `level = LOG_LEVEL`, `base: { service: 'api' | 'worker', version }`, ISO timestamps and `redact: { paths: REDACT_PATHS, censor: '[Redacted]' }`. `REDACT_PATHS` is exported for tests and contains:
    - `req.headers.cookie`, `req.headers.authorization`, `req.headers["x-csrf-token"]`, `res.headers["set-cookie"]`,
    - `password`, `*.password`, `*.*.password`, and the same three depths for `token`, `csrfToken`, `newPassword`,
    - `body.body` (messaging, plan §2.4) and `messages[*].content` (AI, plan §2.4).
  - `shared/http/middleware/request-id.ts`: accepts an incoming `X-Request-Id` only if it matches `^[A-Za-z0-9._-]{1,128}$`; otherwise generates `crypto.randomUUID()`. Sets `req.id` and the response header.
  - `shared/http/middleware/http-logger.ts`: `pino-http` with `genReqId: (req) => req.id`, request serializers limited to method, URL (without the query string), `remoteAddress` and the redacted headers; response serializer limited to status code. Log level: 5xx → `error`, 4xx → `warn`, otherwise `info`. No body serialization.
  - Wiring in `createApp` (request ID first, then the HTTP logger), `logger` in the container, and `main.ts` logging start-up and shutdown through the logger.
- **Excluded:**
  - Error capture and the error envelope (S03).
  - Sentry (S03).
  - Log shipping or retention configuration (hosting; P1.14).
  - Pretty printing in dev (would need `pino-pretty`, not in plan §1.2; developers can pipe to `npx pino-pretty` if they want).
- **Behavior after:**
  - `curl -i localhost:3000/api/v1/health` shows an `X-Request-Id` header.
  - The same request with `-H 'X-Request-Id: abc-123'` echoes `abc-123`.
  - The API's stdout is one JSON object per line, and each request log line contains `reqId`.
- **Edge cases:**
  - A header longer than 128 characters or with spaces or newlines (log injection) → replaced by a generated ID.
  - pino redact wildcards match exactly one level, so the explicit depth variants above are needed. The tests cover depths 0–2.
  - The query string can contain tokens (for example `?token=` on verification links in P1.1), so URLs are logged without the query string.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/infrastructure/logger.ts` | New | `createLogger`, `REDACT_PATHS`, `Logger` type | T2 |
| `apps/api/src/shared/http/middleware/request-id.ts` | New | ID validation or generation, header echo | T11 |
| `apps/api/src/shared/http/middleware/http-logger.ts` | New | pino-http with safe serializers | T11, MNT-02 |
| `apps/api/src/shared/http/types.d.ts` | New | Express `Request` augmentation (`id: string`) | Typing |
| `apps/api/src/app.ts` | Existing (S01) | Mount the two middlewares first | Wiring |
| `apps/api/src/container.ts` | Existing (S01) | Add `logger` | Wiring |
| `apps/api/src/main.ts` | Existing (S01) | Use the logger for lifecycle messages | Wiring |
| `apps/api/package.json` | Existing | `pino`, `pino-http` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/infrastructure/logger.ts` | New | 45 |
| `apps/api/src/shared/http/middleware/request-id.ts` | New | 20 |
| `apps/api/src/shared/http/middleware/http-logger.ts` | New | 35 |
| `apps/api/src/shared/http/types.d.ts` | New | 8 |
| `apps/api/src/app.ts` | Modified | 5 |
| `apps/api/src/container.ts` | Modified | 4 |
| `apps/api/src/main.ts` | Modified | 5 |
| `apps/api/package.json` | Modified | 3 |
| **Total** | | **~125** |

**6. Implementation steps**
1. Write `logger.test.ts` first. Create a logger that writes to an in-memory stream (`pino(options, stream)`). Assert on the parsed JSON lines (cases in §7).
2. Implement `logger.ts`. Export `createLogger(config, { service, destination? })` so tests can inject the stream.
3. Write `request-id.test.ts` (Supertest against a tiny Express app), then implement the middleware.
4. Implement `http-logger.ts`. Write a test that sends a request with a cookie, an authorization header and `?token=secret` and asserts that the captured log line has none of those values and has `reqId`.
5. Augment the Express `Request` type with `id`.
6. Wire everything in `createApp` and the container. Replace `console.info` in `main.ts`.
7. Run all checks.

**7. Testing plan**
- **Unit (`logger.test.ts`):**
  - `{ password: 'x', req: { headers: { cookie: 'c' } } }` → both values are `[Redacted]` (T2 acceptance).
  - `{ user: { password: 'x' } }` and `{ a: { b: { token: 't' } } }` → redacted.
  - `{ csrfToken: 'x' }`, `{ body: { body: 'secret message' } }` and `{ messages: [{ content: 'ai text' }] }` → redacted.
  - A non-sensitive field (`{ email: 'a@b.c' }`) stays visible. Email addresses are not secrets under MNT-02, but see risk R-6.
  - Output lines are valid JSON with `level`, `time`, `service` and `version`.
- **Unit (`request-id.test.ts`):** a valid incoming ID is echoed; a missing ID is generated (UUID format); a 129-character ID is replaced; an ID containing `\n` is replaced.
- **Unit (`http-logger.test.ts`):** cookie, authorization and query-string token are not in the log; a 500 response logs at `error`, a 404 at `warn`.
- **Regression risk:** a later route that logs `req.body` directly. Plan §2.4 forbids it; the redaction still covers the listed paths.

**8. Acceptance criteria**
- `curl -i localhost:3000/api/v1/health` returns an `X-Request-Id` header. Sending `X-Request-Id: abc-123` returns the same value.
- The API's stdout contains only JSON lines. The request log line includes `reqId` equal to the response header.
- A request with `Cookie: av_sid=secret` and `Authorization: Bearer secret` produces a log line in which neither `secret` value appears.
- The T2 unit test passes.

**9. Dependencies and integration**
- **Prerequisite:** S01 (config for `LOG_LEVEL` and `APP_VERSION`, container, `createApp(container)`).
- **Contracts provided:**
  - `Logger` and `createLogger(config, { service })`, also used by the worker (S06).
  - `req.id`, used by the error envelope (S03).
  - `REDACT_PATHS`. Later phases append paths here, not elsewhere.
- **Downstream:** S03 (requestId in errors), S05 (Prisma log routing), S06 (worker logger), all later slices.
- **Parallel:** no. S03 needs it.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~165** (logger 55, http-logger 57, request-id 16, types 10, app/container/main ~25, deps 2; tests excluded). Above the ~125 estimate because of D-168 (emails, shortened IPs, user ID, scrubbing). Implemented 2026-10-21 on `slice/pm0.2-s02`.

**Founder decisions before implementation (2026-10-21)**
- **Personal data in logs (D-168):** redact email fields (`email`, `*.email`, `*.*.email`); log IPs shortened (IPv4 last octet → 0, IPv6 → /48); log the internal user ID (not the email) when a user is known (`req.actor.userId`, from P1.1); scrub email-like strings from free-text fields (log messages, error messages) with a regex as a safety net. Counsel check PM0.4-S43.
- **Rate-limit IP keys (D-169):** recorded as a PM0.2-S11 acceptance criterion — peppered HMAC with its own rotatable pepper.
- **Log retention (D-170):** 30-day policy applied where logs are stored; P1.14 release-checklist item; runbook notes Render Hobby keeps 7 days (Pro 14, Scale/Enterprise 30 — render.com/docs/logging).

**Implementation notes (2026-10-21)**
- **Versions:** pino 10.4.0 (2026-10-02), pino-http 11.0.0 (2025-10-04; requires pino ^10). npm audit: 0 vulnerabilities.
- **`logger.ts`:** `createLogger(config, { service, destination? })`, ISO timestamps, `base: { service, version }`, `redact` with `REDACT_PATHS` (plan paths at depths 0–2 for password/newPassword/token/csrfToken/**email**, headers, `res.headers["set-cookie"]`, `body.body`, `messages[*].content`). Email scrubbing (`[email]`) via a `logMethod` hook on string arguments and the `err` serializer (message and stack).
- **`request-id.ts`:** accepts `X-Request-Id` only if it matches `^[A-Za-z0-9._-]{1,128}$`, else `randomUUID()`; sets `req.id` and echoes the header.
- **`http-logger.ts`:** pino-http with `genReqId = req.id`; each request line has a top-level `reqId` (pino-http only nests it otherwise) and `userId` when `req.actor.userId` exists (P1.1); request serializer = method, URL without query string, shortened IP (`shortenIp`: IPv4 /24, IPv6 /48, IPv4-mapped handled), redacted headers; response = status code; 5xx → error, 4xx → warn. No bodies.
- **Layering:** `shared/http` uses pino's own `Logger` type (not `shared/infrastructure`), so `http-no-infrastructure` stays green; `createApp` (composition root) wires `container.logger`.
- **Tests:** logger (10), request-id (5), http-logger (6), app health + request-ID (4); API total 59 passed, 1 skipped on Windows (SIGTERM, runs in CI).
- **Manual acceptance (compiled API, 2026-10-21):** `X-Request-Id` returned; `abc-123` echoed; all stdout lines JSON; request line `reqId` = response header; with `Cookie: av_sid=secret`, `Authorization: Bearer secret` and `?token=secret`, the word "secret" appears 0 times in the logs (cookie/auth `[Redacted]`, URL `/api/v1/health`, IP `127.0.0.0`).
- **Runbook:** section 8 "Logs" added (JSON lines, `npx pino-pretty` for reading, redaction rules, retention gap).
- **PR #16:** 10/10 CI checks; Render preview <https://ayoungvest-api-pr-16.onrender.com/api/v1/health> → 200 with `x-request-id`; founder approved 2026-10-21; merged into `main` (after PR #15).

**Follow-up (2026-10-24, privacy incident D-191):** the request serializer logged all headers, including `X-Forwarded-For` (full client IPs on Render). Fixed in `slice/pm0.2-s02-followup`: headers are logged from an allowlist (`LOGGED_HEADERS`); IP and credential headers are never logged, each with a test. Render logs can't be deleted early (docs); affected lines expire within 7 days.

---

### PM0.2-S03 — Error envelope, request validation and error tracking

**1. Identity**
- **Feature:** a uniform, safe error contract for the whole API:
  - domain error types with shared error codes,
  - a `validate({ params, query, body })` middleware that rejects bad input with 422 and field errors,
  - a JSON 404 for unknown routes,
  - an `errorHandler` that maps every error to the plan §2.1 envelope with the request ID and no internal details, and reports unknown errors to Sentry,
  - response and cursor-pagination helpers for the success envelope,
  - the `Actor` type and `anonymousActor`.
- **Value:** C-1 and SEC-04 enforcement points that every feature uses ("the server never trusts the client"). It also gives the web app (M0.3 `apiFetch`) one error format to parse, and gives MNT-02 / SI-09 error tracking.

**2. Traceability**
- **SRS:** C-1 (server-side enforcement scaffolding), SEC-04 (server-side validation), MNT-02 (errors tracked), SI-09 (error tracking).
- **Plan tasks:** M0.2 T3 and T4. Plan tests: "A test that an error thrown in a route produces the envelope with `requestId` and no stack trace." File table: `notFound` and `errorHandler` in `createApp`. §1.5 `shared/domain/errors.ts`, `shared/domain/actor.ts`, `shared/http/respond.ts`.
- **Inherited acceptance:**
  - T3: "errorHandler middleware mapping per §2.1. Unknown errors go to Sentry (`@sentry/node`, only if `SENTRY_DSN` is set). Unit tests for every mapping."
  - T4: "On failure: 422 with `details.fieldErrors`. Unit test with a sample schema."
  - Your decision: malformed JSON → 400 `INVALID_JSON`, oversized body → 413 `PAYLOAD_TOO_LARGE`.

**3. Scope**
- **Included:**
  - `packages/shared/src/errors/codes.ts`: `ErrorCode` constants and type: `VALIDATION_FAILED`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `UNAUTHENTICATED`, `EMAIL_NOT_VERIFIED`, `FORBIDDEN`, `NOT_FOUND`, `ROUTE_NOT_FOUND`, `CONFLICT`, `LIMIT_EXCEEDED`, `RATE_LIMITED`, `INTERNAL_ERROR`. Feature phases add their own codes (for example `PROJECT_NOT_FOUND`) here.
  - `packages/shared/src/schemas/common.ts`: the envelope contracts as Zod schemas and types: `errorEnvelopeSchema`, `dataEnvelope(schema)`, `listEnvelope(schema)` and `cursorQuerySchema` (`cursor` optional string up to 200 chars; `limit` integer 1–50, default 20).
  - `packages/shared/src/constants/limits.ts`: `pagination: { defaultLimit: 20, maxLimit: 50 }` (plan §2.1) and `http: { jsonBodyLimitBytes: 102_400 }`. The M0.1 placeholder `limits` export moves here (plan §13.1 item 11).
  - `apps/api/src/shared/domain/errors.ts`: `DomainError` (with `code`, optional `details`), `ValidationError` (`fieldErrors`), `UnauthenticatedError`, `EmailNotVerifiedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `LimitExceededError` and `RateLimitedError` (both with `retryAfterSec`). Each accepts a more specific code, for example `new NotFoundError('PROJECT_NOT_FOUND')`.
  - `apps/api/src/shared/domain/actor.ts`: `Actor = { userId, roles, emailVerified, status }` and `anonymousActor` (your decision; resolution from a session is P1.1).
  - `apps/api/src/shared/http/middleware/validate.ts`: `validate({ params?, query?, body? })`. Parses each part with its schema and stores the parsed values on `req.valid` (Express 5 makes `req.query` read-only, so parsed values are not written back). On failure it throws `ValidationError`. `fieldErrors` is keyed by field path; body paths are bare (`email`), query and params paths are prefixed (`query.limit`).
  - `apps/api/src/shared/http/middleware/not-found.ts`: throws `NotFoundError('ROUTE_NOT_FOUND')`.
  - `apps/api/src/shared/http/middleware/error-handler.ts`: maps per plan §2.1:
    - `ValidationError` → 422,
    - `UnauthenticatedError` → 401,
    - `EmailNotVerifiedError` → 403 `EMAIL_NOT_VERIFIED`,
    - `ForbiddenError` → 403,
    - `NotFoundError` → 404,
    - `ConflictError` → 409,
    - `LimitExceededError` / `RateLimitedError` → 429 with `Retry-After`,
    - body-parser `entity.parse.failed` → 400 `INVALID_JSON`, `entity.too.large` → 413 `PAYLOAD_TOO_LARGE`,
    - anything else → 500 `INTERNAL_ERROR`. 500s are logged at `error` with the stack and reported through `ErrorReporter`. The response has no stack or message from the original error.

    The body is always `{ error: { code, message: 'errors:<CODE>', details?, requestId } }`.
  - `apps/api/src/shared/http/respond.ts`: `ok(res, data)`, `created(res, data)`, `noContent(res)`, `page(res, items, nextCursor)`, `encodeCursor({ createdAt, id })` / `decodeCursor(s)` (base64url JSON, keyset on `(created_at, id)`; an invalid cursor throws `ValidationError` on `query.cursor`).
  - `apps/api/src/shared/application/ports.ts` (new file): `ErrorReporter { captureException(err, context) }`. Later slices add their ports to this file.
  - `apps/api/src/shared/infrastructure/error-reporter.sentry.ts`: `createErrorReporter(config)` returns a Sentry-backed reporter when `SENTRY_DSN` is set and a no-op otherwise. Sentry is initialized with `environment = NODE_ENV`, `release = APP_VERSION`, `sendDefaultPii: false`, `tracesSampleRate: 0`, and a `beforeSend` that deletes `request.cookies`, `request.headers`, `request.data` and `request.query_string` (MNT-02).
  - Wiring: `notFound` and `errorHandler` last in `createApp`; `errorReporter` in the container.
- **Excluded:**
  - Auth guards that throw `UnauthenticatedError` or `EmailNotVerifiedError` (P1.1). The error types exist now so the mapping is complete and tested.
  - Sentry alert rules (M0.4 T5 / P1.14 T18).
  - Per-module schemas (feature phases).
  - Translating `errors:*` keys (the web app does this; M0.3).
- **Behavior after:**
  - `GET /api/v1/nope` → 404 `{ error: { code: 'ROUTE_NOT_FOUND', message: 'errors:ROUTE_NOT_FOUND', requestId } }`.
  - A route that throws `new Error('db password is x')` → 500 with `INTERNAL_ERROR` and the request ID only. The log has the stack. Sentry receives the event when a DSN is configured.
  - A route with `validate({ body: z.object({ email: z.email() }) })` sent `{ email: 'x' }` → 422 with `details.fieldErrors.email`.
- **Edge cases:**
  - An error thrown after headers were sent → delegate to Express's default handler (closes the connection) and log it.
  - A non-`Error` value thrown (`throw 'x'`) → 500.
  - A `DomainError` subclass with an unknown code still maps by class.
  - `Retry-After` is an integer number of seconds, at least 1.
  - `validate` with no schema for a part leaves that part unparsed (`req.valid.query` is `undefined`).
  - Errors in 4xx are not reported to Sentry (noise); only 500s are.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/errors/codes.ts` | New | Error code constants and type | T3; shared with the web (M0.3) |
| `packages/shared/src/schemas/common.ts` | New | Envelope and cursor-query schemas | §2.1 contract for API and web |
| `packages/shared/src/constants/limits.ts` | New | Pagination and body-size limits | §2.1; §13.1 item 11 |
| `packages/shared/src/index.ts` | Existing (PM0.1-S01) | Re-export the three modules; remove the placeholder `limits` | Package surface |
| `apps/api/src/shared/domain/errors.ts` | New | Domain error classes | T3, §1.5 |
| `apps/api/src/shared/domain/actor.ts` | New | `Actor`, `anonymousActor` | §1.5; your decision |
| `apps/api/src/shared/application/ports.ts` | New | `ErrorReporter` port | §1.5 |
| `apps/api/src/shared/infrastructure/error-reporter.sentry.ts` | New | Sentry or no-op reporter with scrubbing | T3, SI-09, MNT-02 |
| `apps/api/src/shared/http/middleware/validate.ts` | New | Zod validation | T4 |
| `apps/api/src/shared/http/middleware/not-found.ts` | New | JSON 404 | File table |
| `apps/api/src/shared/http/middleware/error-handler.ts` | New | §2.1 mapping, reporting | T3 |
| `apps/api/src/shared/http/respond.ts` | New | Success envelope and cursor helpers | §1.5 |
| `apps/api/src/shared/http/types.d.ts` | Existing (S02) | Add `req.valid` | Typing |
| `apps/api/src/app.ts`, `src/container.ts`, `src/main.ts` | Existing | Mount `notFound` + `errorHandler`; add `errorReporter`; flush Sentry on shutdown | Wiring |
| `apps/api/package.json` | Existing | `@sentry/node` | Dependency (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `packages/shared/src/errors/codes.ts` | New | 22 |
| `packages/shared/src/schemas/common.ts` | New | 35 |
| `packages/shared/src/constants/limits.ts` | New | 10 |
| `packages/shared/src/index.ts` | Modified | 4 |
| `apps/api/src/shared/domain/errors.ts` | New | 70 |
| `apps/api/src/shared/domain/actor.ts` | New | 14 |
| `apps/api/src/shared/application/ports.ts` | New | 8 |
| `apps/api/src/shared/infrastructure/error-reporter.sentry.ts` | New | 35 |
| `apps/api/src/shared/http/middleware/validate.ts` | New | 40 |
| `apps/api/src/shared/http/middleware/not-found.ts` | New | 8 |
| `apps/api/src/shared/http/middleware/error-handler.ts` | New | 70 |
| `apps/api/src/shared/http/respond.ts` | New | 45 |
| `apps/api/src/shared/http/types.d.ts` | Modified | 5 |
| `apps/api/src/app.ts`, `container.ts`, `main.ts` | Modified | 12 |
| `apps/api/package.json` | Modified | 2 |
| **Total** | | **~380** |

**6. Implementation steps**
1. Write the shared-package tests first: `cursorQuerySchema` (default 20, max 50, rejects 0 and 51), `errorEnvelopeSchema` parses a sample envelope. Implement `codes.ts`, `common.ts` and `limits.ts`; update `index.ts`. Update the M0.1 web placeholder if it referenced the old `limits` export.
2. Write `errors.test.ts` (each class sets its default code and accepts an override; `RateLimitedError` keeps `retryAfterSec`), then implement `errors.ts` and `actor.ts`.
3. Write `error-handler.test.ts` with a tiny Express app that has one route per error type. Assert status, body shape, `Retry-After` and `requestId`, and that the 500 body has no stack or original message. Use a fake `ErrorReporter` that records calls and a captured logger stream. Then implement `error-handler.ts` and `not-found.ts`.
4. Write `validate.test.ts` with a sample schema (`{ email: z.email(), age: z.coerce.number().int() }` in body and `limit` in query), then implement `validate.ts`.
5. Write `respond.test.ts` (envelope shapes; cursor round-trip; tampered cursor → `ValidationError`), then implement `respond.ts`.
6. Implement `error-reporter.sentry.ts`. Unit test: no DSN → no-op (no `Sentry.init` call); with a DSN → `beforeSend` strips cookies, headers, body and query string from a sample event.
7. Wire `notFound` + `errorHandler` at the end of `createApp`, add `errorReporter` to the container, and register `Sentry.close(2000)` as a shutdown hook.
8. Add the plan's integration-style test to `app.test.ts`: a test-only route that throws → 500 envelope with `requestId` equal to the `X-Request-Id` header, and no `stack` anywhere in the body.

**7. Testing plan**
- **Unit, mapping (one test per row, T3 "every mapping"):** 422, 401, 403 `EMAIL_NOT_VERIFIED`, 403, 404, 409, 429 (`LimitExceededError` and `RateLimitedError`, with `Retry-After`), 400 `INVALID_JSON` (send `{bad` with `Content-Type: application/json`), 413 `PAYLOAD_TOO_LARGE` (send 101 kb), 500 for `Error`, 500 for a thrown string.
- **Unit, reporting:** 500 → reporter called once with the request ID in context; 4xx → reporter not called.
- **Unit, validation:** valid input → `req.valid.body` has coerced values; invalid body → 422 with `fieldErrors.email`; invalid query → `fieldErrors['query.limit']`; extra unknown fields are stripped (Zod default).
- **Unit, respond and cursor:** `page()` produces `{ data, nextCursor }`; `nextCursor: null` at the end; a cursor that is not base64url JSON → 422.
- **Security:** the 500 response body for an error whose message contains a password string does not contain that string.
- **Regression risk:** later routers mounted after `notFound` would be unreachable. `createApp` must keep `notFound` + `errorHandler` last; S07 adds the module-registration hook before them.

**8. Acceptance criteria**
- `curl -i localhost:3000/api/v1/does-not-exist` → 404 with the JSON envelope, `code: ROUTE_NOT_FOUND` and a `requestId` equal to the `X-Request-Id` header.
- `curl -i -X POST -H 'Content-Type: application/json' -d '{bad' localhost:3000/api/v1/health` → 400 `INVALID_JSON` (the body parser runs before routing).
- The unit test suite shows one passing test per mapping row in §7.
- With `SENTRY_DSN` set to a test DSN and a route that throws, one event reaches Sentry with no cookie, header, body or query data (manual check, recorded in the PR). Without `SENTRY_DSN`, no network call is made.

**9. Dependencies and integration**
- **Prerequisite:** S02 (`req.id`, logger).
- **Contracts provided:**
  - The plan §2.1 error envelope and the `ErrorCode` list in `@ayoungvest/shared` (consumed by M0.3 `apiFetch`).
  - Domain error classes. Every service in every phase throws these.
  - `validate()` and `req.valid`. Every route in every phase uses them.
  - `ok`, `created`, `noContent`, `page`, `encodeCursor`, `decodeCursor`.
  - `Actor`, `anonymousActor` (P1.1 attaches `req.actor`).
  - `ErrorReporter` port and the `shared/application/ports.ts` file.
- **Downstream:** S04 (413), S06 (job failure reporting), S07, S08 (dead-letter reporting), S09, S10, S11 (429), P1.1+, M0.3 (`apiFetch` parses this envelope).
- **Parallel:** no. S04–S11 depend on it.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~455** (13 new production files 423 + app/container/types/depcruise ≈ 30; tests excluded). Above the ~380 estimate mainly because of D-172 scrubbing and the typed error classes. Implemented 2026-10-21 on `slice/pm0.2-s03`; PR #17: 10/10 checks, Render preview health 200 and JSON 404; founder approved 2026-10-21 (with the D-173/D-174 changes); merged into `main`.

**Founder decisions before implementation (2026-10-21, D-172)**
- **Sentry verification:** against a local fake Sentry endpoint (a tiny HTTP server capturing what the SDK sends) — prove one event per unexpected 5xx; **no event for expected 4xx**; no cookies, headers, body, query string, email-like strings or IP address in the event; user ID attached but no email or IP; `release`/version set; no network call without a DSN. The real-account test event moves to the M0.4-S11 and P1.14 checklists.
- **Sentry settings:** `environment = APP_ENV` (D-161); `sendDefaultPii: false`; `beforeSend` also removes `user.ip_address` and any user field except the internal id, and scrubs email-like strings from the message, exception values and breadcrumbs (D-168). A test proves an event contains no email-like strings or IP address.

**Implementation notes (2026-10-21)**
- **Version:** `@sentry/node` 11.7.0 (2026-10-12; Node 24 supported). npm audit: 0 vulnerabilities.
- **Shared package:** `ErrorCode` (12 codes), `errorEnvelopeSchema`, `dataEnvelope`, `listEnvelope`, `cursorQuerySchema` (limit 1–50, default 20; cursor ≤ 200 chars), and `limits` moved to `constants/limits.ts` = `{ pagination: { defaultLimit: 20, maxLimit: 50 }, http: { jsonBodyLimitBytes: 102_400 } }`, deep-frozen (PM0.1-S01 decision). The web placeholder now shows "limits keys: 2".
- **Domain errors** (`shared/domain/errors.ts`) with default codes and optional specific codes; `ValidationError.details = { fieldErrors }`. **HTTP code imports them via `shared/application/errors.ts`** (re-export), never from `domain/` (D-153 / ADR 0001 pattern).
- **`Actor`:** `{ userId, roles, emailVerified, status }`; `status` uses the plan's P1.1 `UserStatus` values plus **`anonymous`** for `anonymousActor` — recorded as decision **D-173** (founder, before merge).
- **`ErrorReporter` port** (`shared/application/ports.ts`): `captureException(error, context)` plus **`flush(timeoutMs)`** (added so `main`/the container can flush on shutdown without importing Sentry); the container registers the flush as a shutdown hook.
- **Error handler:** class-based mapping table; body-parser `entity.parse.failed` → 400 `INVALID_JSON`, `entity.too.large` → 413 `PAYLOAD_TOO_LARGE`; everything else → 500 `INTERNAL_ERROR` with no message, stack or details; only 5xx are logged with the stack and reported; `Retry-After` = `max(1, ceil(retryAfterSec))`; errors after headers are sent go to Express's default handler. `express.json({ limit })` added to `createApp` before routing (needed for the 400/413 acceptance; PM0.2-S04 owns the rest of the HTTP baseline).
- **`validate()`** stores parsed values in `req.valid`; body paths bare, query/params prefixed; unknown fields stripped (Zod default). **`respond.ts`:** `ok`, `created`, `noContent`, `page`, `encodeCursor`/`decodeCursor` (base64url JSON `{ c: ISO, i: id }`; invalid → `ValidationError` on `query.cursor`).
- **Sentry (D-172):** `environment = APP_ENV`, `release = APP_VERSION`, `tracesSampleRate: 0`, **`includeLocalVariables: false`**. **Sentry 11 removed `sendDefaultPii`** — replaced by `dataCollection` with every category off (`userInfo`, `cookies`, `httpHeaders`, `urlQueryParams` false; `httpBodies: []`), which is the v11 equivalent of `sendDefaultPii: false`. `beforeSend` keeps only `request.url` (no query, IPs scrubbed), `user.id` only, and scrubs emails/IPs from the message, exception values **and stack-frame source lines** (the ContextLines integration attached the source line containing an email in the first test run — caught and fixed), breadcrumbs and extra.
- **Fake-endpoint proof (test `error-reporter.sentry.test.ts`):** a local HTTP server receives the SDK's envelope: exactly **1 event** for a 500 and **none** for a 404; `environment: preview`, `release: v-1.2.3`, `user: { id: 'u_42' }`, `tags.request_id` = the response header; no cookie, `Authorization`, query token, email-like string or IPv4 anywhere in the event. Without `SENTRY_DSN`, Sentry is never initialised (no network call).
- **depcruise (PM0.1-S04 config change, D-174 — founder correction before merge):** test files (`*.test.ts`) are exempt **only from the layer rules** (`pathNot` on the seven layer rules), because tests import `vitest` and other layers; `no-circular`, `not-to-unresolvable`, `no-prisma-outside-infrastructure` and `module-public-api-only` still apply to tests. New self-test fixtures prove it (`tests-layer-exempt` → none; `tests-circular` → no-circular; `tests-unresolvable` → not-to-unresolvable; `tests-prisma` → no-prisma-outside-infrastructure); 80 tool tests pass. (The first version excluded tests from every rule.)
- **Tests:** shared 7 new; API: errors (12), error handler (17: one per mapping row incl. 400/413/thrown string, Retry-After, no leak, 5xx-only reporting), validate (4), respond (5), Sentry (3), app (6 incl. the plan test "thrown error → 500 envelope with requestId, no stack"). API total 102 passed, 1 skipped on Windows. The plan test adds a test-only route and moves it before `notFound` by reordering Express's router stack (test code only; PM0.2-S07 adds a proper module-registration hook).
- **Manual (compiled API):** `GET /api/v1/does-not-exist` → 404 `{"error":{"code":"ROUTE_NOT_FOUND","message":"errors:ROUTE_NOT_FOUND","requestId":<same as X-Request-Id>}}`; `POST /api/v1/health` with `{bad` → 400 `INVALID_JSON`; health still 200.

---

### PM0.2-S04 — HTTP security baseline

**1. Identity**
- **Feature:** secure HTTP defaults on every API response and request:
  - helmet with HSTS and an API-appropriate CSP (`default-src 'none'; frame-ancestors 'none'`),
  - CORS that allows only `APP_ORIGIN`, with credentials,
  - a 100 kb JSON body limit,
  - `trust proxy` set from config so client IPs are correct behind Render and the Vercel rewrite.
- **Value:** COM-01 (HSTS enforces HTTPS in browsers). SEC-04 (bounded request bodies). Prepares C-1 (only the official web origin can make credentialed browser calls). Correct client IPs are a prerequisite for IP-based rate limits (S11).

**2. Traceability**
- **SRS:** COM-01, SEC-04.
- **Plan tasks:** M0.2 file table row `src/app.ts` ("helmet (HSTS, CSP for API = `default-src 'none'`), cors (allow `APP_ORIGIN`, credentials), `express.json({ limit: '100kb' })`"); plan §1.6 (proxy topology); traceability matrix "COM-01 → M0.2 (helmet HSTS)".
- **Inherited acceptance:** none explicit beyond the file table; verified here by header and limit tests.

**3. Scope**
- **Included:**
  - `shared/http/security.ts`: `securityMiddleware(config)` returning, in order:
    - `helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, hsts: { maxAge: 31536000, includeSubDomains: true }, crossOriginResourcePolicy: { policy: 'same-site' } })`,
    - `cors({ origin: config.APP_ORIGIN, credentials: true, methods: GET/POST/PUT/PATCH/DELETE, allowedHeaders: Content-Type, X-CSRF-Token, X-Request-Id, exposedHeaders: X-Request-Id, Retry-After, maxAge: 600 })`,
    - `express.json({ limit: limits.http.jsonBodyLimitBytes })`.
  - `TRUST_PROXY` config variable (integer hop count; default `0` locally) applied with `app.set('trust proxy', n)`.
  - `app.disable('x-powered-by')` (helmet also removes it).
  - `.env.example`: `TRUST_PROXY` with a comment explaining the hop count.
- **Excluded:**
  - CSRF and `Origin` checks on mutating requests (P1.1 T7).
  - TLS configuration (terminated by Render/Vercel; checked in P1.14 T9).
  - HSTS preload submission (an operational decision; not in the plan).
  - The production `TRUST_PROXY` value (set in S12; confirmed in P1.14).
- **Behavior after:**
  - Every response carries `Strict-Transport-Security`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`.
  - A preflight from `APP_ORIGIN` gets `Access-Control-Allow-Origin: <APP_ORIGIN>` and `Access-Control-Allow-Credentials: true`. A preflight from any other origin gets no `Access-Control-Allow-Origin`.
  - A JSON body over 100 kb → 413 `PAYLOAD_TOO_LARGE` (mapping from S03).
- **Edge cases:**
  - Requests with no `Origin` header (curl, server-to-server, health checks) are not blocked by CORS.
  - `APP_ORIGIN` with a trailing slash would never match a browser `Origin`. `env.ts` normalizes it (strip the trailing slash) — small change to S01's schema.
  - With `TRUST_PROXY=0`, a spoofed `X-Forwarded-For` does not change `req.ip`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/http/security.ts` | New | helmet, cors, JSON body limit | File table, COM-01, SEC-04 |
| `apps/api/src/app.ts` | Existing | Mount after request ID and logger, before routes; set `trust proxy` | Wiring |
| `apps/api/src/config/env.ts` | Existing (S01) | `TRUST_PROXY`; `APP_ORIGIN` normalization | Config |
| `.env.example` | Existing | `TRUST_PROXY=0` | Env contract |
| `apps/api/package.json` | Existing | `helmet`, `cors`, `@types/cors` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/http/security.ts` | New | 45 |
| `apps/api/src/app.ts` | Modified | 6 |
| `apps/api/src/config/env.ts` | Modified | 8 |
| `.env.example` | Modified | 3 |
| `apps/api/package.json` | Modified | 4 |
| **Total** | | **~66 (shown as ~70)** |

**6. Implementation steps**
1. Write `security.test.ts` (Supertest on `createApp(testContainer)`; cases in §7).
2. Implement `security.ts` and mount it in `createApp` after `requestId`/`httpLogger` and before any router.
3. Add `TRUST_PROXY` (coerced integer ≥ 0, default 0) and the `APP_ORIGIN` trailing-slash normalization to `env.ts`, with unit tests.
4. Apply `app.set('trust proxy', config.TRUST_PROXY)`.
5. Add `TRUST_PROXY` to `.env.example`.
6. Run all checks.

**7. Testing plan**
- **Unit/integration (Supertest):**
  - `GET /api/v1/health` has `Strict-Transport-Security` with `max-age=31536000; includeSubDomains`, the CSP above and `X-Content-Type-Options: nosniff`, and no `X-Powered-By`.
  - `OPTIONS` with `Origin: http://localhost:5173` (= `APP_ORIGIN` in the test config) → `Access-Control-Allow-Origin` echoes it, `Allow-Credentials: true`, `Allow-Headers` includes `X-CSRF-Token`.
  - `OPTIONS` with `Origin: https://evil.example` → no `Access-Control-Allow-Origin`.
  - A request without `Origin` → 200.
  - A 100 kb + 1 byte JSON body → 413 `PAYLOAD_TOO_LARGE`; a 99 kb body reaches the route.
  - `TRUST_PROXY=0` + `X-Forwarded-For: 1.2.3.4` → `req.ip` is the socket address; `TRUST_PROXY=1` → `1.2.3.4` (test route that echoes `req.ip`, test-only).
- **Unit (`env.test.ts`):** `APP_ORIGIN=http://x/` → `http://x`; `TRUST_PROXY=-1` → invalid.
- **Regression risk:** helmet's default CSP is for HTML pages and would be wrong if a later phase serves HTML from the API. None is planned.

**8. Acceptance criteria**
- `curl -I localhost:3000/api/v1/health` shows the HSTS, CSP and `nosniff` headers.
- A browser `fetch` with `credentials: 'include'` from `APP_ORIGIN` succeeds; the same call from another origin is blocked by the browser (preflight test above).
- Posting a 101 kb JSON body returns 413 with the error envelope.

**9. Dependencies and integration**
- **Prerequisite:** S03 (413 mapping, `limits.http`).
- **Contracts provided:**
  - CORS policy for M0.3's `apiFetch` (`credentials: 'include'`, `X-CSRF-Token` and `X-Request-Id` allowed, `Retry-After` exposed).
  - `TRUST_PROXY` semantics, used by S11's IP keys and set in S12.
- **Downstream:** S11, S12, M0.3, P1.1 (CSRF adds the `Origin` check on top).
- **Parallel:** yes, with S05, S06 and S09 once S03 is merged.
- **Unresolved:** the production hop count depends on the final topology (Vercel rewrite → Render proxy → API). S12 sets a value; P1.14 confirms it. See risk R-4.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~60** (`security.ts` 33, `app.ts` +5, `env.ts` +9, `.env.example` +3, deps 4; tests excluded). Implemented 2026-10-21 on `slice/pm0.2-s04`; PR #18: 10/10 checks, Render preview shows HSTS and CSP; founder approved 2026-10-21; merged into `main`.

**Implementation notes (2026-10-21)**
- **Versions:** helmet 8.3.0 (2026-07-12), cors 2.8.6 (2026-01-22), @types/cors 2.8.19 (2025-06-07). npm audit: 0 vulnerabilities.
- **helmet:** CSP with `useDefaults: false` so the header is exactly `default-src 'none';frame-ancestors 'none'` (helmet's defaults are for HTML pages); HSTS `max-age=31536000; includeSubDomains`; CORP `same-site`.
- **CORS:** an origin **function** that allows only the exact `APP_ORIGIN` (and requests without an `Origin`). The `cors` package with a fixed origin string sends that origin in `Access-Control-Allow-Origin` to every caller — caught by the test "other origins get no Allow-Origin". A preflight from another origin therefore gets no CORS headers and falls through to the JSON 404 (the browser blocks it). Methods GET/POST/PUT/PATCH/DELETE; allowed headers Content-Type, X-CSRF-Token, X-Request-Id; exposed X-Request-Id, Retry-After; max-age 600.
- **Body limit:** `express.json` moved from `createApp` (S03) into `securityMiddleware` (same 100 kB limit from `@ayoungvest/shared`).
- **Config:** `TRUST_PROXY` (whole number ≥ 0, default 0) → `app.set('trust proxy', n)`; `APP_ORIGIN` trailing slash removed; `.env.example` documents `TRUST_PROXY=0`. Render currently runs with the default 0 until M0.2-S12 sets the hosted hop count (R-4, confirmed in P1.14).
- **Tests:** security (7: headers, CORS allow/expose/deny/no-Origin, 99 kB ok vs 100 kB+1 → 413, trust proxy 0 vs 1), config (+2). API total 111 passed, 1 skipped on Windows.
- **Manual (compiled API):** headers present and `X-Powered-By` absent; preflight from `http://localhost:5173` → 204 with Allow-Origin, Allow-Credentials true, Allow-Headers incl. X-CSRF-Token; preflight from `https://evil.example` → no Allow-Origin; 101 kB body → 413 envelope. The browser `fetch` with `credentials: 'include'` is covered by these preflight results; a real browser call arrives with M0.3's `apiFetch`.

---

### PM0.2-S05 — Persistence foundation and integration test harness

**1. Identity**
- **Feature:** the API connects to PostgreSQL through Prisma. Application code runs units of work through a `TransactionRunner` port without importing Prisma. The first tracked migration (`0000_init`) creates `outbox_events`. IDs are UUIDv7 generated in the application, and time comes from a `Clock` port. An integration test harness runs real-database tests in Vitest locally and in CI, and CI applies migrations before the integration tests.
- **Value:** SI-02 (FD-3: PostgreSQL via Prisma, portable). Every data phase builds on the transaction runner, the migration flow and the harness (plan §2.2, §2.6).

**2. Traceability**
- **SRS:** SI-02 (FD-3 reading); C-1 groundwork (repositories receive a transaction; authorization stays in the application layer per FD-4).
- **Plan tasks:** M0.2 T5, T12 (harness part: `test/helpers/{app,db,clock}.ts`, `test/setup.ts`, `vitest.integration.config.ts`) and T13. File table rows `prisma/schema.prisma`, `prisma/migrations/0000_init/`. §1.5 `shared/domain/ids.ts`, `shared/domain/clock.ts`, `shared/infrastructure/prisma.ts`, `TransactionRunner` port.
- **Inherited acceptance:**
  - T5: "`PrismaTransactionRunner` implements `TransactionRunner`; repositories receive a `Tx` (opaque `Prisma.TransactionClient`) from `run()`. Add `db:migrate` and `db:reset:test` scripts."
  - T12: "`db.ts` truncates all tables except `_prisma_migrations`."
  - T13: "CI `integration` job runs `prisma migrate deploy` against the service DB, then `vitest -c vitest.integration.config.ts`."
  - Global DoD: "New migrations apply cleanly on an empty database … `prisma migrate diff` shows no drift."

**3. Scope**
- **Included:**
  - `prisma/schema.prisma`: datasource `postgresql`, the generator, and the `OutboxEvent` model mapped to `outbox_events`:
    - `id String @id` (UUIDv7 from `newId()`; no `@db.Uuid`, plan §2.2),
    - `type String`, `payload Json`,
    - `createdAt DateTime @default(now()) @map("created_at")`,
    - `dispatchedAt DateTime? @map("dispatched_at")`,
    - `lockedUntil DateTime? @map("locked_until")` (your decision),
    - `attempts Int @default(0)`, `lastError String? @map("last_error")`,
    - `@@index([dispatchedAt, createdAt])`.

    The plan's general rule says every table has `updated_at`; the plan's own `outbox_events` model omits it, and this slice follows the specific model.
  - `prisma/migrations/0000_init/migration.sql` generated with `prisma migrate dev --name 0000_init` (generated; 0 LOC).
  - `prisma.config.ts` if the pinned Prisma major requires it (Prisma 7+ moves datasource URLs and migration settings there; see risk R-3).
  - `shared/infrastructure/prisma.ts`: `createPrismaClient(config, logger)` (Prisma `warn`/`error` events routed to pino; query logging off) and `PrismaTransactionRunner` (`run(fn)` → `prisma.$transaction(tx => fn(tx as Tx))`). Registers `$disconnect` on shutdown.
  - `shared/application/ports.ts`: `Tx` as an opaque branded type (`{ readonly __tx: unique symbol }`) and `TransactionRunner { run<T>(fn: (tx: Tx) => Promise<T>): Promise<T> }`. Infrastructure casts `Tx` back to `Prisma.TransactionClient`; application code cannot use it as a Prisma client.
  - `shared/domain/ids.ts`: `newId()` = `uuid` `v7()`.
  - `shared/domain/clock.ts`: `Clock { now(): Date }` and `systemClock`.
  - Container: `prisma`, `tx: TransactionRunner`, `clock`.
  - Scripts in `apps/api/package.json`: `db:migrate` (`prisma migrate dev`), `db:deploy` (`prisma migrate deploy`), `db:reset:test` (`prisma migrate reset --force --skip-seed` against `DATABASE_URL_TEST`), `db:generate`, and `postinstall: prisma generate`. Root `db:migrate` already delegates (PM0.1-S01).
  - Test harness (test code, 0 LOC):
    - `vitest.integration.config.ts` (`include: ['test/integration/**/*.test.ts']`, `fileParallelism: false`, `setupFiles: ['test/setup.ts']`),
    - `test/setup.ts` (sets `NODE_ENV=test`, points `DATABASE_URL` at `DATABASE_URL_TEST`),
    - `test/helpers/db.ts` (`truncateAll(prisma)`: lists tables from `information_schema.tables` excluding `_prisma_migrations`, then truncates them; this is test code, so the raw-SQL rule R4 does not apply to it — `depcruise` and `check-raw-sql` scan `apps/*/src` only),
    - `test/helpers/clock.ts` (`FakeClock` with `set()` and `advance(ms)`),
    - `test/helpers/app.ts` (`buildTestApp(overrides)`: real config from the test env, real adapters, the fake clock; returns `{ app, container }`).
  - `apps/api` `test:int` script: `vitest run -c vitest.integration.config.ts`.
  - `.github/workflows/ci.yml` `integration` job: env `DATABASE_URL_TEST` pointing at the service DB, then `npm run db:deploy -w @ayoungvest/api` (with `DATABASE_URL` = the test DB), then `npm run test:int` (T13). Remove the "no integration tests yet" notice for `apps/api`.
- **Excluded:**
  - Repositories (each feature phase creates its own, plan §1.4 "repositories are created only for tables that a service writes").
  - The outbox writer and dispatcher (S08).
  - Seed data (P1.1 onward; `db:seed` stays a no-op).
  - Raw-SQL / `*.pg.ts` files (first one is in S07).
- **Behavior after:**
  - `npm run db:migrate -w @ayoungvest/api` against the local DB creates `outbox_events` and `_prisma_migrations`.
  - `npm run test:int` runs the integration suite against `ayoungvest_test` and passes.
  - The CI `integration` job applies migrations and runs real tests.
- **Edge cases:**
  - A function passed to `run()` that throws → the transaction rolls back and the error propagates unchanged (domain errors keep their class).
  - Nested `run()` calls are not supported (Prisma interactive transactions do not nest). Document it on the port; services pass `tx` down instead.
  - `truncateAll` on an empty schema (before migrations) must not crash.
  - Interactive transaction default timeout (5 s) is kept; document it.
  - UUIDv7 IDs sort by creation time, which keyset pagination (S03 cursor) relies on together with `created_at`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` | New | Datasource, generator, `OutboxEvent` | File table |
| `apps/api/prisma/migrations/0000_init/migration.sql` | New (generated, 0 LOC) | Creates `outbox_events` | File table |
| `apps/api/prisma.config.ts` | New (if required by the pinned major) | Schema path, migrations path, datasource URL | Prisma 7+ |
| `apps/api/src/shared/infrastructure/prisma.ts` | New | Client factory, `PrismaTransactionRunner` | T5, §1.5 |
| `apps/api/src/shared/application/ports.ts` | Existing (S03) | `Tx`, `TransactionRunner` | §1.5 |
| `apps/api/src/shared/domain/ids.ts` | New | `newId()` | §1.5 |
| `apps/api/src/shared/domain/clock.ts` | New | `Clock`, `systemClock` | §1.5 |
| `apps/api/src/container.ts` | Existing | `prisma`, `tx`, `clock`; shutdown hook | Wiring |
| `apps/api/package.json` | Existing | `prisma`, `@prisma/client`, `uuid`; `db:*`, `test:int`, `postinstall` | T5 scripts |
| `.github/workflows/ci.yml` | Existing (PM0.1-S05) | `db:deploy` + `test:int` in `integration` | T13 |
| `apps/api/vitest.integration.config.ts`, `test/setup.ts`, `test/helpers/{db,clock,app}.ts` | New (test, 0 LOC) | Integration harness | T12 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/prisma/schema.prisma` | New | 22 |
| `apps/api/prisma.config.ts` | New (conditional) | 10 |
| `apps/api/src/shared/infrastructure/prisma.ts` | New | 40 |
| `apps/api/src/shared/application/ports.ts` | Modified | 8 |
| `apps/api/src/shared/domain/ids.ts` | New | 4 |
| `apps/api/src/shared/domain/clock.ts` | New | 8 |
| `apps/api/src/container.ts` | Modified | 8 |
| `apps/api/package.json` | Modified | 12 |
| `.github/workflows/ci.yml` | Modified | 12 |
| Migration SQL, test harness | New | 0 (generated / test) |
| **Total** | | **~125** |

**6. Implementation steps**
1. Add the dependencies and pin the current Prisma major (risk R-3). Write `schema.prisma` (and `prisma.config.ts` if required).
2. Run `npm run db:migrate -w @ayoungvest/api -- --name 0000_init` against the Docker DB. Commit the generated migration. Run `prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --exit-code` (no drift).
3. Write the harness: `vitest.integration.config.ts`, `test/setup.ts`, `test/helpers/db.ts`, `test/helpers/clock.ts`, `test/helpers/app.ts`.
4. Write `test/integration/persistence.transaction.test.ts` (cases in §7). It fails because the runner does not exist.
5. Implement `ids.ts`, `clock.ts`, the `Tx`/`TransactionRunner` port and `prisma.ts`. Wire them in the container with a `$disconnect` shutdown hook.
6. Write unit tests for `newId()` (format, monotonic order over 1,000 calls) and `systemClock`.
7. Update the CI `integration` job (T13) and run it on a PR.
8. Confirm `npm run depcruise` passes: `prisma.ts` is under `shared/infrastructure/` (rule R1 allows it).

**7. Testing plan**
- **Integration (`persistence.transaction.test.ts`, real PostgreSQL):**
  - `tx.run()` that inserts an `outbox_events` row → the row exists after commit.
  - `tx.run()` that inserts and then throws `ConflictError` → no row exists, and the caught error is still a `ConflictError`.
  - `truncateAll` empties `outbox_events` and leaves `_prisma_migrations` intact.
  - Applying migrations on an empty database succeeds (the CI job itself).
- **Unit:** `newId()` matches the UUIDv7 regex; 1,000 consecutive IDs are strictly increasing as strings; `FakeClock.advance` works.
- **Architecture:** a temporary `import { PrismaClient } from '@prisma/client'` in a test `domain/` file fails `depcruise` (already covered by M0.1 fixtures; re-run).
- **Regression risk:** `postinstall: prisma generate` must also run in CI `typecheck` and `build` jobs (it does, through `npm ci`), otherwise the Prisma types are missing.

**8. Acceptance criteria**
- On a fresh Docker volume, `npm run db:migrate -w @ayoungvest/api` creates `outbox_events` with the columns and index in §3.
- `prisma migrate diff … --exit-code` reports no drift.
- `npm run test:int` passes locally against `ayoungvest_test`.
- On a PR, the CI `integration` job runs `prisma migrate deploy`, then the integration tests, and is green (T13).
- `npm run depcruise` passes.

**9. Dependencies and integration**
- **Prerequisites:** S01 (config, container, lifecycle), S02 (logger for Prisma events). M0.1 PM0.1-S03 (test DB) and PM0.1-S05 (integration job).
- **Contracts provided:**
  - `Tx`, `TransactionRunner`. Every repository and service in every phase uses them.
  - `newId()`, `Clock`.
  - The migration workflow (`db:migrate`, `db:deploy`, `db:reset:test`) and the `0000_init` baseline.
  - The harness: `buildTestApp`, `truncateAll`, `FakeClock`. Plan §2.6 helpers `auth.ts` and `factories/*` are added by P1.1.
- **Downstream:** S07 (DB probe), S08 (outbox table), S12 (`db:deploy` pre-deploy), P1.1+ (all data phases).
- **Parallel:** yes, with S04, S06 and S09 once S03 is merged (S05 itself needs only S01 and S02).
- **Unresolved:** none. The Prisma major version is pinned at implementation time (R-3).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~200** (`prisma.ts` 51, `ids.ts` 39, `schema.prisma` 25, `container.ts` +16, `ports.ts` +17, `prisma.config.ts` 16, `package.json` +12, `clock.ts` 6, CI +5, depcruise/raw-sql/ESLint config ~6; tests, harness, fixtures and the generated migration excluded — test code ~229). Above the ~125 estimate because of the D-175 in-house UUIDv7 (counter, overflow, clock-backwards handling), the missing-client error message, the R1/raw-sql tooling changes and the extra DB scripts (`db:drift`, `with-test-db`). Implemented 2026-10-21 on `slice/pm0.2-s05`; PR #19: 10/10 checks (after the CI env fix below; the integration job applies migrations, checks drift and runs the real-DB tests), Render preview `/api/v1/health` 200 and JSON 404 envelope; founder approved 2026-10-21; merged into `main` (`e62decc`), CI on `main` 10/10, live health 200; branch deleted.

**Founder decisions before implementation (2026-10-21)**
- **UUIDv7 (D-175):** own implementation with `node:crypto` in `shared/domain/ids.ts` (no new production dependency; domain allow-list unchanged). `uuid` only as a dev/test dependency to cross-check version 7 and the RFC 9562 variant. Clock injectable in tests to cover same-millisecond ordering, counter overflow (roll into the next millisecond) and a clock going backwards (IDs keep increasing). Code notes that ordering is guaranteed within one process only.
- **Prisma 7 (D-176):** prisma, @prisma/client, @prisma/adapter-pg at 7.10.0 (+ `pg`), checked against the version rules; generated client in `apps/api/src/generated/prisma` (git-ignored); `prisma.config.ts`; `prisma generate` runs automatically on install, in CI and in the Render build, with a clear error if the generated client is missing; depcruise R1 extended to the generated path (with a fixture); MySQL adapter swap noted in ADR 0001 (PORT-01).

**Implementation notes (work in progress, 2026-10-21 — branch `slice/pm0.2-s05`, not yet a PR)**
- **Versions:** prisma 7.10.0 (dev), @prisma/client 7.10.0, @prisma/adapter-pg 7.10.0 (all upgraded to 7.10.1 under D-177, see below) (brings `pg` 8.x itself, so no direct `pg` dependency), uuid 14.0.3 (dev, tests only). npm blocks the `@prisma/engines` postinstall and `prisma` preinstall scripts (allowScripts); not needed — the Prisma CLI downloaded its schema engine on first use. No install scripts were approved.
- **Done:** `schema.prisma` (`prisma-client` generator → `src/generated/prisma`, git-ignored; `OutboxEvent` exactly as §3); `prisma.config.ts` (loads `apps/api/.env` if present; datasource URL from `DATABASE_URL`, empty allowed so `prisma generate` works without a database); `newId()` (D-175) + tests; `Clock`/`systemClock`; `Tx`/`TransactionRunner` port; `prisma.ts` (adapter, warn/error events to pino, clear message if the generated client is missing via a guarded dynamic import, `PrismaTransactionRunner`, `asPrismaTx`); container adds `prisma`, `tx`, `clock` (+ `$disconnect` shutdown hook; Prisma connects lazily so Render's placeholder config still starts); scripts `db:generate`, `db:migrate`, `db:deploy`, `db:deploy:test`, `db:reset:test`, `db:drift`, `test:int`, `postinstall: prisma generate`; `scripts/with-test-db.mjs` (cross-platform: runs a command with `DATABASE_URL = DATABASE_URL_TEST`); harness (`vitest.integration.config.ts`, `test/setup.ts`, `test/helpers/{db,clock,app}.ts`); integration test (commit, rollback keeps `ConflictError`, `truncateAll` keeps `_prisma_migrations`, `FakeClock`); CI `integration` job: `db:deploy` → `db:drift` → `test:int`; ESLint/Prettier ignore the generated client; depcruise R1 also blocks `src/generated/prisma/` outside infrastructure (`doNotFollow` the generated folder; fixtures `r1-generated-client`, `r1-generated-client-infra-ok`); `check-raw-sql.mjs` now skips `test/` folders, `*.test.ts` and `generated/` as §3 intends (my PM0.1-S04 script scanned all of `apps/`; fixture `test-code-exempt`).
- **Migration:** created with `prisma migrate dev --create-only --name init`, renamed to `prisma/migrations/0000_init` (plan name), then applied. Dev DB `outbox_events`: 8 columns, PK and `(dispatched_at, created_at)` index as §3; `_prisma_migrations` has `0000_init`.
- **Drift:** `migrate diff --from-migrations` needs a shadow database (`datasource.shadowDatabaseUrl`), which we don't have. Equivalent check used instead: apply migrations to the **empty** test DB with `db:deploy:test`, then `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` → "No difference detected" (exit 0). Same check runs in CI (`db:drift`). Live dev DB vs schema: no difference.
- **Prisma's AI safety guard:** `prisma migrate reset` refused to run from an AI agent without explicit user consent (it destroys data). I didn't override it; the test DB was empty, so the non-destructive `migrate deploy` was used. `db:reset:test` stays for the founder to run.
- **Results (local, Docker running):** lint, typecheck (incl. the generated client), format, unit tests (118 + 1 skipped), test:tools (83), depcruise, build and `test:int` (4) all pass; a temporary domain import of the generated client fails depcruise R1.
- **Blocking finding — `npm audit`: 4 high advisories** in the **Prisma 7.10.0 CLI** dependency tree: `deepmerge-ts` < 8.0.0 (GHSA-ggr8-5vv4-36mx, via `@prisma/config`) and `mysql2` ≤ 3.23.0 (GHSA-3f6p-5ww8-9rcr, GHSA-rgwj-5xj2-c3m3). `npm audit --omit=dev` also reports 4 high (npm counts `prisma`'s tree there too). Fixed in **prisma 7.10.1** (mysql2 3.24.4, @prisma/config 7.10.1), published 2026-10-15T19:25Z — eligible under the 7-day rule only from **2026-10-22T19:25Z**. The weekly audit gate (D-154) would fail on these, and an exception isn't allowed because a fix exists. **Founder decision 2026-10-21 (D-177):** take prisma 7.10.1 now as an exception to the 7-day rule (patch release from the official maintainer fixing high advisories), after checking publisher provenance/signatures and the release notes; upgrade prisma, @prisma/client and @prisma/adapter-pg together and re-run everything incl. integration tests.
- **D-177 applied (2026-10-21) — prisma 7.10.1:** checked before installing: `prisma@7.10.1` is published by `prismabot <bot-npm@prisma.io>`, the same official publisher as 7.10.0 (neither version of the CLI package has an npm provenance attestation); `@prisma/client@7.10.1` and `@prisma/adapter-pg@7.10.1` have SLSA v1 provenance built by GitHub Actions from the `prisma/orm` repository. The GitHub release notes for 7.10.1 call it a patch release and say "Dependencies with security advisories were updated: mysql2, fast-uri, deepmerge-ts, mariadb and source-map-js", which covers the three advisories above. Upgraded all three together to **7.10.1** (resolved: mysql2 3.24.4, deepmerge-ts 8.0.2, @prisma/config 7.10.1). `npm audit`: **0 vulnerabilities**. `npm audit signatures` over the whole tree could not finish locally (twice `ECONNRESET` from registry.npmjs.org on unrelated packages — a network error, not a signature failure); the per-package publisher/provenance checks above are the evidence for D-177.
- **Re-run after the upgrade (local, Docker running):** `db:generate`, lint, typecheck, format, unit tests (118 + 1 skipped), test:tools, depcruise, build all pass; `db:deploy:test` "No pending migrations"; drift (test DB and dev DB vs schema) "No difference detected"; `test:int` 4/4 pass. (The local containers had stopped after a Docker Desktop restart; `npm run infra:up` brought them back with their volumes.)
- **ADR 0001:** added the Prisma-client boundary and the PORT-01 MySQL adapter-swap note (D-176).
- **PR #19, first CI run:** `integration` failed — `buildTestApp` calls `loadConfig()`, and the CI job only set the database/Redis/S3 variables (locally they came from `apps/api/.env`). Fixed by adding the remaining app settings (mail, origins, port, session) to the job's `env:` with the same non-secret placeholders as `.env.example`; verified locally by running `test:int` with only the CI variables (no `.env`) → 4/4 pass.
- **`FakeClock`:** its test stays in the integration file (it needs no database, but it is part of the harness it tests).

---

### PM0.2-S06 — Background job runtime and worker process

**1. Identity**
- **Feature:** application code can enqueue background jobs through a `JobQueue` port, and a separate worker process (`src/worker.ts`, same codebase) executes them with retries, exponential backoff and graceful shutdown. Modules register job processors and repeatable schedules through a job registry. `npm run dev` runs the API and the worker together.
- **Value:** SI-04 (FD-3: Express API + BullMQ worker). Emails (S10), the outbox dispatcher (S08) and later digests, deletion, exports, imports and AI jobs all run here (plan §1.1).

**2. Traceability**
- **SRS:** SI-04 (FD-3 reading).
- **Plan tasks:** M0.2 T6. File table row `src/worker.ts` ("Builds the container, registers BullMQ workers and repeatable jobs, starts the outbox dispatcher" — the dispatcher part is S08). §1.5 `shared/infrastructure/redis.ts`, `queue.ts`, `JobQueue` port. Plan DoD: "`npm run dev` runs the API and the worker."
- **Inherited acceptance:**
  - T6: "`enqueue(name, payload, { delay, jobId, attempts: 5, backoff: exponential })` and a worker factory with graceful shutdown."

**3. Scope**
- **Included:**
  - `shared/infrastructure/redis.ts`: `createRedis(config, { forWorker })` (ioredis). BullMQ workers need `maxRetriesPerRequest: null`; queue-side connections use the default. Connections are closed on shutdown.
  - `shared/application/ports.ts`: `JobQueue { enqueue<N extends JobName>(name: N, payload: JobPayloads[N], opts?: JobOptions): Promise<void> }`, `JobOptions = { delay?, jobId?, attempts?, backoffMs? }`, and an augmentable `interface JobPayloads {}` so each module declares its job names and payload types.
  - `shared/infrastructure/queue.ts`:
    - `BullMqJobQueue` implements `JobQueue`: one BullMQ `Queue` per job name, created lazily; defaults `attempts: 5`, `backoff: { type: 'exponential', delay: 1000 }`, `removeOnComplete: 1000`, `removeOnFail: 5000`; `jobId` gives de-duplication.
    - `createWorker(name, processor, { concurrency })`: logs completion at `debug` and failure at `warn`; reports to `ErrorReporter` only after the last attempt fails.
    - `closeAll()` for shutdown.
  - `src/jobs/registry.ts`: `JobRegistry` with `process(name, handler, opts)` and `schedule(name, { pattern | every }, payload)` for repeatable jobs. `src/jobs/index.ts` lists the registrations (empty in this slice; S10 adds `email.send`).
  - `src/worker.ts`: `loadConfig()` → container (with `service: 'worker'` logger) → registers every processor and repeatable job from the registry → starts workers. On `SIGTERM`/`SIGINT`, closes workers (waits for in-flight jobs up to the lifecycle timeout), queues and Redis.
  - Container: `redis`, `jobQueue`, `jobRegistry`.
  - `apps/api/package.json`: `dev` runs `dev:api` and `dev:worker` in parallel (with `concurrently` if PM0.1-S02 added it, otherwise added here [PROPOSED dependency]); `start:worker` = `node --env-file-if-exists=.env dist/worker.js`.
- **Excluded:**
  - The outbox dispatcher (S08).
  - Concrete jobs (S10 adds `email.send`; later phases add theirs).
  - The Socket.IO Redis adapter (P2.3).
  - The worker deployment (S12).
  - The redis health probe (S07).
- **Behavior after:**
  - `npm run dev` starts the API and the worker; both log JSON with `service` set.
  - In an integration test, a job enqueued through `JobQueue` is processed once by a worker; a processor that throws twice and then succeeds is retried and completes.
  - `SIGTERM` to the worker waits for the running job to finish (up to the timeout) and exits 0.
- **Edge cases:**
  - Two `enqueue` calls with the same `jobId` → one job.
  - A processor that always throws → 5 attempts, then the job is failed and reported once.
  - Redis unavailable at worker start → ioredis retries with backoff and logs; the process does not crash-loop.
  - Redis must be configured with `maxmemory-policy noeviction` (BullMQ requirement); local Redis default is fine; S12 sets it on Render (risk R-1).
  - Job payloads must be JSON-serializable; `Date` becomes a string. Document on the port.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/infrastructure/redis.ts` | New | ioredis connection factory | T6, §1.5 |
| `apps/api/src/shared/infrastructure/queue.ts` | New | `BullMqJobQueue`, `createWorker`, `closeAll` | T6, §1.5 |
| `apps/api/src/shared/application/ports.ts` | Existing | `JobQueue`, `JobOptions`, `JobPayloads` | §1.5 |
| `apps/api/src/jobs/registry.ts` | New | Processor and schedule registration | File table ("registers BullMQ workers and repeatable jobs"); plan §1.3 `src/jobs/` |
| `apps/api/src/jobs/index.ts` | New | Registration list (empty) | Extension point |
| `apps/api/src/worker.ts` | New | Worker bootstrap and shutdown | File table |
| `apps/api/src/container.ts` | Existing | `redis`, `jobQueue`, `jobRegistry`; shutdown hooks | Wiring |
| `apps/api/package.json` | Existing | `bullmq`, `ioredis`; `dev`, `dev:api`, `dev:worker`, `start:worker` | Plan DoD |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/infrastructure/redis.ts` | New | 30 |
| `apps/api/src/shared/infrastructure/queue.ts` | New | 80 |
| `apps/api/src/shared/application/ports.ts` | Modified | 14 |
| `apps/api/src/jobs/registry.ts` | New | 35 |
| `apps/api/src/jobs/index.ts` | New | 6 |
| `apps/api/src/worker.ts` | New | 40 |
| `apps/api/src/container.ts` | Modified | 10 |
| `apps/api/package.json` | Modified | 8 |
| **Total** | | **~225** |

**6. Implementation steps**
1. Write `test/integration/jobs.queue.test.ts` (cases in §7) using a test-only job name declared through `JobPayloads` augmentation in the test file. It fails because nothing exists yet.
2. Implement `redis.ts` and the `JobQueue` port types.
3. Implement `queue.ts`. Use a queue prefix per environment (`av:<NODE_ENV>`) so tests do not collide with the dev worker; tests use a unique prefix per run.
4. Implement `jobs/registry.ts` and `jobs/index.ts`.
5. Implement `worker.ts` with the lifecycle hooks (workers first, then queues, then Redis).
6. Add `redis`, `jobQueue` and `jobRegistry` to the container. The API process gets `jobQueue` (to enqueue) but does not start workers.
7. Update the `dev` scripts and add `start:worker`. Check that `npm run build` emits `dist/worker.js`.
8. Run `npm run dev`, confirm both processes start, and stop them with Ctrl+C.

**7. Testing plan**
- **Integration (real Redis):**
  - Enqueue → the processor receives the exact payload once.
  - A processor that fails twice then succeeds (short backoff override) → completes on attempt 3.
  - A processor that always fails with `attempts: 2` → fails after 2 attempts; `ErrorReporter` fake called once.
  - Two enqueues with the same `jobId` → processed once.
  - `delay: 200` → not processed before 200 ms (with a generous tolerance).
  - `schedule(name, { every: 100 })` → processed at least twice in 500 ms; the schedule is removed on close.
  - Graceful shutdown: `closeAll()` during a 300 ms job → the job completes before close resolves.
- **Unit:** registry rejects registering the same job name twice.
- **Regression risk:** forgetting `maxRetriesPerRequest: null` on worker connections makes BullMQ throw at start; covered by the integration test.

**8. Acceptance criteria**
- `npm run dev` starts both the API and the worker; stopping it stops both (plan DoD).
- The integration tests above pass locally and in the CI `integration` job.
- `npm run build && npm run start:worker -w @ayoungvest/api` starts the compiled worker, which logs `worker started` with the registered job names (none yet) and exits 0 on `SIGTERM`.

**9. Dependencies and integration**
- **Prerequisites:** S02 (logger), S03 (`ErrorReporter`). S01 (config, lifecycle).
- **Contracts provided:**
  - `JobQueue` port, `JobPayloads` augmentation pattern, `JobOptions` defaults (5 attempts, exponential backoff).
  - `JobRegistry.process` / `.schedule`, and `src/jobs/index.ts` as the single registration list.
  - `worker.ts` as the worker entry point (`start:worker`).
  - The `redis` connection in the container (used by S07, S11, P1.1 attempt counter, P2.3).
- **Downstream:** S07 (redis probe), S08 (dispatcher runs in the worker), S10 (`email.send`), S11 (Redis store), S12 (worker service), and every phase with jobs.
- **Parallel:** yes, with S04, S05 and S09 after S03.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~380** net (`queue.ts` 121, `runner.ts` 52, `bootstrap.ts` 45 (34 of them moved out of `main.ts`), `registry.ts` 39, `redis.ts` 32, `container.ts` +28, `worker.ts` 29, `ports.ts` +26, `index.ts` 9, config/scripts/`.env.example` ~13; tests ~266 excluded). Above the ~225 estimate because of the D-178 in-process switch and startup logging, the shared `bootstrap.ts` (signal and config-error handling for both entry points), retrying schedule creation while Redis is down, and lazy Redis connections. Implemented 2026-10-21 on `slice/pm0.2-s06`; PR #20: 10/10 checks (after the two fixes in the notes), Render preview `/api/v1/health` 200 and JSON 404 with the placeholder `REDIS_URL` (lazy Redis); founder approved 2026-10-21; merged into `main` (`5e542d5`), CI on `main` 10/10, live health 200; branch deleted.

**Founder decisions before implementation (2026-10-21)**
- **Hosted worker (D-178):** checked Render pricing 2026-10-21: background workers have no free instance (cheapest $7/month, 512 MB, 0.5 CPU); free covers web services (sleep after 15 min idle, 750 h/month), Postgres (1 GB, expires after 30 days) and Key Value (25 MB, in-memory only, lost on restart). Decision: build `src/worker.ts` as planned **plus** a config switch that lets the web service run the job workers in-process (default off); S12 decides how the hosted worker runs. Additions: (1) revisit trigger — before any real users (R1 pilot or P1.14 launch) move to a paid background worker and a persistent Key Value/Redis plan and estimate the monthly cost then; (2) every job must be idempotent, and important jobs (e.g. emails) are written to `outbox_events` in the same transaction so a lost Redis queue can be rebuilt from the outbox (S08/S10/P1.1 follow this); (3) log clearly at startup whether workers run in-process or separately.

**Implementation notes (2026-10-21)**
- **Versions:** bullmq **6.3.14** (2026-10-13, SLSA provenance) and ioredis **6.0.0** (2026-07-31): newest stable versions published more than 7 days before install; ioredis is an optional peer of bullmq (`>=5`), engines Node ≥ 20. `npm audit`: 0 vulnerabilities. npm blocked the optional `msgpackr-extract` install script (native speed-up); msgpackr falls back to pure JS, so no script was approved.
- **Design:**
  - **Ports:** `JobQueue`, `JobOptions` and the augmentable `JobPayloads` live in `shared/application/ports.ts`; the docs say payloads must be JSON-serializable and processors idempotent (D-178).
  - **Queue adapter:** `BullMqJobQueue` (one queue per job name, lazy) also has `schedule`/`unschedule` (BullMQ 6 `upsertJobScheduler`) for the runner. `JobWorkers.start/closeAll` logs job name and id only, never the payload, and reports to `ErrorReporter` only when the last attempt fails.
  - **Registry:** `JobRegistry` rejects duplicate processors and schedules without a processor.
  - **Runner:** `src/jobs/runner.ts` (`startJobWorkers`) is shared by `worker.ts` and by `main.ts` when `WORKER_MODE=in-process`.
  - **Startup logs:** the API logs either "job workers run in the separate worker process" or "job workers running in-process"; the worker logs "worker started" with `workerMode` and its job names, and warns if `WORKER_MODE=in-process` (both would run workers).
  - **Queue prefix:** `av:<NODE_ENV>`; tests use a unique prefix per test.
- **Redis:** connections are lazy (`lazyConnect`), so the API, and the Render preview with its placeholder `REDIS_URL`, starts without Redis. They reconnect with backoff (max 5 s) and log each error. Worker connections use `maxRetriesPerRequest: null`. If Redis is down at start, creating schedules retries every 5 s instead of exiting (no crash loop).
- **Shutdown order:** job workers (wait for running jobs) → remove this process's schedules → worker Redis → queues → API Redis → Prisma → error reporter.
- **`WORKER_MODE`:** new config value (`separate` | `in-process`, default `separate`), in `.env.example`. Not set in `render.yaml` yet: S12 decides (D-178).
- **`bootstrap.ts`:** the signal handling and readable config errors moved out of `main.ts` so `worker.ts` uses the same code.
- **Finding — `npm run dev` on Windows:** under `concurrently`, `tsx watch` hangs before starting when its stdin is a pipe (reproduced: `tsx watch` alone works; with a piped stdin it prints nothing and the API never listens). This affected the existing root `dev` too. Fix: `concurrently --raw` in the root and API `dev` scripts (children inherit the terminal). The cost is that lines lose their `[api]`/`[worker]` prefixes, but every API and worker log line already has `"service":"api"` or `"service":"worker"`. Verified: root `npm run dev` → API health 200, "worker started", web 200.
- **PR #20, first CI run:** `unit` failed — the worker SIGTERM process test (Linux-only, skipped on Windows) started the worker without `PORT`, which the shared config requires. Fixed the test env. (The hosted worker will need `PORT` set too — S12.) The second CI run then found a real bug: with no jobs registered, nothing held the event loop, so the worker exited 0 right after "worker started" (a hosted worker would restart in a loop; reproduced locally: `node dist/worker.js` exited after 1 s). Fixed with a keep-alive timer cleared on shutdown, plus a cross-platform test that the worker is still running 2 s after start.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (123 + 2 skipped on Windows — the SIGTERM tests run on Linux CI), test:tools, depcruise, build; `test:int` 11/11 (4 persistence + 7 job runtime), stable over 4 runs; `node dist/worker.js` logs "worker started" with `jobs: []`.

---

### PM0.2-S07 — Health check with dependency status and module registration

**1. Identity**
- **Feature:** `GET /api/v1/health` reports whether the API can reach PostgreSQL and Redis, plus the running version. It returns 200 when both are reachable and 503 with per-check status when either is not (your decision). It is delivered as the first real API module, which establishes the module convention `modules/<m>/index.ts` exporting `register(container, router)`.
- **Value:** hosting (S12) and uptime monitoring (P1.14) can detect a broken instance. The module convention is how every later feature plugs into `createApp` "without touching the plumbing" (plan M0.2 objective and "Integration").

**2. Traceability**
- **SRS:** SI-02, SI-04 (verifies the data services are reachable); MNT-01 (documented, tested module structure).
- **Plan tasks:** M0.2 T12 (health part), file table row `src/modules/health/http/health.routes.ts` ("DB + Redis ping, version"), plan "Integration: every later module exports `register(container, router)` from its `index.ts`".
- **Inherited acceptance:**
  - T12: "Integration test: `GET /api/v1/health` → 200."
  - Plan DoD: "`/api/v1/health` checks the DB and Redis."

**3. Scope**
- **Included:**
  - `modules/health/application/ports.ts`: `DependencyProbe { name: 'db' | 'redis'; check(): Promise<void> }`.
  - `modules/health/application/health.service.ts`: `HealthService.check()` runs all probes in parallel, each with a 1 s timeout, and returns `{ status: 'ok' | 'degraded', version, checks: Record<name, 'ok' | 'error'> }`. Probe errors are logged with the error, never returned.
  - `modules/health/infrastructure/db.probe.pg.ts`: `SELECT 1` through `prisma.$queryRaw`. This is the first raw-SQL file, so it follows rule R4: it lives in `infrastructure/`, is named `*.pg.ts`, and has the sibling `db.probe.mysql.md` (states that `SELECT 1` is identical on MySQL).
  - `modules/health/infrastructure/redis.probe.ts`: `redis.ping()`.
  - `modules/health/http/health.routes.ts`: `GET /health` → 200 `{ data: { status: 'ok', version, checks } }` or 503 `{ data: { status: 'degraded', version, checks } }`. The 503 body uses the `data` shape rather than the error envelope, because it is a status report that monitors parse in both states.
  - `modules/health/index.ts`: `register(container, router)` builds the probes and the service and mounts the route.
  - `src/modules/index.ts`: the ordered list of module registrations (`[health]`).
  - `src/app.ts`: creates the `/api/v1` router, calls each module's `register`, mounts the router before `notFound`/`errorHandler`. Removes the inline M0.1 health route.
  - Request logging skips `/api/v1/health` at `info` level (logs it at `debug`) to avoid noise from platform health checks.
- **Excluded:**
  - Storage and mail checks (failures there should not take the API out of rotation).
  - Rate limiting on health (it is never rate-limited).
  - Uptime monitor configuration (M0.4 T5 / P1.14).
  - The worker's own liveness (Render restarts a crashed worker process; no HTTP endpoint is planned).
- **Behavior after:**
  - With Docker services running: `curl localhost:3000/api/v1/health` → 200 `{"data":{"status":"ok","version":"dev","checks":{"db":"ok","redis":"ok"}}}`.
  - With Redis stopped: 503 with `"redis":"error"` and `"status":"degraded"`, within about 1 s.
- **Edge cases:**
  - A probe that hangs → counted as `error` after 1 s; the response is not delayed beyond the timeout.
  - No error message or connection string is ever included in the response.
  - The M0.1 S02 test asserting `{data:{status:'ok'}}` is replaced by the new shape (`status` is still `'ok'`, so the M0.1 Render health check keeps passing).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/health/application/ports.ts` | New | `DependencyProbe` | Layering (§1.4) |
| `apps/api/src/modules/health/application/health.service.ts` | New | Aggregation with timeouts | Health logic |
| `apps/api/src/modules/health/infrastructure/db.probe.pg.ts` | New | `SELECT 1` | DB check; R4 convention |
| `apps/api/src/modules/health/infrastructure/db.probe.mysql.md` | New (docs, 0 LOC) | MySQL note required by R4 | PORT rule |
| `apps/api/src/modules/health/infrastructure/redis.probe.ts` | New | `PING` | Redis check |
| `apps/api/src/modules/health/http/health.routes.ts` | New | Route and status mapping | File table |
| `apps/api/src/modules/health/index.ts` | New | `register(container, router)` | Module convention |
| `apps/api/src/modules/index.ts` | New | Ordered module list | Integration point |
| `apps/api/src/app.ts` | Existing | `/api/v1` router; module registration; remove inline route | Wiring |
| `apps/api/src/shared/http/middleware/http-logger.ts` | Existing (S02) | Health at `debug` | Noise control |
| `apps/api/src/modules/.gitkeep` | Existing (PM0.1-S04) | Delete (folder now has content) | Cleanup |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `modules/health/application/ports.ts` | New | 5 |
| `modules/health/application/health.service.ts` | New | 35 |
| `modules/health/infrastructure/db.probe.pg.ts` | New | 10 |
| `modules/health/infrastructure/redis.probe.ts` | New | 8 |
| `modules/health/http/health.routes.ts` | New | 18 |
| `modules/health/index.ts` | New | 15 |
| `src/modules/index.ts` | New | 8 |
| `src/app.ts` | Modified | 14 |
| `shared/http/middleware/http-logger.ts` | Modified | 4 |
| **Total** | | **~117 (shown as ~120)** |

**6. Implementation steps**
1. Write `health.service.test.ts` (unit, fake probes): all ok → `ok`; one throws → `degraded` with that check `error`; one hangs → `error` after the timeout (fake timers).
2. Implement the port and the service.
3. Write `test/integration/health.test.ts` (cases in §7), then implement the probes, routes, `index.ts` and `modules/index.ts`.
4. Change `createApp` to build the `/api/v1` router from `modules/index.ts`; delete the inline route and update the M0.1 test.
5. Add `db.probe.mysql.md`. Run `npm run depcruise` (R4 passes because the file is `infrastructure/**/*.pg.ts` with its note; the http layer imports only the module's application layer and `index.ts` wires infrastructure).
6. Adjust the HTTP logger for the health path.

**7. Testing plan**
- **Unit:** the three service cases above; the route maps `ok` → 200 and `degraded` → 503.
- **Integration (real DB and Redis via `buildTestApp`):**
  - `GET /api/v1/health` → 200 with `checks.db = 'ok'`, `checks.redis = 'ok'` and `version` (T12 acceptance).
  - With a container whose Redis probe points at an unused port → 503, `checks.redis = 'error'`, and no connection string in the body.
- **Architecture:** `depcruise` passes; `check-raw-sql` accepts `db.probe.pg.ts` and would fail if the `.mysql.md` were deleted (manual check).
- **Regression risk:** a future module registered after `notFound` would be unreachable; `createApp` keeps the module router before it, and the S03 test for `ROUTE_NOT_FOUND` still passes.

**8. Acceptance criteria**
- With Docker running, `curl -s localhost:3000/api/v1/health` returns 200 with `status: ok` and both checks `ok`.
- After `docker compose stop redis`, the same call returns 503 with `checks.redis: error` within 2 s; after `docker compose start redis`, it returns 200 again without restarting the API.
- `npm run test:int` includes the health integration test and passes in CI.
- `npm run depcruise` passes with the new module.

**9. Dependencies and integration**
- **Prerequisites:** S03 (router conventions, `notFound` ordering), S05 (Prisma client, harness), S06 (Redis connection).
- **Contracts provided:**
  - The module convention: `modules/<m>/index.ts` exports `register(container, router)`; `src/modules/index.ts` lists modules in order.
  - The health response shape (used by S12's Render health check and P1.14 uptime monitoring).
  - The first `*.pg.ts` + `*.mysql.md` example.
- **Downstream:** S12; every feature module from P1.1 on.
- **Parallel:** yes, with S08, S10 and S11 after S05 and S06.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~276** added / 18 removed (`health.service.ts` 80, `connection-log.ts` 47, `index.ts` 26, `http-logger.ts` +25, `prisma.ts` +18, `redis.ts` +18, `health.routes.ts` 17, `modules/index.ts` 11, `redis.probe.ts` 11, `db.probe.pg.ts` 10, `ports.ts` 5, `app.ts` +6/−9, `package.json` +2; tests and the `.mysql.md` note excluded). Above the ~120 estimate because of D-179 (5 s cache, shared in-flight check, liveness route) and the founder's 2026-10-22 logging decisions (throttled probe and connection-error logs, quiet health 503 lines, 30 s Redis backoff, own `pg` pool for recovery events), plus the `closeRedis` fix. Still under 500. Implemented 2026-10-21/22 on `slice/pm0.2-s07` (rebased on `8269eda`).

**Founder decisions before implementation (2026-10-21)**
- **Liveness vs readiness (D-179):** problem found: Render's `healthCheckPath` is `/api/v1/health`, and until S12 the hosted services have placeholder DB/Redis URLs, so a 503 would fail every deploy and restart the instance (later, a short Redis/Postgres outage would too). Decision: add `GET /api/v1/health/live` (always 200, no dependency checks) and make it Render's health check in `render.yaml`; `/api/v1/health` stays the full report (200/503). Additions: `/api/v1/health` is public, so it reports only per-dependency status (ok or down), never hostnames, error messages or connection details; cache its result for a few seconds; rate-limit it once S11 exists (supersedes "never rate-limited" in §3 Excluded — S11 must include it).
- **Check value:** `"down"` instead of the spec's `"error"` (`{"checks":{"db":"ok","redis":"down"}}`); spec text below is superseded where it says `error`.
- **Cache:** 5 s (probes keep the 1 s timeout; parallel requests share one in-flight check). Acceptance changes: after `docker compose stop redis` → 503 within **7 s**; after `docker compose start redis` → 200 again within **7 s**, without restarting the API.

**Implementation notes (2026-10-21)**
- **Module convention:** `modules/<m>/index.ts` exports `register(container, router)`; `src/modules/index.ts` lists modules in order; `createApp` mounts one `/api/v1` router before `notFound`/`errorHandler`. The inline M0.1 route and `modules/.gitkeep` are gone.
- **Health:** `HealthService` runs the probes in parallel (1 s timeout each, late rejections swallowed), caches the report for 5 s via the injected `Clock`, and shares one in-flight check. Probe errors go only to `onProbeError` → `logger.warn('health check failed')`; the response holds `ok`/`down` per dependency, `status` and `version` only. `GET /health/live` returns `{ data: { status: 'ok' } }` without checks. `render.yaml` `healthCheckPath` → `/api/v1/health/live`.
- **Raw SQL:** `db.probe.pg.ts` (`SELECT 1`) is the first `*.pg.ts`; its sibling `db.probe.mysql.md` exists. Manual check: removing the note makes `check-raw-sql` fail with the "missing sibling" message.
- **Logging:** successful requests to `/api/v1/health*` log at `debug`; a 503 still logs at `error`. Found during the manual run: the first version checked `req.url`, which is `/health` inside the mounted router, so health still logged at `info`. Fixed with `req.originalUrl`, plus a test with a mounted router.
- **Bug found and fixed — shutdown while Redis is down:** `closeRedis()` called `QUIT` on a connection that was reconnecting, and `QUIT` waits for Redis to come back, so shutdown hung until the 10 s lifecycle timeout. It now sends `QUIT` only when the connection is `ready` and drops it otherwise. Covered by the integration test's shutdown.
- **Unit tests** that only needed some route now use `/api/v1/health/live`, so they never touch PostgreSQL or Redis.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (132 + 2 skipped on Windows), test:tools, depcruise, build; `test:int` 14/14 (persistence 4, jobs 7, health 3).
- **Acceptance run (compiled API):** health 200 `{"status":"ok","version":"dev","checks":{"db":"ok","redis":"ok"}}`; `docker compose stop redis` → 503 `redis: down` after 6 s; `docker compose start redis` → 200 after 4 s without restarting the API; `/health/live` 200 throughout.
- **PR #21 — Render preview deploy failed (2026-10-21, deploy `dep-dbchptu1egvs73apatrg`, ~16 min, then `failure`)** while all 10 CI checks passed. Local simulation with the preview's placeholder env: the API starts, `/api/v1/health/live` → 200, `/api/v1/health` → 503 (`db: down, redis: down`) in ~1 s. Likely cause (not yet confirmed from the Render log): PR previews use the **live service's** settings, whose health check path is still `/api/v1/health`; the `render.yaml` change only reaches the live service after merge. **Founder decision 2026-10-22:** two-step rollout. The founder confirmed in the Render log that the preview failed after 15m32s (deploy `aafe1e7`), which fits the health check timing out on `/api/v1/health` → 503. (1) Prep PR `slice/pm0.2-s07-liveness` with only `/api/v1/health/live` and the `render.yaml` `healthCheckPath` change; its merge is pre-approved once CI and its preview pass. (2) After merging, confirm the live service uses `/api/v1/health/live` (tell the founder if it must be set in the dashboard). (3) Rebase S07, prove its preview passes, then ask for S07 approval. The founder checked the PR #21 deploy log: "Timed out after waiting for internal health check … at /api/v1/health", with the expected 503s (can't reach `preview-placeholder.invalid`; redis probe timed out after 1000 ms) — diagnosis confirmed.
- **Health logging (founder decision 2026-10-22):** probe failures log at `warn` **without full stack traces**, and only when a dependency's status changes (ok → down, down → ok) or at most once a minute while it stays down, so repeated health checks don't flood the logs. The request log line for a 503 from `/api/v1/health` is logged at `warn` (founder allowed info or warn; warn chosen because a degraded dependency is worth noticing), not `error`.
- **Connection-error logging and backoff (founder decision 2026-10-22):** Redis connection errors log at `warn` without stack trace on the first failure, then at most once a minute while disconnected, plus one `info` "redis reconnected" line on recovery. Same pattern for repeated PostgreSQL/Prisma connection errors. Redis reconnect backoff grows up to a **30 s** cap (was 5 s), so a missing Redis (e.g. Render's placeholder URL until S12) doesn't cause constant reconnect attempts.
- **Prep PR #22** (`slice/pm0.2-s07-liveness`): CI 10/10, preview healthy (`/live` 200, `/health` 200, JSON 404); merged into `main` as `8269eda` under the founder's pre-approval; CI on `main` 10/10. **The live deploy of `8269eda` failed** (`dep-dbcpfcdg1s2s73e3b9eg`, 04:57 → 05:12 UTC, ~15 min); Render kept the previous version running (live `/health` 200, `/live` 404). **Founder checked Render (2026-10-22):** the failed deploy was the Blueprint sync redeploying the **old** commit `5e542d5` with the new path ("Timed out … /api/v1/health/live"), because that route didn't exist there yet; then `8269eda` deployed and has been live since; the live service checks `/api/v1/health/live`, which returns 200 (re-checked). Lesson recorded in `docs/runbooks/local-dev.md` §7 (founder request): add a new health route first, change `healthCheckPath` in a later PR.
- **Connection-error logging (2026-10-22):** `shared/infrastructure/connection-log.ts` (`connectionLog`, `describeError`): first failure at `warn` with a one-line reason (no stack; AggregateError parts joined), then at most once a minute, one `info` "<name> reconnected" on recovery. Redis: `error` → failure, `ready` → recovery; reconnect delay doubles from 0.5 s to a 30 s cap (`redisRetryDelay`). Postgres: the adapter now gets our own `pg.Pool` (`disposeExternalPool: true`); pool `connect` → recovery, pool `error` → failure; Prisma `error` events that look like connection errors — or happen while Postgres is marked down (queries cut off by a server shutdown carry no detail) — go through it, other Prisma errors still log at `error`. `pg` 8.23.1 (newest eligible, already installed for the adapter; D-176 had listed `+ pg`) and `@types/pg` 8.23.1 (dev) pinned; `npm audit` 0.
- **Measured:** preview-placeholder simulation over ~20 s went from 15 "redis connection error" + 4 "prisma error" lines (all with stacks) to one warning per service, no stacks. Local outage (`docker compose stop postgres redis`, then start): 503 → 200, logs = one connection warning and one "reconnected" line per service, one "health check failed"/"recovered" per check, no `error` lines, no stacks.
- **Founder pre-approval (2026-10-22):** merge S07 if PR #21 CI is 10/10 and its Render preview shows `/api/v1/health/live` 200, `/api/v1/health` 503 with the placeholder settings (as designed), and no log flooding; then confirm CI on `main` and live `/api/v1/health/live`, delete the branch and start S08. If anything doesn't match, stop and ask.
- **PR #21 after the rebase (2026-10-22):** CI 10/10 on `82fa226`, but the **Render preview deploy failed again** (05:47 → 06:02 UTC, ~15 min). The same build run locally with the preview's placeholder env: `/live` 200, `/health` 503, one warning per check (no flooding). Likely cause (unconfirmed): PR #21's preview service was created on 2026-10-21 and kept the health check path it copied from the live service then (`/api/v1/health`). Per the pre-approval conditions, not merged; asked the founder. **Founder decision 2026-10-23:** close PR #21 with a comment linking the new PR and explaining the stale preview health check path; open a new PR from the same branch; merge only if its preview meets the pre-approval conditions (`/live` 200, `/health` 503 with placeholders, no log flooding). Runbook updated: preview services keep the settings they were created with.
- **PR #23 (replaces #21, 2026-10-23):** CI 10/10 on `dd632f8`; fresh preview deployed: `/live` 200, `/health` 503 (`db/redis: down`, placeholders), second call from the 5 s cache, JSON 404. Render logs not readable from here; Render's own checks only hit `/live` (no dependency access) and the identical build logged one warning per service locally. Merged under the founder's pre-approval as `cc29877`; CI on `main` 10/10; live deploy succeeded; live `/live` 200, live `/health` 503 with placeholders (as designed until S12); branches `slice/pm0.2-s07` and `slice/pm0.2-s07-liveness` deleted.
- **Results after rebase (local):** lint, typecheck, format, unit tests 140 + 2 skipped, test:tools, depcruise, build; `test:int` 14/14.

---

### PM0.2-S08 — Transactional outbox

**1. Identity**
- **Feature:** a use case can publish a domain event inside its database transaction (`EventPublisher.publish(tx, event)`); the event is stored in `outbox_events` only if the transaction commits. A dispatcher in the worker delivers each stored event to the in-process handlers registered for its type, at least once, with a lease-based claim (your decision), retries, and a dead-letter after 10 failed attempts.
- **Value:** durable side effects (notifications, emails, feed fan-out, search indexing, audit) without distributed transactions. It addresses the FMEA risk "notifications not delivered" and stays portable because it is a plain table (plan §1.5, §13.1 item 4).

**2. Traceability**
- **SRS:** SI-04 (FD-3 reading: worker-based side effects). Groundwork for NOT-01 delivery durability (P1.4).
- **Plan tasks:** M0.2 T7. File table row `src/worker.ts` ("starts the outbox dispatcher"). §1.5 `shared/application/events.ts`, `shared/infrastructure/outbox.ts`, `EventPublisher` port.
- **Inherited acceptance:**
  - T7: "`EventPublisher.publish(tx, event)` writes a row. The dispatcher in the worker polls `dispatched_at IS NULL` in batches of 100 in created order, calls the registered handlers, then marks the row dispatched. It retries with `attempts++` and dead-letters after 10 attempts (logged and sent to Sentry). Integration test: publish → dispatch → handler called once, even with two dispatcher instances (row claim via `UPDATE … WHERE dispatched_at IS NULL AND id = ?` affected-rows check; portable)."
  - Plan DoD: "The outbox … integration tests pass in CI."

**3. Scope**
- **Included:**
  - `shared/application/events.ts`: `interface DomainEventMap {}` (augmented by each module, for example `UserSignedUp: { userId }` in P1.1), `DomainEvent<T extends keyof DomainEventMap> = { type: T; payload: DomainEventMap[T]; occurredAt: string }`, and `EventHandler<T>`.
  - `shared/application/ports.ts`: `EventPublisher { publish(tx: Tx, event: DomainEvent): Promise<void> }`.
  - `shared/infrastructure/outbox.ts`:
    - `PrismaOutboxPublisher`: inserts `{ id: newId(), type, payload, created_at: clock.now() }` with the given `tx`.
    - `OutboxHandlerRegistry`: `on(type, handler)`; several handlers per type, called in registration order.
    - `OutboxDispatcher`:
      - polls every 1 s (plan §1.5);
      - selects up to 100 candidates `WHERE dispatched_at IS NULL AND attempts < 10 AND (locked_until IS NULL OR locked_until < now)` ordered by `created_at, id`;
      - claims each with `updateMany({ where: { id, dispatched_at: null, OR: [{ locked_until: null }, { locked_until: { lt: now } }] }, data: { locked_until: now + 30 s } })` and proceeds only if `count === 1` (portable affected-rows check);
      - runs the handlers; on success sets `dispatched_at = now`, `locked_until = null`;
      - on failure sets `attempts = attempts + 1`, `last_error` (truncated to 2,000 characters), `locked_until = null`;
      - when `attempts` reaches 10, logs at `error` and reports to `ErrorReporter` (dead-letter: the row stays with `dispatched_at IS NULL`, `attempts = 10`, and is no longer selected);
      - an event type with no registered handler is marked dispatched and logged at `warn` (no retry loop);
      - `start()` / `stop()` (stop waits for the current batch).
  - `src/worker.ts`: builds the registry from module registrations (none yet) and starts/stops the dispatcher with the lifecycle.
  - Container: `events: EventPublisher` (available to services in the API and worker), `outboxHandlers` (worker).
- **Excluded:**
  - Concrete events and handlers (P1.1 `UserSignedUp`, P1.4 notifications, …).
  - Purging dispatched rows after 30 days (P1.12 retention job).
  - A dead-letter admin view or replay command (not in the plan).
  - Strict global ordering (see edge cases).
- **Behavior after:**
  - In an integration test, an event published in a committed transaction is delivered to its handler once; an event published in a rolled-back transaction never is.
  - Two dispatcher instances running against the same table deliver each event exactly once (when handlers succeed).
- **Edge cases:**
  - Worker crash mid-handler → the lease expires after 30 s and another dispatcher retries the row (at-least-once). Handlers must therefore be idempotent; this is documented on `EventHandler`.
  - A handler that runs longer than 30 s could be double-delivered. The lease must stay well above expected handler time; handlers that need longer should enqueue a BullMQ job instead (plan §1.5 already routes emails that way).
  - Ordering is best-effort `created_at, id`; with two dispatchers or retries, a later event can be handled before an earlier one. Handlers must not assume order.
  - If one of two handlers for an event fails, both run again on retry (the first must be idempotent).
  - The `Json` payload is opaque (plan §2.2); it is never filtered in SQL.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/application/events.ts` | New | Typed event map and handler types | §1.5 |
| `apps/api/src/shared/application/ports.ts` | Existing | `EventPublisher` | §1.5 |
| `apps/api/src/shared/infrastructure/outbox.ts` | New | Publisher, registry, dispatcher | T7 |
| `apps/api/src/worker.ts` | Existing (S06) | Start and stop the dispatcher | File table |
| `apps/api/src/container.ts` | Existing | `events`, `outboxHandlers` | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/application/events.ts` | New | 22 |
| `apps/api/src/shared/application/ports.ts` | Modified | 6 |
| `apps/api/src/shared/infrastructure/outbox.ts` | New | 150 |
| `apps/api/src/worker.ts` | Modified | 10 |
| `apps/api/src/container.ts` | Modified | 10 |
| **Total** | | **~200** |

**6. Implementation steps**
1. Write `test/integration/outbox.test.ts` (cases in §7) with a test-only event type declared by `DomainEventMap` augmentation in the test file and the `FakeClock` for lease expiry. It fails because nothing exists yet.
2. Implement `events.ts` and the port.
3. Implement `PrismaOutboxPublisher` and make the commit/rollback tests pass.
4. Implement `OutboxHandlerRegistry` and `OutboxDispatcher` with an injectable `pollOnce()` so tests can drive it deterministically instead of waiting for the 1 s timer.
5. Implement claim, success, failure, dead-letter and no-handler paths; make each test pass.
6. Wire the dispatcher into `worker.ts` and the lifecycle; add `events` to the container.
7. Run the two-dispatcher concurrency test 20 times locally to check for flakiness.

**7. Testing plan**
- **Integration (real PostgreSQL):**
  - Publish inside `tx.run()` that commits → one row; `pollOnce()` → handler called once with the payload; row has `dispatched_at` set.
  - Publish inside `tx.run()` that throws → no row; handler never called.
  - Two dispatchers calling `pollOnce()` concurrently on 50 events → each handler call count is exactly 1 per event (T7 acceptance).
  - Handler fails once, then succeeds → `attempts = 1`, then dispatched on the next poll; `last_error` recorded after the failure.
  - Handler always fails → after 10 polls `attempts = 10`, the row is no longer selected, the logger has an `error` line and the `ErrorReporter` fake was called once.
  - Lease: a row claimed (`locked_until` in the future) is skipped by another dispatcher; after advancing the fake clock past `locked_until`, it is picked up.
  - No handler registered → row marked dispatched, `warn` logged.
  - Batch size: 150 events → first poll handles 100, second poll 50; delivery follows `created_at, id` within one dispatcher.
  - `stop()` while a batch runs → resolves after the batch.
- **Unit:** `last_error` truncation; registry allows several handlers per type, in order.
- **Regression risk:** a future query that filters on `payload` (forbidden by plan §2.2); review rule only.

**8. Acceptance criteria**
- The integration tests above pass locally and in CI (plan DoD).
- With `npm run dev` running, inserting an event through a temporary script (or a test) shows a `debug` dispatch log from the worker within about 1 s; a test event whose handler throws shows a `warn` per retry and one `error` at the 10th attempt.
- `npm run depcruise` passes (`outbox.ts` is infrastructure; `events.ts` and the port have no Prisma import).

**9. Dependencies and integration**
- **Prerequisites:** S03 (`ErrorReporter`), S05 (table, `Tx`, `TransactionRunner`, `newId`, `Clock`), S06 (worker process and lifecycle).
- **Contracts provided:**
  - `EventPublisher.publish(tx, event)` and the `DomainEventMap` augmentation pattern.
  - `OutboxHandlerRegistry.on(type, handler)` with the idempotency requirement.
  - Delivery semantics: at-least-once, best-effort order, 30 s lease, 10 attempts.
- **Downstream:** P1.1 (`UserSignedUp` → `email.send`), P1.2 (audit), P1.4 (notifications), P1.9 (search indexing), P1.12 (retention purge of dispatched rows), and every module with side effects.
- **Parallel:** yes, with S07, S10 and S11.
- **Unresolved:** none. The `locked_until` column is your approved deviation; record it in the plan's §9 database table when this slice merges.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~345** added / 10 removed (`outbox.ts` 233, `runner.ts` +37/−5, `events.ts` 23, `container.ts` +14, `outbox-status.ts` 14, `ports.ts` +10, `jobs/index.ts` +10, `package.json` +1, `redis.ts` comment move; tests ~333 excluded). Above the ~200 estimate because of the D-180 additions (exponential backoff with jitter, dead-letter count warnings and hourly report, read-only status command, dispatcher placement with instance id) and the throttled poll/schedule warnings. Under 500. Implemented 2026-10-24 on `slice/pm0.2-s08`. PR #24: 10/10 checks; Render preview `/live` 200, `/health` 503 (placeholders, as designed), JSON 404; founder approved 2026-10-24; merged into `main` (`9a34ae7`); branch deleted (CI on `main` and live check: see the post-merge summary).

**Founder decisions before implementation (2026-10-23)**
- **Dispatcher placement (D-180):** runs wherever the job workers run (worker process for `WORKER_MODE=separate`, API for `in-process`). Only one dispatcher active per environment even with several in-process API instances later; leases already prevent double handling, but log a warning if more than one dispatcher is active.
- **Retry spacing (D-180):** exponential backoff `min(2^attempts s, 10 min)` via `locked_until` (no schema change), ±20 % random jitter; dead-letter after attempt 10 as planned. Additions: dead-lettered events can be requeued by an admin (CLI now, admin UI later), audited; log a warning when an event is dead-lettered; expose a dead-letter count in the full health or admin metrics.
- **Superseded the same day (founder, 2026-10-23):**
  - *No dispatcher coordination:* the "only one dispatcher" request was too strong. Per-event leases already prevent double handling, so multiple dispatchers are safe and share the load. Each dispatcher logs its instance id and mode (`in-process` or `separate`) at startup; an integration test proves two dispatchers running at once deliver every event exactly once.
  - *No requeue CLI in S08:* S08 logs every dead letter at `warn` and exposes the dead-letter count. New P1.2 task and acceptance criterion: "outbox requeue command (single id or all dead), reason required, written to the audit log". Until then, requeuing in development uses a documented SQL statement in the runbook.
- **Dead-letter count (founder, 2026-10-23):** the dispatcher logs `warn` with the current dead-letter count when an event is dead-lettered (and at most hourly while any exist); `npm run outbox:status -w @ayoungvest/api` prints pending and dead counts and is **read-only**. Public health unchanged (D-179). The admin dead-letter metric is an explicit P1.2 task.
- **S06/S07 leftovers (fix in S08, list under "S06/S07 leftovers fixed" in the notes and PR):** (1) throttle the "could not create job schedule" warning (message only, first failure then once a minute); (2) move the misplaced comment in `redis.ts`.

**Implementation notes (2026-10-24)**
- **Types:** `shared/application/events.ts`: augmentable `DomainEventMap`; `NewDomainEvent` (`{ type, payload }`, what a use case publishes) and `DomainEvent` (`{ id, type, payload, occurredAt }`, what a handler receives; `occurredAt` = the row's `created_at`, set from the injected clock); `EventHandler` documents at-least-once delivery, idempotency and best-effort order. Port `EventPublisher.publish(tx, event)` in `ports.ts`. Small deviation from §3: the publisher takes the event without `occurredAt` and stamps it from the clock, so use cases can't store a time that disagrees with `created_at`.
- **Outbox (`shared/infrastructure/outbox.ts`):**
  - **Publisher:** `PrismaOutboxPublisher` inserts the row with the caller's `tx`.
  - **Registry:** `OutboxHandlerRegistry.on/handlersFor` allows several handlers per type, run in registration order.
  - **Dispatcher, polling:** `OutboxDispatcher.pollOnce()` selects up to 100 due rows (`dispatched_at IS NULL`, `attempts < 10`, `locked_until` null or `<= now`) ordered by `created_at, id`. It claims each with `updateMany(... ) → count === 1` and a 30 s lease, then runs the handlers.
  - **Dispatcher, outcomes:** success sets `dispatched_at` and clears `locked_until`. A failure increments `attempts`, stores `last_error` (2,000 characters max) and sets `locked_until = now + min(2^attempts s, 10 min) ±20 %`. The 10th failure dead-letters the row (`locked_until = null`, no longer selected), logs `warn` "outbox event dead-lettered" with the current dead-letter count, and reports to `ErrorReporter`. An event with no handler is marked dispatched with a `warn`.
  - **Dispatcher, lifecycle:** `start()` polls every 1 s. `stop()` waits for the running batch. Poll failures (e.g. database down) are logged at most once a minute, message only. While dead letters exist, a `warn` is repeated at most hourly.
  - **Log level change:** the spec said "error" for a dead letter; per D-180 it is `warn` plus the `ErrorReporter` report.
- **Placement (D-180):** `startJobWorkers` (`src/jobs/runner.ts`) now also starts the dispatcher, so it runs in the worker for `WORKER_MODE=separate` and in the API for `in-process`. It logs "outbox dispatcher started" with `instanceId` (`<host>-<pid>-<random>`) and `workerMode`. On shutdown it stops before the job workers. Handlers are registered in `src/jobs/index.ts` (`registerOutboxHandlers`, empty until P1.1). Container: `events`, `outboxHandlers`.
- **Status command:** `npm run outbox:status -w @ayoungvest/api` (`src/scripts/outbox-status.ts`) prints `{"pending":n,"dead":n}`. Read-only: two `count` queries. The runbook (`local-dev.md`) documents it and the development-only requeue SQL.
- **Plan §9:** the `0000_init` row now notes `locked_until` as the approved deviation.
- **S06/S07 leftovers fixed:**
  1. "could not create job schedule" (Redis down at worker start) logged a warning with a full stack every 5 s. It now logs the message only, on the first failure and then at most once a minute.
  2. The misplaced header comment in `redis.ts` (it sat above `redisRetryDelay`) moved back above `createRedis`.
- **Results (local, Docker running):**
  - **Checks:** lint, typecheck, format, unit tests (143 + 2 skipped), test:tools, depcruise and build all pass.
  - **Integration:** `test:int` 24/24 (outbox 10). The two-dispatcher "exactly once" test passed 20/20 runs.
- **Live check:** compiled worker with `LOG_LEVEL=debug`, then a test event published from a script.
  - The worker logged "outbox dispatcher started" (`instanceId`, `workerMode: separate`), then "outbox event has no handler" 0.8 s after publishing, and the row was marked dispatched. `outbox:status` showed `{"pending":0,"dead":0}`.
  - The spec's "warn per retry and one error at the 10th attempt" can't be watched live any more: with D-180's backoff the 10 attempts take about 17 minutes. The integration tests cover it with the fake clock.
- **Docker Desktop** had stopped again; it was started from `%LOCALAPPDATA%\Programs\DockerDesktop` and the containers were brought back with `npm run infra:up`.

---

### PM0.2-S09 — Object storage

**1. Identity**
- **Feature:** application code stores and deletes files through a `Storage` port, and gets either a public URL (public bucket) or a short-lived signed URL (private bucket). The S3 adapter works with MinIO locally and Cloudflare R2 in production.
- **Value:** SI-03 (FD-3: S3-compatible storage with API-signed URLs). Avatars and project media (public) and team files and attachments (private) build on it from P1.3 on.

**2. Traceability**
- **SRS:** SI-03 (FD-3 reading); SEC-04 groundwork (random object keys and private-by-default storage; type and size checks are P1.3).
- **Plan tasks:** M0.2 T8. §1.5 `shared/infrastructure/storage.s3.ts`, `Storage` port.
- **Inherited acceptance:**
  - T8: "`put({ bucket: 'public' | 'private', key, body, contentType })`, `delete`, `getSignedUrl(key, ttlSeconds)` and `publicUrl(key)`. Integration test against MinIO."
  - Plan DoD: "The outbox and storage integration tests pass in CI."

**3. Scope**
- **Included:**
  - `shared/application/ports.ts`: `Storage` with `put({ bucket, key, body: Buffer | Uint8Array, contentType })`, `delete({ bucket, key })`, `getSignedUrl(key, ttlSeconds)` (private bucket, GET) and `publicUrl(key)` (public bucket).
  - `shared/infrastructure/storage.s3.ts`: `S3Storage` using `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`. It maps `'public' | 'private'` to `S3_BUCKET_PUBLIC` / `S3_BUCKET_PRIVATE` and honors `S3_ENDPOINT`, `S3_REGION`, `S3_FORCE_PATH_STYLE` and the credentials.
  - `publicUrl(key)` = `${S3_PUBLIC_BASE_URL}/${encodeKey(key)}`. New config variable `S3_PUBLIC_BASE_URL` (local: `http://localhost:9000/av-public`; production: the R2 public bucket domain). This is needed because R2's public URL differs from its API endpoint.
  - `getSignedUrl` accepts 1–3,600 s and rejects anything else with a programming error (`RangeError`). The plan's proposed default TTL of 10 minutes (§2.4) is exported as `DEFAULT_SIGNED_URL_TTL_SECONDS = 600`.
  - Key validation: keys must match `^[a-z0-9-]+/[A-Za-z0-9._-]+$` (plan §2.4 `<prefix>/<uuid>.<ext>`); others throw `RangeError` (prevents path tricks).
  - Container: `storage`. Config and `.env.example`: `S3_PUBLIC_BASE_URL`.
- **Excluded:**
  - The upload middleware, magic-byte checks, size caps and EXIF stripping (P1.3, your decision).
  - The `GET …/signed-url` endpoints with authorization (each feature phase).
  - Multipart or streaming uploads for large files (not needed until P2.4/P3.2).
  - Bucket creation (Docker `minio-init` in M0.1; R2 buckets created manually in S12's runbook notes).
- **Behavior after:**
  - In an integration test against MinIO: an object put in the public bucket is downloadable anonymously at `publicUrl(key)`; an object in the private bucket is denied anonymously and downloadable through `getSignedUrl(key, 60)`; after `delete`, both return 404/403.
- **Edge cases:**
  - Signed URL after expiry → 403 (tested with a 1 s TTL).
  - `delete` of a missing key → resolves (S3 semantics); documented.
  - `contentType` is stored and returned on download.
  - Keys with spaces or `..` → rejected before any network call.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/application/ports.ts` | Existing | `Storage`, `BucketKind` | §1.5 |
| `apps/api/src/shared/infrastructure/storage.s3.ts` | New | `S3Storage` | T8 |
| `apps/api/src/config/env.ts` | Existing | `S3_PUBLIC_BASE_URL` | Config |
| `.env.example` | Existing | `S3_PUBLIC_BASE_URL` with local value | Env contract |
| `apps/api/src/container.ts` | Existing | `storage` | Wiring |
| `apps/api/package.json` | Existing | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/application/ports.ts` | Modified | 15 |
| `apps/api/src/shared/infrastructure/storage.s3.ts` | New | 80 |
| `apps/api/src/config/env.ts` | Modified | 3 |
| `.env.example` | Modified | 3 |
| `apps/api/src/container.ts` | Modified | 4 |
| `apps/api/package.json` | Modified | 3 |
| **Total** | | **~108 (shown as ~110)** |

**6. Implementation steps**
1. Write `test/integration/storage.s3.test.ts` (cases in §7) against the Docker / CI MinIO. Use a unique key prefix per run and delete the objects in `afterAll`.
2. Add the port types.
3. Implement `S3Storage` (client construction from config, `put`, `delete`, `getSignedUrl` with `GetObjectCommand`, `publicUrl`, key and TTL validation).
4. Add `S3_PUBLIC_BASE_URL` to config, `.env.example` and the CI integration env.
5. Wire `storage` into the container.
6. Write the unit tests for key and TTL validation (no network).

**7. Testing plan**
- **Integration (MinIO):**
  - Public put → anonymous `fetch(publicUrl(key))` → 200, same bytes, same `content-type`.
  - Private put → anonymous `fetch` of the plain URL → 403; `fetch(getSignedUrl(key, 60))` → 200.
  - `getSignedUrl(key, 1)`, wait 2 s → 403.
  - `delete` → subsequent fetches 404 (public) / 404 or 403 (private, signed).
  - `delete` of a missing key resolves.
- **Unit:** key `../x`, `a b/c`, `noprefix` → `RangeError`; TTL 0 and 3,601 → `RangeError`; `publicUrl` encodes the key.
- **Regression risk:** `S3_FORCE_PATH_STYLE` must be true for MinIO and may be false for R2; covered by config and the CI MinIO test.

**8. Acceptance criteria**
- The integration tests pass locally against Docker **RustFS** (D-150; MinIO images are no longer published) and in the CI `integration` job (plan DoD).
- **(D-150, required)** A storage contract test runs against the local RustFS service and passes: upload, download, public vs private access (anonymous read of a public object works; anonymous read of a private object is denied) and signed URLs (work before the TTL, fail after it). The adapter uses only the standard S3 API.
- A private object is never readable without a signed URL; a signed URL stops working after its TTL.
- `npm run depcruise` passes (AWS SDK imported only in infrastructure).

**9. Dependencies and integration**
- **Prerequisites:** S01 (config), S03 (`ports.ts`). M0.1 PM0.1-S03 (RustFS with buckets, D-150), PM0.1-S05 (local S3 in CI).
- **Contracts provided:** the `Storage` port, `DEFAULT_SIGNED_URL_TTL_SECONDS`, the key format, `S3_PUBLIC_BASE_URL`.
- **Downstream:** P1.3 (avatar upload), P1.6 (project media), P1.12 (export files), P2.4, P3.2, P3.15; S12 (env wiring for R2).
- **Parallel:** yes, with S04, S05 and S06 after S03 (independent of the database and Redis).
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~146** (`storage.s3.ts` 104, `ports.ts` +26, `env.ts` +6, `container.ts` +5, `package.json` +2, `.env.example` +2, CI env +1; tests excluded). Slightly above the ~110 estimate because of the hosted https rule and validation on every method (not only `put`). Implemented 2026-10-24 on `slice/pm0.2-s09`.

**Founder decisions before implementation (2026-10-24)**
- **`S3_PUBLIC_BASE_URL` rollout (D-182):** two steps. Prep PR `slice/pm0.2-s09-env` adds only an obviously fake placeholder to `render.yaml` (marked "replace in M0.2-S12"); after it merges, S09 makes the variable required. Standing rule for every new required env var; the prep PR is pre-approved under D-181 when CI and its preview pass, with no new costs and no real secrets. Real values, secrets or plan changes in `render.yaml` still need explicit approval.
- **Finding 2026-10-24 — new `npm audit` high advisory (not from S09):** GHSA-27r3-jxmh-p828 (CVSS 7.5, published 2026-10-23), `body-parser` < 2.4.0 (via Express 5.3.0, already on `main`): denial of service via trailing bytes after a compressed request body. Fix: `body-parser` **2.4.0** (published 2026-10-22 by the official maintainers via GitHub Actions trusted publishing, SLSA provenance) — a **minor** release, so D-177 (patch releases only) doesn't cover it; eligible under the 7-day rule from **2026-10-29**. D-181's audit condition fails until resolved. AWS SDK 3.1152.0 (client-s3 + s3-request-presigner, published 2026-10-14, Node ≥ 20) installed for S09 adds no advisories. Asked the founder. **Founder decision 2026-10-24 (D-183):** refuse compressed request bodies now with `express.json({ inflate: false })` plus a test, in a small security PR (`slice/pm0.2-s09-security`, approved if CI and preview pass); keep `inflate: false` permanently; upgrade body-parser/Express on or after 2026-10-29 (revisit trigger). Prep PR #25 approved explicitly (the audit finding is pre-existing and unrelated). Until the upgrade, ask before merging S09 and confirm the body-parser advisory is the only audit finding.

**Implementation notes (2026-10-24)**
- **Versions:** `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` **3.1152.0**: newest stable published more than 7 days before install (2026-10-14), same release for both so the shared `@smithy/*` packages match; Node ≥ 20. They add no audit findings. The only `npm audit` finding is the pre-existing `body-parser` advisory (D-183, upgrade due 2026-10-29).
- **Port:** `Storage` (`put`, `delete`, `getSignedUrl`, `publicUrl`), `BucketKind`, and `DEFAULT_SIGNED_URL_TTL_SECONDS = 600` in `shared/application/ports.ts`. Docs on the port: deleting a missing key succeeds; the key format.
- **Adapter:** `S3Storage` (`shared/infrastructure/storage.s3.ts`) maps `public`/`private` to the bucket names, honors endpoint, region, path style and credentials, and signs GET URLs for the private bucket.
  - **Key check** (`^[a-z0-9-]+/[A-Za-z0-9._-]+$`, plus no `.`/`..` segment): runs on **every** method, not only `put`, so a bad key throws `RangeError` before any network call.
  - **TTL check:** whole seconds, 1–3,600.
  - **`publicUrl`:** `S3_PUBLIC_BASE_URL` + the URL-encoded key.
- **Config:** `S3_PUBLIC_BASE_URL` is required and loses any trailing slash. In hosted environments it must be `https://`, consistent with the origin rules (small addition). In staging/production the existing placeholder refusal applies. Added to `.env.example`, the CI integration env, the test fixtures, and the founder's local `apps/api/.env` (non-secret local value; not committed). On Render the placeholder arrived first through prep PR #25 (D-182).
- **Tests:**
  - **Unit (no network):** bad keys (`../x`, `a b/c`, `noprefix`, `avatars/../x`, a leading `/`, an uppercase prefix, `a/b/c`) are rejected by all four methods. TTLs 0, 3,601, 1.5 and −1 are rejected. Also covered: the public URL and the signed URL path with `X-Amz-Expires`. Config tests cover required, trailing slash and hosted https.
  - **Contract test against RustFS (D-150):** public object readable anonymously with the same bytes and content type; private object 403 anonymously and 200 through a signed URL; a 1 s signed URL is 403 after 2.1 s; after `delete` the public URL is 404 and the signed URL 403/404; deleting a missing key resolves. Each run uses a unique key prefix and deletes its objects afterwards.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (157 + 2 skipped), test:tools, depcruise, build; `test:int` 28/28 (storage 4).
- **S06 leftover fixed — flaky SIGTERM process test:** PR #26's `unit` job failed once (worker SIGTERM test exit 143), then passed on a re-run. Cause: the tests started the API/worker through the `tsx` CLI, which relays SIGTERM to a child process and SIGKILLs it (exit 128+15 = 143) if the child doesn't confirm over IPC within ~2 × 30 ms; a busy event loop at that moment (e.g. the outbox dispatcher's first poll) loses the race. Production runs `node dist/*.js` without that wrapper. Fix: the process tests now run `node --import tsx …` (one process, SIGTERM goes straight to our handler).
- **Merge:** under D-183 the D-181 audit condition can't be met until the body-parser upgrade, so the founder must approve the S09 merge explicitly.
- **Prep PRs:** #25 (`S3_PUBLIC_BASE_URL` placeholder) merged as `ad360bd`; security PR #26 (D-183, `inflate: false`) merged as `cf6422f` (first `unit` run hit the flaky SIGTERM test, passed on re-run; preview: gzip POST → 415 `UNSUPPORTED_TYPE`; live: gzip POST → 415).
- **PR #27:** founder pre-approved the merge (2026-10-24) if CI 10/10, preview healthy and `npm audit` shows only GHSA-27r3-jxmh-p828. Met: CI 10/10 (Linux SIGTERM tests pass with the loader fix), preview `/live` 200, `/health` 503 with placeholders, audit = body-parser only. Merged as `9154306`; CI on `main` 10/10; branch deleted.

---

### PM0.2-S10 — Transactional email delivery

**1. Identity**
- **Feature:** the API can send localized transactional email reliably. A `Mailer` port has SMTP (Mailpit locally) and Resend adapters selected by `MAIL_PROVIDER`. A renderer builds HTML and plain-text bodies from `email` namespace strings in `packages/shared/locales/en/email.json` with a shared layout. An `email.send` background job renders and sends, with the job runtime's retries. Tests use a fake mailer that captures messages.
- **Value:** SI-05 (verification, password reset, digests, deadline alerts). P1.1's outbox handler enqueues `email.send` (plan P1.1 T4) and needs this delivery path to exist.

**2. Traceability**
- **SRS:** SI-05; C-2 / SEC-02 (provider key server-side only).
- **Plan tasks:** M0.2 T9. Test helper `test/helpers/mailer.ts` (file table). §1.5 `shared/infrastructure/mailer.smtp.ts`, `mailer.resend.ts`, `Mailer` port. Plan §2.6 "`test/helpers/app.ts` builds `createApp` with … a fake Mailer (captures emails)".
- **Inherited acceptance:**
  - T9: "`Mailer` port (`send({ to, subject, html, text, headers })`), SMTP adapter (Mailpit locally) and Resend adapter selected by `MAIL_PROVIDER`. The test fake captures messages. Email templates are rendered by `shared/infrastructure/email/render.ts` from i18n keys (`email` namespace) into a simple layout with HTML + text."
  - Your decision: M0.2 owns `packages/shared/locales/en/email.json` and a server-side lookup, independent of M0.3.

**3. Scope**
- **Included:**
  - `shared/application/ports.ts`: `Mailer { send(msg: EmailMessage): Promise<void> }` with `EmailMessage = { to, subject, html, text, headers? }`.
  - `shared/infrastructure/mailer.smtp.ts`: Nodemailer transport from `MAIL_SMTP_HOST`, `MAIL_SMTP_PORT`, optional `MAIL_SMTP_USER` / `MAIL_SMTP_PASS`; `from = MAIL_FROM`.
  - `shared/infrastructure/mailer.resend.ts`: `fetch` to the Resend REST API (`POST https://api.resend.com/emails`) with `RESEND_API_KEY`. No SDK dependency (A-4). A non-2xx response throws with the status and Resend's error code (never the API key), so the job retries.
  - `shared/infrastructure/mailer.factory.ts`: picks the adapter from `MAIL_PROVIDER` (`smtp | resend`).
  - Config: `MAIL_PROVIDER` enum; `RESEND_API_KEY` required when `MAIL_PROVIDER=resend`; optional `MAIL_SMTP_USER`, `MAIL_SMTP_PASS`. `.env.example` updated.
  - `packages/shared/locales/en/email.json`: layout strings only (`layout.footer`, `layout.ignoreNotice`, `layout.signature`). P1.1 adds the verify and reset templates here.
  - `shared/infrastructure/email/templates.ts`: `EmailTemplate = { id, subjectKey, paragraphKeys, action?: { labelKey, urlVar } }` and `defineEmailTemplate()`. A template registry so modules register their templates (P1.1 `modules/identity/email/*`).
  - `shared/infrastructure/email/render.ts`: `renderEmail(template, locale, vars) → { subject, html, text }`. It looks up `email:<key>` in the locale JSON (falls back to `en`, throws on a missing key), interpolates `{{var}}` with HTML escaping in the HTML part and no escaping in the text part, and wraps the result in the layout.
  - `shared/infrastructure/email/layout.ts`: the HTML layout (inline styles, max width 600 px, `lang` attribute, the action as a button link) and the text layout.
  - `src/jobs/email.send.ts`: the `email.send` processor with payload `{ to, templateId, locale, vars }` (declared through `JobPayloads`); looks up the template, renders and calls `mailer.send`. Registered in `src/jobs/index.ts`. An unknown `templateId` fails without retry (BullMQ `UnrecoverableError`).
  - Container: `mailer`, `emailTemplates`.
  - Test helper `test/helpers/mailer.ts`: `FakeMailer` with `sent[]`, `last()`, `clear()`; `buildTestApp` uses it by default (test code, 0 LOC).
- **Excluded:**
  - Verification and reset templates and their strings (P1.1 T11).
  - Unsubscribe links, `List-Unsubscribe` headers, digests and preferences (P2.2, COM-03).
  - SPF/DKIM/DMARC DNS setup (M0.4 / P2.2, COM-03).
  - Amharic and Afaan Oromoo email strings (P2.11, P3.9). The renderer already supports the locale argument and the `en` fallback.
  - Email bounce or complaint webhooks (not in the plan).
- **Behavior after:**
  - With `npm run dev` and Mailpit running, enqueuing `email.send` with a test template (registered in a test or a dev script) shows the email in Mailpit (http://localhost:8025) with both HTML and text parts.
  - In tests, `FakeMailer.sent` contains the rendered message.
- **Edge cases:**
  - A variable value containing `<script>` is escaped in HTML and shown literally in text.
  - A missing variable referenced by a string → render throws (a template bug fails loudly in tests instead of sending "Hello {{name}}").
  - A locale without the key → `en` fallback; a key missing in `en` → throw.
  - A Resend 429/5xx → thrown → retried by the job runtime (5 attempts, exponential); a 4xx validation error is also thrown and will exhaust retries, then be reported (S06).
  - The recipient address and the rendered body are not logged (MNT-02: tokens appear in links). The job logs only `templateId` and job ID.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/application/ports.ts` | Existing | `Mailer`, `EmailMessage` | T9 |
| `apps/api/src/shared/infrastructure/mailer.smtp.ts` | New | SMTP adapter | T9 |
| `apps/api/src/shared/infrastructure/mailer.resend.ts` | New | Resend adapter (fetch) | T9 |
| `apps/api/src/shared/infrastructure/mailer.factory.ts` | New | Provider selection | T9 |
| `apps/api/src/shared/infrastructure/email/templates.ts` | New | Template type and registry | Contract for P1.1 templates |
| `apps/api/src/shared/infrastructure/email/render.ts` | New | Lookup, interpolation, escaping | T9 |
| `apps/api/src/shared/infrastructure/email/layout.ts` | New | HTML and text layout | T9 ("simple layout") |
| `packages/shared/locales/en/email.json` | New | Layout strings | Your decision |
| `apps/api/src/jobs/email.send.ts` | New | `email.send` processor | Delivery path P1.1 enqueues (A-1) |
| `apps/api/src/jobs/index.ts` | Existing (S06) | Register `email.send` | Wiring |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Mail variables | Config |
| `apps/api/src/container.ts` | Existing | `mailer`, `emailTemplates` | Wiring |
| `apps/api/package.json` | Existing | `nodemailer`, `@types/nodemailer` | Dependency (plan §1.2) |
| `apps/api/test/helpers/mailer.ts` | New (test, 0 LOC) | `FakeMailer` | File table |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/application/ports.ts` | Modified | 10 |
| `apps/api/src/shared/infrastructure/mailer.smtp.ts` | New | 25 |
| `apps/api/src/shared/infrastructure/mailer.resend.ts` | New | 30 |
| `apps/api/src/shared/infrastructure/mailer.factory.ts` | New | 12 |
| `apps/api/src/shared/infrastructure/email/templates.ts` | New | 25 |
| `apps/api/src/shared/infrastructure/email/render.ts` | New | 50 |
| `apps/api/src/shared/infrastructure/email/layout.ts` | New | 40 |
| `packages/shared/locales/en/email.json` | New | 7 |
| `apps/api/src/jobs/email.send.ts` | New | 20 |
| `apps/api/src/jobs/index.ts` | Modified | 2 |
| `apps/api/src/config/env.ts`, `.env.example` | Modified | 10 |
| `apps/api/src/container.ts` | Modified | 4 |
| `apps/api/package.json` | Modified | 3 |
| **Total** | | **~238 (shown as ~240)** |

**6. Implementation steps**
1. Write `render.test.ts` first with an in-memory dictionary and a test template (cases in §7). Implement `templates.ts`, `render.ts` and `layout.ts`. `render.ts` imports `@ayoungvest/shared/locales/en/email.json` through a JSON import (add the `exports` entry for `./locales/*` to `packages/shared/package.json` if missing).
2. Create `email.json` with the layout keys.
3. Implement the port and `FakeMailer`; switch `buildTestApp` to the fake.
4. Implement `mailer.smtp.ts`. Integration test: send through the Docker Mailpit and read it back through Mailpit's HTTP API (`GET http://localhost:8025/api/v1/messages`).
5. Implement `mailer.resend.ts`. Unit test with a stubbed `fetch`: request shape, `Authorization: Bearer` header, error on non-2xx without the key in the message.
6. Implement `mailer.factory.ts` and the config rules (`RESEND_API_KEY` required for `resend`); unit tests.
7. Implement `jobs/email.send.ts`, register it, and add the integration test through the job runtime.
8. Add Mailpit to the CI `integration` job services if PM0.1-S05 did not include it (it listed postgres, redis and MinIO only), so the SMTP test runs in CI.

**7. Testing plan**
- **Unit (`render.test.ts`):** subject and paragraphs resolved; `{{name}}` interpolated; `<script>` escaped in HTML and literal in text; the action renders as a link with the URL variable; missing variable → throws; `am` locale missing key → `en` text; key missing in `en` → throws; output has both `html` and `text`.
- **Unit (adapters):** Resend request body and headers; Resend 500 → throws with status; error message does not contain the API key. Factory picks SMTP vs Resend; `MAIL_PROVIDER=resend` without `RESEND_API_KEY` → config error.
- **Integration:** SMTP adapter → message visible in Mailpit with HTML and text parts. `email.send` job with a test template → `FakeMailer.sent` has one rendered message; unknown `templateId` → failed once, no retries.
- **Security:** the worker log for an `email.send` job contains neither the recipient nor the body.
- **Regression risk:** P1.1 adds keys to `email.json`; a missing key would throw at render time — covered by P1.1's own template tests.

**8. Acceptance criteria**
- With Docker and `npm run dev` running, enqueuing `email.send` for a test template delivers a message visible in Mailpit with an HTML part (layout applied) and a text part.
- `MAIL_PROVIDER=resend` without `RESEND_API_KEY` stops the API at boot with a message naming `RESEND_API_KEY`.
- All unit and integration tests above pass locally and in CI.
- No email body or recipient appears in logs.

**9. Dependencies and integration**
- **Prerequisites:** S03 (`ports.ts`, `ErrorReporter`), S06 (job runtime, registry, `JobPayloads`). S01 (config).
- **Contracts provided:**
  - `Mailer` port; `FakeMailer` test helper.
  - `defineEmailTemplate` and the template registry (P1.1 registers `verify-email`, `reset-password`).
  - The `email.send` job and its payload `{ to, templateId, locale, vars }`.
  - `packages/shared/locales/en/email.json` (M0.3 adds the other namespaces beside it; P1.1 adds template strings).
- **Downstream:** P1.1 (T4, T8, T11), P1.12 (deletion confirmation), P2.2 (digests), P2.7 (deadline alerts); S12 (Resend env).
- **Parallel:** yes, with S07, S08 and S11.
- **Unresolved:** A-1 (this slice owns the `email.send` processor) and A-4 (Resend via `fetch`) are open for your confirmation (§10).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~620** added / 8 removed (`email.send.ts` 150, `render.ts` 105, `mailer.resend.ts` 67, `mailer.smtp.ts` 58, `templates.ts` 34, `address.ts` 33, `ports.ts` +31, `layout.ts` 28, `container.ts` +19, `mailer.factory.ts` 17, `email/errors.ts` 15, `jobs/index.ts` +14, `queue.ts` +14, `env.ts` +10, `errors.ts` +8, `email.json` 7, `.env.example` +5, CI +4, package files +3; tests excluded). **Over the 500-LOC cap** (estimate ~240) because of D-184/D-185: recipient lookup and verified-address rules, idempotency marker and Resend header, error classes and throttled configuration reports, strict address validation, per-job retention. **Founder decision (D-186):** split into PR A (`slice/pm0.2-s10a`, ~330 LOC: port, adapters, address validation, templates, renderer, layout, `email.json`, FakeMailer, CI Mailpit) and PR B (`slice/pm0.2-s10b`, ~290 LOC: `email.send` job, recipient rules, idempotency marker, retention, `PermanentJobError`), both after the nodemailer upgrade; merge A then B under D-181 if each has CI 10/10, a healthy preview and audit = body-parser only.

**Founder decisions before implementation (2026-10-24, D-184)**
- **A-1 confirmed — S10 owns the `email.send` processor.** Additions: (1) payload preferably `{ userId, templateId, locale, vars }`, the address looked up at send time (less personal data in Redis, always current); a raw `to` only where no account exists yet (e.g. invites), validated; (2) job data removed from Redis soon after completion (short `removeOnComplete`/`removeOnFail` retention); (3) every email job has an idempotency key so a retry can't send the same email twice; (4) logs and Sentry never include the recipient address or rendered content (D-168).
- **A-4 confirmed — Resend via `fetch`, no SDK.** Additions: request timeout (e.g. 10 s); Resend's `Idempotency-Key` header set from the job's idempotency key; 429 and 5xx retryable, other 4xx permanent (logged at `warn` without recipient or key).
- **Permanent errors skip retries.** Additions: 401/403 from Resend or SMTP authentication failures mean a configuration problem affecting all email → log at `error` and report to Sentry once (throttled, never the key); permanent per-email failures (400/422, bad address) stay at `warn`, without the recipient.
- **Follow-ups (2026-10-24):**
  - *Recipient lookup:* S10 defines an `EmailRecipients` port; the container's default fails clearly before P1.1; tests use a fake. **P1.1 acceptance criterion:** "EmailRecipients implemented from the users table, with a test". Raw `to` (e.g. invites) works now, validated.
  - *No address at send time:* skip, no retry, `info` log with templateId and userId only. Each template declares whether it needs a **verified** address: account-security templates (verification, password reset, "this wasn't me") may use the current unverified address; all others need a verified one. Deleted or suspended accounts never get email, except notices legally or securely required for that state (decided per template in P1.1/P1.11).
  - *Idempotency:* the caller's idempotency key (e.g. the outbox event id) is the BullMQ jobId and Resend's `Idempotency-Key`; after a successful send a Redis marker `email:sent:<key>` (the key only, no address; value = timestamp; 24 h TTL) makes a retry skip. The remaining window (crash between a successful send and writing the marker) is documented here; in production Resend's header covers it.
  - *Retention:* completed email jobs removed at once; failed kept **24 hours** (founder correction 2026-10-24; the answer was first recorded as 7 days).
- **Finding 2026-10-24 — nodemailer advisories:** the newest eligible nodemailer (10.1.2, 2026-10-16, GitHub Actions trusted publishing with SLSA provenance, bundles its own types so `@types/nodemailer` isn't needed) has three **moderate** advisories (GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w, GHSA-85x2-q946-cp5h; CVSS 6.5; address parser misreads crafted addresses with comments, `;` in quoted text, or `>` in a quoted local part, so mail can go to a recipient the header doesn't name). Fixed in **10.1.4** (2026-10-18), eligible under the 7-day rule from 2026-10-25 ~12:00 UTC; D-177 doesn't apply (moderate, not high/critical). Relevant to the raw-`to` path (user-supplied invite addresses). Asked the founder. **Founder decision (D-185):** build now with 10.1.2; open the PR only after upgrading to the newest eligible fixed version (≥ 10.1.4) on/after 2026-10-25 12:00 UTC. Strict address validation on both SMTP and Resend paths: accept plus-addressing, dots, hyphens, subdomains; reject display names, quotes, comments, angle brackets, semicolons, commas, whitespace, control characters; tests for the three advisory patterns and a list of valid addresses.

**Implementation notes (2026-10-24, branch `slice/pm0.2-s10`, not yet a PR: nodemailer must first be upgraded, D-185)**
- **Versions:** nodemailer **10.1.2** for now (GitHub Actions trusted publishing, SLSA provenance; ships its own types, so no `@types/nodemailer`). Has three moderate advisories, so it must be upgraded to the newest eligible fixed version (≥ 10.1.4) on or after 2026-10-25 12:00 UTC before the PR (D-185). `npm audit`: body-parser (high, D-183) + nodemailer (moderate).
- **Templates and rendering** (`shared/infrastructure/email/`):
  - `templates.ts`: `defineEmailTemplate` and `EmailTemplateRegistry` (duplicate ids rejected). Each template declares `recipient: 'verified' | 'current'` and optional `allowedAccountStates`.
  - `render.ts`: keys come from `@ayoungvest/shared/locales/<locale>/email.json`, loaded at runtime through the new `./locales/*` package export. Lookup falls back to `en`; a key missing in `en`, or a missing variable, throws. `{{var}}` is HTML-escaped in the HTML part and kept as is in the text part.
  - `layout.ts`: inline styles, 600 px, `lang`, the action as a button link.
  - `email.json` holds the layout strings only (P1.1 adds templates).
- **Address check (D-185):** `address.ts` (`isDeliverableAddress` / `assertDeliverableAddress`) runs in both adapters and at enqueue time. It allows a bare `local@domain` with plus-addressing, dots, hyphens and subdomains, and rejects display names, quotes, comments, angle brackets, `;`, `,`, whitespace and control characters. Nodemailer gets the address as `{ name: '', address }`.
- **Adapters:**
  - **Errors:** `MailDeliveryError(kind)`, where kind is `retryable`, `permanent` or `configuration`. Messages carry only the status/code, never the recipient, body or key.
  - **SMTP** (`mailer.smtp.ts`): nodemailer with optional `MAIL_SMTP_USER/PASS`. EAUTH/530/535 → configuration, other 5xx → permanent, 4xx/connection errors → retryable.
  - **Resend** (`mailer.resend.ts`): `fetch` with a 10 s timeout, Bearer key and `Idempotency-Key`. 429/5xx/network/timeout → retryable, 401/403 → configuration, other 4xx → permanent; only Resend's error *name* is kept.
  - **Factory:** `mailer.factory.ts` picks the adapter from `MAIL_PROVIDER`.
  - **Config:** `RESEND_API_KEY` is required when `MAIL_PROVIDER=resend`. These are optional variables, so the D-182 two-step rollout doesn't apply; the real key is set in S12.
- **`email.send` (`src/jobs/email.send.ts`):**
  - **Payload:** `{ userId | to, templateId, locale, vars, idempotencyKey }`.
  - **Enqueueing:** `enqueueEmail` checks the key format and a raw `to`, uses the key as BullMQ `jobId`, removes completed jobs at once and keeps failed jobs 24 hours (new `JobOptions.removeOnComplete` / `keepFailedForSeconds`).
  - **Processor steps:**
    1. A Redis marker `email:sent:<key>` present → skip.
    2. Unknown template → `PermanentJobError`.
    3. Resolve the address. Raw `to` is validated. For a `userId`, `EmailRecipients.lookup` decides: no user, an account state not allowed, or an unverified address for a `verified` template → skip with an `info` log (no address).
    4. Render; a render error → permanent.
    5. Send. Retryable errors rethrow. A permanent error becomes `PermanentJobError`. A configuration error logs at `error`, is reported at most once an hour, and becomes `PermanentJobError`.
    6. Write the marker (timestamp, 24 h).
  - **Remaining window:** a crash between a successful send and writing the marker → the retry sends again. In production Resend's `Idempotency-Key` (24 h) drops that duplicate.
- **Job runtime:** `JobWorkers` turns `PermanentJobError` into BullMQ's `UnrecoverableError` (fails at once, no report, since the attempts aren't used up).
- **Container and recipients:** the container adds `mailer` (overridable), `emailTemplates` and `emailRecipients`. Before P1.1, `emailRecipients` defaults to "not available before P1.1".
- **Tests:** `test/helpers/mailer.ts` `FakeMailer` is the default in `buildTestApp`. CI integration job: Mailpit service added (same image as docker-compose).
  - **Unit:** render (interpolation, escaping, missing key/variable, `en` fallback, shipped dictionary, path-like locale rejected); address (8 valid addresses including plus-addressing and subdomains, the three advisory patterns, and other rejects); Resend (request shape, headers, timeout signal, status classes, no key or recipient in errors, network errors, bad address before any request); SMTP classification; factory; config.
  - **Integration:**
    - SMTP → Mailpit with HTML and text parts.
    - Processor with real Redis: one send per idempotency key, marker set, no address in logs; skip for a missing, unverified or deleted user; account-security template to an unverified address; permanent failures; retryable rethrown; configuration error logged twice but reported once.
    - Through the job runtime: delivered once; an unknown template fails after 1 attempt.
    - Enqueue-time rejects.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (211 + 2 skipped), test:tools, depcruise, build; `test:int` 36/36 (email 8).
- **Acceptance run:** a temporary dev script registered a test template, ran the job workers in-process and enqueued `email.send`. Mailpit received it (to the plus-address, HTML with the 600 px layout and `lang="en"`, plus a text part).
- **nodemailer upgrade (2026-10-25, D-185):** upgraded to **10.1.5**, the newest eligible fixed version (published 2026-10-18 by GitHub Actions with SLSA provenance; 10.1.6 and later are under 7 days old). `npm audit` now shows body-parser only.
- **PR A, #33 (2026-10-25):**
  - **First run:** `gitleaks` found no leaks, but the D-167 check failed because two new `gitleaks:allow` markers (`env.test.ts`, `mailer.test.ts`) had no reason. Fixed by adding reasons and listing both in the PM0.1-S06 table, whose stale line number for `main.process.test.ts` (51, now 70) was corrected too.
  - **Second run:** CI 11/11. The preview matched the pre-S12 baseline: `/live` 200, `/health` 503 with the placeholder database and Redis. Audit: body-parser only.
  - **Result:** merged under the S10 pre-approval as `bf2d480`; branch deleted.
  - **Local checks:** `test:int` 29/29 on s10a after Docker was rebuilt.
- **PR B, #34 (2026-10-25):** local `test:int` 36/36. CI 9/9 (e2e and size skipped, no web changes, D-192). Preview on `1d2e29e`: `/live` 200, `/health` 503 with placeholders. No new dependencies. Merged under the S10 pre-approval as `db73c5c`; branch deleted. S10 is complete.

---

### PM0.2-S11 — Rate limiting

> **Note from PM0.2-S07 (D-179):** `GET /api/v1/health` must be rate-limited too (it was "never rate-limited" in the original S07 text). `GET /api/v1/health/live` is Render's health check: keep it out of the limit or give it a limit Render's checks can't hit.

**1. Identity**
- **Feature:** any route can be protected with `rateLimit(policyName)`. Counters live in Redis, so limits hold across API instances. Exceeding a limit returns 429 `RATE_LIMITED` with `Retry-After` in the standard error envelope. Every policy from plan §2.4 is defined in one table. A `RateLimiter` port gives services domain-level counters (`hit(key, windowSec, max)`) for limits that are not per-route (for example the ACC-04 lockout in P1.1 and the NET-03 limits in P1.5).
- **Value:** SEC-05 ("rate limits apply to sign-in, sign-up, posting, comments, connection requests, messages, reports and AI use"). Feature phases only attach a policy name to their routes.

**2. Traceability**
- **SRS:** SEC-05.
- **Plan tasks:** M0.2 T10. File table row `src/shared/http/rate-limit-policies.ts` ("Policy table (§2.4), Redis store"). Plan §2.4 policy table.
- **Inherited acceptance:**
  - T10: "`rateLimit(policyName)` middleware (express-rate-limit + rate-limit-redis) and a `RateLimiter` port for domain-level counters (`hit(key, windowSec, max) → { allowed, retryAfterSec }`). It returns 429 with `Retry-After` and code `RATE_LIMITED`."
  - Plan tests: "Unit tests for … T10 (mock store)."

**3. Scope**
- **Included:**
  - `shared/http/rate-limit-policies.ts`: `rateLimitPolicies` with the §2.4 values, each as one or more rules `{ windowSec, max, keyBy: 'ip' | 'user' | 'email' }`:
    - `signUp` 5/h/IP; `signIn` 10/15 min/IP; `passwordForgot` 5/h/IP **and** 3/h/email; `resendVerification` 3/h/user; `post` 20/h/user; `comment` 60/h/user; `connectionRequest` 30/h/user; `report` 20/h/user; `message` 120/h/user; `ai` 20/min/user; `upload` 60/h/user.
    - The domain parts of `signIn` (ACC-04 lockout), `connectionRequest` (NET-03), `message` (NET-12) and `ai` (AI-12 daily quota) are enforced by services through `RateLimiter` in their phases; the table notes this per policy.
    - `PolicyName` type derived from the table keys.
  - `shared/http/middleware/rate-limit.ts`: `rateLimit(policyName)` builds one `express-rate-limit` instance per rule (created once and cached), each with a `rate-limit-redis` store prefixed `rl:<policy>:<keyBy>:`, `standardHeaders: 'draft-8'`, `legacyHeaders: false`. Key generators:
    - `ip`: `ipKeyGenerator(req.ip)` (IPv6 addresses grouped by /56, the library default);
    - `user`: `req.actor.userId` when present (P1.1 sets it), otherwise the IP key, so the middleware is safe before sessions exist;
    - `email`: the lower-cased, trimmed `req.valid.body.email` (the route must run `validate()` first; if it is missing, the rule falls back to the IP key and logs a `warn` once).

    The handler throws `RateLimitedError(retryAfterSec)` so S03's `errorHandler` produces the envelope and `Retry-After`.
  - `shared/application/ports.ts`: `RateLimiter { hit(key, windowSec, max): Promise<{ allowed: boolean; retryAfterSec: number; remaining: number }> }`.
  - `shared/infrastructure/rate-limiter.redis.ts`: a fixed-window counter using one atomic Lua script (`INCR`; `EXPIRE` on the first hit; return count and TTL), keyed `rlc:<key>`.
  - Store failures: when Redis is unreachable, the middleware and `RateLimiter.hit` **fail open** (allow the request), log at `error` and report once per minute (A-2, open for confirmation).
  - Container: `rateLimiter`; the middleware factory receives the Redis connection from the container.
- **Excluded:**
  - Attaching policies to routes (feature phases: P1.1 `signUp`, `signIn`, `passwordForgot`, `resendVerification`; P1.3 `upload`; P1.5 `connectionRequest`; P1.8 `post`, `comment`; P1.11 `report`; P2.3 `message`; P3.10 `ai`).
  - The ACC-04 lockout logic, NET-03/NET-12 domain limits and AI-12 quota (their phases; they use `RateLimiter`).
  - The P1.14 T8 check that every policy is attached to its intended routes.
- **Behavior after:**
  - A test route with `rateLimit('signUp')` allows 5 requests per hour per IP and returns 429 `RATE_LIMITED` with `Retry-After` on the 6th, with the request ID in the body.
  - `rateLimiter.hit('x', 60, 3)` returns `allowed: true` three times and `allowed: false` with `retryAfterSec ≤ 60` on the fourth.
- **Edge cases:**
  - Two API instances sharing Redis share the counters (tested with two app instances).
  - `passwordForgot`: the IP rule and the email rule are both enforced; the first to trip returns 429.
  - Windows reset after `windowSec` (tested with a short test-only policy and real time, or Redis `PEXPIRE` in the test).
  - Behind a proxy, IP keys depend on `TRUST_PROXY` (S04); a wrong value groups all users under the proxy IP (risk R-4).
  - `Retry-After` is at least 1.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/http/rate-limit-policies.ts` | New | §2.4 policy table, `PolicyName` | File table |
| `apps/api/src/shared/http/middleware/rate-limit.ts` | New | `rateLimit(policyName)` | T10 |
| `apps/api/src/shared/application/ports.ts` | Existing | `RateLimiter` | T10, §1.5 |
| `apps/api/src/shared/infrastructure/rate-limiter.redis.ts` | New | Redis fixed-window counter | T10 |
| `apps/api/src/container.ts` | Existing | `rateLimiter`; middleware factory dependencies | Wiring |
| `apps/api/package.json` | Existing | `express-rate-limit`, `rate-limit-redis` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/api/src/shared/http/rate-limit-policies.ts` | New | 45 |
| `apps/api/src/shared/http/middleware/rate-limit.ts` | New | 60 |
| `apps/api/src/shared/application/ports.ts` | Modified | 8 |
| `apps/api/src/shared/infrastructure/rate-limiter.redis.ts` | New | 40 |
| `apps/api/src/container.ts` | Modified | 6 |
| `apps/api/package.json` | Modified | 3 |
| **Total** | | **~162 (shown as ~165)** |

**6. Implementation steps**
1. Write `rate-limit.test.ts` (unit, with express-rate-limit's in-memory store injected through a factory option, the "mock store" the plan names; cases in §7).
2. Write `rate-limit-policies.test.ts`: every §2.4 policy exists with the listed values; `passwordForgot` has two rules.
3. Implement `rate-limit-policies.ts` and `rate-limit.ts` (store factory injectable; Redis store by default).
4. Write `test/integration/rate-limit.test.ts` (real Redis; cases in §7), then implement `rate-limiter.redis.ts` and the port.
5. Implement fail-open handling and its tests (store that throws).
6. Wire into the container.

**7. Testing plan**
- **Unit (mock store):**
  - `signUp`: requests 1–5 → 200; 6 → 429 with `code: RATE_LIMITED`, `Retry-After ≥ 1`, `requestId`.
  - `user` key with `req.actor` set (test middleware) → counted per user; two users from one IP are counted separately; without `req.actor` → counted per IP.
  - `email` key: `A@x.com` and `a@x.com ` share a counter.
  - `passwordForgot`: the email rule trips at 4 for one email while the IP rule still allows; the IP rule trips at 6 across different emails.
  - Store that throws → request allowed, `error` logged, reporter called.
  - Unknown policy name → TypeScript error (compile-time) and a runtime throw at route definition.
- **Integration (real Redis):**
  - Two `buildTestApp()` instances on the same Redis share the `signUp` counter.
  - `RateLimiter.hit` allows `max` hits and denies the next with `0 < retryAfterSec ≤ windowSec`; the window resets after expiry (2 s test window).
- **Unit (policy table):** values match §2.4.
- **Regression risk:** upgrading express-rate-limit (header and key-generator changes between majors); the unit tests pin the behavior.

**8. Acceptance criteria**
- **(D-169, required)** Rate-limit Redis keys are HMAC-SHA256(IP, `RATE_LIMIT_PEPPER`) after the IPv6 /56 grouping — no raw IP is stored in Redis (test inspects the keys). `RATE_LIMIT_PEPPER` is its own secret (not the session or ban-list pepper) and rotatable; after rotation old counters expire naturally.
- The unit and integration tests above pass locally and in CI.
- A test route with `rateLimit('signUp')` returns 429 with `Retry-After` and the error envelope on the 6th request in an hour from one IP.
- `rateLimitPolicies` contains every policy from plan §2.4 with the documented values.
- Stopping Redis does not make rate-limited routes fail; they keep serving and log the store error.

**9. Dependencies and integration**
- **Prerequisites:** S03 (`RateLimitedError`, envelope, `req.valid`), S06 (Redis connection). S04 (`TRUST_PROXY`, for correct IP keys in deployment; not needed for the tests).
- **Contracts provided:**
  - `rateLimit(policyName)` and `PolicyName`.
  - `rateLimitPolicies` (the single place to change a limit).
  - `RateLimiter.hit(key, windowSec, max)`.
  - The `req.actor.userId` key contract that P1.1 fulfils.
- **Downstream:** P1.1, P1.3, P1.5, P1.8, P1.11, P2.3, P3.10 (attach policies); P1.14 T8 (verification).
- **Parallel:** yes, with S07, S08 and S10.
- **Unresolved:** A-2 (fail open when Redis is down) is open for your confirmation.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~460** (`rate-limit.ts` 204, `rate-limit-policies.ts` 94, `rate-limiter.redis.ts` 85, `container.ts` +27, `env.ts` +23, `ports.ts` +12, health routes +8, `package.json` +2, `.env.example` +4, CI +1; tests excluded). Above the ~165 estimate because of D-187/D-188 (auth in-memory fallback and store rebuild, hashed email/token keys, combined auth rules, 429 counts, validated overrides). Under 500. Implemented 2026-10-24 on `slice/pm0.2-s11` (based on `slice/pm0.2-s10b`; not a PR yet).

**Founder decisions before implementation (2026-10-24, D-187)**
- **A-2 — fail open, with an auth fallback:** while Redis is unreachable, the sensitive auth routes (`signIn`, `signUp`, `passwordForgot`, `passwordReset`) use a small per-instance in-memory limiter with the same limits; everything else fails open. Outage logged at `error`, throttled to once a minute, reported to Sentry. The database-backed account lockout (P1.1) still applies during outages. New policy `passwordReset` (token submit): **10/h/IP** (founder, not in plan §2.4).
- **Health:** `GET /api/v1/health` 60/min/IP; `/api/v1/health/live` unlimited.
- **Shared networks (founder, 2026-10-24):** Ethiopian mobile carriers (carrier-grade NAT) and universities put many users behind one IP. Where possible, combine per-IP limits with per-account or per-token keys so one user's attempts don't block others; log 429 counts per policy (counts only); keep all limits as config values adjustable without code changes; revisit trigger: review per-IP limits during the R1 pilot with real 429 data.
- **Combined keys (D-188, supersedes §2.4 for these):** `signIn` 10/15 min/email + 50/15 min/IP; `passwordForgot` 3/h/email + 20/h/IP; `passwordReset` 5/h/token + 30/h/IP; `signUp` 20/h/IP. A per-IP trip returns a generic network message and never reveals whether an email exists.
- **Config (D-188):** optional `RATE_LIMIT_OVERRIDES` JSON, validated at boot (unknown policy, bad shape, removing a policy, `max` 0 or > 10,000 → config error); overridden policies logged at startup; no `render.yaml` prep PR needed.
- **Key privacy (extends D-169):** email keys trimmed and lower-cased, then HMAC-SHA256 with `RATE_LIMIT_PEPPER` (like IP keys); user-id keys stay as the internal id.
- **Independence:** S11 doesn't depend on S10 (it builds on S03, S04, S06); it touches the same wiring files (`ports.ts`, `container.ts`), so it is rebased after S10. `RATE_LIMIT_PEPPER` is a new required variable → D-182 prep PR (`slice/pm0.2-s11-env`) with an obviously fake placeholder.

**Implementation notes (2026-10-24)**
- **Versions:** `express-rate-limit` **8.7.1** (2026-10-06) and `rate-limit-redis` **6.0.1** (2026-08-02): newest stable more than 7 days old; rate-limit-redis requires express-rate-limit ≥ 8.6.0. They add no audit findings.
- **Policies** (`shared/http/rate-limit-policies.ts`):
  - The amended §2.4 table (D-187/D-188), including `passwordReset` and `health`; `PolicyName` type; `SENSITIVE_AUTH_POLICIES`.
  - `resolveRateLimitPolicies(overrides)` applies `RATE_LIMIT_OVERRIDES` and rejects an unknown policy, an empty rule list, a bad shape, `max` 0 or > 10,000. The container turns problems into a `ConfigError` (readable exit) and logs overridden policies at startup.
- **Middleware** (`shared/http/middleware/rate-limit.ts`, `createRateLimit(deps)` → `container.rateLimit(policy)`):
  - **Rules:** one express-rate-limit instance per rule, cached, `draft-8` headers. Unknown policy → throws at route definition.
  - **Keys:** `ip:<hmac>` (IPv6 /56 via `ipKeyGenerator`, then HMAC-SHA256 with `RATE_LIMIT_PEPPER`, 32 hex); `user:<id>` (falls back to the IP key); `email:<hmac>` (trimmed, lower-cased) and `token:<hmac>` from `req.valid.body`. A missing body key falls back to the IP key and warns once.
  - **429:** `RateLimitedError(retryAfterSec ≥ 1)`; per-IP trips add `details.scope = 'network'` (generic, never reveals whether an account exists). 429 counts per `policy:keyBy` are logged at most once a minute (counts only).
  - **Redis store:** injected (`createStore`) because `http/` can't import infrastructure.
  - **`ResilientStore` wrapper:** on a store error it rebuilds the Redis store for the next request. That's needed because rate-limit-redis keeps a rejected script-load promise forever if Redis was down at start. The sensitive auth policies then use an in-memory store with the same limits; everything else is allowed. The outage is logged at `error` and reported once a minute.
- **Redis adapter** (`shared/infrastructure/rate-limiter.redis.ts`):
  - **Middleware store:** `createRedisRateLimitStore` (rate-limit-redis) gives every Redis command a 500 ms timeout, so an outage never holds a request for the length of ioredis's reconnect.
  - **Domain counters:** `RedisRateLimiter.hit` uses one Lua script (INCR, EXPIRE on the first hit, TTL), keys `rlc:<key>`, the same timeout, and fails open with a throttled error log and report.
- **Config:** `RATE_LIMIT_PEPPER` is required (32+ characters when hosted; placeholders refused in staging/production); on Render the placeholder arrived through prep PR #28 (D-182). `RATE_LIMIT_OVERRIDES` is optional JSON. Both are in `.env.example`; the pepper is also in the CI env, the test fixtures and the founder's local `apps/api/.env` (non-secret local value; not committed).
- **Health:** `GET /api/v1/health` carries `rateLimit('health')` (60/min/IP); `/health/live` has no limit.
- **Tests:**
  - **Unit (memory store):** `signUp` 20/h/IP → 429 envelope with `Retry-After`, request id and network scope; per-user counting; `signIn` email normalization and email-before-IP; `passwordForgot` IP rule across emails; 429 count log; broken store → normal policy allowed, auth fallback still limits, one error log and one report; unknown policy throws; policy table values; override validation.
  - **Integration (real Redis):** two app instances share the health counter; `/live` is never limited; Redis keys match `rl:health:ip:ip:<32 hex>` with no raw IP; `RateLimiter.hit` allow/deny/reset (2 s window); fails open quickly against an unreachable Redis with one report; a container with unreachable Redis keeps serving health (no 429) while the `signUp` fallback limits at 21.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (221 + 2 skipped), test:tools, depcruise, build; `test:int` 40/40.
- **Merge order:** S11 is functionally independent of S10, but it is based on `slice/pm0.2-s10b` (shared wiring files and decision-log order), so it is rebased onto `main` after S10 merges and opened as a PR then. Prep PR #28: founder correction 2026-10-24 — `RATE_LIMIT_PEPPER` uses `generateValue: true` (Render-generated, hidden), not a placeholder; D-182 amended (secrets in prep PRs always use `generateValue`). Approved explicitly; CI 10/10, preview healthy, PR #28's own `npm audit` = body-parser only. Merged as `fde2f0c`; CI on `main` passed; live deploy succeeded; live `/live` 200; branch deleted. Founder confirmed in the Render dashboard (2026-10-24): `RATE_LIMIT_PEPPER` exists, is generated and hidden. **Founder pre-approval (2026-10-24):** after S10 PR A and PR B are merged, rebase S11 onto `main` and merge it if CI is 10/10, the preview is healthy and `npm audit` shows only the known body-parser advisory; send a summary; anything else → stop and ask.
- **PR #35 (2026-10-25):** after S10 merged, rebased onto `main` (lockfile regenerated with `npm install`; only `rate-limit-redis` 6.0.1 added). Local results: lint, typecheck, format, unit, test:tools, depcruise, build; `test:int` 40/40. CI 11/11. Preview on `4171fa9`: `/live` 200 without a rate-limit header; `/health` 503 with placeholders and `RateLimit-Policy: "60-in-1min"`, so it fails open with Redis down. Audit: body-parser only. Merged under the founder's pre-approval as `c3d6ccd`; branch deleted.

---

### PM0.2-S12 — Render deployment for API, worker and data services

**1. Identity**
- **Feature:** the Render Blueprint deploys the full M0.2 runtime: the API web service (existing), a new `ayoungvest-worker` background worker from the same build, a managed PostgreSQL database, a Render Key Value (Redis) instance, a pre-deploy `prisma migrate deploy` step and all M0.2 environment variables, with secrets kept out of the repository (`sync: false`).
- **Value:** the API and worker run outside a laptop with real data services; migrations run before each deploy; preview and production deployments use the same configuration. This was promised to M0.2 by PM0.1-S07 and confirmed by your decision.

**2. Traceability**
- **SRS:** SI-04 (worker process deployed), C-2 / SEC-02 (secrets only in server env), COM-01 (HTTPS-only platform endpoints), MNT-01 (preview deployment keeps working).
- **Plan tasks:** none in the M0.2 section; added by your decision and by PM0.1-S07 ("M0.2 adds the worker service and env to `render.yaml`"). Plan §1.6 (API and worker as two services built from the same image; managed PostgreSQL and Redis in the same region; EU region per D-1). Plan §13.2 D-2 (hosting default Render).
- **Inherited acceptance:** PM0.1-S07 acceptance still holds (PR previews, `/api/v1/health` 200).

**3. Scope**
- **Included (`render.yaml`):**
  - `databases`: `ayoungvest-db` (PostgreSQL 17, region `frankfurt`, database `ayoungvest`).
  - `services`:
    - `type: keyvalue`, `ayoungvest-redis`, region `frankfurt`, `maxmemoryPolicy: noeviction` (BullMQ requirement, risk R-1), `ipAllowList: []` (internal access only).
    - `ayoungvest-api` (existing): add `preDeployCommand: npm run db:deploy -w @ayoungvest/api`, `healthCheckPath: /api/v1/health` (now with dependency checks), env vars below.
    - `ayoungvest-worker` (new, `type: worker`): same build command as the API, start `npm run start:worker -w @ayoungvest/api`, same env group.
  - `envVarGroups`: `ayoungvest-runtime` with the non-secret values (`NODE_ENV=production`, `LOG_LEVEL=info`, `MAIL_PROVIDER=resend`, `S3_REGION=auto`, `S3_FORCE_PATH_STYLE=false`, `TRUST_PROXY` [value per R-4]) and the secrets as `sync: false` (`SESSION_SECRET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `RESEND_API_KEY`, `SENTRY_DSN`, plus `S3_ENDPOINT`, `S3_PUBLIC_BASE_URL`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `MAIL_FROM`, `APP_ORIGIN`, `API_ORIGIN`, which are set per environment in the dashboard).
  - `DATABASE_URL` from `fromDatabase: { name: ayoungvest-db, property: connectionString }`; `REDIS_URL` from `fromService: { type: keyvalue, name: ayoungvest-redis, property: connectionString }`.
  - `docs/runbooks/deploy.md` (docs, 0 LOC): creating the R2 buckets (`av-public` with a public domain, `av-private` private), filling the `sync: false` values, the Resend sender domain, and how previews get their own database and Redis.
- **Excluded:**
  - Production domains, the Vercel `/api/*` rewrite (§1.6; needed when the web calls the API — M0.3/P1.1), Cloudflare DNS.
  - Backups and point-in-time recovery settings (P1.14 / AVL-02).
  - Staging environment and load tests (P1.14).
  - Instance plans and preview-environment cost limits — chosen at implementation with the founder (risk R-2, question U-1).
- **Behavior after:**
  - Merging to `main` deploys the database, Key Value, API (after migrations) and worker. `GET https://<api>/api/v1/health` → 200 with `db: ok`, `redis: ok`.
  - A PR gets a preview environment whose API health check passes and whose worker starts.
  - A failing migration stops the deploy (pre-deploy fails) and the previous API version keeps serving.
- **Edge cases:**
  - The worker has no health check path (Render restarts it if the process exits).
  - `sync: false` values are not copied into preview environments automatically; the runbook says how previews get them (env group shared by both).
  - Missing `sync: false` values make the API exit at boot with S01's readable config error — visible in the Render logs, not a silent misconfiguration.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `render.yaml` | Existing (PM0.1-S07) | Database, Key Value, worker, pre-deploy, env group | Your decision |
| `docs/runbooks/deploy.md` | New (docs, 0 LOC) | Manual setup steps and secret list | Operations |
| `.env.example` | Existing | Comment block mapping each variable to its Render source | Env contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `render.yaml` | Modified | 65 |
| `.env.example` | Modified (comments only) | 0 |
| `docs/runbooks/deploy.md` | New | 0 (docs) |
| **Total** | | **~65** |

**6. Implementation steps**
1. Extend `render.yaml` with the database, Key Value, env group, worker service and the API's pre-deploy command and env references.
2. Validate the Blueprint (Render dashboard "Validate" or `render blueprints validate` with the Render CLI).
3. Write `docs/runbooks/deploy.md`.
4. **Manual:** with the founder, choose the instance plans (U-1); create the R2 buckets and API token; set up the Resend sender domain (only needed once P1.1 sends real email); fill the `sync: false` values in the env group.
5. Open a PR: confirm the preview environment builds, migrations run, the API health check returns `db: ok` and `redis: ok`, and the worker logs `worker started`.
6. Merge and confirm the production deploy the same way.

**7. Testing plan**
- **Deployment verification (manual, recorded in the PR):**
  - Preview: `curl <preview-api>/api/v1/health` → 200 with both checks `ok`; worker log shows `worker started`.
  - A throwaway branch with a broken migration → the pre-deploy step fails and the previous deployment keeps serving.
  - A throwaway preview with `SESSION_SECRET` unset → API fails to boot with the S01 message naming it (then restore).
  - Key Value `maxmemoryPolicy` shows `noeviction` in the dashboard.
- **Config validation:** Blueprint validation passes; the CI `vite-env` and `gitleaks` jobs pass (no secrets in `render.yaml`).
- **Regression risk:** build command drift between the API and worker; both use the same command, and the CI `build` job mirrors it.

**8. Acceptance criteria**
- A PR preview environment deploys the API, worker, database and Key Value; the API health endpoint returns 200 with `db: ok` and `redis: ok`.
- `render.yaml` contains no secret values (all secrets `sync: false`); `gitleaks` passes.
- A failing migration blocks the deploy without taking down the running version.
- `docs/runbooks/deploy.md` lets someone else reproduce the setup.

**9. Dependencies and integration**
- **Prerequisites:** S05 (`db:deploy`), S06 (`start:worker`), S07 (health with dependency checks). S01 (config validation for missing secrets), S04 (`TRUST_PROXY`), S09/S10 (S3 and mail variables). *Manual:* Render account and plan choice, Cloudflare R2 account (M0.4 / D-2).
- **Contracts provided:** the deployed topology (API + worker + PostgreSQL + Key Value in Frankfurt), the env group name, the migration-on-deploy rule.
- **Downstream:** P1.1 (first real users of the deployed DB and email), P1.14 (staging, backups, TLS review, `TRUST_PROXY` confirmation), M0.3 (the Vercel rewrite targets this API).
- **Parallel:** no; it is the last slice.
- **Unresolved:** U-1 (instance plans and preview cost) must be answered before this slice can merge (see §10).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~270** (`render.yaml` +64/−24, `start-release.mjs` 61, `config/preview.ts` 54, `http-logger.ts` +32, `storage.s3.ts` +26, `env.ts` +13, `mailer.factory.ts` +10, `main.ts` +5, `package.json` +1, `.env.example` +5; tests and `deploy.md` excluded). Above the ~65 estimate because of D-189/D-190 (preview mode, migrations at start, not-configured errors, proxy-check fields) and the log privacy fix. Implemented 2026-10-24 on `slice/pm0.2-s12` (based on `slice/pm0.2-s11`; not a PR yet).

**Facts checked 2026-10-24 (Render docs):** pre-deploy commands and background workers need paid instances; service previews copy all env vars from the base service (including database URLs) and create no datastores; full preview environments (fresh DB/Key Value per PR) need a Pro workspace; free Postgres: 1 GB, one per workspace, expires 30 days after creation (deleted after 14 more days); free Key Value: 25 MB, no persistence; env groups can't use `fromDatabase`/`fromService`. Health check path stays `/api/v1/health/live` (D-179 supersedes §3's `/api/v1/health`).

**Founder decisions before implementation (2026-10-24, D-189)**
- **Plans (U-1):** all free, $0, all in Frankfurt: API free web with `WORKER_MODE=in-process`, free Postgres, free Key Value (`noeviction`). Record the free Postgres expiry date, a reminder 7 days before, and a documented recreate step (re-run migrations, seed synthetic data). D-178 trigger stays: before real users, a durable DB with backups, persistent Redis and a paid worker, with a cost estimate first.
- **Previews:** no data services. When `IS_PULL_REQUEST=true` the API ignores every live credential (DB, Redis, S3 keys, Resend/SMTP, Sentry DSN); never sends real email, never touches live storage, never runs migrations; logs "preview mode: data services disabled"; unit test proves live URLs/keys are unused even when set. Revisit: if previews need real checks, present the shared-preview-DB option with its cost first.
- **Accounts:** R2, Resend, Sentry keep placeholders; live stays `APP_ENV=preview`. Upload or email with placeholders fails with a clear error ("storage not configured"), never pretends to succeed. Before P1.1, remind the founder with step-by-step setup; the founder adds secrets in the dashboard, never in chat.
- **Migrations at API start:** `migrate deploy` before listening; failure exits with an error naming the failed migration; skipped when `IS_PULL_REQUEST=true`; migrations backward-compatible (add first, remove later); log which migration ran or failed, no secrets. Revisit with paid pre-deploy or more than one instance.
- **TRUST_PROXY (D-190):** set 1 and verify after deploying with one test request from the founder: the request log shows only the X-Forwarded-For count and shortened IPs (no debug endpoint); if the count isn't 1, stop and ask. Recheck in M0.3 (Vercel rewrite) and P1.14.
- **Finding 2026-10-24 — full client IPs in request logs (privacy, D-168):** while adding the D-190 proxy-check fields, a test showed the S02 request serializer logs all request headers, and nothing redacted `X-Forwarded-For`. On Render that header carries the client's full IP, so every live request log since S02 contained full client IPs (Render's Hobby plan keeps logs 7 days, D-170). Reported to the founder, who asked for a separate fix with an **allowlist**: shipped as PR #30 (`slice/pm0.2-s02-followup`, merged `dc0c137`, live 2026-10-24 12:28 UTC; privacy incident D-191). S12 was rebased onto it: its own blocklist was dropped in favor of the allowlist; S12 keeps only the `clientIp`/`xffCount` fields (D-190).
- **Preview secrets (D-190):** in preview mode, `SESSION_SECRET` and `RATE_LIMIT_PEPPER` are replaced by fresh `crypto.randomBytes` (≥ 32 bytes) values at startup, never logged; covered by the preview-mode unit test.

**Implementation notes (2026-10-24)**
- **`render.yaml`:**
  - **Resources (all free, Frankfurt):** `ayoungvest-db` (PostgreSQL 17, database and user `ayoungvest`, `ipAllowList: []` = internal only) and `ayoungvest-redis` (Key Value, `noeviction`, internal only).
  - **API start and settings:** the API starts with `start:release`. New values: `WORKER_MODE=in-process`, `TRUST_PROXY=1`, `LOG_LEVEL=info`, `API_ORIGIN=https://ayoungvest-api.onrender.com`.
  - **Data and secrets:** `DATABASE_URL` comes from `fromDatabase`, `REDIS_URL` from `fromService`; `SESSION_SECRET` and `RATE_LIMIT_PEPPER` use `generateValue`.
  - **Placeholders kept:** S3, mail and `APP_ORIGIN` keep placeholders until the accounts exist (D-189). No worker service and no env group: the API runs the jobs, and env groups can't use `fromDatabase`.
  - **Health check:** stays `/api/v1/health/live` (D-179).
  - **Validation:** checked field by field against Render's published JSON schema (database plan, version and `ipAllowList`; Key Value type, eviction policy and the required `ipAllowList`; `fromDatabase`/`fromService` properties). No Render CLI here; Render validates again on the Blueprint sync.
- **Preview mode** (`src/config/preview.ts`):
  - **Trigger:** `IS_PULL_REQUEST=true` swaps every live credential before validation.
  - **What's replaced:** database, Redis and S3 settings become obvious placeholders; SMTP points at a placeholder host; Resend key, SMTP user/password and Sentry DSN are removed; `SESSION_SECRET` and `RATE_LIMIT_PEPPER` become fresh `randomBytes(32)` values, never logged; `WORKER_MODE` is forced to `separate`. Config gets `PREVIEW_MODE`.
  - **Startup:** `main.ts` logs "preview mode: data services disabled".
  - **Tests:** a real-looking live env with `IS_PULL_REQUEST=true` → none of the live URLs, keys or secrets appear in the config; fresh secrets on every boot; the live service is unaffected without the flag.
- **Not configured, never pretending:** `S3Storage` throws `StorageNotConfiguredError` ("storage not configured") from all four methods when any setting is a placeholder. `createMailer` returns a mailer that fails with `MailDeliveryError('configuration', 'email not configured')` for a placeholder SMTP host; the email job then logs at `error` and reports (S10 rules). Both tested.
- **Migrations at start** (`apps/api/scripts/start-release.mjs`, `npm run start:release`):
  - Skipped when `IS_PULL_REQUEST=true`. Otherwise it runs `npx --no-install prisma migrate deploy`.
  - It logs only migration names (applied, failed) and the Prisma error code, never the raw output, which includes the database host.
  - A failure exits 1; otherwise it imports `dist/main.js` in the same process.
  - **Local run:** up to date → "migrations up to date", then API listening. Preview → skipped plus the preview line. Postgres stopped → "migration failed; not starting the API" with `prismaCode: P1001`. Unit-tested parser (applied, up to date, P3018 and P3009 failure names).
- **Proxy check (D-190):** request logs now carry `clientIp` (the shortened `req.ip`) and `xffCount`. Verification steps are in `deploy.md` §6.
- **Privacy fix:** shipped separately as PR #30 (header allowlist, D-191); S12 is rebased onto it.
- **`docs/runbooks/deploy.md`:**
  - **Hosting and operations:** topology, deploys and migration rules, preview mode, the env var table and their sources, free Postgres expiry and recreate steps, and the TRUST_PROXY verification.
  - **Before P1.1:** step-by-step R2, Resend and Sentry setup; the founder sets secrets in the dashboard.
  - **`.env.example`:** points to it.
- **Results (local, Docker running):** lint, typecheck, format, unit tests (all pass), test:tools, depcruise, build; `test:int` 40/40.
- **Merge needs explicit approval:** S12 creates Render resources and changes env settings, so D-181 condition 3 doesn't hold. It is also based on S11, so it opens after S10 A/B and S11 merge.
- **After merge (founder):** (1) one test request for the TRUST_PROXY check (§6); (2) note the free Postgres creation and expiry dates for the 7-day reminder; (3) confirm in the dashboard that `ayoungvest-db` and `ayoungvest-redis` exist in Frankfurt and the Key Value policy is `noeviction`.
- **PR #36 (2026-10-25):** rebased onto `main` after S11 merged. While doing that, I gave the `preview.test.ts` line 8 `gitleaks:allow` marker its reason (D-167). First CI run: everything passed except `gitleaks` (e2e and size skipped, no web changes). The preview on `f42a1f7` gave `/live` 200 and `/health` 503 with placeholders.
- **gitleaks finding (D-195):** 1 `generic-api-key` hit, redacted in CI.
  - **Identified with:** the official gitleaks 8.30.1 Windows release, checked against the release's SHA-256 checksum and kept in the scratchpad.
  - **Location:** `apps/api/src/config/preview.test.ts`, line 24, commit `e3b67a2`: the invented `RESEND_API_KEY` in the fake "live env". **Not a real credential.**
  - **Fix (founder-approved):** a `.gitleaksignore` fingerprint entry with its reason, also listed in the PM0.1-S06 table. The value is now `fake-live-resend-key-for-test`, which gitleaks doesn't flag.
  - **No** force-push and **no** history rewrite.
  - **Local re-scan:** `c3d6ccd..HEAD` gives "no leaks found".
- **Merged (founder's explicit approval, 2026-10-25):** as `026328b`; CI on `main` passed. The merge produced two Render deploys: one started 21:51 UTC (success 21:53) and one started 21:53 (success 21:55). Live results: `/live` 200; `/health` 200 with `db: ok`, `redis: ok` (storage and email aren't health checks, so their placeholders don't affect it).
- **Founder's D-190 check (2026-10-25) → finding D-196, open:**
  - **What the founder saw:** an external request logged `xffCount: 3` and `clientIp` `10.196.239.0`, a Render internal address. So `TRUST_PROXY=1` is too low.
  - **Proposal:** `TRUST_PROXY=3`, verified first with one founder request through a temporary log of shortened entries. No change until the founder approves.
  - **Migrations:** the founder saw "migrations up to date" at 21:54:51 and 22:29:05. Those are the second deploy and a later restart, so the first deploy should show "migrations applied" with `0000_init`; the founder will confirm in the logs. Also to confirm: no `outbox poll failed` warnings, since the in-process dispatcher queries the outbox table every second.

---

## 5. Slice dependency graph

```
PM0.2-S01 (config + composition root)
   └──▶ PM0.2-S02 (request ID + redacted logs)
           ├──▶ PM0.2-S05 (persistence + harness + CI migrate) ──────────────┐
           └──▶ PM0.2-S03 (error envelope + validation + Sentry)             │
                   ├──▶ PM0.2-S04 (HTTP security baseline)                   │
                   ├──▶ PM0.2-S09 (object storage)                           │
                   └──▶ PM0.2-S06 (job runtime + worker) ◀── S02             │
                           ├──▶ PM0.2-S07 (health + module registration) ◀───┤
                           ├──▶ PM0.2-S08 (transactional outbox) ◀───────────┘
                           ├──▶ PM0.2-S10 (email delivery)
                           └──▶ PM0.2-S11 (rate limiting)
   S05 + S06 + S07 ──▶ PM0.2-S12 (Render: worker, DB, Key Value, env)
```

**Dependency list:**
- S01: M0.1 baseline only
- S02: S01
- S03: S02
- S04: S03
- S05: S01, S02
- S06: S02, S03
- S07: S03, S05, S06
- S08: S03, S05, S06
- S09: S01, S03
- S10: S03, S06
- S11: S03, S06 (S04 for correct IP keys in deployment)
- S12: S05, S06, S07 (and the variables added by S04, S09, S10)

There are no circular dependencies.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S05 → S06 → S07 → S08 → S04 → S09 → S10 → S11 → S12.

S04 and S09 are placed later only because nothing urgent depends on them; they can be done any time after S03.

**Parallel windows:**

| Window | Slices that can run in parallel | Condition |
|---|---|---|
| After S02 | S03, S05 | S05 does not need the error envelope |
| After S03 | S04, S06, S09 (and S05 if not done) | — |
| After S05 + S06 | S07, S08, S10, S11 | S10 and S11 need only S06 |
| After S07 | S12 | Also needs the env variables of S04, S09, S10 to be final |

**Critical path:** S01 → S02 → S03 → S06 → S07 → S12.

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs (Edited SRS, read through FD-3/FD-4):**

| Requirement | Part | Slice(s) |
|---|---|---|
| C-1 | Server-side validation and error contract | S03 |
| C-1 | `Actor` type (enforcement subject) | S03 |
| C-1 | Session, CSRF, guards, policy checks | Not in M0.2 → P1.1 / P1.2 (your decision; G-3) |
| C-2 | Secrets read only by server config | S01 |
| C-2 | Secrets kept out of the deployed config | S12 |
| SEC-02 | Secrets in server env only | S01, S12 |
| SEC-02 | Secrets never logged or reported | S02 (redaction), S03 (Sentry scrubbing), S10 (no email bodies in logs) |
| SEC-04 | All inputs validated on the server | S03 (`validate()`), S04 (body size limit, malformed JSON → 400 via S03) |
| SEC-04 | Uploads type- and size-checked | Not in M0.2 → P1.3 (your decision; G-2) |
| SEC-04 | Rich text sanitized | Not applicable in R1–R2 (plan §2.4 plain text); R3 Markdown renderer (G-2) |
| SEC-05 | Rate-limit infrastructure and policy table | S11 |
| SEC-05 | Policies attached to sign-in, sign-up, posting, comments, connections, messages, reports, AI | Feature phases; verified in P1.14 T8 (G-6) |
| MNT-02 | Logs exclude passwords, tokens and message contents | S02 |
| MNT-02 | Errors are tracked | S03 (Sentry) |
| MNT-02 | Alerts | M0.4 T5 / P1.14 T18 (G-1) |
| COM-01 | HTTPS enforced in browsers (HSTS) | S04 |
| COM-01 | HTTPS-only deployed endpoints | S12 (platform TLS); TLS version review in P1.14 T9 (G-4) |
| SI-02 | PostgreSQL via Prisma, transactions, migrations | S05 |
| SI-03 | S3-compatible storage with signed URLs | S09 |
| SI-04 | Job queue and worker process | S06 |
| SI-04 | Durable side effects (outbox) | S08 |
| SI-04 | Worker deployed | S12 |
| SI-05 | Transactional email provider | S10 |
| SI-09 | Error tracking | S03 |
| SI-09 | Privacy-friendly analytics | P1.14 T18 (G-5) |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| M0.2 T1: `env.ts` | S01 |
| M0.2 T2: logger with redaction | S02 |
| M0.2 T3: error types, codes, `errorHandler`, Sentry | S03 |
| M0.2 T4: `validate()` | S03 |
| M0.2 T5: Prisma, `PrismaTransactionRunner`, `db:migrate`, `db:reset:test` | S05 |
| M0.2 T6: Redis, `JobQueue`, worker factory | S06 |
| M0.2 T7: outbox | S08 |
| M0.2 T8: `Storage` port and S3 adapter | S09 |
| M0.2 T9: `Mailer`, adapters, render | S10 |
| M0.2 T10: rate limiting | S11 |
| M0.2 T11: `requestId` | S02 |
| M0.2 T12: health module and harness | S07 (health), S05 (harness `app`, `db`, `clock`), S10 (harness `mailer`) |
| M0.2 T13: CI `integration` job with `prisma migrate deploy` | S05 |
| File table: `app.ts` helmet, cors, JSON limit | S04 |
| File table: `main.ts` bootstrap and graceful shutdown | S01 |
| File table: `worker.ts` | S06 (bootstrap), S08 (outbox dispatcher) |
| File table: `container.ts` | S01 (created), extended by every slice |
| File table: `rate-limit-policies.ts` | S11 |
| Plan "Integration": `register(container, router)` | S07 |
| PM0.1-S07 hand-off + your decision: Render worker and data services | S12 |

**Plan tests:**

| Plan test | Slice |
|---|---|
| Unit tests for T1–T4 | S01, S02, S03 |
| Unit tests for T10 (mock store) | S11 |
| Integration tests for T7 | S08 |
| Integration tests for T8 | S09 |
| Integration tests for T12 | S07 |
| Error thrown in a route → envelope with `requestId`, no stack trace | S03 |

**Plan DoD items:**

| Plan DoD item | Verified in |
|---|---|
| `npm run dev` runs the API and the worker | S06 acceptance |
| `/api/v1/health` checks the DB and Redis | S07 acceptance |
| The outbox and storage integration tests pass in CI | S08 and S09 acceptance (CI job from S05) |
| Logs are JSON and redacted | S02 acceptance |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `Config` / `loadConfig()`; every env var validated at boot | S01 (extended by S04, S09, S10) | All slices; every phase that adds a variable |
| `Container`, `buildContainer()`, `createApp(container)`, `Lifecycle.onShutdown()` | S01 | All slices; every API phase (plan §12 "files touched by several phases") |
| `Logger`, `createLogger()`, `REDACT_PATHS` | S02 | All slices; later phases append redaction paths |
| `req.id` and `X-Request-Id` | S02 | S03 envelope; M0.3 `apiFetch` (support reports) |
| Error envelope, `ErrorCode` list, domain error classes | S03 | Every service and route; M0.3 `apiFetch` |
| `validate({ params, query, body })` and `req.valid` | S03 | Every route; S11 email keys |
| `ok`, `created`, `noContent`, `page`, `encodeCursor`, `decodeCursor`, `cursorQuerySchema` | S03 | Every list endpoint (plan §2.1) |
| `Actor`, `anonymousActor` | S03 | P1.1 (`req.actor`), S11 user keys, all policies |
| `ErrorReporter` port | S03 | S06, S08, S11; later phases |
| `shared/application/ports.ts` (single file for shared ports) | S03 (created), extended by S05, S06, S08, S09, S10, S11 | Every module's application layer |
| CORS policy (`APP_ORIGIN`, credentials, `X-CSRF-Token`, `X-Request-Id`, exposed `Retry-After`) and `TRUST_PROXY` | S04 | M0.3 `apiFetch`; S11; S12; P1.1 CSRF |
| `Tx`, `TransactionRunner`, `newId()`, `Clock` | S05 | Every repository and service |
| Migration workflow (`db:migrate`, `db:deploy`, `db:reset:test`) and `0000_init` | S05 | Every data phase; S12 |
| Integration harness (`buildTestApp`, `truncateAll`, `FakeClock`, `FakeMailer`) | S05, S10 | Every integration test; P1.1 adds `auth.ts` and factories |
| `JobQueue`, `JobPayloads` augmentation, `JobRegistry`, `src/jobs/index.ts`, `worker.ts` | S06 | S08, S10; every phase with jobs |
| Module convention: `modules/<m>/index.ts` → `register(container, router)`; `src/modules/index.ts` | S07 | Every feature module from P1.1 |
| Health response shape | S07 | S12 health check; P1.14 uptime monitor |
| `EventPublisher.publish(tx, event)`, `DomainEventMap`, `OutboxHandlerRegistry.on()`; at-least-once, 30 s lease, 10 attempts | S08 | P1.1, P1.2, P1.4, P1.9, P1.12 and every module with side effects |
| `outbox_events` table including `locked_until` | S05 (schema), S08 (semantics) | P1.12 retention purge |
| `Storage` port, key format, `DEFAULT_SIGNED_URL_TTL_SECONDS`, `S3_PUBLIC_BASE_URL` | S09 | P1.3, P1.6, P1.12, P2.4, P3.2, P3.15 |
| `Mailer`, `defineEmailTemplate`, template registry, `email.send` job `{ to, templateId, locale, vars }`, `locales/en/email.json` | S10 | P1.1, P1.12, P2.2, P2.7; M0.3 adds other namespaces beside `email.json` |
| `rateLimit(policyName)`, `rateLimitPolicies`, `RateLimiter.hit()` | S11 | P1.1, P1.3, P1.5, P1.8, P1.11, P2.3, P3.10; P1.14 T8 |
| Render topology (API + worker + PostgreSQL + Key Value, Frankfurt), env group, pre-deploy migrations | S12 | P1.1+, P1.14, M0.3 (Vercel rewrite target) |

**Boundary with M0.3 (runs in parallel):** M0.3 consumes only `@ayoungvest/shared` (`ErrorCode`, envelope schemas, `cursorQuerySchema`, `limits`) and the HTTP contract (envelope, CORS, `X-Request-Id`). M0.3 does not touch `apps/api`. M0.2 does not touch `apps/web`. If M0.3 merges first and also edits `packages/shared/src/index.ts`, the merge is a trivial re-export conflict.

**Boundary with P1.1:** P1.1 adds the session middleware that sets `req.actor`, CSRF, guards, the identity tables, the first `DomainEventMap` entries, the first templates in `email.json`, and attaches the auth rate-limit policies. None of these require changes to M0.2 plumbing.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Justification |
|---|---|---|---|
| S01 | ~235 | Below | Config schema plus a small composition root. Merging with S02 would combine "fails fast on bad config" with "logs are traceable and redacted", two separately verifiable capabilities. |
| S02 | ~125 | Below | Logging and request IDs are compact by nature. Merging with S03 (→ ~505) would exceed the range and mix MNT-02 logging with the error contract. |
| S03 | ~380 | **In range** | — |
| S04 | ~70 | Below | Security headers, CORS and body limit are a few lines of configuration with their own observable result (headers) and requirement (COM-01). No other slice is the same feature. |
| S05 | ~125 | Below | Prisma does most of the work; the harness and migration SQL are excluded from the count. It is a shared foundation used by S07, S08 and every data phase. |
| S06 | ~225 | Below | The job runtime is reused by S08, S10 and later phases, so it is a genuine shared foundation and should not be folded into one of its consumers. |
| S07 | ~120 | Below | A small module, but it establishes the module convention and is the dependency check S12 relies on. |
| S08 | ~200 | Below | One cohesive mechanism. Merging with S06 (→ ~425) would combine two separately testable capabilities (jobs vs transactional events). |
| S09 | ~110 | Below | Thin adapter over the AWS SDK; independent of everything except config. |
| S10 | ~240 | Below | Mail adapters, rendering and the send job form one feature ("an email reaches the inbox"). |
| S11 | ~165 | Below | Policy table plus two small adapters. |
| S12 | ~65 | Below | Deployment configuration; most effort is manual setup and verification, not code. |
| **Total** | **~2,060** | | One slice is inside the range; eleven are below. This reflects an infrastructure phase made of compact, independently verifiable capabilities. No slice exceeds 500 LOC. |

**If you prefer fewer, larger slices,** these merges would land inside the target range at the cost of the one-feature rule:

- S01 + S02 (~360): "boot and observability".
- S06 + S08 (~425): "background processing".
- S04 + S11 (~235, still below): "HTTP protection".
- S09 + S10 (~350): "external I/O adapters" (weakest cohesion; not recommended).

This document keeps them separate. Say if you want any of them merged.

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: the target phase is M0.2.
- D-b: the authoritative SRS is the Edited SRS; only its IDs are cited (same rule as M0.1). Supabase-worded IDs (C-1, SI-02, SI-03, SI-04) are read through FD-3/FD-4.
- D-c: the output goes to `docs/slices/M0.2/`, and slice IDs use `PM0.2-Sxx`.
- D-d: M0.1 is not built; its slice specs are the assumed baseline.
- D-e: session, CSRF and guard middleware are deferred to P1.1/P1.2; M0.2 defines only `Actor` and `anonymousActor`.
- D-f: the upload middleware and image processing are deferred to P1.3; M0.2 delivers the `Storage` port and adapter only.
- D-g: M0.2 owns `packages/shared/locales/en/email.json` and a server-side lookup.
- D-h: `render.yaml` gains the worker, managed PostgreSQL, Key Value and env wiring in M0.2 (S12).
- D-i: `outbox_events` gets a `locked_until` lease column.
- D-j: health returns 503 with per-check status when a dependency is down.
- D-k: the `Cache` port is excluded until a phase needs it.
- D-l: malformed JSON → 400 `INVALID_JSON`; oversized body → 413 `PAYLOAD_TOO_LARGE`.

**Assumptions (plan-consistent; please confirm or correct):**
- **A-1:** S10 builds the `email.send` job processor. P1.1 T4 enqueues `email.send` but no phase lists the processor; the plan's §1.1 diagram puts "email" among the worker's jobs.
- **A-2:** rate limiting **fails open** when Redis is unreachable (requests allowed, error logged and reported). The alternative, failing closed, would turn a Redis outage into a full API outage for every rate-limited route. The P1.1 sign-in lockout is a separate decision for P1.1.
- **A-3:** Sentry captures errors only (`tracesSampleRate: 0`, `sendDefaultPii: false`, request data scrubbed). No performance tracing.
- **A-4:** the Resend adapter uses `fetch` against the REST API instead of the `resend` SDK, so no dependency outside plan §1.2 is added.
- **A-5:** dependencies added by M0.2, all named in plan §1.2 or §1.5: `zod`, `pino`, `pino-http`, `helmet`, `cors`, `@sentry/node`, `prisma`, `@prisma/client`, `uuid`, `ioredis`, `bullmq`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `nodemailer`, `express-rate-limit`, `rate-limit-redis`. Possibly `concurrently` (if PM0.1-S02 did not add it) and `@prisma/adapter-pg` (if the pinned Prisma major requires a driver adapter, R-3). Each needs the one-line PR justification.
- **A-6:** `TRUST_PROXY` is a config variable (default 0 locally). Its production value is set in S12 and confirmed in P1.14.
- **A-7:** the 503 health body uses the `{ data: … }` shape, not the error envelope, so monitors parse one shape in both states.
- **A-8:** `fieldErrors` in the 422 envelope is keyed by field path; body paths are bare and query/params paths are prefixed (`query.limit`). M0.3's form mapping relies on this.
- **A-9:** `APP_VERSION` resolves from `APP_VERSION`, then Render's `RENDER_GIT_COMMIT`, then `"dev"`.
- **A-10:** `outbox_events` follows the plan's specific model (no `updated_at`), even though plan §2.2 says every table has one.
- **A-11:** Mailpit is added to the CI `integration` job services in S10 (PM0.1-S05 listed only postgres, redis and MinIO).

**Risks:**
- **R-1:** BullMQ requires Redis `maxmemory-policy noeviction`; otherwise jobs can be silently evicted. Mitigation: set it on Render Key Value in S12; local Docker Redis defaults are fine.
- **R-2:** Render background workers and pre-deploy commands need paid instance types, and preview environments now also create a database, Key Value and worker per PR. Mitigation: decide plans and preview limits with the founder before S12 merges (U-1).
- **R-3:** Prisma 7 changed setup compared with earlier majors (a `prisma.config.ts` file, the new generator with an explicit output path, required driver adapters such as `@prisma/adapter-pg`). Mitigation: pin the current major in S05 and follow its setup; the `TransactionRunner` port hides the difference from application code, and a MySQL adapter (`@prisma/adapter-mariadb`) exists for PORT-01.
- **R-4:** a wrong `TRUST_PROXY` value either groups every user under the proxy IP (limits trip for everyone) or lets clients spoof `X-Forwarded-For`. Mitigation: configurable, tested in S04; production value verified in S12 and P1.14.
- **R-5:** Express 5 makes `req.query` read-only. Mitigation: `validate()` stores parsed values on `req.valid`.
- **R-6:** pino redact wildcards match one level only. Mitigation: explicit depth variants and tests (S02). Email addresses are not redacted (not listed in MNT-02); if counsel considers them sensitive in logs, add them to `REDACT_PATHS`.
- **R-7:** the outbox is at-least-once with best-effort ordering. Mitigation: documented on `EventHandler`; handlers must be idempotent; long work goes to BullMQ jobs.
- **R-8:** Sentry's automatic instrumentation requires being loaded before Express. Mitigation: manual `captureException` only (A-3), so load order does not matter.
- **R-9:** M0.2 and M0.3 run in parallel and both edit `packages/shared/src/index.ts` and possibly `packages/shared/package.json` `exports`. Mitigation: small, additive edits; whichever merges second rebases.

**Gaps (known, not silently dropped):**
- **G-1:** MNT-02 "with alerts": Sentry alert rules are configured in M0.4 T5 / P1.14 T18, not in code.
- **G-2:** SEC-04 uploads go to P1.3 (your decision). Rich-text sanitization does not apply in R1–R2 (plan §2.4); it arrives with the R3 Markdown renderer.
- **G-3:** C-1 guards and policy checks are P1.1/P1.2 (your decision; plan §12).
- **G-4:** COM-01 "TLS 1.2 or higher" is a platform setting (Render, Vercel, Cloudflare); it is checked in P1.14 T9.
- **G-5:** SI-09 analytics (Plausible) is P1.14 T18.
- **G-6:** SEC-05 policies are attached to routes by the feature phases; P1.14 T8 verifies the attachment.
- **G-7:** COM-03 (authenticated sending domain, unsubscribe links) is P2.2; the domain setup is part of M0.4.

**Unresolved questions:**
- **U-1 (blocks S12 merge only):** which Render instance plans to use for the API, worker, PostgreSQL and Key Value, and whether PR preview environments should include their own database, Key Value and worker (cost) or share a preview database. Proposed default: the smallest paid plans, previews enabled with the smallest plans and auto-expiry after 7 days of inactivity.

A-1 to A-11 are open for your confirmation. No other question blocks S01–S11.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase M0.2 requirement mapped to at least one slice | Yes: C-1, C-2, SEC-02, SEC-04, SEC-05, MNT-02, COM-01, SI-02, SI-03, SI-04, SI-05 and SI-09 are mapped (§7). Sub-parts owned by other phases are listed as gaps G-1 to G-7 with their owner. |
| Every plan task T1–T13 mapped | Yes (§7) |
| Every plan file-table row mapped | Yes (§7, "File table" rows) |
| Every plan test and DoD item verified by a slice | Yes (§7) |
| Your decisions (D-e to D-l) reflected in the slices | Yes: S03 (`Actor` only, 400/413), S05/S08 (`locked_until`), S07 (503), S09 (no upload middleware), S10 (`email.json`), S12 (Render), no `Cache` port anywhere |
| Each slice implements exactly one cohesive feature | Yes: config / tracing+logs / error contract / HTTP security / persistence / jobs / health / outbox / storage / email / rate limiting / deployment |
| Each slice has a clear scope boundary (included and excluded) | Yes, in §3 of each slice |
| Production LOC excludes tests, harness, generated migrations and docs | Yes (§2 methodology) |
| Exceptions to 300–500 justified, not inflated | Yes (§9) |
| File paths: no existing code; paths are New or created by an earlier slice (M0.1 or M0.2) | Yes |
| Dependencies form a valid order with no cycles | Yes (§5, §6) |
| No slice relies on unimplemented functionality | Yes. M0.1 slice deliverables are the stated baseline; manual prerequisites (Render plans, R2 account) are listed in S12. |
| Tests and acceptance criteria verify observable behavior | Yes |
| No scope leakage into M0.3 or P1.x | Yes. Deferred items (sessions, CSRF, guards, uploads, templates, `Cache`) are excluded explicitly. The only additions beyond the plan's M0.2 text are your approved decisions (D-g to D-l) and A-1 (`email.send` processor), which is flagged. |
