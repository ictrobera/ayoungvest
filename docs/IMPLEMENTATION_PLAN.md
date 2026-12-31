# AyoungVest — Implementation Plan

**Status:** Draft for approval. Nothing in this plan is implemented. No application code may be written until the founder approves this plan.
**Date:** 2026-10-17
**Source of requirements:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (SRS v0.1, edited 2026-10-17, includes the AI Mentor section). Other documents in `docs/` were deliberately ignored.
**Source of technical decisions:** Founder answers of 2026-10-17 (referred to below as **FD-n**, see §0.3).

How to use this plan: ask Claude Code to "implement phase `<id>` of IMPLEMENTATION_PLAN.md". Each phase lists its files, ordered tasks (Markdown checkboxes), tests and definition of done, and can be implemented, reviewed and merged on its own once its dependencies are merged.

---

## Table of contents

0. [Project and codebase summary](#0-project-and-codebase-summary)
1. [Architecture](#1-architecture)
2. [Cross-cutting conventions (apply to every phase)](#2-cross-cutting-conventions-apply-to-every-phase)
3. [Phase overview and dependency graph](#3-phase-overview-and-dependency-graph)
4. [M0 — Foundation (weeks 1–4)](#4-m0--foundation-weeks-14)
5. [R1 — MVP (weeks 5–12)](#5-r1--mvp-weeks-512)
6. [R2 — Closed pilot (months 3–6)](#6-r2--closed-pilot-months-36)
7. [R3 — Ecosystem (months 6–12)](#7-r3--ecosystem-months-612)
8. [R4 — Later](#8-r4--later)
9. [Consolidated database changes](#9-consolidated-database-changes)
10. [Consolidated API surface](#10-consolidated-api-surface)
11. [Requirement-to-task traceability matrix](#11-requirement-to-task-traceability-matrix)
12. [Cross-phase dependencies and parallelism](#12-cross-phase-dependencies-and-parallelism)
13. [Assumptions, open decisions and unresolved technical questions](#13-assumptions-open-decisions-and-unresolved-technical-questions)

Labels used throughout:

- **[SRS]**: stated in the SRS.
- **[FD]**: decided by the founder in the 2026-10-17 answers.
- **[PROPOSED]**: a design decision made in this plan because the SRS is silent. It needs review but is not blocking.
- **[BLOCKED BY DECISION: …]**: the task cannot ship until an open decision (SRS §8.2 or §13 here) is confirmed. The proposed default is given, so code can be written behind a feature flag or config switch.

---

## 0. Project and codebase summary

### 0.1 Product

AyoungVest is an AI-powered professional innovation network and venture ecosystem. It starts in Ethiopia and is designed for Africa and beyond. It has four pillars [SRS 1.4]:

- **Network:** profiles, connections, follows, feed and messaging.
- **Venture Marketplace:** structured project pages.
- **Opportunity Intelligence:** a curated Opportunity Hub plus, from R3, the **AI Mentor**, an agentic personal startup mentor.
- **Build & Support:** mentors, resources, Lab workspaces and challenges.

Clients are a responsive web app and installable PWA (R1), and Android and iOS Capacitor apps from the same code (R3). There is also an admin console and the backend.

Out of scope for all releases [SRS 1.4, C-4, LEG-02]: investment transactions, equity or debt offers, escrow, fees on fundraising, custom model training, job board and entertainment content.

### 0.2 Existing codebase

There is **none**. `D:\ayoung_vest` contains only `docs/`, and it is not a git repository. Every path in this plan is therefore **proposed** (new) and follows the monorepo structure the founder chose (FD-3). No existing file is modified, apart from files created in earlier phases of this plan.

### 0.3 Founder decisions (FD) that override the SRS text

The SRS file still describes a Supabase backend (2.1, 2.3, C-1, SI-01–SI-04, SEC-01, SEC-03, §5.1 "RLS policies"). The founder's answers replace that with the stack below. The founder's note mentions SRS changes (C-8, SI-01 to SI-11, revised SEC-01 to SEC-03, PORT-01) that are **not present in the provided file**. Until the SRS file is updated, this plan uses these interpretations:

| ID | Decision | Effect on SRS IDs |
|---|---|---|
| FD-1 | Inputs: SRS only | — |
| FD-2 | All releases planned at the same level of detail, ordered R1→R4. Tasks that depend on §8.2 decisions are marked "blocked by decision" | — |
| FD-3 | Stack: React + Vite + TS SPA; Node + Express + TS REST API at `/api/v1`; PostgreSQL via Prisma, kept portable to MySQL; **no Supabase now**, infrastructure behind interfaces; npm-workspaces monorepo `apps/web`, `apps/api`, `packages/shared`; Docker Compose (PostgreSQL, Redis, MinIO); GitHub Actions. Supporting libraries listed in §1.2 | C-1 → server-side policy checks in the API. SI-01 → in-house auth module. SI-02 → PostgreSQL via Prisma; search and vector search behind interfaces. SI-03 → S3-compatible storage with API-signed URLs. SI-04 → Express API + BullMQ worker. SEC-01 → policy checks + second-user authorization tests in CI. SEC-03 → Argon2id + DB-backed sessions. §5.1 "RLS policies and tests" → "policy functions and authorization tests" |
| FD-4 | Clean Architecture: domain and application layers own business rules and authorization; the database enforces integrity only; repositories isolate Prisma; the frontend validates with shared Zod for UX only | §1 of this plan |
| FD-5a | NOT-01 in R1 covers only R1 events. Message and deadline notifications arrive in R2 | NOT-01 split across P1.4, P2.3, P2.7 |
| FD-5b | R1 = responsive web + PWA. Native apps (MOB-01–05) are R3 | P3.1 |
| FD-5c | "Open to co-found" = `co_founder` in "looking for" and `co_founding` in "can help with", from a controlled, translatable vocabulary | P1.3 |
| FD-5d | Weeks 1–4 = M0: repo and CI, Docker dev environment, design system and wireframes, logging and monitoring, legal drafts, hosting decision, seed opportunities | §4 |
| FD-6 | Open decisions documented with proposed defaults (see §13.2) | — |
| PORT-01 (as stated by founder) | PostgreSQL now; MySQL or Supabase possible later. Keep infrastructure behind interfaces and avoid PostgreSQL-only features in business logic | Guardrails in M0.1/M0.2, check in P1.14, rehearsal in P4.5 |

> **Update 2026-10-26 (D-215):** the clean **SRS v0.3** (`docs/AyoungVest — Software Requirements Specification v0.3.docx`) is now the source of truth. It adds C-8, PORT-01, SI-10 and SI-11 and the redrawn §2.1 diagram (PM0.4-S53), which closes Q-1. Traceability may now cite PORT-01 and C-8 directly.
>
> **Update 2026-10-26 (D-212, D-213):** SRS v0.2 (clean copy, `docs/AyoungVest — Software Requirements Specification v0.2.docx`) is now the source of truth and carries FD-3 to FD-5 (§2.1, §2.3, C-1, A-2, SI-01–SI-04, SEC-01, SEC-03, §5.1, NOT-01). Not in v0.2: the IDs C-8, SI-05–SI-11 changes and PORT-01 from the founder's earlier note, whose text was never provided; the §2.1 diagram redraw is PM0.4-S53.
>
> **Action for the founder:** update the SRS file (C-8, SI-01–SI-11, SEC-01–SEC-03, PORT-01, §2.1 diagram, §5.1 access rule wording) so that it matches FD-3/FD-4. Then the traceability matrix in §11 can switch from "FD interpretation" to the new IDs.

### 0.4 Scale of work

- **Functional requirement IDs:** 128 (ACC 7, PRF 10, NET 14, PRJ 15, OPP 13, AI 28, SUP 6, NOT 3, ORG 4, TRS 9, ADM 3).
- **Interface, quality, legal and other IDs:** UI 6, MOB 5, SI 9, COM 3, PERF 5, SCAL 1, SEC 8, PRIV 3, AVL 2, ACC-A 1, USE 1, L10N 1, MNT 2, AI-Q 1, LEG 7, C 7.
- **Phases:** 4 in M0, 14 in R1, 12 in R2, 16 in R3 and 5 in R4.

---

## 1. Architecture

### 1.1 System overview [FD-3]

```
                   ┌───────────────────────────── apps/web (React + Vite SPA, PWA; Capacitor shell in R3) ─┐
 Browser / PWA ───▶│  routes → feature pages → TanStack Query hooks → shared/api/client (fetch, cookies,   │
 Android / iOS ───▶│  CSRF header) ; validation with @ayoungvest/shared Zod schemas (UX only)               │
                   └───────────────┬────────────────────────────────────────────────────────────────────────┘
                                   │ HTTPS  /api/v1/*  (same-site via Vercel rewrite, see §1.6)   + Socket.IO (R2) + SSE (R3 AI)
                   ┌───────────────▼──────────────── apps/api (Express 5 + TS) ─────────────────────────────┐
                   │ http (routers, middleware: requestId, helmet, cors, session, csrf, rateLimit, validate) │
                   │   └▶ application services (use cases, authorization policies, transactions, events)     │
                   │        └▶ domain (entities, value objects, policies, pure rules)                        │
                   │   ports ◀── infrastructure adapters: Prisma repos, Redis, BullMQ, S3, Mailer, LLM,       │
                   │             Search, Vector, Push, Payments, OAuth                                        │
                   └──────┬──────────────┬──────────────┬──────────────┬──────────────┬──────────────────────┘
                          │              │              │              │              │
                     PostgreSQL        Redis      S3 (MinIO/R2)   SMTP/Resend    AI provider (R3), FCM (R3),
                     (Prisma)   (rate limits, BullMQ,                             payments (R3), OAuth (R2)
                                 Socket.IO adapter)
                   ┌──────────────── apps/api worker process (same codebase, `src/worker.ts`) ─────────────┐
                   │ BullMQ workers: email, outbox dispatch, opportunity expiry, digests, deletion, export,  │
                   │ imports (R3), AI jobs (R3), check-ins (R3), retention purges                           │
                   └────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Technology choices

| Area | Choice | Label |
|---|---|---|
| Language | TypeScript (strict) everywhere | [SRS MNT-01] |
| Runtime | Node.js 24 LTS | [PROPOSED] |
| Frontend | React + Vite SPA, React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS + shadcn/ui, i18next | [FD-3 assumption] |
| PWA | `vite-plugin-pwa` (Workbox) for manifest, service worker and app-shell caching | [PROPOSED]: needed for "installable PWA" [SRS 1.4, 2.3] and tolerance of dropped connections |
| Backend | Express 5, Zod validation, helmet, cors, express-rate-limit (Redis store `rate-limit-redis`), pino + pino-http | [FD-3 assumption] |
| ORM | Prisma with tracked migrations, provider `postgresql` | [FD-3 assumption] |
| Auth | Argon2id (`argon2`), DB-backed server sessions in httpOnly + Secure + SameSite cookies, CSRF synchronizer token, hashed expiring tokens; Google OIDC in R2 (`openid-client`) | [FD-3] |
| Files | S3-compatible (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`); MinIO locally; Cloudflare R2 in prod | [FD-3, FD-6 assumption] |
| Image processing | `sharp` (avatar compression ≤ 300 KB, PRF-07) and `file-type` (magic-byte checks, SEC-04) | [PROPOSED]: required by PRF-07/SEC-04 |
| Jobs | BullMQ + Redis | [FD-3] |
| Realtime | Socket.IO + `@socket.io/redis-adapter` (R2) | [FD-3] |
| Email | `Mailer` port with Nodemailer/SMTP and Resend adapters; Mailpit in Docker for local | [FD-3]; Mailpit [PROPOSED] |
| AI (R3) | `LlmProvider` port with an Anthropic Claude adapter (`@anthropic-ai/sdk`), server-side only; separate `EmbeddingProvider` port | [FD-6 assumption]; embeddings provider is an open decision (§13.2 D-9) |
| Vector search (R3) | `VectorIndex` port with a pgvector adapter; documented MySQL alternative | [FD-3] |
| Tests | Vitest (unit), Supertest (API integration incl. second-user authorization), Playwright (E2E, mobile viewports), `@axe-core/playwright` (a11y) | [FD-3]; axe [PROPOSED] for ACC-A-01 |
| Perf and load | Lighthouse CI (PERF-01/04), k6 (PERF-02/03, SCAL-01), `size-limit` (bundle budget) | [PROPOSED]: these are the verification methods the SRS names |
| Security CI | gitleaks (SEC-02), `npm audit` + Dependabot weekly (SEC-07) | [PROPOSED] |
| Architecture lint | `dependency-cruiser` enforces layer rules (§1.4) | [PROPOSED]: makes FD-4 boundaries checkable in CI |
| Monitoring | Sentry (errors, web + API), Plausible (privacy-friendly analytics), an uptime monitor (Better Stack or UptimeRobot) | [PROPOSED] for SI-09, AVL-01 |
| Hosting | API + worker on Render or Railway, managed PostgreSQL, managed Redis, Cloudflare R2, web on Vercel | [FD-6 assumption] |
| Mobile (R3) | Capacitor; `@capacitor/push-notifications` with FCM (`firebase-admin`), `@capacitor/camera`, `@capacitor/app` (deep links) | [SRS MOB-01/02] |

No other runtime dependency may be added without a one-line justification in the PR description (MNT-01 review rule).

### 1.3 Repository layout [FD-3, paths PROPOSED]

```
ayoung_vest/
├─ package.json                 # npm workspaces: apps/*, packages/*; root scripts (lint, typecheck, test, dev)
├─ tsconfig.base.json           # strict TS settings shared by all workspaces
├─ eslint.config.js             # flat config; TS, react, import rules
├─ .prettierrc
├─ .dependency-cruiser.cjs      # layer boundary rules (§1.4)
├─ .gitleaks.toml
├─ docker-compose.yml           # postgres, redis, minio (+ bucket init), mailpit
├─ .env.example                 # every env var with comments; no secrets
├─ .github/
│  ├─ workflows/ci.yml          # lint, typecheck, unit, integration, e2e, build, size, depcruise
│  ├─ workflows/security.yml    # weekly: npm audit, gitleaks full scan
│  ├─ workflows/lighthouse.yml  # PERF-01/04 on preview URL
│  ├─ workflows/mobile.yml      # R3: Android build + APK size check
│  ├─ dependabot.yml
│  └─ pull_request_template.md  # requirement IDs, test evidence, new-dependency justification
├─ docs/                        # SRS etc. (existing) + docs/runbooks/*, docs/adr/*
├─ packages/
│  └─ shared/                   # @ayoungvest/shared — no runtime deps except zod
│     ├─ src/schemas/<module>.ts     # Zod request/response schemas (API contracts)
│     ├─ src/vocab/*.ts              # controlled vocabularies (codes only; labels in locales)
│     ├─ src/constants/limits.ts     # every numeric limit from the SRS, one place
│     ├─ src/errors/codes.ts         # error code enum shared by API and web
│     ├─ src/dates/ethiopian-calendar.ts
│     ├─ src/types/*.ts              # DTO types (z.infer)
│     └─ locales/{en,am,om}/<ns>.json  # translation files (C-7, UI-06) used by web and API emails
├─ apps/
│  ├─ api/
│  │  ├─ prisma/schema.prisma, prisma/migrations/*, prisma/seed/*
│  │  ├─ src/main.ts            # HTTP server bootstrap
│  │  ├─ src/worker.ts          # BullMQ worker bootstrap
│  │  ├─ src/app.ts             # createApp(deps): Express app factory (used by tests)
│  │  ├─ src/container.ts       # composition root: builds adapters + services per module
│  │  ├─ src/config/env.ts      # Zod-validated environment
│  │  ├─ src/shared/            # cross-module kernel (see §1.4)
│  │  ├─ src/modules/<module>/{domain,application,infrastructure,http}/ + index.ts
│  │  ├─ src/jobs/              # queue names, job registration, schedulers
│  │  ├─ test/                  # integration helpers, factories, setup
│  │  └─ eval/                  # R3 AI evaluation harness
│  └─ web/
│     ├─ index.html, vite.config.ts, tailwind config, components.json (shadcn)
│     ├─ capacitor.config.ts, android/, ios/   # R3
│     ├─ src/main.tsx, src/app/{router.tsx, providers.tsx, layouts/*, nav/*}
│     ├─ src/shared/{api,ui,components,hooks,lib,i18n}/
│     ├─ src/features/<feature>/{api.ts, hooks.ts, components/*, pages/*}
│     └─ e2e/                    # Playwright specs
```

### 1.4 Clean Architecture boundaries [FD-4]

Each API module has four layers. Dependencies point inward only.

```
http  ──▶  application  ──▶  domain
  │             │
  │             └──▶ ports (interfaces declared in application/ports.ts)
  │                        ▲
infrastructure ────────────┘   (implements ports; may import Prisma, Redis, SDKs)
```

| Layer | Contains | May import | Must not import |
|---|---|---|---|
| `domain/` | Entity types, value objects, invariants, **policy functions** (`canView`, `canEdit`, …), domain errors, pure rules (limits, state machines) | `shared/domain`, `@ayoungvest/shared` (constants, vocab) | Express, Prisma, Redis, SDKs, other modules' infrastructure, `application` |
| `application/` | Services (use cases), port interfaces, transaction orchestration, emits domain events | own `domain`, `shared/application`, **other modules' public application API** (exported from their `index.ts`) | Prisma, Express, SDKs, any `infrastructure` |
| `infrastructure/` | Prisma repositories, adapters (S3, mailer, LLM, search) | anything | `http` |
| `http/` | Express routers, request parsing with shared Zod schemas, DTO mappers, middleware use | own `application`, `shared/http`, `@ayoungvest/shared` | `infrastructure`, Prisma |

Rules enforced by `.dependency-cruiser.cjs` in CI (M0.1):

1. No `@prisma/client` import outside `**/infrastructure/**` and `src/shared/infrastructure/**`.
2. `domain` imports nothing from `application`, `infrastructure` or `http`.
3. A module may import another module only through that module's `index.ts`.
4. Raw SQL (`$queryRaw`, `$executeRaw`) is allowed only in files named `*.pg.ts` under `infrastructure/`. Each such file must have a sibling note `*.mysql.md` describing the MySQL alternative (PORT-01).

**Authorization model [FD-4].** Authorization is enforced in two places:

- **Coarse checks** run in HTTP middleware: `requireAuth`, `requireVerified` (ACC-03), `requireRole('admin' | 'moderator' | 'curator')`, `requireFlag(key)` (R2).
- **Fine-grained checks** run in application services through pure domain policy functions that receive an `Actor` (`{ userId, roles, emailVerified, status }`) and the loaded resource. The policies are unit-tested exhaustively. Every endpoint has a Supertest "second user" test (§2.6).

Not-found and forbidden: when a viewer may not know that a resource exists (private projects, blocked users, members-only profiles for visitors), services return `NOT_FOUND` (or the SRS-specified message, e.g. "This project is private", PRJ-06 scenario) and **no fields of the resource are serialized**.

**Avoiding over-engineering.** There is one service class per aggregate (for example `ProjectService` with methods per use case), not one class per use case. Repositories are created only for tables that a service writes. Read-heavy list queries (feed, search) use dedicated query objects (`FeedQuery`, `PeopleSearch`) behind a port instead of a generic repository.

### 1.5 Shared kernel (`apps/api/src/shared/`)

| Path | Responsibility |
|---|---|
| `shared/domain/errors.ts` | `DomainError` base, `NotFoundError`, `ForbiddenError`, `ConflictError`, `LimitExceededError`, `ValidationError` with `code` from `@ayoungvest/shared/errors/codes` |
| `shared/domain/actor.ts` | `Actor` type; `anonymousActor` |
| `shared/domain/ids.ts` | `newId()` = UUIDv7 (`uuid` package `v7`), generated in the application for portability |
| `shared/domain/clock.ts` | `Clock` port (`now()`); a fake clock in tests |
| `shared/application/ports.ts` | `TransactionRunner` (`run(fn(tx))`), `EventPublisher` (writes to the outbox inside the tx), `JobQueue` (`enqueue(name, payload, opts)`), `Storage`, `Mailer`, `RateLimiter`, `Cache` |
| `shared/application/events.ts` | Typed domain event union (`ConnectionRequested`, `CommentCreated`, …) |
| `shared/infrastructure/prisma.ts` | Prisma client singleton; `PrismaTransactionRunner` |
| `shared/infrastructure/outbox.ts` | `outbox_events` writer + dispatcher worker (polls every 1 s and routes events to handlers in-process) |
| `shared/infrastructure/redis.ts`, `queue.ts` | ioredis connection; BullMQ queue and worker factories |
| `shared/infrastructure/storage.s3.ts` | `S3Storage` implements `Storage` (`put`, `delete`, `getSignedUrl(key, ttl)`, `publicUrl(key)`) |
| `shared/infrastructure/mailer.smtp.ts`, `mailer.resend.ts` | `Mailer` adapters |
| `shared/infrastructure/logger.ts` | pino with redaction paths (MNT-02) |
| `shared/http/middleware/*.ts` | `requestId`, `session`, `requireAuth`, `requireVerified`, `requireRole`, `csrf`, `rateLimit(policyName)`, `validate(schemas)`, `errorHandler`, `notFound` |
| `shared/http/respond.ts` | Response envelope helpers and cursor pagination helpers |

**Domain events and the outbox [PROPOSED].** Use cases that cause side effects (notifications, emails, feed fan-out, search indexing, audit) write an `outbox_events` row **in the same transaction**. The worker's dispatcher delivers each event to in-process handlers, which either write rows directly (in-app notifications) or enqueue BullMQ jobs (email). This keeps notifications durable, which addresses the FMEA risk "notifications not delivered", and it is portable because it is a plain table.

### 1.6 Deployment topology and cookies [PROPOSED]

- **Web:** Vercel at `https://app.<domain>`. A `vercel.json` rewrite proxies `/api/*` and `/socket.io/*` to the API, so session cookies are **first-party** (`SameSite=Lax`). There is no cross-site cookie configuration.
- **API and worker:** Render or Railway, as two services built from the same image. The managed PostgreSQL and Redis are in the same region. Data is hosted in an EU region (see §13.2 D-1).
- **Streaming caveat:** SSE for the AI Mentor (R3) must not be buffered by the proxy. If Vercel buffers rewrites, the web app calls `https://api.<domain>` directly for `/api/v1/mentor/*/stream`. Cookie scope is then `Domain=.<domain>` with `SameSite=Lax`, which is still same-site. To be validated in P3.10.
- **Capacitor (R3):** the native webview origin is `https://localhost`. P3.1 uses `CapacitorHttp` (native HTTP, cookie jar per app) so cookies keep working. This is an open technical question (§13.3 Q-3).

---

## 2. Cross-cutting conventions (apply to every phase)

### 2.1 API conventions

- **Base path** `/api/v1`. JSON only, except multipart uploads and SSE.
- **Success:** `200/201` with `{ "data": … }`. Lists return `{ "data": [...], "nextCursor": string | null }`. Cursor pagination is keyset on `(created_at, id)` and opaque to clients. The default limit is 20 and the maximum is 50.
- **Error:** `{ "error": { "code": "PROJECT_NOT_FOUND", "message": "<i18n key>", "details": {...}, "requestId": "…" } }`. Status mapping: `ValidationError→422`, `Unauthenticated→401`, `EmailNotVerified→403 code EMAIL_NOT_VERIFIED`, `Forbidden→403`, `NotFound→404`, `Conflict→409`, `LimitExceeded/RateLimited→429` (with `Retry-After`), anything else →500 (logged, sent to Sentry, no internal details in the response).
- **Validation:** each route declares `validate({ params, query, body })` with schemas imported from `@ayoungvest/shared/schemas/<module>`. The server never trusts the client (SEC-04). Strings are trimmed and length-limited. HTML is rejected or stripped (§2.4).
- **Mutating requests** (`POST/PUT/PATCH/DELETE`) require the `X-CSRF-Token` header, except `POST /auth/sign-in`, `/auth/sign-up`, `/auth/password/forgot`, `/auth/password/reset` and `/auth/verify-email`, which are protected by `SameSite=Lax`, Origin checking and rate limits.
- **IDs** are UUIDv7 strings. **Times** are ISO-8601 UTC. **Countries** are ISO-3166-1 alpha-2. **Languages** are BCP-47. **Currency** is ISO-4217, with ETB first (§7.2).

### 2.2 Database conventions (portability, PORT-01)

- The Prisma schema uses only features available on PostgreSQL **and** MySQL:
  - **No scalar lists** (`String[]`); multi-valued attributes use join tables (`*_tags`).
  - **No native type attributes** (`@db.Uuid`, `@db.Citext`).
  - **No DB-level enums for open vocabularies** (vocab codes are strings validated by Zod); Prisma enums are used only for closed state machines.
  - **No partial or expression indexes**; uniqueness that needs them uses explicit key columns (e.g. `pair_key`).
  - **JSON** (`Json`) only for opaque payloads, never for filtered data.
- Table names are `snake_case` plural via `@@map`; columns are `snake_case` via `@map`. Every table has `id`, `created_at` and `updated_at` unless it is a pure join table.
- **Soft delete** (`deleted_at`) only where the SRS requires hiding before deletion (profiles PRF-08, content moderation). Hard delete happens otherwise.
- **Migrations:** `prisma migrate dev --name <phase>_<change>`. Migrations are committed and forward-only. A fix is a new migration (Prisma has no down migrations). PostgreSQL-specific SQL (full-text, trigram, pgvector) goes in migrations created with `--create-only`, and the PR description notes the MySQL equivalent.
- **Data integrity is enforced by the DB:** NOT NULL, FKs (`onDelete` chosen per relation), unique indexes and CHECK-like limits in the domain layer, because Prisma has no portable CHECK constraint. **Authorization is enforced by the API** (FD-4).
- Each new table ships, **in the same phase**, with its repository, policy functions, migration, and unit + authorization tests (SRS §5.1, re-interpreted per FD-3).

### 2.3 Frontend conventions

- Feature folders: `src/features/<feature>/api.ts` contains typed calls via `shared/api/client.ts`; `hooks.ts` contains TanStack Query hooks with query keys from `shared/api/keys.ts`; pages are lazy-loaded route components.
- **Every list and page** renders `LoadingSkeleton`, `EmptyState` and `ErrorState` (with a Retry button that calls `refetch`) from `src/shared/components/states/` (UI-03).
- **Forms** use React Hook Form + `zodResolver(sharedSchema)`. They validate inline, keep entered values on server error, and map `422 details` to field errors (UI-05).
- **No literal UI strings.** Text uses `t('ns:key')`. ESLint `i18next/no-literal-string` is enabled for `apps/web/src` (C-7, UI-06).
- **Accessibility:** shadcn/Radix primitives, a visible focus ring, labels on every input, `aria-live` for toasts, 44 px touch targets, text that survives 200% zoom (ACC-A-01).
- **Performance:** route-level code splitting. `admin/*` and (R3) `mentor/*` are separate chunks. Images use `loading="lazy"` and width/height. No moment, lodash or similar large libraries (PERF-04).

### 2.4 Security conventions

- **Input:** all user text fields are plain text. The server stores text as is (after trimming, length and control-character checks) and the web app renders it as React text nodes, which are auto-escaped. Rich text is **not** accepted in R1–R2 [PROPOSED]. Line breaks are preserved and links are auto-detected client-side with `rel="noopener noreferrer nofollow ugc"`. In R3, AI deliverables in Markdown are rendered with a sanitizing Markdown renderer (`react-markdown` without raw HTML) (SEC-04).
- **Uploads:** `multer` with memory storage and a size cap per route. `file-type` magic-byte checks against an allow-list. EXIF is stripped by `sharp` for images. Object keys are random (`<prefix>/<uuid>.<ext>`). Private files are served only through `GET …/signed-url` endpoints that check authorization and return URLs valid for 10 minutes [PROPOSED TTL].
- **Rate limits (SEC-05):** a central `rateLimitPolicies` table in `apps/api/src/shared/http/rate-limit-policies.ts`, with values **[PROPOSED]** unless an SRS number exists:

| Policy | Limit |
|---|---|
| `signUp` | 5 / hour / IP |
| `signIn` | 10 / 15 min / IP, plus the ACC-04 per-account lockout |
| `passwordForgot` | 5 / hour / IP and 3 / hour / email |
| `resendVerification` | 3 / hour / user |
| `post` | 20 / hour / user |
| `comment` | 60 / hour / user |
| `connectionRequest` | NET-03 domain limits, plus 30 / hour / user |
| `report` | 20 / hour / user |
| `message` | 120 / hour / user, plus the NET-12 domain limit |
| `ai` | AI-12 daily quota, plus 20 / minute / user |
| `upload` | 60 / hour / user |

- **Logging (MNT-02):** pino `redact` covers `req.headers.cookie`, `req.headers.authorization`, `*.password`, `*.token`, `*.csrfToken`, `body.body` on messaging routes and `messages[*].content` on AI routes. Request logging never logs bodies.
- **Secrets** live only in server env vars (`apps/api/.env`, platform secrets). The web build only sees `VITE_*` variables, which must never contain secrets. A CI step fails if any `VITE_` variable name matches `/KEY|SECRET|TOKEN/` (SEC-02, C-2).

### 2.5 Localization conventions

- Namespaces are `common`, `auth`, `profile`, `network`, `feed`, `projects`, `opportunities`, `notifications`, `admin`, `legal`, `vocab`, `errors`, `email`, and later `messaging`, `orgs`, `mentors`, `resources`, `lab`, `challenges` and `mentor`.
- Vocabulary labels use `vocab:<vocab>.<code>`, e.g. `vocab:sector.agritech`.
- **Dates** are formatted with `formatDate(date, { locale, calendar })` from `@ayoungvest/shared/dates`. It supports Gregorian and Ethiopian calendars (L10N-01).
- Layouts are tested with a pseudo-locale `en-XA` that is 40% longer, and with Ethiopic sample strings in Playwright (UI-06).

### 2.6 Testing conventions

| Level | Tool | Location | What |
|---|---|---|---|
| Unit | Vitest | `apps/api/src/modules/<m>/**/*.test.ts`, `packages/shared/**/*.test.ts`, `apps/web/src/**/*.test.tsx` | Domain rules, policies, services with in-memory fakes of ports, React components with Testing Library |
| API integration | Vitest + Supertest | `apps/api/test/integration/<module>.<feature>.test.ts` | Real PostgreSQL + Redis (Docker / CI services); each test file truncates tables in `beforeEach` via `test/helpers/db.ts` |
| Authorization | Supertest | in the same files, in a `describe('[SEC-01] authorization')` block | For every endpoint: anonymous → 401 (or the public subset); unverified → 403 where ACC-03 applies; **second user** → 403/404 with no data leaked; blocked user → 404; wrong role → 403 |
| E2E | Playwright | `apps/web/e2e/*.spec.ts` | Projects `mobile-chromium` (360×740) and `desktop-chromium`; SRS scenarios as specs; axe scan on every visited page |
| Perf and load | Lighthouse CI, k6 | `.github/workflows/lighthouse.yml`, `load/*.js` | PERF-01/04 per PR (preview); PERF-02/03, SCAL-01 before release gates |

- **Test helpers:**
  - `test/helpers/app.ts` builds `createApp` with real adapters, a fake Mailer (captures emails) and a fake Clock.
  - `test/helpers/auth.ts` provides `signUpVerified(app, overrides)`, which returns `{ agent, user, csrf }`, and `asVisitor(app)`.
  - `test/factories/*.ts` contain data builders that go through repositories.
- **Traceability:** test titles start with the requirement ID, e.g. `it('[PRJ-06] returns 404 and no fields to non-invited member')`, and PR titles include the IDs (SRS §7.4).

### 2.7 Global definition of done (every phase, in addition to the phase-specific list)

- [ ] `npm run lint`, `npm run typecheck`, `npm run depcruise`, `npm test` (unit + integration) and `npm run e2e` are green in CI.
- [ ] New migrations apply cleanly on an empty database and on a database at the previous phase. `prisma migrate diff` shows no drift.
- [ ] Every new endpoint has a Zod schema in `packages/shared`, success tests, validation-failure tests and second-user authorization tests.
- [ ] Every new UI string is in `packages/shared/locales/en/*.json`, the literal-string lint passes, and the page has loading, empty and error states.
- [ ] axe reports no serious or critical violations on new pages.
- [ ] `.env.example` lists any new env var. `docs/runbooks/` is updated if operations changed.
- [ ] The traceability matrix (§11) row status is updated in the PR.
- [ ] No feature is claimed as done unless its acceptance tests pass.

---

## 3. Phase overview and dependency graph

| Phase | Name | Main requirement IDs | Depends on |
|---|---|---|---|
| M0.1 | Monorepo, tooling, Docker, CI | MNT-01, SEC-02, SEC-07, PORT-01 | — |
| M0.2 | API foundation | C-1, C-2, SEC-04, SEC-05, MNT-02, COM-01 | M0.1 |
| M0.3 | Web foundation, design system, PWA shell | UI-01–04, UI-06, C-7, L10N-01, PERF-04 | M0.1 |
| M0.4 | Non-code readiness (founder/design/legal) | LEG-04, LEG-01, A-5, SI-09 | — |
| P1.1 | Identity: sign-up, verification, sessions, reset, legal acceptance | ACC-01–05, TRS-08, LEG-04, SEC-03 | M0.2, M0.3 |
| P1.2 | Roles, audit log, admin shell (users, roles) | ADM-01 (part), TRS-06 | P1.1 |
| P1.3 | Onboarding and profiles | ACC-07, PRF-01, 02, 06, 07 | P1.1 |
| P1.4 | In-app notifications core | NOT-01 (R1 events) | P1.1 |
| P1.5 | Connections, follows, blocks | NET-01–04, TRS-02, ACC-03 | P1.3, P1.4 |
| P1.6 | Projects core | PRJ-01–07, 14, 15, UI-05 | P1.3 |
| P1.7 | Project teams and join requests | PRJ-10–12, PRF-03 | P1.6, P1.4 |
| P1.8 | Posts, updates, comments, likes, mentions, feed, activity | NET-05–07, 14, PRJ-08, PRF-05 | P1.5, P1.7 |
| P1.9 | People and project search | NET-09, PRJ-09, PERF-03 | P1.3, P1.6 |
| P1.10 | Opportunity Hub and curation | OPP-01–06 | P1.2 |
| P1.11 | Reports, moderation, appeals | TRS-01, 03–05, OPP-07 | P1.2, P1.5, P1.8, P1.10 |
| P1.12 | Account deletion, export, data-subject requests, retention | PRF-08, PRF-09, §5.2, §5.3, LEG-01 | P1.8, P1.11 |
| P1.13 | Admin metrics and platform settings | ADM-01 (rest), ADM-02 | P1.2, P1.8, P1.10, P1.11 |
| P1.14 | R1 quality, security and launch gate | PERF-01/02/04, SCAL-01, SEC-01–08, PRIV-01/03, AVL-01/02, ACC-A-01, USE-01, COM-01, LEG-03/05 | all R1 |
| P2.1 | Feature flags | ADM-03 | R1 |
| P2.2 | Notification preferences, email notifications, digests | NOT-02, NOT-03, COM-03 | P2.1 |
| P2.3 | Realtime gateway and direct messaging | NET-10, NET-12, COM-02, NOT-01 (messages) | P2.1, P2.2 |
| P2.4 | Attachments, read status, scam warnings | NET-11, TRS-07 | P2.3 |
| P2.5 | Google sign-in | ACC-06 | P2.1 |
| P2.6 | Highlights, sharing, project version history | PRF-04, NET-08, PRJ-13 | P2.1 |
| P2.7 | Opportunity freshness, personalization, deadline alerts | OPP-08–10, NOT-01 (deadlines) | P2.2 |
| P2.8 | Organizations, org submissions, sponsored label | ORG-01, 02, OPP-11, TRS-09, NET-04 (orgs) | P2.1 |
| P2.9 | Mentors and mentorship requests | SUP-01, SUP-02 | P2.2 |
| P2.10 | Resource library | SUP-03 | P2.1 |
| P2.11 | Amharic localization | L10N-01 (R2) | R2 UI phases |
| P2.12 | R2 quality gate | R2 acceptance gate | all R2 |
| P3.1 | Capacitor apps: push, deep links, offline | MOB-01–05 | R2 |
| P3.2 | Lab workspaces | SUP-04 | R2 |
| P3.3 | Challenges | SUP-05 | P2.8 |
| P3.4 | Application tracker and news items | OPP-13, AI-13 (news) | R2 |
| P3.5 | Opportunity import | OPP-12, SI-07 | R2 |
| P3.6 | Verification badges and org reports | PRF-10, ORG-03 | P2.8 |
| P3.7 | Payments: subscriptions and paid listings | ORG-04, TRS-09, LEG-07, SI-08 | P2.8 |
| P3.8 | Feed ranking and people suggestions | NET-06 (R3), NET-13 | R2 |
| P3.9 | Afaan Oromoo localization | L10N-01 (R3) | R3 UI phases |
| P3.10 | AI platform foundation | AI-01 (consent), AI-12, AI-14 (label), PERF-05, PRIV-02, SI-06, LEG-06 | R2, P3.2 |
| P3.11 | Grounding and retrieval | AI-03–08 | P3.10, P3.4 |
| P3.12 | Mentor core conversation | AI-01, 02, 11, 15, 16, 22, 23, 24 | P3.11 |
| P3.13 | Journey Plan, check-ins, dashboard | AI-10, 13, 21 | P3.12, P3.2 |
| P3.14 | Agent runtime: tools, approvals, activity log, undo | AI-14, 18, 19, 20 | P3.12, P3.2 |
| P3.15 | Deliverables and file review | AI-09, 17, 25 | P3.14 |
| P3.16 | AI evaluation and R3 gate | AI-Q-01, mentor quality targets, PERF-05 | P3.10–P3.15 |
| P4.1 | Mentor in Amharic and Afaan Oromoo | AI-26 | P3.16 |
| P4.2 | Voice input and spoken responses (mobile) | AI-27 | P3.1, P3.16 |
| P4.3 | External tool connectors | AI-28 | P3.14 |
| P4.4 | Investor introductions | SUP-06 | legal approval |
| P4.5 | Other markets and database portability rehearsal | R4 "other markets", PORT-01 | R3 |

```
M0.1 ─┬─ M0.2 ─┐
      └─ M0.3 ─┴─ P1.1 ─┬─ P1.2 ─────────────── P1.10 ─┐
                        ├─ P1.3 ─┬─ P1.5 ─┐            │
                        │        ├─ P1.6 ─┼─ P1.7 ─ P1.8 ─┼─ P1.11 ─ P1.12 ─┐
                        │        └────────┴─ P1.9         │                 ├─ P1.13 ─ P1.14 (R1 gate)
                        └─ P1.4 ──────────────────────────┘                 │
R2:  P2.1 ─┬─ P2.2 ─┬─ P2.3 ─ P2.4         P2.5, P2.6, P2.8, P2.10 (parallel after P2.1)
           │        ├─ P2.7                P2.9 (after P2.2) ; P2.11 ; P2.12 gate
R3:  P3.1 ‖ P3.2 ‖ P3.3 ‖ P3.4 ‖ P3.5 ‖ P3.6 ‖ P3.7 ‖ P3.8 ; P3.10 → P3.11 → P3.12 → {P3.13, P3.14 → P3.15} → P3.16
R4:  P4.1, P4.2, P4.3, P4.4 (blocked), P4.5
```

---

## 4. M0 — Foundation (weeks 1–4)

### M0.1 — Monorepo, tooling, Docker, CI

**Objective:** an empty but fully wired monorepo. `npm install && docker compose up -d && npm run dev` starts a web app showing a placeholder page, and an API returning `GET /api/v1/health`. CI runs lint, typecheck, tests, architecture rules and secret scanning on every PR.

**Requirements covered:**

- MNT-01: TypeScript, lint, format, PR workflow, preview deployments.
- SEC-02: secret scanning.
- SEC-07: weekly dependency scanning.
- PORT-01: architecture guardrails.

**Files (all new):**

| Path | Responsibility |
|---|---|
| `package.json` | Workspaces `apps/*`, `packages/*`; scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:int`, `e2e`, `depcruise`, `db:migrate`, `db:seed` |
| `tsconfig.base.json` | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, path aliases |
| `eslint.config.js`, `.prettierrc`, `.editorconfig` | Lint and format rules, incl. `i18next/no-literal-string` for `apps/web/src` |
| `.dependency-cruiser.cjs` | Rules 1–4 from §1.4 |
| `.gitleaks.toml` | Secret patterns, allow-list for `.env.example` |
| `docker-compose.yml` | `postgres:17` (db `ayoungvest`, test db `ayoungvest_test`), `redis:7`, `minio` + `minio-init` (creates buckets `av-public`, `av-private`), `mailpit` |
| `.env.example` | `DATABASE_URL`, `REDIS_URL`, `S3_*`, `MAIL_*`, `APP_ORIGIN`, `API_ORIGIN`, `SESSION_*`, `SENTRY_DSN`, … |
| `.github/workflows/ci.yml` | Jobs: `install` (cache), `lint`, `typecheck`, `depcruise`, `unit`, `integration` (services: postgres, redis, minio), `e2e` (Playwright, after build), `build`, `gitleaks` |
| `.github/workflows/security.yml` | Weekly cron: `npm audit --audit-level=high` (fails on critical), full gitleaks scan |
| `.github/dependabot.yml` | Weekly npm and GitHub Actions updates |
| `.github/pull_request_template.md` | Requirement IDs, test evidence, new-dependency justification, migration notes, screenshots for UI |
| `packages/shared/package.json`, `src/index.ts` | `@ayoungvest/shared` (zod only) |
| `apps/api/package.json`, `tsconfig.json`, `src/main.ts` | Minimal Express app with `/api/v1/health` (replaced in M0.2) |
| `apps/web/package.json`, `vite.config.ts`, `index.html`, `src/main.tsx` | Minimal Vite React app (replaced in M0.3) |
| `docs/adr/0001-architecture.md` | Records FD-3/FD-4 and §1.4 rules |
| `docs/runbooks/local-dev.md` | Setup steps |

**Ordered tasks:**

- [ ] **T1** Initialize git and the root `package.json` with npm workspaces. Add `.gitignore` (node_modules, dist, .env, coverage, playwright-report, android/ios build outputs). *Verify:* `npm install` succeeds at the root.
- [ ] **T2** Add `tsconfig.base.json`, the ESLint flat config and Prettier. Add the `lint`, `format` and `typecheck` scripts. *Verify:* `npm run lint` and `npm run typecheck` pass on the skeletons.
- [ ] **T3** Create `packages/shared` with `src/index.ts` exporting a placeholder `limits` object and building with `tsc -b`. Configure package `exports` so both apps import TS sources in dev (Vite alias, `tsx` for the API). *Verify:* the API and web both import `@ayoungvest/shared`.
- [ ] **T4** Create the `apps/api` skeleton (Express 5, `tsx watch` for dev, `tsc` build) with `GET /api/v1/health → { data: { status: 'ok' } }`.
- [ ] **T5** Create the `apps/web` skeleton (Vite React TS) rendering a placeholder.
- [ ] **T6** Write `docker-compose.yml` with healthchecks, plus `minio-init` (mc) creating the buckets and the public-read policy on `av-public` only. *Verify:* `docker compose up -d` gives healthy services, and the MinIO console shows both buckets.
- [ ] **T7** Add `.dependency-cruiser.cjs` with the §1.4 rules and a `depcruise` script. Add a deliberately failing fixture test in `tools/depcruise-fixtures/` that proves each rule fires. *Verify:* CI fails when `domain/` imports `@prisma/client`.
- [ ] **T8** Add the CI workflow with all jobs. Integration and e2e jobs may be empty-pass until M0.2/M0.3. Configure Vercel preview deployments for `apps/web` and Render or Railway PR previews for `apps/api` [BLOCKED BY DECISION D-2 hosting; proposed default Render]. *Verify:* opening a PR shows all checks and a preview URL.
- [ ] **T9** Add the security workflow, Dependabot, gitleaks config and the CI check that fails if a `VITE_*` env name matches `/KEY|SECRET|TOKEN|PASSWORD/` (C-2).
- [ ] **T10** Write `docs/adr/0001-architecture.md` and `docs/runbooks/local-dev.md`.

**Integration:** later phases add workspaces' dependencies only through their own `package.json`.

**Tests:** CI self-test (T7 fixtures), and a gitleaks run on a planted fake key in a fixture that is excluded from the real scan.

**Definition of done:**

- A fresh clone + `npm ci` + `docker compose up -d` + `npm run dev` serves both apps.
- All CI jobs pass on main.
- A PR gets preview deployments.
- The architecture-rule fixtures fail as expected.

**Dependencies and blockers:**

- GitHub repository creation.
- Hosting accounts (D-2) for previews. Previews can be enabled later without code changes.

---

### M0.2 — API foundation

**Objective:** a production-shaped API skeleton with validated config, structured logs, an error envelope, validation, a Prisma connection, Redis, BullMQ worker, outbox, storage, mailer, rate limiting and the integration test harness. Feature modules plug into it without touching the plumbing.

**Requirements covered:**

- C-1 / FD-4: server-side enforcement scaffolding.
- C-2 / SEC-02: secrets only on the server.
- SEC-04: validation and upload scaffolding.
- SEC-05: rate-limit infrastructure.
- MNT-02: redacting logs and error tracking.
- COM-01: HTTPS-only cookies, HSTS via helmet.
- SI-03: storage port.
- SI-05: mailer port.
- SI-09: Sentry.

**Files (under `apps/api/`; all new except `src/app.ts` and `src/main.ts`, which exist from M0.1 — D-148):**

| Path | Responsibility |
|---|---|
| `src/config/env.ts` | Zod schema for env, parsed once; process exits with a readable error if invalid |
| `src/app.ts` | **Extend** the M0.1 `createApp()` to `createApp(container)` (D-148): helmet (HSTS, CSP for API = `default-src 'none'`), cors (allow `APP_ORIGIN`, credentials), `express.json({ limit: '100kb' })`, requestId, pino-http, session, routes, notFound, errorHandler |
| `src/main.ts` | Builds the container, starts HTTP, graceful shutdown |
| `src/worker.ts` | Builds the container, registers BullMQ workers and repeatable jobs, starts the outbox dispatcher |
| `src/container.ts` | Composition root (grows each phase) |
| `src/shared/**` | Kernel listed in §1.5 |
| `src/shared/http/rate-limit-policies.ts` | Policy table (§2.4), Redis store |
| `src/modules/health/http/health.routes.ts` | `GET /api/v1/health` (DB + Redis ping, version) |
| `prisma/schema.prisma` | Datasource, generator, `OutboxEvent` model |
| `prisma/migrations/0000_init/` | Creates `outbox_events` |
| `test/setup.ts`, `test/helpers/{app,db,mailer,clock}.ts` | Integration harness |
| `vitest.config.ts`, `vitest.integration.config.ts` | Unit vs integration configs |

**Data model:** `outbox_events(id, type, payload Json, created_at, dispatched_at null, attempts int, last_error text null)`, index `(dispatched_at, created_at)`.

**Ordered tasks:**

- [ ] **T1** `env.ts` with all variables from `.env.example`. Unit test: missing `DATABASE_URL` throws with the variable named.
- [ ] **T2** Logger (`shared/infrastructure/logger.ts`) with redaction paths from §2.4. Unit test: logging `{ password: 'x', req: { headers: { cookie: 'c' } } }` outputs `[Redacted]`.
- [ ] **T3** Error types (`shared/domain/errors.ts`), error codes in `packages/shared/src/errors/codes.ts`, and `errorHandler` middleware mapping per §2.1. Unknown errors go to Sentry (`@sentry/node`, only if `SENTRY_DSN` is set). Unit tests for every mapping.
- [ ] **T4** `validate()` middleware using Zod. On failure: 422 with `details.fieldErrors`. Unit test with a sample schema.
- [ ] **T5** Prisma setup. `PrismaTransactionRunner` implements `TransactionRunner`; repositories receive a `Tx` (opaque `Prisma.TransactionClient`) from `run()`. Add `db:migrate` and `db:reset:test` scripts.
- [ ] **T6** Redis connection, BullMQ `JobQueue` adapter (`enqueue(name, payload, { delay, jobId, attempts: 5, backoff: exponential })`) and a worker factory with graceful shutdown.
- [ ] **T7** Outbox: `EventPublisher.publish(tx, event)` writes a row. The dispatcher in the worker polls `dispatched_at IS NULL` in batches of 100 in created order, calls the registered handlers, then marks the row dispatched. It retries with `attempts++` and dead-letters after 10 attempts (logged and sent to Sentry). Integration test: publish → dispatch → handler called once, even with two dispatcher instances (row claim via `UPDATE … WHERE dispatched_at IS NULL AND id = ?` affected-rows check; portable).
- [ ] **T8** `Storage` port and S3 adapter. `put({ bucket: 'public' | 'private', key, body, contentType })`, `delete`, `getSignedUrl(key, ttlSeconds)` and `publicUrl(key)`. Integration test against MinIO.
- [ ] **T9** `Mailer` port (`send({ to, subject, html, text, headers })`), SMTP adapter (Mailpit locally) and Resend adapter selected by `MAIL_PROVIDER`. The test fake captures messages. Email templates are rendered by `shared/infrastructure/email/render.ts` from i18n keys (`email` namespace) into a simple layout with HTML + text.
- [ ] **T10** Rate limiting: `rateLimit(policyName)` middleware (express-rate-limit + rate-limit-redis) and a `RateLimiter` port for domain-level counters (`hit(key, windowSec, max) → { allowed, retryAfterSec }`). It returns 429 with `Retry-After` and code `RATE_LIMITED`.
- [ ] **T11** `requestId` middleware (uses an incoming `X-Request-Id` or generates one, echoed in the response). pino-http uses it.
- [ ] **T12** Health module and an integration test harness (`test/helpers/app.ts` builds the app with the fake mailer and fake clock; `db.ts` truncates all tables except `_prisma_migrations`). Integration test: `GET /api/v1/health` → 200.
- [ ] **T13** CI `integration` job runs `prisma migrate deploy` against the service DB, then `vitest -c vitest.integration.config.ts`.

**Integration:** every later module exports `register(container, router)` from its `index.ts`. `container.ts` and `app.ts` call these in order.

**Tests:**

- Unit tests for T1–T4 and T10 (mock store).
- Integration tests for T7, T8 and T12.
- A test that an error thrown in a route produces the envelope with `requestId` and no stack trace.

**Definition of done:**

- `npm run dev` runs the API and the worker.
- `/api/v1/health` checks the DB and Redis.
- The outbox and storage integration tests pass in CI.
- Logs are JSON and redacted.

**Dependencies and blockers:** M0.1.

---

### M0.3 — Web foundation, design system, PWA shell

**Objective:** the app shell every later page plugs into. It provides routing, layouts, responsive navigation (desktop side nav, bottom tab bar under 768 px), theme tokens (navy, emerald/teal, gold; light and dark), i18n loading, the API client with CSRF and error mapping, standard loading, empty and error components, a PWA manifest and service worker, the public landing page and the Ethiopian-calendar date formatting utility.

**Requirements covered:**

- UI-01: navigation skeleton.
- UI-02: bottom tab bar under 768 px.
- UI-03: state components.
- UI-04: visual style and themes.
- UI-06 and C-7: translation files and the literal-string lint.
- L10N-01 (R1 part): language switcher infrastructure; Ethiopian calendar formatting.
- PERF-04: budget tooling.
- 2.3: PWA installable.
- SRS 2.2: the visitor landing page.

**Files (all new, under `apps/web/` unless stated):**

| Path | Responsibility |
|---|---|
| `vite.config.ts` | React plugin, `vite-plugin-pwa` (manifest: name, icons, `display: standalone`, theme colour; Workbox: precache the app shell, `NetworkFirst` for `/api/v1/*` GETs with a 3 s timeout is **off in R1** [PROPOSED: API caching only in P3.1]), workspace alias |
| `tailwind.config.ts` (or Tailwind v4 CSS config), `src/styles/tokens.css` | CSS variables for colours, spacing scale, type scale; `.dark` theme |
| `components.json`, `src/shared/ui/*` | shadcn/ui generated primitives (button, input, textarea, select, dialog, sheet, dropdown-menu, tabs, toast, avatar, badge, skeleton, form, checkbox, radio-group, switch, tooltip, command) |
| `src/app/router.tsx` | Route tree: public routes, authed routes (guard), admin routes (role guard, lazy chunk) |
| `src/app/providers.tsx` | QueryClientProvider, I18nextProvider, ThemeProvider, Toaster |
| `src/app/layouts/{PublicLayout,AppLayout,AdminLayout}.tsx` | Page frames |
| `src/app/nav/{TopBar,SideNav,BottomTabBar,MoreSheet,PostProjectButton}.tsx` | UI-01/02 navigation; items from `nav-items.ts` with a `release` field so R2/R3 items (Messages, Lab, Mentors, Challenges, Mentor) are hidden until enabled |
| `src/app/nav/nav-items.ts` | Single source of nav items |
| `src/shared/api/client.ts` | `apiFetch<T>(path, { method, body, signal })`: `credentials: 'include'`; adds `X-CSRF-Token` from the session store on mutations; parses the error envelope into `ApiError { code, status, details }`; on 401 clears the session cache and redirects to sign-in for authed routes |
| `src/shared/api/keys.ts` | Query key factory |
| `src/shared/components/states/{LoadingSkeleton,EmptyState,ErrorState}.tsx` | UI-03 |
| `src/shared/i18n/index.ts` | i18next init, lazy namespace loading from `@ayoungvest/shared/locales`, language detector (user setting > localStorage > `navigator.language` > `en`) |
| `src/shared/lib/format.ts` | `formatDate`, `formatNumber`, `formatRelative` wrapping the shared calendar util |
| `packages/shared/src/dates/ethiopian-calendar.ts` | `toEthiopian(date)`, `fromEthiopian(y, m, d)`, month names keys; pure, no dependency |
| `packages/shared/locales/en/{common,errors,legal,vocab}.json` | Initial strings |
| `src/features/landing/pages/LandingPage.tsx` | Visitor landing: what AyoungVest is, the four pillars, links to public opportunities and projects, sign up and sign in |
| `src/features/settings/components/LanguageSwitcher.tsx` | Switch language at any time (only `en` enabled in R1) |
| `.size-limit.json` | Initial JS ≤ 250 KB gzip (PERF-04) |
| `e2e/shell.spec.ts`, `playwright.config.ts` | E2E harness: projects `mobile-chromium` (360×740) and `desktop-chromium`, axe fixture |

**Ordered tasks:**

- [ ] **T1** Set up Tailwind + shadcn. Define tokens for UI-04: deep navy base, emerald/teal accent, sparing gold, success/warning/danger, neutral scale, and light and dark themes from the same tokens. Check contrast ratios of token pairs ≥ 4.5:1 with a small unit test (`tokens.test.ts`) (ACC-A-01).
- [ ] **T2** Write the i18n setup, `en` namespaces and the ESLint literal-string rule. Add a pseudo-locale `en-XA` generator script (`scripts/pseudo-locale.ts`) that expands strings by 40% for layout tests (UI-06).
- [ ] **T3** Write the router with the `RequireAuth` and `RequireRole` guards. Both read `useSession()`, which is a stub until P1.1 and returns visitor.
- [ ] **T4** Build the layouts and navigation:
  - Desktop: side nav with Home, Network, Marketplace, Opportunities, Messages (hidden R1), Notifications, Profile, plus "Post a project" as the primary button.
  - Mobile under 768 px: bottom tab bar with at most 5 items **[PROPOSED]**: Home, Network, Marketplace, Opportunities, More. "Post a project" is a floating action button. Notifications go in the top bar. Profile, Settings and the later items go in More.
  - *Verify:* a Playwright test at 360 px counts ≤ 5 tab items.
- [ ] **T5** Build the state components and a `QueryBoundary` helper that renders loading, error (with retry) and empty states for a query result. Add Storybook-free unit tests with Testing Library.
- [ ] **T6** Write the API client, `ApiError` and the error-code → i18n message mapping (`errors` namespace).
- [ ] **T7** Write the Ethiopian calendar converter in `packages/shared` with unit tests against known pairs. Examples: 2026-09-11 Gregorian = Meskerem 1, 2019 E.C.; leap-year handling (Pagume 6). Add `formatDate` in the web app.
- [ ] **T8** Configure the PWA (manifest, icons, service worker precaching the shell). Add an offline fallback page for navigations when there is no network: "You are offline, retry". *Verify:* Lighthouse "installable" passes.
- [ ] **T9** Build the landing page with public CTA links. Set `<title>` and meta description per route using React 19 document metadata.
- [ ] **T10** Add size-limit to CI and Playwright to CI with the axe fixture (fails on serious or critical violations).

**Integration:** later features add routes in `router.tsx`, nav items in `nav-items.ts` and namespaces in `locales/en/`.

**Tests:**

- Unit: calendar converter, token contrast, state components, API client error parsing.
- E2E: landing renders on mobile and desktop, ≤ 5 bottom tabs, theme toggle, no axe violations.

**Definition of done:**

- The shell and landing page are deployed to the preview.
- Lighthouse installable is green.
- size-limit passes.
- The literal-string lint is active.

**Dependencies and blockers:**

- M0.1.
- Final visual design from M0.4 T3 (the tokens can be adjusted later without structural change).

---

### M0.4 — Non-code readiness (founder, design and legal tasks)

These are not coding tasks. They are listed because later code phases are blocked by them.

- [ ] **T1** Draft the Terms of Service, Privacy Notice, Code of Conduct (including posting guidelines for NET-14) and IP notice / IP guidance page (PRJ-07) in English, with version numbers (LEG-04). *Owner:* founder + counsel. *Needed by:* P1.1, P1.6, P1.14.
- [ ] **T2** Hosting decision (D-1, D-2): EU-region hosting with explicit consent; Render or Railway + managed PostgreSQL + Redis, Cloudflare R2 and Vercel. Create the accounts and the domain. Set up email domain authentication (SPF, DKIM, DMARC; COM-03). *Needed by:* M0.1 T8, P1.1, P1.14.
- [ ] **T3** Design system and wireframes for R1 screens: sign-up and onboarding, profile, project create/edit/view, feed, network, search, opportunities, admin. Mobile first at 360 px. *Needed by:* the UI tasks of each R1 phase. Phases can start with shadcn defaults.
- [ ] **T4** Collect at least 150 seed opportunities (A-5) in the import template `apps/api/prisma/seed/opportunities.template.csv` (columns = OPP-01 fields, defined in P1.10 T1). Record each source's terms of use (C-6, LEG-05). *Needed by:* P1.10 T9.
- [ ] **T5** Create the Sentry, Plausible and uptime-monitor accounts (SI-09, AVL-01). *Needed by:* P1.14.
- [ ] **T6** Confirm the initial controlled vocabularies: sectors, roles, "looking for" and "can help with" tags, impact tags and post categories (proposed lists in P1.3 T1 and P1.8 T1). *Needed by:* P1.3.
- [ ] **T7** Ask counsel for an opinion on D-1 (data hosting outside Ethiopia). This is a **public-launch blocker** (LEG-01).
- [ ] **T8** (added 2026-10-26, D-203) **Product and design inputs:** `docs/product/design-references.md` and `docs/product/entrepreneurial-ux-context.md` (status: Proposed). Read both at the start of M0.4 and in every P1 UI slice. First slice **PM0.4-S00** (SRS gap analysis and design-tool vetting, docs only); then PM0.4-S44–S52 (palette, typography and spacing, component polish, voice and tone, action labels, empty-state copy, icon mapping, illustration style, landing page). T3's palette, typography and component parts move to S44–S46. See `docs/slices/M0.4/PHASE_M0.4_SLICES.md`.

---

## 5. R1 — MVP (weeks 5–12)

R1 scope [SRS 7.4]:

- **Functional:** ACC-01–05 and 07; PRF-01–03 and 05–09; NET-01–07, 09 and 14; PRJ-01–12, 14 and 15; OPP-01–07; NOT-01 (R1 events, FD-5a); TRS-01–06 and 08; ADM-01 and 02.
- **Non-functional:** all NFRs except PERF-05 and AI-Q-01.

**Acceptance gate:** all P0 acceptance tests pass, the security review is done, the legal documents are published, and USE-01 is met.

### P1.1 — Identity: sign-up, verification, sessions, password reset, legal acceptance

**Objective:** a visitor can sign up (accepting the current Terms, Privacy Notice and Code of Conduct), receive and use a 24 h verification link, and sign in and out with a secure DB-backed session. Sign-in has a per-account lockout. The visitor can also reset a forgotten password and change their password with re-authentication. Unverified accounts are flagged so later phases can block actions (ACC-03).

**Requirements covered:**

| ID | How the code satisfies it |
|---|---|
| ACC-01 | `POST /auth/sign-up` validates name, email and password (≥ 10 chars, ≤ 128 [PROPOSED max]). It creates `users` (`email_verified_at = null`) and `profiles` (`display_name`), and enqueues the verification email |
| ACC-02 | The verification token is hashed and expires in 24 h. `POST /auth/verify-email` sets `email_verified_at`; the web app then routes to `/onboarding` |
| ACC-03 (foundation) | The `Actor.emailVerified` flag and the `requireVerified` middleware (code `EMAIL_NOT_VERIFIED`) are used from P1.5 on. `POST /auth/verification/resend` supports the "resend" link in the SRS scenario |
| ACC-04 | Sessions table and httpOnly cookie. The lockout counter key is `login_fail:<normalizedEmail>` in Redis: 5 failures in 15 min → locked for 15 min. The response is identical whether or not the email exists |
| ACC-05 | `POST /auth/password/forgot` always returns 202. If the user exists, a single-use token valid 1 h is emailed. `POST /auth/password/reset` sets the new hash, marks the token used and revokes all sessions [PROPOSED] |
| TRS-08, LEG-04 | `legal_documents` holds the current versions. Sign-up requires `acceptedDocuments: [{ type, version }]` matching the current versions, and the API records rows in `consents` with the version and date |
| SEC-03 | Argon2id (memoryCost 19 MiB, timeCost 2, parallelism 1 [PROPOSED per OWASP]). Sessions expire after 30 days of inactivity (sliding `last_seen_at`). `POST /auth/reauthenticate` sets `reauth_at`; sensitive endpoints require `reauth_at > now - 10 min` [PROPOSED window] |
| SEC-05 (part) | Rate-limit policies `signUp`, `signIn`, `passwordForgot`, `resendVerification` |
| COM-03 (part) | Transactional emails come from the authenticated domain. Verification and reset emails are essential, so they have no unsubscribe link |

**Data model (migration `p1_1_identity`):**

- `users`:
  - `id`, `email` (as entered), `email_normalized` UNIQUE (lowercase, trimmed), `password_hash` (nullable for Google-only users in R2)
  - `email_verified_at?`
  - `status` enum `UserStatus { active, suspended, banned, pending_deletion, deleted }` default `active`, `suspended_until?`
  - `locale` default `en`, `calendar` enum `{ gregorian, ethiopian }` default `gregorian`, `theme` enum `{ system, light, dark }`
  - `last_active_at?`, `created_at`, `updated_at`
- `user_roles`: `user_id`, `role` enum `Role { member, curator, moderator, admin }`, PK (`user_id`, `role`). Every user gets `member`.
- `sessions`:
  - `id`, `token_hash` UNIQUE (SHA-256 of a 32-byte random cookie value), `user_id` FK cascade, `csrf_token` (random, returned to the client)
  - `created_at`, `last_seen_at`, `expires_at` (= `last_seen_at` + 30 d), `reauth_at?`
  - `ip_hash?` (SHA-256 with a server salt; PRIV-01), `user_agent?`
- `auth_tokens`: `id`, `user_id`, `purpose` enum `{ email_verify, password_reset, account_delete, email_change }`, `token_hash` UNIQUE, `expires_at`, `used_at?`, `payload Json?`, `created_at`.
- `legal_documents`: `id`, `type` enum `{ terms, privacy, code_of_conduct, ip_notice }`, `version` string, `locale`, `url` (static page path), `published_at`, UNIQUE(`type`, `version`, `locale`).
- `consents`: `id`, `user_id`, `kind` string (`terms`, `privacy`, `code_of_conduct`, later `ai_personalization`, `data_hosting`), `document_version?`, `granted_at`, `withdrawn_at?`, index (`user_id`, `kind`).
- `profiles` (minimal here, extended in P1.3): `user_id` PK/FK, `display_name`, `created_at`, `updated_at`.

**API contracts** (schemas in `packages/shared/src/schemas/auth.ts`):

| Method & path | Auth | Body / query | Response | Errors |
|---|---|---|---|---|
| `GET /auth/session` | none | — | `{ data: { user: SessionUser \| null, csrfToken \| null } }`; `SessionUser = { id, email, displayName, emailVerified, roles, status, locale, calendar }` | — |
| `GET /legal/current` | none | `?locale` | `{ data: [{ type, version, url }] }` | — |
| `POST /auth/sign-up` | none | `{ name (1–100), email, password (10–128), acceptedDocuments[] }` | 201 `{ data: SessionUser }` and sets a cookie (signed in but unverified) [PROPOSED: keeps UX simple; ACC-03 blocks actions] | 409 `EMAIL_TAKEN` [PROPOSED: allowed; see §13.3 Q-5 on enumeration], 422 `LEGAL_ACCEPTANCE_REQUIRED` / validation, 429 |
| `POST /auth/verify-email` | none | `{ token }` | 200 `{ data: { verified: true } }` | 410 `TOKEN_EXPIRED`, 400 `TOKEN_INVALID` |
| `POST /auth/verification/resend` | session | — | 202 | 409 `ALREADY_VERIFIED`, 429 |
| `POST /auth/sign-in` | none | `{ email, password }` | 200 `SessionUser` + cookie | 401 `INVALID_CREDENTIALS`, 423→429 `SIGN_IN_LOCKED` with `Retry-After`, 403 `ACCOUNT_SUSPENDED` / `ACCOUNT_BANNED` (with reason and appeal link, P1.11) |
| `POST /auth/sign-out` | session + CSRF | — | 204 and clears the cookie | — |
| `POST /auth/password/forgot` | none | `{ email }` | 202 always | 429 |
| `POST /auth/password/reset` | none | `{ token, newPassword }` | 204 | 410, 400 |
| `POST /auth/reauthenticate` | session + CSRF | `{ password }` | 204 | 401 |
| `POST /auth/password/change` | session + CSRF + recent reauth | `{ newPassword }` | 204 (revokes other sessions) | 403 `REAUTH_REQUIRED` |

Cookie: `av_sid`, `HttpOnly; Secure; SameSite=Lax; Path=/`, Max-Age 30 d, refreshed when `last_seen_at` is older than 1 day (to avoid a write per request).

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/identity/domain/{user.ts, password-policy.ts, token.ts, lockout.ts}` | new | User status rules, password policy, token expiry rules, lockout rule (pure) |
| `apps/api/src/modules/identity/application/ports.ts` | new | `UserRepository`, `SessionRepository`, `AuthTokenRepository`, `ConsentRepository`, `LegalDocumentRepository`, `PasswordHasher`, `AttemptCounter` |
| `apps/api/src/modules/identity/application/{auth.service.ts, session.service.ts}` | new | Use cases above |
| `apps/api/src/modules/identity/infrastructure/{prisma-*.repository.ts, argon2.hasher.ts, redis-attempt-counter.ts}` | new | Adapters |
| `apps/api/src/modules/identity/http/{auth.routes.ts, legal.routes.ts, session.middleware.ts}` | new | Routes; middleware resolving cookie → `req.actor` |
| `apps/api/src/shared/http/middleware/{require-auth.ts, require-verified.ts, csrf.ts}` | new | Guards; CSRF compares the header with `session.csrf_token` (timing-safe) and checks `Origin` ∈ allowed |
| `apps/api/src/modules/identity/email/{verify-email.ts, reset-password.ts}` | new | Templates using the `email` namespace |
| `apps/api/prisma/seed/legal-documents.ts` | new | Seeds the current versions from M0.4 T1 |
| `packages/shared/src/schemas/auth.ts`, `packages/shared/locales/en/{auth,email}.json` | new | Contracts and strings |
| `apps/web/src/features/auth/{api.ts, hooks.ts}` | new | `useSession`, `useSignUp`, `useSignIn`, `useSignOut`, … |
| `apps/web/src/features/auth/pages/{SignUpPage, SignInPage, VerifyEmailPage, CheckEmailPage, ForgotPasswordPage, ResetPasswordPage}.tsx` | new | Forms with inline validation; legal checkboxes link to the documents |
| `apps/web/src/features/auth/components/{VerifyEmailBanner.tsx, ReauthDialog.tsx}` | new | Banner on every page while unverified ("Verify your email…" + resend); reauth dialog reused for sensitive settings |
| `apps/web/src/features/settings/pages/AccountSettingsPage.tsx` | new | Change password (with reauth) |
| `apps/web/src/app/router.tsx` | existing (M0.3) | Add the routes; `useSession` now real |

**Ordered tasks:**

- [ ] **T1** Prisma models and migration `p1_1_identity`. Seed the `legal_documents` rows.
- [ ] **T2** Domain:
  - `passwordPolicy.validate(pw)`: length 10–128.
  - `Token`: generate 32 random bytes as base64url; store SHA-256; `isExpired(now)`.
  - `lockout.evaluate(failuresInWindow)`: ≥ 5 → locked.
  - Unit tests.
- [ ] **T3** `Argon2PasswordHasher` with a `needsRehash` check on sign-in.
- [ ] **T4** `AuthService.signUp`:
  - Normalize the email.
  - Check the legal versions against `LegalDocumentRepository.current()`.
  - In one tx: create the user, the `member` role, the profile and the consent rows; create the verification token; publish `UserSignedUp`.
  - Outbox handler: enqueue `email.send` with the verify template; the link is `${APP_ORIGIN}/verify-email?token=…`.
  - Create the session.
- [ ] **T5** `verifyEmail`, `resendVerification` (invalidates previous unused tokens) and `signIn`:
  - Check the lockout first.
  - Verify the password with constant work: if the user is missing, hash a dummy password.
  - Increment failures on error; clear them on success.
  - Deny if suspended (with `suspended_until`) or banned.
  - Rehash if needed.
  - Create the session and set `last_active_at`.
- [ ] **T6** Session middleware:
  - Read the cookie, look up by hash and check expiry.
  - Slide expiry (write at most daily).
  - Attach `req.actor` and `req.session`.
  - Revoke and clear the cookie if the user is banned, deleted or pending deletion.
- [ ] **T7** CSRF middleware applied to all mutating routes except the allow-list in §2.1. `GET /auth/session` returns the token.
- [ ] **T8** `forgotPassword`, `resetPassword` (single-use; revoke all sessions), `reauthenticate`, `changePassword` and the `requireRecentAuth` middleware.
- [ ] **T9** Activity tracking for ADM-02: middleware upserts `user_activity_days(user_id, day)` once per user per day (cached flag in Redis). Table `user_activity_days(user_id, day DATE, PK both)` is added in this migration.
- [ ] **T10** Web:
  - Auth pages, `VerifyEmailBanner`, `ReauthDialog`.
  - After verification, redirect to `/onboarding` (P1.3; placeholder until then).
  - Sign-up form shows the password rules and keeps values on server error.
  - Legal links open the document pages in `PublicLayout` (static content from `packages/shared/locales/en/legal.json` or Markdown in `apps/web/src/content/legal/` [PROPOSED]).
- [ ] **T11** Email templates (verify, reset) in English, including a plain-text part.

**Integration:**

- `req.actor` is the contract every later module uses.
- The ACC-03 rule is enforced by `requireVerified` on the posting, connecting, messaging and publishing endpoints in P1.5, P1.6, P1.8 and P2.3.
- `consents` is reused by P1.12 and P3.10.

**Tests:**

- Unit:
  - password policy;
  - token expiry at 24 h and 1 h boundaries (fake clock);
  - lockout at attempt 5 vs 6;
  - CSRF timing-safe compare.
- Integration (`identity.*.test.ts`):
  - [ACC-01] sign-up creates an unverified user and sends exactly one email; a 9-char password → 422; missing legal acceptance → 422; an old document version → 422; consents recorded with versions (TRS-08).
  - [ACC-02] a valid token verifies; at 24 h + 1 s → 410; reuse → 400.
  - [ACC-04] 5 wrong passwords then the correct one → 429 `SIGN_IN_LOCKED`; after 15 min (fake clock / Redis TTL) → 200; a non-existent email gives the same response and timing class.
  - [ACC-05] forgot with an unknown email → 202 and no email; known → 202 and one email; reset after 1 h → 410; second use → 400; old sessions revoked.
  - [SEC-03] session expires after 30 days of inactivity; password change without reauth → 403; with reauth → 204.
  - CSRF: mutating without the header → 403 `CSRF_INVALID`.
  - Rate limit: the 6th sign-up per hour from one IP → 429.
  - Suspended user sign-in → 403 with the reason.
- E2E: `auth.spec.ts`: sign up → read the email from Mailpit API (CI) → verify → land on onboarding; forgot/reset flow; banner and resend.

**Definition of done:**

- All tests above pass.
- Cookies have the correct flags (asserted in an integration test).
- No password, token or cookie appears in the logs (log-capture test).
- Emails render in Mailpit.

**Dependencies and blockers:**

- M0.2, M0.3.
- Legal document versions from M0.4 T1; placeholder v0 documents are allowed in development.
- Email domain (M0.4 T2) for production only.

---

### P1.2 — Roles, authorization guards, audit log, admin console shell

**Objective:** platform roles (member, curator, moderator, admin) are enforced on the server. A tamper-evident append-only audit log records every admin and moderator action. The admin console shell (`/admin`) exists with user search and role management. Later phases add the moderation queue (P1.11), curation (P1.10), metrics and settings (P1.13).

**Requirements covered:**

| ID | How |
|---|---|
| ADM-01 (part) | `/admin/*` routes guarded on the web by `RequireRole(['admin','moderator','curator'])`, with per-section visibility, and on the server by `requireRole`. User search and role management (admins only) |
| TRS-06 | `audit_events` is a hash chain; there is no update or delete path in code; the app DB user is denied UPDATE/DELETE on the table in production (runbook); visible to `admin` only |
| C-1 / FD-4 | Role checks happen server-side; the UI hides but never decides |

**Data model (migration `p1_2_audit`):**

`audit_events`:

- `id`, `seq` (BigInt, autoincrement, unique)
- `actor_id?` (null for system), `actor_role`, `action` string (e.g. `user.role.grant`, `moderation.content.remove`), `target_type`, `target_id`
- `reason?` text, `metadata` Json, `created_at`
- `prev_hash`, `hash` (SHA-256 hex of `prev_hash || canonicalJSON({seq, actor_id, action, target_type, target_id, reason, metadata, created_at})`)
- Index (`target_type`, `target_id`), (`actor_id`, `created_at`).

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `GET /admin/users?q=&role=&status=&cursor=` | admin, moderator | Search by email prefix, name or id. Returns `{ id, email, displayName, roles, status, createdAt, emailVerified }` |
| `GET /admin/users/:id` | admin, moderator | Detail plus counts (reports against, actions) |
| `PUT /admin/users/:id/roles` | admin + recent reauth | `{ roles: Role[] }` (member is always kept). Audit `user.roles.set` with a reason (required, 5–500 chars) |
| `GET /admin/audit-events?actorId=&targetType=&targetId=&cursor=` | admin | Paginated, newest first |
| `GET /admin/audit-events/verify` | admin | Recomputes the chain; returns `{ valid, firstBrokenSeq? }` |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/audit/{domain/audit-chain.ts, application/audit.service.ts, application/ports.ts, infrastructure/prisma-audit.repository.ts, http/audit.routes.ts, index.ts}` | new | `AuditService.record(tx, entry)` computes the hash with a `SELECT … ORDER BY seq DESC LIMIT 1 FOR UPDATE` equivalent. Concurrency is handled by a single-writer advisory approach **[PROPOSED: serialize via a Redis lock `audit:append`, portable]**. `verifyChain()` |
| `apps/api/src/modules/admin/{application/admin-users.service.ts, http/admin-users.routes.ts, index.ts}` | new | User search and role management |
| `apps/api/src/shared/http/middleware/require-role.ts` | new | `requireRole(...roles)` |
| `apps/api/src/worker.ts` | existing | Nightly job `audit.verify-chain`; alerts Sentry on failure |
| `docs/runbooks/audit-log.md` | new | DB grants (`REVOKE UPDATE, DELETE ON audit_events FROM app_user`), verification, incident steps |
| `apps/web/src/features/admin/{layout/AdminNav.tsx, users/pages/AdminUsersPage.tsx, users/pages/AdminUserDetailPage.tsx, users/components/RoleEditor.tsx, audit/pages/AuditLogPage.tsx}` | new | Admin UI (lazy chunk) |
| `packages/shared/src/schemas/admin.ts`, `locales/en/admin.json` | new | Contracts, strings |

**Ordered tasks:**

- [ ] **T1** Migration and audit domain: canonical JSON (sorted keys) and hash function, with unit tests (deterministic hash, tamper detection).
- [ ] **T2** `AuditService.record` and `verifyChain`. Integration test: 100 concurrent records produce a valid chain with no seq gaps in hash linkage.
- [ ] **T3** `requireRole` middleware and the `Actor.roles` loading (already in the session from P1.1).
- [ ] **T4** Admin users service: search and role set (audit inside the same tx). An admin cannot remove their own admin role if they are the last admin → 409 `LAST_ADMIN`.
- [ ] **T5** Admin routes and the nightly verify job.
- [ ] **T6** Web admin shell: nav sections shown by role (Users, Audit for admin; Moderation for moderators [P1.11]; Opportunities for curators [P1.10]; Metrics and Settings for admin [P1.13]), users list and detail, role editor with a reason field and reauth dialog, and an audit log table.
- [ ] **T7** CLI seed script `apps/api/prisma/seed/create-admin.ts` (`npm run admin:create -- --email`) to bootstrap the first admin (audited as `system`).

**Integration:**

- `AuditService` is exported from `modules/audit/index.ts` and **must** be called by every admin, moderator and curator mutation in later phases (P1.10, P1.11, P1.12, P1.13, P2.1, P2.8, P3.x).
- A shared test helper `expectAudited(action, targetId)` is available.

**Tests:**

- [TRS-06] the chain verifies; editing a row directly in the DB makes `verify` return `firstBrokenSeq`.
- [ADM-01] member → 403 on all `/admin/*`; curator → 403 on users/roles; moderator can search users but not change roles; admin can change roles; the change is audited with a reason.
- Missing reason → 422.
- Last-admin guard.
- E2E: admin signs in, finds a user and grants curator; a non-admin visiting `/admin` sees the 403 page.

**Definition of done:** the admin can manage roles; every role change appears in the audit log; the chain verifies in CI; the runbook is written.

**Dependencies and blockers:** P1.1.

---

### P1.3 — Onboarding and profiles

**Objective:** a verified user completes a skippable onboarding wizard, then maintains a full profile with photo, experience, education/training and publications. They can set "members only" visibility, which hides the profile from visitors and search engines. Profile photos are compressed to ≤ 300 KB.

**Requirements covered:**

| ID | How |
|---|---|
| ACC-07 | Onboarding wizard (steps: roles, location, languages, skills, interests, sectors, looking for / can help with). Every step has a Skip button; `onboarding_completed_at` is set at the end even if steps were skipped; everything is editable later from the profile edit page |
| PRF-01 | Profile fields: photo, name, headline (≤ 120 [PROPOSED]), bio (≤ 2,000 [SRS]), status line (≤ 100 [PROPOSED]), location (country + city), languages, skills, interests, links (≤ 10 [PROPOSED]), "can help with" and "looking for" tags |
| PRF-02 | CRUD + reorder (via `position`) for experiences, educations (education and training) and publications (research and publications) |
| PRF-06 | `profiles.visibility` ∈ {`public`, `members`}. Visitors get 404 for `members`. The API adds the `X-Robots-Tag: noindex` header for members-only profiles and the web sets `<meta name="robots" content="noindex">`. Members-only profiles are excluded from the sitemap (P1.14) and from public search |
| PRF-07 | `POST /me/avatar` (multipart, ≤ 5 MB, `image/jpeg|png|webp` by magic bytes). sharp resizes to max 512×512 and encodes WebP; quality steps down (80→40) until ≤ 300 KB. Stored in the public bucket with a random key; the old object is deleted |
| FD-5c | Controlled vocabularies in `packages/shared/src/vocab/`: `roles`, `sectors`, `lookingFor` (includes `co_founder`), `canHelpWith` (includes `co_founding`), `languages`, `countries` |
| L10N-01 (R1) | Settings: language (en only in R1, list driven by config), calendar (Gregorian/Ethiopian) |

**Proposed vocabularies (M0.4 T6 to confirm) [PROPOSED]:**

- **roles:** `founder`, `inventor`, `researcher`, `student`, `small_business_owner`, `mentor`, `expert`, `executive`, `investor`, `developer`, `designer`, `organization_representative`.
- **sectors:** `agritech`, `fintech`, `healthtech`, `edtech`, `cleantech_energy`, `climate`, `manufacturing`, `logistics`, `ecommerce_retail`, `creative_media`, `tourism_hospitality`, `water_sanitation`, `govtech`, `social_impact`, `deep_tech`, `ai_data`, `construction_housing`, `mobility`, `other`.
- **lookingFor:** `co_founder`, `developer`, `designer`, `domain_expert`, `mentor`, `pilot_customer`, `supplier`, `equipment_workspace`, `partnership`, `grant_information`, `investment_interest`, `collaborators`, `learning`. These mirror the PRJ-05 list plus extras.
- **canHelpWith:** `co_founding`, `mentoring`, `software_development`, `design`, `domain_expertise`, `business_strategy`, `marketing`, `finance`, `legal_basics`, `fundraising_readiness`, `research`, `manufacturing`, `introductions`.

Interests use the sector codes [PROPOSED; see §13.3 Q-6]. Skills are open text normalized into the `skills` table [SRS 5.1].

**Data model (migration `p1_3_profiles`):**

- `profiles` adds:
  - `headline?`, `bio?`, `status_line?`, `country_code?`, `city?`
  - `avatar_key?`, `visibility` enum `ProfileVisibility { public, members }` default `members` [PROPOSED: privacy by default; see §13.3 Q-7]
  - `onboarding_completed_at?`, `deleted_at?`
- `profile_tags`: `profile_id`, `kind` enum `ProfileTagKind { role, language, interest, sector, looking_for, can_help_with }`, `code`. PK (`profile_id`, `kind`, `code`); index (`kind`, `code`).
- `skills`: `id`, `name` (display), `name_normalized` UNIQUE.
- `profile_skills`: (`profile_id`, `skill_id`) PK, `position`.
- `profile_links`: `id`, `profile_id`, `label`, `url`, `position`.
- `experiences`: `id`, `profile_id`, `title`, `organization`, `country_code?`, `start_date` (year-month), `end_date?`, `is_current`, `description?` (≤ 1,000), `position`.
- `educations`: `id`, `profile_id`, `kind` enum `{ education, training }`, `institution`, `qualification`, `field?`, `start_date?`, `end_date?`, `description?`, `position`.
- `publications`: `id`, `profile_id`, `kind` enum `{ research, publication }`, `title`, `venue?`, `year?`, `url?`, `description?`, `position`.

**API** (`packages/shared/src/schemas/profiles.ts`):

| Method & path | Auth | Notes |
|---|---|---|
| `GET /profiles/:userId` | optional | Visibility-aware. Visitors get 404 for `members`; blocked pairs get 404 (P1.5 adds the block check). Response `ProfileDTO` incl. tags, skills, links, experiences, educations, publications, `projects` (filled by P1.7), counts |
| `GET /me/profile` | auth | Own full profile incl. visibility |
| `PATCH /me/profile` | auth + CSRF | Partial update of scalar fields, tags (replace per kind), skills (names → normalized upsert), links |
| `POST /me/onboarding/complete` | auth + CSRF + verified | Sets `onboarding_completed_at` |
| `POST /me/avatar` (multipart `file`) | auth + CSRF + `upload` limit | 200 `{ avatarUrl }`; 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_TYPE` |
| `DELETE /me/avatar` | auth + CSRF | — |
| `POST/PATCH/DELETE /me/experiences[/:id]`, same for `/me/educations`, `/me/publications` | auth + CSRF | CRUD |
| `PUT /me/experiences/order` (same for others) | auth + CSRF | `{ ids: string[] }` must equal the owner's set → reorder |
| `GET /skills?q=` | auth | Autocomplete (prefix on `name_normalized`, limit 10) |
| `PATCH /me/settings` | auth + CSRF | `{ locale, calendar, theme }` |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/profiles/domain/{profile.ts, profile.policy.ts, limits.ts}` | new | Field limits; `canViewProfile(actor, profile, blockedEither)` |
| `apps/api/src/modules/profiles/application/{profile.service.ts, profile-entries.service.ts, avatar.service.ts, ports.ts}` | new | Use cases; `ImageProcessor` port |
| `apps/api/src/modules/profiles/infrastructure/{prisma-profile.repository.ts, prisma-profile-entries.repository.ts, sharp-image.processor.ts}` | new | Adapters |
| `apps/api/src/modules/profiles/http/{profiles.routes.ts, me.routes.ts, profile.mapper.ts}` | new | Routes, DTO mapping (members-only and visitor projection) |
| `apps/api/src/shared/http/upload.ts` | new | `multer` memory storage factory `upload({ maxBytes, allowedMime })`, `file-type` sniffing |
| `packages/shared/src/vocab/{roles,sectors,lookingFor,canHelpWith,languages,countries}.ts`, `src/vocab/index.ts` | new | Code lists + `isValidCode(vocab, code)` |
| `packages/shared/locales/en/{profile,vocab,onboarding}.json` | new | Strings, vocab labels |
| `apps/web/src/features/onboarding/pages/OnboardingWizard.tsx`, `components/steps/*.tsx` | new | 7 steps, Skip / Back / Next; progress indicator; data saved per step via `PATCH /me/profile` |
| `apps/web/src/features/profile/pages/{ProfilePage, EditProfilePage}.tsx`, `components/{ProfileHeader, AboutSection, TagList, EntryList, EntryForm, AvatarUploader, VisibilitySelect}.tsx` | new | View and edit; drag-to-reorder with keyboard alternative (up/down buttons) for ACC-A-01 |
| `apps/web/src/features/settings/pages/PreferencesPage.tsx` | new | Language, calendar, theme |
| `apps/web/src/shared/components/{TagPicker.tsx, SkillAutocomplete.tsx, CountrySelect.tsx}` | new | Reused by projects, search, opportunities |

**Ordered tasks:**

- [ ] **T1** Vocab files (codes) + labels in `vocab.json`. Unit test: every code has an `en` label (a test iterates all vocabs).
- [ ] **T2** Migration `p1_3_profiles`.
- [ ] **T3** Domain limits and policy, with unit tests:
  - owner sees all;
  - member sees public and members profiles;
  - visitor sees public only;
  - suspended, banned and pending-deletion users' profiles are hidden from others (404);
  - blocked → 404.
- [ ] **T4** `ProfileService`:
  - `getProfile(actor, userId)`.
  - `updateProfile(actor, patch)`, which validates vocab codes and upserts skills (normalize: NFKC, lowercase, trim, collapse spaces; supports Ethiopic).
  - `completeOnboarding`.
- [ ] **T5** `ProfileEntriesService`: CRUD and reorder for the 3 entry types (generic over a repository per type).
- [ ] **T6** Avatar pipeline:
  - upload middleware;
  - `SharpImageProcessor.compressAvatar(buffer) → { buffer ≤ 300 KB, mime: 'image/webp' }`;
  - `Storage.put('public', 'avatars/<uuid>.webp')`;
  - delete the old object after commit.
- [ ] **T7** Routes, mapper and the `X-Robots-Tag` header.
- [ ] **T8** Web: onboarding wizard, profile view and edit, entry editors, avatar uploader with preview and progress, visibility select with an explanation, preferences page. The profile page shows the "Projects" section placeholder (filled by P1.7) and an "Activity" tab placeholder (P1.8).
- [ ] **T9** Route guard: verified users without `onboarding_completed_at` are redirected once to `/onboarding` after verification; afterwards it is reachable from settings.

**Integration:**

- `profiles` and `profile_tags` are read by search (P1.9), opportunity personalization (P2.7), mentors (P2.9) and AI retrieval (P3.11).
- `canViewProfile` is extended with the block check in P1.5 (via the `BlockQuery` port, injected in the composition root; until then a stub returns false).

**Tests:**

- Unit: policy matrix, skill normalization (incl. Ethiopic `ዲዛይን`), limits.
- Integration:
  - [PRF-01] 2,001-char bio → 422; invalid vocab code → 422; tags replaced per kind.
  - [PRF-02] create, edit, reorder and delete experiences; reorder with a foreign id → 422; second user cannot edit another's entry (404).
  - [PRF-06] visitor GET of a members-only profile → 404 + no fields; member → 200; `X-Robots-Tag` present.
  - [PRF-07] 6 MB → 413; GIF → 415; a PNG renamed `.jpg` passes (magic bytes); a text file with an image extension → 415; the stored object is ≤ 300 KB and WebP; EXIF stripped.
  - [ACC-07] onboarding completes with all steps skipped; all fields editable later.
  - Unverified user cannot complete onboarding → 403.
- E2E: `onboarding.spec.ts`: skip all → profile; fill all → profile shows values; members-only profile not visible when logged out.

**Definition of done:** a user can go from verification to a complete profile; the avatar constraints are proven; visibility is enforced for visitors.

**Dependencies and blockers:** P1.1; vocab confirmation (M0.4 T6), non-blocking because the lists can change in code.

---

### P1.4 — In-app notifications core

**Objective:** a reusable notification module. Other modules publish domain events; handlers create `notifications` rows; the web shows a bell with an unread count (polling) and a notifications page. In R1 the types are connection requests, connection acceptances, comments, likes, mentions and join requests (FD-5a), plus the system types needed by P1.11 (content removed, account restricted).

**Requirements covered:**

- NOT-01 (R1 subset).
- COM-02 (fallback polling; websockets come in P2.3).
- TRS-05: the notification channel for moderation outcomes.

**Data model (migration `p1_4_notifications`):**

- `notifications`:
  - `id`, `user_id` (recipient), `type` string (enum in shared: `connection.requested`, `connection.accepted`, `comment.created`, `like.created`, `mention.created`, `project.join_requested`, `project.join_accepted`, `project.invited`, `moderation.content_removed`, `moderation.account_restricted`, `moderation.warning`; R2+ adds more)
  - `actor_id?`, `target_type?`, `target_id?`, `data` Json (snapshot for rendering, e.g. a post excerpt ≤ 100 chars)
  - `urgent` bool default false, `read_at?`, `created_at`
  - `group_key?` for collapsing repeated likes [PROPOSED]
  - Index (`user_id`, `read_at`, `created_at`).
- `user_preferences`: `user_id` PK, `settings` Json default `{}`. Created now, used in P2.2.

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `GET /notifications?cursor=&unreadOnly=` | auth | Newest first; DTO `{ id, type, actor: {id, displayName, avatarUrl}?, target, data, readAt, createdAt }` |
| `GET /notifications/unread-count` | auth | `{ count }`, cached 15 s per user in Redis |
| `POST /notifications/:id/read`, `POST /notifications/read-all` | auth + CSRF | Owner only (404 otherwise) |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/notifications/domain/{notification-types.ts, notification.ts}` | new | Type registry: for each type, the recipient rule, urgency and whether self-notifications are suppressed |
| `apps/api/src/modules/notifications/application/{notification.service.ts, handlers.ts, ports.ts}` | new | `notify(tx, input)` (skips if actor = recipient or blocked either way); `handlers.ts` maps domain events → notify calls; subscribes to the outbox dispatcher |
| `apps/api/src/modules/notifications/infrastructure/prisma-notification.repository.ts` | new | |
| `apps/api/src/modules/notifications/http/notifications.routes.ts` | new | |
| `apps/web/src/features/notifications/{api.ts, hooks.ts, components/NotificationBell.tsx, components/NotificationItem.tsx, pages/NotificationsPage.tsx}` | new | Bell polls `unread-count` every 60 s when the tab is visible [PROPOSED] and on focus; item renderer per type via an i18n key `notifications:types.<type>` |
| `packages/shared/src/schemas/notifications.ts`, `locales/en/notifications.json` | new | |

**Ordered tasks:**

- [ ] **T1** Migration and the type registry (shared enum of types).
- [ ] **T2** `NotificationService.notify` + repository. The block check goes through the `BlockQuery` port (stub until P1.5).
- [ ] **T3** Outbox handler registration API `registerNotificationHandler(eventType, fn)`. Later phases add their mappings in their own module's `index.ts` [keeps the notifications module independent of feature modules].
- [ ] **T4** Routes and the unread-count cache invalidation on create and read.
- [ ] **T5** Web bell, page and item rendering, with empty, loading and error states.

**Integration:**

- P1.5, P1.7, P1.8 and P1.11 publish events and register handlers.
- P2.2 adds channels (email, push) and preferences.
- P2.3 adds realtime delivery.

**Tests:**

- Unit: suppression of self-notification; the registry has an i18n key per type (test).
- Integration:
  - [NOT-01] a test event creates the notification for the right recipient only;
  - a second user cannot read or mark another's notification;
  - unread count updates.
- E2E: covered in P1.5 (connection request → bell count).

**Definition of done:** the module is usable by later phases through events only; the bell works.

**Dependencies and blockers:** P1.1.

---

### P1.5 — Connections, follows and blocks

**Objective:** members can send connection requests with an optional note (limits enforced), accept or decline (silently), follow and unfollow people and projects (organizations once they exist in R2), and block other members. Blocking removes all visibility and interaction both ways. The ACC-03 block on connecting is enforced.

**Requirements covered:**

| ID | How |
|---|---|
| NET-01 | `POST /connections/requests` with `note` ≤ 300. Status `pending`; event `ConnectionRequested` → notification to the recipient |
| NET-02 | Accept → status `accepted`, which is the two-way connection (a single row represents the pair) and notifies the requester (`connection.accepted`). Decline → status `declined`, **no** notification, and the requester still sees "pending" [PROPOSED reading of "without notifying": the requester's view never shows "declined"; §13.3 Q-8] |
| NET-03 | Domain checks in one transaction: count of the requester's `pending` outgoing < 50, and count of requests created by the requester in the last 24 h < 20 (rolling) [PROPOSED: rolling 24 h; "per day" is ambiguous]. Errors `CONNECTION_PENDING_LIMIT`, `CONNECTION_DAILY_LIMIT` (429) |
| NET-04 | `follows` with `target_type` ∈ {`user`, `project`, `organization`}. Organization targets are validated once `organizations` exists (P2.8). Until then the API rejects `organization` with 422 `TARGET_TYPE_NOT_AVAILABLE` [FD-driven gap; §13.3 Q-9] |
| TRS-02 | `blocks` row. In the same tx: delete any connection or pending request between the pair, delete follows both ways, and remove pending invitations and join requests between them [PROPOSED]. Afterwards the `BlockQuery.isBlockedEither(a, b)` and `blockedIdsFor(user)` ports filter profiles, feed, search, comments, mentions and (R2) messages. No notification is sent. Unblock is supported [PROPOSED] |
| ACC-03 | `requireVerified` on sending requests (and on follows [PROPOSED: follow is not listed in ACC-03, so follows are allowed while unverified]) |

**Data model (migration `p1_5_network`):**

- `connections`:
  - `id`, `requester_id`, `addressee_id`, `pair_key` UNIQUE (= `min(a,b):max(a,b)`), `note?`
  - `status` enum `ConnectionStatus { pending, accepted, declined, withdrawn }`, `created_at`, `responded_at?`
  - Index (`requester_id`, `status`), (`addressee_id`, `status`), (`requester_id`, `created_at`).
  - A new request on an existing `declined` or `withdrawn` row reuses the row (resets status and `created_at`).
  - If a reverse `pending` exists, sending auto-accepts [PROPOSED].
- `connection_request_log`: `id`, `requester_id`, `created_at`. It counts daily creations so reused rows still count. Index (`requester_id`, `created_at`).
- `follows`: `id`, `follower_id`, `target_type` enum `FollowTarget { user, project, organization }`, `target_id`, `created_at`. UNIQUE (`follower_id`, `target_type`, `target_id`); index (`target_type`, `target_id`).
- `blocks`: `blocker_id`, `blocked_id`, `created_at`, PK (`blocker_id`, `blocked_id`).

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /connections/requests` | verified + CSRF + rate `connectionRequest` | `{ addresseeId, note? }` → 201 `{ id, status: 'pending' }`. Errors: 422 self, 404 target missing/hidden/blocked, 409 `ALREADY_CONNECTED` / `REQUEST_PENDING`, 429 limits |
| `GET /connections/requests?direction=incoming\|outgoing` | auth | Incoming `pending`, newest first. Outgoing shows `pending` for both `pending` and `declined` (NET-02 silence) |
| `POST /connections/requests/:id/accept`, `/decline` | addressee + CSRF | 404 for anyone else |
| `DELETE /connections/requests/:id` | requester + CSRF | Withdraw [PROPOSED; needed for NET-03 limit management and AI-20 undo] |
| `GET /users/:id/connections?cursor=` | auth | Visible if the profile is visible; excludes blocked |
| `DELETE /connections/:userId` | auth + CSRF | Remove connection [PROPOSED] |
| `GET /me/connection-status/:userId` | auth | `{ status: 'none'\|'pending_outgoing'\|'pending_incoming'\|'connected', following: bool }` for profile buttons |
| `PUT /follows/:targetType/:targetId`, `DELETE …` | auth + CSRF | Idempotent; 404 if the target is not visible to the actor |
| `GET /me/following?type=`, `GET /users/:id/followers/count` | auth | |
| `PUT /blocks/:userId`, `DELETE /blocks/:userId`, `GET /me/blocks` | auth + CSRF | |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/network/domain/{connection.ts, connection-limits.ts, follow.ts, block.ts}` | new | Connection state machine; limit evaluation (pure, takes counts) |
| `apps/api/src/modules/network/application/{connection.service.ts, follow.service.ts, block.service.ts, block-query.ts, ports.ts}` | new | `BlockQuery` implementation exported from `index.ts` for other modules |
| `apps/api/src/modules/network/infrastructure/prisma-*.repository.ts` | new | |
| `apps/api/src/modules/network/http/{connections.routes.ts, follows.routes.ts, blocks.routes.ts}` | new | |
| `apps/api/src/modules/network/notifications.ts` | new | Registers handlers: `ConnectionRequested`, `ConnectionAccepted` |
| `apps/api/src/container.ts` | existing | Inject the real `BlockQuery` into profiles and notifications (replacing the stubs) |
| `apps/web/src/features/network/{api.ts, hooks.ts, pages/NetworkPage.tsx (tabs: Connections, Requests, Following), components/{ConnectButton, ConnectDialog (note with 300 counter), FollowButton, BlockMenuItem, RequestCard}.tsx}` | new | |
| `apps/web/src/features/profile/components/ProfileHeader.tsx` | existing (P1.3) | Add Connect, Follow and the More menu (Block, Report → P1.11) |

**Ordered tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Domain:
  - state machine transitions (`pending→accepted|declined|withdrawn`; `declined|withdrawn→pending` on re-request);
  - `evaluateLimits({ pendingOutgoing, createdLast24h })`;
  - unit tests at 49/50 and 19/20.
- [ ] **T3** `BlockQuery` (cached per user in Redis set `blocks:<userId>` holding both directions, invalidated on change) and `BlockService.block/unblock` with the cascade cleanup in a tx.
- [ ] **T4** `ConnectionService.request/accept/decline/withdraw/remove/status` using the `RateLimiter` for the hourly policy and DB counts for NET-03. Use a row lock or a serializable re-check to avoid races on limits: re-count inside the tx and use a `SELECT … FOR UPDATE` equivalent on the requester's user row via Prisma `update` of `users.updated_at` [portable lock trick].
- [ ] **T5** `FollowService` with target visibility check via ports: `ProfileVisibilityQuery` (P1.3) and `ProjectVisibilityQuery` (provided by P1.6). Implemented for users now; the project branch is enabled when P1.6 merges. If P1.5 is merged first, the project branch is stubbed to 422 until then.
- [ ] **T6** Routes and notification handlers.
- [ ] **T7** Wire `BlockQuery` into `ProfileService.getProfile` and `NotificationService`.
- [ ] **T8** Web: Network page, profile buttons, block confirm dialog explaining the effect, unverified users see a disabled Connect button with a "Verify your email" tooltip and resend link.

**Integration:** `BlockQuery`, `ConnectionQuery.areConnected(a,b)` and `FollowQuery.followedTargets(user)` are exported for the feed (P1.8), search (P1.9), messaging (P2.3), mentions (P1.8) and AI (P3.11).

**Tests:**

- Integration:
  - [NET-01] note of 301 chars → 422; recipient gets a notification; status pending for both.
  - [NET-02] accept creates a mutual connection visible in both lists and notifies the requester; decline creates no notification and the requester still sees pending.
  - [NET-03] the 51st pending → 429; the 21st request in 24 h → 429 (fake clock: at 24 h + 1 s allowed again); concurrency test with 5 parallel requests at count 49 allows exactly 1.
  - [NET-04] follow and unfollow idempotent; follow a members-only profile as a member OK; following an organization → 422 in R1.
  - [TRS-02] after a block: profile → 404 both ways; connection removed; follows removed; a new request → 404; no notification to the blocked user; unblock restores the ability to request but not the old connection.
  - [ACC-03] unverified → 403 `EMAIL_NOT_VERIFIED` on requests.
  - Second user cannot accept another's request (404).
- E2E: `network.spec.ts`: A requests B → B sees the bell count → accepts → both connected; A blocks C → C cannot open A's profile.

**Definition of done:** all NET-01–04 and TRS-02 tests pass; the block cascade has been verified.

**Dependencies and blockers:** P1.3, P1.4.

---

### P1.6 — Projects core

**Objective:** verified members create projects (draft → published) with required fields, types, stages, details, media, links, impact tags, support needed and skills needed. Owners set one of four visibility levels; each viewer sees only what they are allowed to see. The IP-disclosure notice appears on publish or when switching to public. Drafts autosave every 30 s. There are no badges and no investment features.

**Requirements covered:**

| ID | How |
|---|---|
| PRJ-01 | `POST /projects` requires `title` (≤ 120), `summary` (one line ≤ 160), `type`, `stage`, `sector`. Requires a verified member. Creates `status=draft`. `POST /projects/:id/publish` validates the required fields again |
| PRJ-02 | `ProjectType` codes: `startup`, `business_idea`, `invention`, `research`, `prototype`, `open_source_product`, `social_innovation` |
| PRJ-03 | `ProjectStage` codes in order: `exploring_problem`, `idea`, `concept`, `prototype`, `mvp`, `pilot`, `early_users`, `revenue`, `growth`. The UI label always reads "Stage as described by the team" (i18n `projects:stageDisclaimer`) |
| PRJ-04 | Fields `problem`, `solution`, `target_users` (≤ 2,000 each [PROPOSED]), `evidence` (≤ 3,000 [PROPOSED]), `country_code`, `city`; `project_links` (≤ 10); impact tags (vocab `impactTags` [PROPOSED list, e.g. SDG-aligned codes]); media: ≤ 10 images (JPEG/PNG/WebP, ≤ 10 MB each, re-encoded to WebP ≤ 1600 px) and ≤ 3 documents (PDF, DOCX, PPTX, XLSX, ≤ 10 MB each) [PROPOSED allowed types] |
| PRJ-05 | Support-needed vocab (`supportNeeded`): `co_founder`, `developer`, `designer`, `domain_expert`, `mentor`, `pilot_customer`, `supplier`, `equipment_workspace`, `partnership`, `grant_information`, `investment_interest` |
| PRJ-06 | Visibility enum `ProjectVisibility { public_summary, members, invited, private }` with the projection rules below; policy `projectPolicy.view(actor, project, membership, hasInvite, blocked)` returns `'none' \| 'summary' \| 'full'` |
| PRJ-07 | Publishing (or a PATCH changing visibility to `public_summary`) requires `ipNoticeAcknowledged: true` in the request, else 422 `IP_NOTICE_REQUIRED`. The UI shows a modal with a link to the IP guidance page. `ip_notice_ack_at` is stored [PROPOSED] |
| PRJ-14 | The schema and DTO have **no** badge, verified or recommendation fields. A unit test asserts the `ProjectDTO` keys against an allow-list, so adding a badge field fails the test until a documented review process exists |
| PRJ-15 | No price, valuation, share-offer or "invest now" fields or actions. The DTO allow-list test covers it; the UI review checklist item is in the PR template. R2 TRS-07 scanning also flags such text in project fields (P2.4) |
| UI-05 | The edit form autosaves drafts every 30 s when dirty (`PATCH /projects/:id`), saves a local copy in IndexedDB as a backup, and keeps data on error |
| ACC-03 | Publish requires verification; the web shows "Verify your email to publish" with a resend link (SRS scenario) |
| SI-03 | All project media go in the **private** bucket and are served through signed URLs after a policy check [PROPOSED; visibility can change at any time] |

**Visibility projection [PROPOSED, §13.3 Q-10]:**

| Visibility | Visitor | Member (not on team) | Invited (has pending invitation) | Team member |
|---|---|---|---|---|
| `public_summary` | summary | full | full | full |
| `members` | none (404) | full | full | full |
| `invited` | none | none → "This project is private" (403 `PROJECT_PRIVATE`, no fields) | full | full |
| `private` | none | none → `PROJECT_PRIVATE` | none | full |

- **Summary fields:** id, title, summary, type, stage, sector, country, city, support needed, cover image, owner name, published date.
- **Drafts** are visible to the team only, whatever the visibility.

**Data model (migration `p1_6_projects`):**

- `projects`:
  - `id`, `owner_id`, `title`, `summary`, `type`, `stage`, `sector` (strings validated by vocab)
  - `status` enum `ProjectStatus { draft, published, archived }`, `visibility` enum
  - `problem?`, `solution?`, `target_users?`, `evidence?`, `country_code?`, `city?`
  - `cover_media_id?`, `ip_notice_ack_at?`, `published_at?`, `last_activity_at`
  - `followers_count` int default 0, `moderation_status` enum `ModerationStatus { visible, hidden, removed }` default visible
  - `created_at`, `updated_at`, `deleted_at?`
  - Index (`status`, `visibility`, `published_at`), (`owner_id`).
- `project_tags`: `project_id`, `kind` enum `{ support_needed, impact }`, `code`, PK (all three), index (`kind`, `code`).
- `project_skills`: (`project_id`, `skill_id`) PK. "Skills needed" for PRJ-09, reusing `skills` [PROPOSED; PRJ-09 filters on it but PRJ-04/05 don't define the input].
- `project_links`: `id`, `project_id`, `label`, `url`, `position`.
- `project_media`: `id`, `project_id`, `kind` enum `{ image, document }`, `storage_key`, `filename`, `mime`, `size_bytes`, `width?`, `height?`, `position`, `uploaded_by`, `created_at`.
- `project_members` is created here with only the owner row (`permission = owner`). Full team logic comes in P1.7. Columns: `project_id`, `user_id`, `permission` enum `ProjectPermission { owner, admin, editor, member }`, `role_title?`, `contribution?`, `joined_at`, PK (`project_id`, `user_id`).

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /projects` | verified + CSRF | Create draft → 201 `ProjectDTO` |
| `GET /projects/:id` | optional | Projection per the table; 404 / 403 `PROJECT_PRIVATE` per policy |
| `PATCH /projects/:id` | owner/admin/editor + CSRF | Partial; visibility change only by owner/admin; IP ack required when moving to `public_summary` while published |
| `POST /projects/:id/publish` | owner/admin + verified + CSRF | `{ ipNoticeAcknowledged: true }`; 422 `PROJECT_INCOMPLETE` with missing fields |
| `POST /projects/:id/unpublish` [PROPOSED], `POST /projects/:id/archive`, `DELETE /projects/:id` | owner | Delete = soft delete + media cleanup job |
| `POST /projects/:id/media` (multipart) | editor+ + CSRF + `upload` limit | Enforces the 10 images / 3 documents counts; 409 `MEDIA_LIMIT` |
| `DELETE /projects/:id/media/:mediaId`, `PUT /projects/:id/media/order` | editor+ | |
| `GET /projects/:id/media/:mediaId/url` | viewer with `full` (or `summary` for the cover) | `{ url, expiresAt }` signed 10 min |
| `GET /me/projects` | auth | Own and team projects incl. drafts |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `packages/shared/src/vocab/{projectTypes, projectStages, supportNeeded, impactTags}.ts` | new | |
| `packages/shared/src/schemas/projects.ts` | new | Create, update and publish schemas; `ProjectDTO`, `ProjectSummaryDTO` |
| `apps/api/src/modules/projects/domain/{project.ts, project.policy.ts, project-media-rules.ts, publish-rules.ts}` | new | Invariants, projection, media count rules |
| `apps/api/src/modules/projects/application/{project.service.ts, project-media.service.ts, project-visibility.query.ts, ports.ts}` | new | `ProjectVisibilityQuery` exported for follows, feed, search and AI |
| `apps/api/src/modules/projects/infrastructure/{prisma-project.repository.ts, sharp-media.processor.ts}` | new | |
| `apps/api/src/modules/projects/http/{projects.routes.ts, project.mapper.ts}` | new | `project.mapper.ts` implements the projection; DTO allow-list test lives next to it |
| `apps/web/src/features/projects/pages/{ProjectCreatePage, ProjectEditPage, ProjectPage, MyProjectsPage}.tsx` | new | |
| `apps/web/src/features/projects/components/{ProjectForm (sections), StageSelect (with disclaimer), SupportNeededPicker, MediaManager, IpNoticeDialog, VisibilitySelect, ProjectSummaryCard, ProjectPrivateNotice, useAutosave.ts}` | new | |
| `apps/web/src/app/nav/PostProjectButton.tsx` | existing | Routes to `/projects/new` |
| `apps/web/src/content/legal/ip-guidance.md` | new | Content from M0.4 T1 |

**Ordered tasks:**

- [ ] **T1** Vocab files and labels; schemas.
- [ ] **T2** Migration `p1_6_projects`.
- [ ] **T3** Domain:
  - projection policy with an exhaustive table test (4 visibilities × 5 viewer kinds × draft/published × blocked);
  - publish rules;
  - media rules.
- [ ] **T4** `ProjectService`: `create`, `update` (permission matrix: owner/admin all; editor content fields only, not visibility/team/delete), `publish` (IP ack), `unpublish`, `archive`, `delete`, `get(actor,id)`. Events: `ProjectPublished`, `ProjectUpdated` (for search indexing and the activity timestamp).
- [ ] **T5** Media service: upload with type and size checks (`file-type`); images re-encoded by `sharp`; documents stored as is after a magic-byte check (PDF `%PDF`, OOXML zip with the correct `[Content_Types].xml` entry); signed URL endpoint with a policy check.
- [ ] **T6** Routes and the mapper with the DTO allow-list test (PRJ-14/15).
- [ ] **T7** Web:
  - create flow (required fields first; the "Save draft" state is visible);
  - edit page with sections and autosave hook (30 s interval when dirty, plus on blur and route leave);
  - IndexedDB backup via `idb-keyval` [PROPOSED small dep, needed for UI-05 robustness on flaky networks];
  - publish button with the IP notice dialog;
  - unverified state shows "Verify your email to publish" + resend;
  - project page with the summary/full rendering;
  - "This project is private" screen.
- [ ] **T8** Enable the project branch of `FollowService` (P1.5) via `ProjectVisibilityQuery`.

**Integration:**

- P1.7 extends `project_members` and the policy (`membership`, `hasInvite`).
- P1.8 adds project updates.
- P1.9 indexes published projects.
- P1.11 adds report and moderation (`moderation_status`).
- P2.6 adds versions.

**Tests:**

- Unit: projection table, publish rules, DTO allow-list (fails if a key like `verified`, `badge`, `price`, `valuation` or `investNow` appears).
- Integration:
  - [PRJ-01] create without a sector → 422; the new project is `draft`; unverified create/publish → 403.
  - [PRJ-02/03] invalid type or stage → 422.
  - [PRJ-04] the 11th image → 409; the 4th document → 409; an 11 MB document → 413; an EXE renamed `.pdf` → 415.
  - [PRJ-05] invalid support code → 422.
  - [PRJ-06] full scenario: Liya's project `invited`, Abel not invited → 403 `PROJECT_PRIVATE` and the body contains no title or summary; visitor on `members` → 404; visitor on `public_summary` → only summary keys; signed URL for media refused for Abel.
  - [PRJ-07] publish without ack → 422; with ack → published and `ip_notice_ack_at` set; changing `members→public_summary` without ack → 422.
  - Editor cannot change visibility (403).
  - Second-user edit → 404/403.
- E2E:
  - `project-publish.spec.ts` (UC-01): sign up → verify → onboarding skip → create → fill → autosave indicator → publish with IP notice → public page visible logged out (`public_summary`).
  - `unverified-publish.spec.ts` (SRS scenario).
  - `private-project.spec.ts` (SRS scenario).

**Definition of done:** UC-01 passes end to end; all three SRS scenarios touching projects pass; signed URLs are enforced.

**Dependencies and blockers:**

- P1.3.
- IP guidance content (M0.4 T1); a placeholder is allowed in staging.
- Impact tag list (M0.4 T6).

---

### P1.7 — Project teams and join requests

**Objective:** members request to join a project with a stated role, and the owner (or admins) accept or decline. Owners invite members with an admin or editor permission, and remove members. Accepted members appear on the project with their role, and the project appears on their profile with role and contribution.

**Requirements covered:**

| ID | How |
|---|---|
| PRJ-10 | `POST /projects/:id/join-requests` `{ roleTitle (≤ 80), message? (≤ 500) }` → notification `project.join_requested` to the owner and admins. Accept or decline by the owner/admin. On decline, the requester is notified with neutral wording [PROPOSED; the SRS is silent and, unlike NET-02, does not forbid it; §13.3 Q-11] |
| PRJ-11 | Accept → `project_members` row (`permission = member`, `role_title` from the request), notification `project.join_accepted`, and the project appears in `GET /profiles/:id` → `projects` (PRF-03) |
| PRJ-12 | `POST /projects/:id/invitations` `{ inviteeId, permission: 'admin'\|'editor'\|'member', roleTitle? }`; the invitee accepts or declines; the owner/admin changes permissions (`PATCH /projects/:id/members/:userId`) and removes members. The owner cannot be removed; ownership transfer is a separate owner-only endpoint [PROPOSED] |
| PRF-03 | The profile `projects` section lists projects where the user is a member and the viewer can see the project (projection applied), with `roleTitle` and `contribution` (editable by the member themself, ≤ 300) |
| PRJ-06 (extended) | The policy now uses membership and `hasInvite` (pending invitation → "invited" access) |

**Data model (migration `p1_7_project_teams`):**

- `project_join_requests`: `id`, `project_id`, `user_id`, `role_title`, `message?`, `status` enum `{ pending, accepted, declined, withdrawn }`, `created_at`, `responded_at?`, `responded_by?`, `active_key` UNIQUE nullable (= `project_id:user_id` while pending, NULL otherwise). Partial unique indexes are not portable (§2.2), so `active_key` enforces one pending request per user and project.
- `project_invitations`: `id`, `project_id`, `invitee_id`, `invited_by`, `permission`, `role_title?`, `status` enum `{ pending, accepted, declined, revoked }`, `active_key` UNIQUE nullable (same pattern), `created_at`, `responded_at?`.

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /projects/:id/join-requests` | verified + CSRF | 409 if already a member or pending; 404 if the project is not visible to the actor (can't join what you can't see) |
| `GET /projects/:id/join-requests?status=pending` | owner/admin | |
| `POST /projects/:id/join-requests/:rid/accept`, `/decline` | owner/admin + CSRF | |
| `DELETE /projects/:id/join-requests/:rid` | requester | Withdraw |
| `POST /projects/:id/invitations` | owner/admin + CSRF | Only admins and the owner can grant `admin`; invitee blocked either way → 404 |
| `GET /me/invitations`, `POST /invitations/:iid/accept`, `/decline`; `DELETE /projects/:id/invitations/:iid` (revoke) | | |
| `GET /projects/:id/members` | viewers with `full` | `{ userId, displayName, avatarUrl, permission, roleTitle, contribution }` |
| `PATCH /projects/:id/members/:userId` | owner/admin (permission, roleTitle); the member themself (contribution) | |
| `DELETE /projects/:id/members/:userId` | owner/admin, or self (leave) | Owner cannot leave without a transfer |
| `POST /projects/:id/transfer-ownership` | owner + recent reauth | `{ newOwnerId }` must be an existing member |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/projects/domain/{team.policy.ts, join-request.ts, invitation.ts}` | new | Who can do what (pure) |
| `apps/api/src/modules/projects/application/{team.service.ts, project-membership.query.ts}` | new | |
| `apps/api/src/modules/projects/domain/project.policy.ts` | existing (P1.6) | Use membership and `hasInvite` |
| `apps/api/src/modules/projects/http/team.routes.ts` | new | |
| `apps/api/src/modules/projects/notifications.ts` | new | Join requested, accepted, (declined), invited |
| `apps/api/src/modules/profiles/application/profile.service.ts` | existing | Add `projects` via the `ProjectMembershipQuery` port (visibility-filtered) |
| `apps/web/src/features/projects/components/{TeamSection, JoinRequestDialog, JoinRequestsPanel, InviteMemberDialog, MemberRow}.tsx`, `pages/ProjectTeamSettingsPage.tsx` | new | |
| `apps/web/src/features/profile/components/ProfileProjects.tsx` | new | PRF-03 |

**Ordered tasks:**

- [ ] **T1** Migration (with the `active_key` pattern).
- [ ] **T2** Team policy unit tests (owner, admin, editor, member, outsider, blocked × each action).
- [ ] **T3** `TeamService` (join, accept, decline, withdraw, invite, respond, revoke, update member, remove, leave, transfer), emitting events.
- [ ] **T4** Extend the project policy with membership and invites; re-run the P1.6 projection tests with the new viewer kinds.
- [ ] **T5** Profile projects section through the port, honouring the projection (a private project is never listed for others).
- [ ] **T6** Web team UI and the profile section.

**Integration:**

- `ProjectMembershipQuery` is used by the feed (P1.8: posting updates), the Lab (P3.2) and the AI Mentor (P3.12).
- Ownership transfer is reused by account deletion (P1.12).

**Tests:**

- Integration:
  - [PRJ-10] the owner is notified; a non-owner cannot accept (403); a duplicate pending → 409.
  - [PRJ-11] after accept the member appears in members and on their profile with the role (UC-03).
  - [PRJ-12] invite as editor → accept → can edit content but not visibility; remove → loses access to `invited` projects; an admin cannot remove the owner.
  - [PRF-03] a private project is not listed on the member's profile for third parties but is listed for the member themself.
- E2E: `join-project.spec.ts` (UC-03).

**Definition of done:** UC-03 passes; the team permission matrix is fully tested.

**Dependencies and blockers:** P1.6, P1.4.

---

### P1.8 — Posts, project updates, comments, likes, mentions, feed, profile activity

**Objective:**

- Members publish posts (text ≤ 3,000, ≤ 4 images, links, a category).
- Project owners post dated progress updates.
- Members comment on and like posts and project updates, edit and delete their own comments, and mention other members.
- Each member's feed shows, newest first, posts and project updates from the people they are connected with or follow and the projects they follow.
- Profiles get an Activity tab.

**Requirements covered:**

| ID | How |
|---|---|
| NET-05 | `POST /posts` `{ body ≤ 3000, category, linkUrls? ≤ 5 [PROPOSED], mediaIds? ≤ 4 }`. Images are uploaded first via `POST /posts/media` (≤ 10 MB [PROPOSED], re-encoded WebP ≤ 1600 px, private bucket) and attached on create. Audience: connections + followers of the author [SRS]. Other members can open a post by URL [PROPOSED: posts are members-only; visitors never see posts; §13.3 Q-12] |
| NET-06 (R1) | `FeedQuery.forUser(userId, cursor)` merges (a) posts whose author ∈ connections ∪ followed users ∪ self and (b) project updates whose project ∈ followed projects ∪ projects where the user is a member, filtered by project visibility for that user. It excludes blocked authors and moderated (`hidden`/`removed`) items and is ordered by (`created_at` desc, `id` desc). Fan-out-on-read is sufficient for SCAL-01 pilot volumes [PROPOSED]; index plan below; R3 ranking in P3.8 |
| NET-07 | Comments (≤ 1,000 [PROPOSED]) on targets `post` and `project_update`, editable and deletable by the author (soft delete shows "Comment deleted"). Likes on `post` and `project_update` (toggle) |
| NET-14 | Post `category` is required, from the vocab `postCategories` [PROPOSED]: `progress`, `question`, `insight`, `event`, `resource`, `opportunity_tip`, `milestone`, `call_for_collaboration`. A posting-guidelines link appears in the composer. Content is reportable (P1.11). The Code of Conduct is accepted at sign-up (P1.1) |
| PRJ-08 | `POST /projects/:id/updates` (owner, admin or editor [PROPOSED]) `{ body ≤ 3000, mediaIds? ≤ 4 }` → shown on the project page as a dated log, and in followers' feeds. Updates `projects.last_activity_at` |
| PRF-05 | `GET /users/:id/activity?cursor=`: the user's posts, project updates they authored, and comments they wrote, newest first; each item is filtered by the viewer's access to its parent |
| NOT-01 | Events `CommentCreated` (notify the post author or project owners), `LikeCreated` (notify the author; grouped via `group_key` per target per day), `MentionCreated` |
| TRS-02 | Blocked users are excluded from feeds, comments and likes lists, and cannot be mentioned (the mention is silently not linked and not notified) |
| ACC-03 | `requireVerified` on posting, commenting and project updates [PROPOSED: commenting counts as posting]. Likes are allowed unverified [PROPOSED] |

**Mentions:** in posts and comments, the client inserts tokens `@[displayName](userId)`. The server parses the tokens, keeps only those whose user exists, is visible to the author and is not blocked, and stores them in `mentions`. The rendered text shows the name as a link.

**Data model (migration `p1_8_content`):**

- `posts`:
  - `id`, `author_id`, `body`, `category`
  - `moderation_status` default visible, `created_at`, `edited_at?`, `deleted_at?`
  - `like_count`, `comment_count` (denormalized, updated in-tx)
  - Index (`author_id`, `created_at`).
- `post_media`: `id`, `post_id?` (null until attached), `uploader_id`, `storage_key`, `width`, `height`, `position`, `created_at`. A cleanup job deletes unattached items older than 24 h.
- `post_links`: `id`, `post_id`, `url`, `position`.
- `project_updates`: `id`, `project_id`, `author_id`, `body`, `moderation_status`, `created_at`, `edited_at?`, `deleted_at?`, `like_count`, `comment_count`; index (`project_id`, `created_at`). Media reuse `post_media` with a `project_update_id?` column [PROPOSED: one media table for both].
- `comments`: `id`, `author_id`, `target_type` enum `CommentTarget { post, project_update }`, `target_id`, `body`, `moderation_status`, `created_at`, `edited_at?`, `deleted_at?`; index (`target_type`, `target_id`, `created_at`), (`author_id`, `created_at`).
- `likes`: `user_id`, `target_type` enum `LikeTarget { post, project_update }`, `target_id`, `created_at`, PK (all three).
- `mentions`: `id`, `source_type` enum `{ post, comment }`, `source_id`, `mentioned_user_id`, `created_at`.

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /posts/media` (multipart) | verified + `upload` | → `{ mediaId, previewUrl }` |
| `POST /posts` | verified + CSRF + `post` limit | 201 `PostDTO` |
| `GET /posts/:id` | member | 404 if the author is blocked either way, or moderated |
| `PATCH /posts/:id` [PROPOSED: edit own post], `DELETE /posts/:id` | author | |
| `GET /feed?cursor=` | member | Items `{ kind: 'post'\|'project_update', … }` |
| `POST /projects/:id/updates`; `GET /projects/:id/updates?cursor=`; `PATCH`/`DELETE /projects/:id/updates/:uid` | team editor+ / viewers with `full` | |
| `GET /comments?targetType=&targetId=&cursor=` | viewer of the target | Oldest first [PROPOSED] |
| `POST /comments` `{ targetType, targetId, body }`; `PATCH /comments/:id`; `DELETE /comments/:id` | verified (create), author (edit/delete) | `comment` rate limit |
| `PUT /likes/:targetType/:targetId`; `DELETE …` | member + CSRF | Idempotent |
| `GET /users/:id/activity?cursor=` | viewer of the profile | PRF-05 |
| `GET /users/mention-search?q=` | member | Connections first, then others; excludes blocked |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `packages/shared/src/vocab/postCategories.ts`, `src/schemas/content.ts`, `src/content/mentions.ts` (token parse/format, shared by web and API) | new | |
| `apps/api/src/modules/content/domain/{post.ts, comment.ts, like.ts, mention.ts, content.policy.ts}` | new | Limits, who can view, edit and delete |
| `apps/api/src/modules/content/application/{post.service.ts, project-update.service.ts, comment.service.ts, like.service.ts, activity.query.ts, feed.query.ts (port), ports.ts}` | new | |
| `apps/api/src/modules/content/infrastructure/{prisma-*.repository.ts, prisma-feed.query.ts, prisma-activity.query.ts}` | new | The feed is a UNION implemented as two keyset queries merged in memory (portable; no raw SQL) [PROPOSED] |
| `apps/api/src/modules/content/http/{posts.routes.ts, project-updates.routes.ts, comments.routes.ts, likes.routes.ts, feed.routes.ts, activity.routes.ts}` | new | |
| `apps/api/src/modules/content/notifications.ts` | new | Comment, like and mention handlers |
| `apps/api/src/jobs/cleanup-unattached-media.ts` | new | Daily |
| `apps/web/src/features/feed/{pages/HomeFeedPage.tsx, components/{Composer, PostCard, ProjectUpdateCard, MediaGrid, LinkPreview (no server fetch in R1; shows the domain only [PROPOSED]), LikeButton, CommentThread, CommentForm, MentionInput}.tsx, hooks.ts (useInfiniteQuery)}` | new | |
| `apps/web/src/features/projects/components/ProgressLog.tsx` | new | PRJ-08 dated log on the project page |
| `apps/web/src/features/profile/components/ActivityTab.tsx` | new | PRF-05 |

**Ordered tasks:**

- [ ] **T1** Vocab, schemas and the shared mention token utilities (unit tested, incl. Ethiopic names).
- [ ] **T2** Migration with the indexes listed.
- [ ] **T3** Domain policies: can view a post (author is a member, not blocked, not moderated) and can view an update (only viewers with `full` project projection; visitors never see updates) [PROPOSED].
- [ ] **T4** Post service with the media attach flow (verifies `uploader_id = actor` and unattached) and mention extraction; events.
- [ ] **T5** Project update service (team permission via `ProjectMembershipQuery`) and the `last_activity_at` update.
- [ ] **T6** Comment and like services with counter maintenance in the same tx.
- [ ] **T7** `PrismaFeedQuery`: load the followed and connected author ids and project ids (cached in Redis for 60 s), query posts and updates with `created_at < cursor` in pages of `limit+1`, merge and cut. Load tests with seeded data at 10k users and 200k posts in P1.14.
- [ ] **T8** Activity query (PRF-05).
- [ ] **T9** Notification handlers (comment → target author or project owner+admins; like grouping; mention).
- [ ] **T10** Web: feed with infinite scroll, composer (category select, 3,000 counter, up to 4 images, links, guidelines link), cards, comments, likes, project progress log, profile activity tab, empty feed state suggesting people and projects to follow.

**Integration:**

- Search (P1.9) does not index posts in R1 [PROPOSED].
- Moderation (P1.11) acts on posts, updates and comments via `moderation_status`.
- Account deletion (P1.12) deletes content.
- Scam warnings (P2.4) add `risk_flags`; sharing (P2.6) extends posts; ranking comes in P3.8.

**Tests:**

- Unit: content policies, mention parser, feed merge function (property test: the merged order is strictly descending and has no duplicates).
- Integration:
  - [NET-05] a 3,001-char body → 422; 5 images → 422; another user's media id → 422; a post appears in the feed of a connection and a follower, but not of an unrelated member.
  - [NET-06] ordering newest first across posts and updates; pagination stable while new posts arrive (keyset).
  - [NET-07] edit own comment OK, edit others' → 403; delete → "deleted" placeholder; a like toggle is idempotent and counts are correct.
  - [PRJ-08] an update appears on the project log and in the feeds of project followers; a non-team member cannot post updates.
  - [PRF-05] the activity tab returns the user's items newest first and omits items from projects the viewer cannot see.
  - [TRS-02] the blocked author's posts are absent from the feed; a mention of a blocked user is not linked and not notified.
  - [NOT-01] a comment notifies the author once; a self-comment produces no notification.
- E2E: `feed.spec.ts`: A follows B → B posts → A sees it and comments → B sees the notification.

**Definition of done:** the feed and interactions work end to end; feed query timing is under 300 ms p95 on seeded data (checked in P1.14 load tests).

**Dependencies and blockers:** P1.5, P1.7; post categories confirmed (M0.4 T6).

---

### P1.9 — People and project search

**Objective:** members search people by name and filter by skills, sector, location, language, role, "can help with" and "looking for". They browse and search projects by keyword and filter by type, stage, sector, location, support needed and skills needed, sorted by newest, most active or most followed. Results return within 2 s at p95. Ethiopic text works.

**Requirements covered:**

| ID | How |
|---|---|
| NET-09 | `GET /search/people?q=&skills=&sectors=&country=&city=&languages=&roles=&canHelpWith=&lookingFor=&cursor=`. Only active users with profiles visible to the actor; blocked excluded. UC-02 "open to co-found" = `lookingFor=co_founder` or `canHelpWith=co_founding` (FD-5c) |
| PRJ-09 | `GET /search/projects?q=&types=&stages=&sectors=&country=&supportNeeded=&skills=&sort=newest\|active\|followed&cursor=`. Published projects whose projection for the actor is ≥ `summary`; `invited`/`private` projects never appear for non-members |
| PERF-03 | p95 ≤ 2 s verified by k6 in P1.14 |
| §7.2 | Search handles Ethiopic: normalization (NFKC, case-fold) and a trigram fallback |

**Search design [PROPOSED]:**

- The `PeopleSearch` and `ProjectSearch` ports live in `modules/search/application/ports.ts`.
- **PostgreSQL adapter** (`*.pg.ts`, raw SQL allowed by rule 4):
  - A `search_documents` table: `entity_type`, `entity_id`, `text` (normalized concatenation: name, headline, skills, city / title, summary, problem, solution), `tsv` (`tsvector` generated with the `simple` config, so it works for any language including Ethiopic tokens), `updated_at`.
  - GIN index on `tsv` and a `pg_trgm` GIN index on `text` for partial and Ethiopic matching.
  - Filters use the `profile_tags`, `project_tags`, `profile_skills` and `project_skills` joins (portable).
- **MySQL alternative (documented in `search.mysql.md`):** a `FULLTEXT` index with the `ngram` parser on the `search_documents.text` column; same filter joins.
- **Indexing:** outbox events (`ProfileUpdated`, `ProjectPublished`, `ProjectUpdated`, `ProjectUnpublished`, visibility changes, `UserStatusChanged`) trigger a worker job that upserts or deletes the row. A `search:reindex` CLI does a full rebuild.
- **Ranking:**
  - Keyword search: `ts_rank` + trigram similarity, tie-break by recency.
  - Sorts: "most active" = `last_activity_at` desc; "most followed" = `followers_count` desc; "newest" = `published_at` desc.
  - Offset pagination capped at 500 results for keyword searches [PROPOSED], cursor for sorts.

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/search/{application/{people-search.service.ts, project-search.service.ts, ports.ts}, infrastructure/{people-search.pg.ts, project-search.pg.ts, search.mysql.md, search-indexer.ts}, http/search.routes.ts, index.ts}` | new | |
| `apps/api/prisma/migrations/p1_9_search/` | new (`--create-only`, edited) | `search_documents` + `CREATE EXTENSION pg_trgm` + generated `tsv` column + indexes |
| `apps/api/src/jobs/search-index.ts`, `scripts/search-reindex.ts` | new | |
| `packages/shared/src/schemas/search.ts` | new | |
| `apps/web/src/features/search/{pages/PeopleSearchPage.tsx, pages/ProjectsBrowsePage.tsx (= Marketplace), components/{FilterPanel (sheet on mobile), ResultCard, ActiveFilterChips, SortSelect}.tsx, hooks.ts}` | new | URL query params hold filter state (shareable) |
| `apps/web/src/app/nav/nav-items.ts` | existing | Marketplace → `ProjectsBrowsePage`; Network gets a "Find people" tab |

**Ordered tasks:**

- [ ] **T1** Migration: extension, table, generated column, indexes. Add the `search.mysql.md` note.
- [ ] **T2** The normalization function (shared with skills) and the indexer (build text for a profile or project, respecting visibility: a members-only profile is indexed with `audience = members`; a visitor-facing search is not offered in R1 [PROPOSED: search requires sign-in; the public Marketplace listing for visitors shows the `public_summary` projects only via the same endpoint with `audience = public`]).
- [ ] **T3** People search query: builder with filters and keyword; exclude blocked, inactive and self [PROPOSED].
- [ ] **T4** Project search query: filters, sorts and visibility gate (`visibility IN ('public_summary','members')` for members, `public_summary` for visitors; never `invited`/`private` except the actor's own projects, which are excluded from search [PROPOSED]).
- [ ] **T5** Event handlers and the reindex CLI.
- [ ] **T6** Web pages with filter panels, chips, empty, loading and error states, and debounce (300 ms).

**Integration:**

- Profile and project modules emit events (they already do).
- Opportunity search (P1.10) uses the same `search_documents` approach with `entity_type = opportunity`.
- AI retrieval (P3.11) uses a separate vector index.

**Tests:**

- Integration:
  - [NET-09] each filter alone and combined; members-only profiles hidden from visitors; blocked users absent; Ethiopic name `ሀና` found by `ሀና` and by the prefix `ሀ`; UC-02 query (`lookingFor=co_founder`).
  - [PRJ-09] each filter and sort; `invited`/`private` projects never returned; draft never returned; reindex on visibility change.
- Perf: a k6 script `load/search.js` (run in P1.14).
- E2E: `find-cofounder.spec.ts` (UC-02 up to sending the connection request).

**Definition of done:** UC-02 (R1 part) and UC-03 discovery pass; local p95 < 300 ms on seeded data.

**Dependencies and blockers:** P1.3, P1.6.

---

### P1.10 — Opportunity Hub and curation

**Objective:**

- Curators create and maintain verified opportunity listings with all required fields and a "last checked" date.
- Listings close automatically within 1 hour of the deadline.
- Missing fields show "Not stated by source".
- Visitors and members search and filter listings.
- Signed-in users save listings and see a Saved list with days remaining.
- At least 150 seed listings are imported.

**Requirements covered:**

| ID | How |
|---|---|
| OPP-01 | Curator form and `POST /curation/opportunities` with required `title`, `organizationName`, `type`, `sourceUrl`, `eligibleGeography` (country codes and/or `global` / region codes), `sectors[]` (≥ 1), `stages[]` (≥ 1, from the project stage vocab), `deadline` (date-time + IANA timezone) **or** `rolling: true`, and `verificationStatus` ∈ {`verified`, `unverified`} [PROPOSED values]. Optional: `description`, `eligibility`, `benefits`, `requirements`, `applicationUrl`, `publicationDate` |
| OPP-02 | `last_checked_at` is required on create (defaults to now) and updated by the "Mark as checked" action (audited). Shown on cards and detail as "Last checked: <date>" |
| OPP-03 | (a) Queries treat `deadline_at <= now` as closed even before the job runs. (b) A BullMQ repeatable job `opportunities.close-expired` runs every 15 min, sets `status = closed` and `closed_at`, and reindexes. The default search uses `status = open`. Closed records keep the source link and are reachable by URL and with the `status=closed` filter |
| OPP-04 | Nullable optional fields plus `unconfirmed_fields` Json (array of field names the curator marks "unconfirmed"). The mapper returns `{ value: null, notStated: true }` for null or unconfirmed fields, and the UI renders `t('opportunities:notStatedBySource')` |
| OPP-05 | `GET /opportunities?q=&types=&sectors=&country=&stages=&deadlineWithinDays=&status=open\|closed\|all&cursor=` (public endpoint, also for visitors [SRS 2.2]) |
| OPP-06 | `PUT/DELETE /me/saved-opportunities/:id`, `GET /me/saved-opportunities` with `daysRemaining` (computed in the user's timezone [PROPOSED: browser timezone sent as `?tz=`]; `null` for rolling) |
| C-6, LEG-05 | `opportunity_sources` records each source's terms note and permitted use. `description` is limited to 1,500 chars [PROPOSED] to keep summaries, not copies. Curation guidance text is in the curator form |
| A-5 | Seed import CLI `npm run opportunities:import -- --file seed.csv` validates every row through the same service (dry-run report first) |

**Opportunity types (vocab `opportunityTypes`) [SRS 1.5 list]:** `grant`, `competition`, `accelerator`, `incubator` [PROPOSED addition], `training`, `tender`, `research_call`, `fellowship`, `event`, `program`.

**Data model (migration `p1_10_opportunities`):**

- `opportunity_sources`: `id`, `name`, `base_url`, `terms_note`, `permitted_use` enum `{ link_and_summary, full_text_permitted, unknown }`, `created_at`, `updated_at`.
- `opportunities`:
  - `id`, `title`, `organization_name`, `organization_id?` (FK added in P2.8), `type`, `source_id?`, `source_url`, `application_url?`
  - `description?`, `eligibility?`, `benefits?`, `requirements?`
  - `deadline_at?`, `deadline_timezone?`, `is_rolling` bool, `publication_date?`
  - `verification_status` enum, `status` enum `OpportunityStatus { draft, open, closed, archived }`, `review_state` enum `{ normal, under_review }` (used by P1.11)
  - `unconfirmed_fields` Json default `[]`, `last_checked_at`, `last_checked_by`, `closed_at?`
  - `created_by`, `updated_by`, `created_at`, `updated_at`
  - Index (`status`, `deadline_at`), (`type`).
  - Domain rule: exactly one of `deadline_at` and `is_rolling`.
- `opportunity_tags`: `opportunity_id`, `kind` enum `{ country, region, sector, stage }`, `code`, PK (all three), index (`kind`, `code`). Geography codes: ISO countries + `global` + regions `africa`, `east_africa`, … [PROPOSED].
- `saved_opportunities`: `user_id`, `opportunity_id`, `created_at`, PK (both).
- `search_documents` gets `entity_type = opportunity` rows (from P1.9).

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `GET /opportunities` | public | OPP-05; DTO includes `lastCheckedAt`, `daysRemaining`, `notStated` markers, `status`, `reviewState` |
| `GET /opportunities/:id` | public | Closed ones included, with a "Closed" banner |
| `PUT /me/saved-opportunities/:id`, `DELETE …`, `GET /me/saved-opportunities` | auth | OPP-06 |
| `GET /curation/opportunities?status=&q=&stale=` | curator, admin | |
| `POST /curation/opportunities`, `PATCH /curation/opportunities/:id` | curator + CSRF | Audited (`opportunity.create`, `opportunity.update`) |
| `POST /curation/opportunities/:id/mark-checked`, `/publish` (draft→open), `/close`, `/archive` | curator | Audited |
| `GET/POST/PATCH /curation/sources` | curator | Sources registry |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `packages/shared/src/vocab/{opportunityTypes, geographies}.ts`, `src/schemas/opportunities.ts`, `locales/en/opportunities.json` | new | |
| `apps/api/src/modules/opportunities/domain/{opportunity.ts, deadline.ts, not-stated.ts}` | new | Invariants, open/closed evaluation `isOpen(now)`, days remaining (timezone aware with `Intl` only) |
| `apps/api/src/modules/opportunities/application/{opportunity.service.ts, curation.service.ts, saved.service.ts, import.service.ts, ports.ts}` | new | |
| `apps/api/src/modules/opportunities/infrastructure/{prisma-opportunity.repository.ts, opportunity-search.pg.ts, csv-parser.ts}` | new | The CSV parser uses `csv-parse` [PROPOSED dep] |
| `apps/api/src/modules/opportunities/http/{opportunities.routes.ts, curation.routes.ts, saved.routes.ts, opportunity.mapper.ts}` | new | |
| `apps/api/src/jobs/close-expired-opportunities.ts` | new | Every 15 min |
| `apps/api/scripts/import-opportunities.ts`, `apps/api/prisma/seed/opportunities.template.csv` | new | A-5 |
| `apps/web/src/features/opportunities/{pages/OpportunitiesPage.tsx, pages/OpportunityPage.tsx, pages/SavedOpportunitiesPage.tsx, components/{OpportunityCard, OpportunityFilters, NotStated, DeadlineBadge, LastChecked, SaveButton}.tsx}` | new | Public pages in `PublicLayout` when signed out |
| `apps/web/src/features/admin/curation/{pages/CurationListPage.tsx, pages/CurationEditPage.tsx, pages/SourcesPage.tsx, components/OpportunityForm.tsx}` | new | Admin chunk; unconfirmed-field toggles |

**Ordered tasks:**

- [ ] **T1** Vocabs, schemas and the CSV template (columns = OPP-01 fields; multi-values separated by `|`).
- [ ] **T2** Migration.
- [ ] **T3** Domain: deadline evaluation and timezone conversion; `daysRemaining` (ceil of days until the deadline in the user's tz; 0 on the deadline day); not-stated mapping. Unit tests at DST-free and DST zones, `Africa/Addis_Ababa` and rolling.
- [ ] **T4** Curation service with validation and audit calls; mark-checked; publish and close.
- [ ] **T5** Public query service with search (reusing the `search_documents` pattern: an opportunity adapter in `opportunity-search.pg.ts` + MySQL note) and the default `status=open AND (deadline_at IS NULL OR deadline_at > now)`.
- [ ] **T6** Saved service + `daysRemaining`.
- [ ] **T7** Expiry job + reindex event. Integration test using the fake clock + job invocation.
- [ ] **T8** Import service and CLI: dry-run prints row errors; commit creates `open` listings with `verification_status` from the CSV and `last_checked_at` = the CSV column or the import date.
- [ ] **T9** Run the import with the M0.4 T4 data in staging; target ≥ 150 open listings (A-5) [BLOCKED BY M0.4 T4 data].
- [ ] **T10** Web public hub, detail, saved list and curator console.

**Integration:**

- Reports on opportunities and the `under_review` flag come in P1.11.
- Alerts, personalization and the recheck reminder come in P2.7.
- Org submissions come in P2.8; import feeds in P3.5; the application tracker in P3.4; AI retrieval in P3.11.

**Tests:**

- Integration:
  - [OPP-01] each required field missing → 422; both deadline and rolling → 422; a member (non-curator) → 403; audit row written.
  - [OPP-02] `lastCheckedAt` in the DTO; mark-checked updates it and is audited.
  - [OPP-03] a listing with its deadline 1 min ago is absent from default results immediately (query rule); after the job runs, `status = closed` and `closed_at` set; still retrievable by id with the source link; `status=closed` filter returns it.
  - [OPP-04] null eligibility → `notStated: true`; a field marked unconfirmed → `notStated: true` even when it has a value [PROPOSED; §13.3 Q-13].
  - [OPP-05] each filter; visitors can search.
  - [OPP-06] save, list with `daysRemaining` correct across timezones; saved items are private to the user (second user → empty list, cannot delete another's).
  - Import: a CSV with 3 good rows and 1 bad row → dry run reports 1 error; commit inserts 3.
- E2E: `opportunity-save.spec.ts` (UC-04 up to saving).

**Definition of done:** UC-04 (R1 part) passes; the expiry job has been demonstrated; ≥ 150 seed listings exist in staging.

**Dependencies and blockers:** P1.2 (curator role, audit); P1.9 (search pattern); M0.4 T4 seed data for T9 only.

---

### P1.11 — Reports, moderation queue, actions, appeals

**Objective:**

- Every profile, post, comment, project, project update, opportunity and organization (R2) and message (R2) can be reported with a reason.
- Reports enter a moderation queue; scam or fraud reports are urgent and on top.
- Moderators dismiss, hide or remove content, warn, suspend or ban accounts, and always record a reason.
- Owners are notified with the reason and an appeal link.
- Every action is in the audit log.
- Opportunity reports go to curators, and the 3rd distinct report flags the listing "under review".

**Requirements covered:**

| ID | How |
|---|---|
| TRS-01 | `POST /reports` `{ targetType, targetId, reason, details? ≤ 1000 }`. Reasons: `spam`, `scam_fraud`, `harassment`, `impersonation`, `ip_concern`, `false_information`, `other`. Target types now: `profile`, `post`, `comment`, `project`, `project_update`, `opportunity`. `message` and `organization` are added in P2.3 and P2.8 (the enum includes them from now on; the service rejects them with 422 until enabled). A shared web `ReportDialog` is reachable from every item's menu |
| TRS-03 | Each report creates or attaches to a `moderation_cases` row (one open case per target). `urgent = true` if any report is `scam_fraud`. Queue ordering: urgent first, then report count, then oldest |
| TRS-04 | Actions: `dismiss`, `hide_content`, `remove_content`, `restore_content`, `warn_user`, `suspend_user` (`until`), `ban_user`, `unsuspend_user`. Each requires a `reason` (≥ 5 chars), writes `moderation_actions`, writes `audit_events` and resolves the case. Suspend/ban sets the user status and revokes sessions |
| TRS-05 | On remove, hide, warn, suspend or ban, notify the owner in-app (and by email: essential, so sent regardless of preferences [PROPOSED]) with the reason and an appeal link `/appeals/new?actionId=…`. Suspended or banned users see the reason and appeal link on the sign-in error page; the appeal form is reachable without a session via a signed token in the email [PROPOSED] |
| TRS-06 | Every action is audited (P1.2 service) |
| OPP-07 | Reports with `targetType = opportunity` go to the curation queue (visible to curators). When distinct reporters ≥ 3, set `opportunities.review_state = under_review` (shown as a badge "Under review" on the listing [PROPOSED: the listing stays visible with a warning; §13.3 Q-14]). The curator resolves it with `mark-checked` / `close` / `archive`, which resets `review_state` |
| UC-08 | Scam report scenario end to end |
| NET-14 | The moderation tools enforce the context rules |

**Data model (migration `p1_11_moderation`):**

- `moderation_cases`:
  - `id`, `target_type`, `target_id`, `target_owner_id?`
  - `status` enum `{ open, resolved }`, `urgent` bool, `report_count`, `queue` enum `{ moderation, curation }`
  - `opened_at`, `resolved_at?`, `resolved_by?`, `active_key` UNIQUE nullable (open case per target).
- `reports`: `id`, `case_id`, `reporter_id`, `target_type`, `target_id`, `reason`, `details?`, `created_at`. UNIQUE (`reporter_id`, `target_type`, `target_id`) so a user reports a target once [PROPOSED].
- `moderation_actions`: `id`, `case_id?`, `moderator_id`, `action`, `target_type`, `target_id`, `subject_user_id?`, `reason`, `expires_at?`, `created_at`.
- `appeals`: `id`, `action_id`, `user_id`, `message ≤ 2000`, `status` enum `{ open, upheld, overturned }`, `decided_by?`, `decision_reason?`, `created_at`, `decided_at?`. Appeals open a case in the moderation queue with `target_type = appeal`.
- `users.status` and `suspended_until` already exist (P1.1); `moderation_status` already exists on content tables.

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /reports` | member + CSRF + `report` limit | 201; 409 if already reported; 404 if the target is not visible to the reporter |
| `GET /moderation/cases?queue=moderation\|curation&status=open&cursor=` | moderator (moderation), curator (curation), admin | Includes a target snapshot (excerpt, owner) and reports |
| `GET /moderation/cases/:id` | same | |
| `POST /moderation/cases/:id/actions` `{ action, reason, until? }` | moderator/admin (curators: only `dismiss` on curation cases; listing changes go through the curation endpoints) | |
| `POST /moderation/users/:id/actions` | moderator/admin | Direct user actions without a report |
| `POST /appeals` `{ actionId, message }` or `{ token, message }` | owner of the action subject, or a valid email token | |
| `GET /moderation/appeals?status=open`, `POST /moderation/appeals/:id/decide` `{ decision, reason }` | moderator/admin | An overturn reverses the action (restore content / unsuspend), audited |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `packages/shared/src/vocab/reportReasons.ts`, `src/schemas/moderation.ts`, `locales/en/moderation.json` | new | |
| `apps/api/src/modules/moderation/domain/{case.ts, actions.ts, report.ts, moderation.policy.ts}` | new | Urgency rule, queue routing, action → effects, who can act |
| `apps/api/src/modules/moderation/application/{report.service.ts, moderation.service.ts, appeal.service.ts, ports.ts (ContentModerationPort: setStatus(targetType, id, status); TargetResolver: snapshot + owner + visibility)}` | new | Modules expose adapters for their targets via the ports (content, projects, profiles, opportunities), registered in `container.ts`, so moderation does not import other modules' internals |
| `apps/api/src/modules/{content,projects,profiles,opportunities}/moderation-adapter.ts` | new | Implements `TargetResolver` and `ContentModerationPort` for each module |
| `apps/api/src/modules/moderation/infrastructure/prisma-*.repository.ts`, `http/{reports.routes.ts, moderation.routes.ts, appeals.routes.ts}`, `notifications.ts` | new | |
| `apps/api/src/modules/identity/application/auth.service.ts` | existing | The suspended/banned sign-in error includes `{ reason, appealUrl }` |
| `apps/web/src/features/reports/components/{ReportDialog.tsx, ReportMenuItem.tsx}` | new | Added to `PostCard`, `CommentThread`, `ProjectPage`, `ProfileHeader`, `OpportunityPage`, `ProjectUpdateCard` (existing files modified) |
| `apps/web/src/features/admin/moderation/{pages/ModerationQueuePage.tsx, pages/CaseDetailPage.tsx, pages/AppealsPage.tsx, components/ActionForm.tsx}` | new | Urgent badge, sorting, reason required |
| `apps/web/src/features/admin/curation/pages/CurationQueuePage.tsx` | new | OPP-07 queue |
| `apps/web/src/features/appeals/pages/AppealPage.tsx`, `apps/web/src/features/auth/pages/AccountRestrictedPage.tsx` | new | TRS-05 |

**Ordered tasks:**

- [ ] **T1** Vocab, schemas and migration.
- [ ] **T2** Domain: urgency, routing (`opportunity` → curation queue), the action effects table and the policy (moderators can't action admins [PROPOSED]); unit tests.
- [ ] **T3** Target adapters in each module, using the existing `moderation_status` and users status.
- [ ] **T4** `ReportService.create`: dedupe, case attach or create, urgency, OPP-07 threshold (count distinct reporters on the case ≥ 3 → `opportunities.review_state = under_review` via the opportunities port).
- [ ] **T5** `ModerationService.act`: in one tx, apply the effect, write the action, audit, resolve the case and publish an event. Outbox → notification + email.
- [ ] **T6** Appeals (create, decide, reverse effects).
- [ ] **T7** Make the existing read paths respect `moderation_status` (feed, comments, profile, project, search indexer removal on hide/remove). Hidden content stays visible to its owner with a "Hidden by moderators" notice [PROPOSED].
- [ ] **T8** Web report dialog everywhere, the moderation console, the curation queue, appeal pages and the restricted-account page.

**Integration:**

- P2.3 (messages), P2.8 (organizations) and P3.3 (challenges) register additional target adapters.
- P2.4 scam signals can auto-open cases [PROPOSED].
- AI errors (AI-11) use a separate queue in P3.12.

**Tests:**

- Integration:
  - [TRS-01] all six R1 target types reportable; an invalid reason → 422; a report on an invisible target → 404; a duplicate → 409.
  - [TRS-03] a `scam_fraud` report makes the case urgent and first in the queue ahead of older non-urgent cases.
  - [TRS-04] each action without a reason → 422; `remove_content` hides it from the feed, search and direct GET for others; `suspend_user` revokes sessions and blocks sign-in until `until`; a member cannot call moderation endpoints.
  - [TRS-05] the owner gets a notification and an email with the reason and appeal link; an appeal → decide overturned → content restored.
  - [TRS-06] each action has an audit row with the reason.
  - [OPP-07] 2 reports → normal; the 3rd distinct reporter → `under_review`; the case is in the curation queue, not the moderation queue.
- E2E: `scam-report.spec.ts`: the SRS scenario with a post instead of a message in R1 (the message variant runs in P2.3); suspend the sender; the action appears in the audit log.

**Definition of done:** UC-08 passes (post variant); all reportable targets are wired; every action is audited.

**Dependencies and blockers:** P1.2, P1.5, P1.8, P1.10.

---

### P1.12 — Account deletion, data export, data-subject requests, retention

**Objective:** users delete their account (email-confirmed, hidden immediately, purged within 30 days), export their personal data (machine-readable, within 7 days; delivered in minutes in practice), and submit other data-subject requests (restrict, object, correct). Retention jobs enforce §5.2.

**Requirements covered:**

| ID | How |
|---|---|
| PRF-08 | `POST /me/account/delete-request` (recent reauth) emails a confirmation link (`auth_tokens.purpose = account_delete`, 24 h). On confirm: `users.status = pending_deletion`, `profiles.deleted_at = now`, sessions revoked, search docs removed; a job `account.purge` is scheduled for **+7 days** [PROPOSED grace window for mistakes, within the 30-day limit; how deletion is cancelled is §13.3 Q-15] |
| PRF-08 (purge) | The purge job deletes: profile, profile entries, tags, skills links, avatar and media objects, posts and comments (hard delete), likes, follows, connections, saved opportunities, notifications, sessions and tokens. Projects: ownership transfers to the longest-standing admin, then editor, then member; if the user is the sole member the project is deleted [PROPOSED]. It **keeps** (pseudonymized `user_id` retained, PII removed): `moderation_actions`, `audit_events`, `reports` filed against the user, `consents` (legal record) [SRS "except records the law requires"]. The user row becomes `status = deleted` with email replaced by `deleted+<id>@invalid`, name cleared and password hash cleared |
| PRF-09 | `POST /me/data-export` (recent reauth) → job `privacy.export` builds a ZIP containing `data.json` (profile, entries, tags, posts, comments, likes, connections, follows, projects owned/joined, project updates, saved opportunities, notifications, consents, reports filed by the user) and their uploaded media files. Stored in the private bucket under `exports/`; the email holds a link to `GET /me/data-exports/:id/download` (auth, signed URL); expires after 7 days; the export is deleted by the retention job |
| §5.3 / LEG-01 | `POST /me/data-requests` `{ type: 'restrict' \| 'object' \| 'correct' \| 'access' \| 'other', details }` → `data_subject_requests` row; the admin console lists them with a 30-day due date (D-7) and status workflow; actions are audited. Access and erasure are covered by PRF-09 and PRF-08 automatically and are also logged as DSR rows |
| §5.2 | A nightly `retention.run` job: delete export files older than 7 days; delete `auth_tokens` older than 30 days; delete `outbox_events` dispatched > 30 days; hard-delete soft-deleted posts/comments > 30 days; closed opportunities older than 3 years → hard delete [SRS: kept 3 years]; moderation records and audit > 3 years → **not deleted automatically** until counsel confirms (flagged) [PROPOSED]. Messages (R2) and AI conversations (R3) rules are added in their phases |
| LEG-01 (hosting consent) | Sign-up includes a consent row `data_hosting` (explicit consent to EU hosting) with the Privacy Notice [BLOCKED BY DECISION D-1: proposed default] |

**Data model (migration `p1_12_privacy`):**

- `data_exports`: `id`, `user_id`, `status` enum `{ queued, running, ready, failed, expired }`, `storage_key?`, `requested_at`, `ready_at?`, `expires_at?`.
- `data_subject_requests`: `id`, `user_id?` (kept after deletion as a pseudonymous id), `type`, `details`, `status` enum `{ open, in_progress, completed, rejected }`, `due_at`, `handled_by?`, `resolution?`, `created_at`, `closed_at?`.
- `account_deletions`: `id`, `user_id`, `requested_at`, `confirmed_at?`, `purge_after`, `purged_at?`.

**API:**

| Method & path | Auth | Notes |
|---|---|---|
| `POST /me/account/delete-request` | auth + reauth | 202 and email |
| `POST /account/delete-confirm` `{ token }` | none (token) | Hides immediately |
| `POST /me/data-exports`; `GET /me/data-exports`; `GET /me/data-exports/:id/download` | auth + reauth (create) | One active export at a time (409) |
| `POST /me/data-requests`; `GET /me/data-requests` | auth | |
| `GET /admin/data-requests`; `PATCH /admin/data-requests/:id` | admin | Audited |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/privacy/{domain/{deletion-plan.ts, export-manifest.ts, retention-rules.ts}, application/{account-deletion.service.ts, data-export.service.ts, dsr.service.ts, ports.ts}, infrastructure/*, http/*, index.ts}` | new | The deletion plan is a declarative list of per-module `PersonalDataEraser` and `PersonalDataExporter` port implementations |
| `apps/api/src/modules/{profiles,content,network,projects,opportunities,notifications,identity}/privacy-adapter.ts` | new | Each module implements `erase(tx, userId)` and `export(userId)`, keeping knowledge of its tables inside the module |
| `apps/api/src/jobs/{account-purge.ts, data-export.ts, retention.ts}` | new | |
| `apps/web/src/features/settings/pages/{PrivacySettingsPage.tsx, DeleteAccountPage.tsx, DataExportPage.tsx, DataRequestsPage.tsx}`, `apps/web/src/features/auth/pages/DeleteConfirmPage.tsx` | new | |
| `apps/web/src/features/admin/privacy/pages/DataRequestsAdminPage.tsx` | new | |

**Ordered tasks:**

- [ ] **T1** Migration and domain retention rules (pure functions producing cutoff dates; unit tested).
- [ ] **T2** Port interfaces and module adapters (erase, export) for all R1 modules. A test asserts that every Prisma model with a user FK is covered by an adapter or an explicit "retained" list (`privacy/coverage.test.ts` reads Prisma DMMF). **This test guards every later phase.**
- [ ] **T3** Deletion request, confirm and purge job (idempotent, resumable per module).
- [ ] **T4** Export job (ZIP with `archiver` [PROPOSED dep]), email, download endpoint.
- [ ] **T5** DSR requests and the admin handling UI.
- [ ] **T6** Retention job.
- [ ] **T7** Web settings pages: explain consequences; reauth dialog; status of the export.

**Integration:** every later phase that adds a table with personal data **must** add erase and export adapters; the coverage test fails otherwise.

**Tests:**

- Integration:
  - [PRF-08] after confirm, profile → 404 for others immediately, sign-in impossible, search removed; after the purge job: no PII rows remain (coverage test + DB assertions), retained tables keep pseudonymous rows; a project with other members transfers ownership.
  - [PRF-09] the export contains the expected sections; another user cannot download it (404); it expires after 7 days.
  - [§5.3] a DSR is created and appears in the admin list with `due_at` = +30 days.
  - Retention: fake-clock tests per rule.
- E2E: `delete-account.spec.ts`.

**Definition of done:** the deletion coverage test passes; the export is downloadable; the retention job is scheduled.

**Dependencies and blockers:** P1.8, P1.11; D-1 for the hosting consent wording; D-7 DSR timeline (proposed 30 days).

---

### P1.13 — Admin metrics and platform settings

**Objective:** complete ADM-01 (platform settings) and deliver ADM-02 metrics for admins.

**Requirements covered:**

| ID | How |
|---|---|
| ADM-01 | `platform_settings` key/value with typed Zod schemas per key, editable by admins with reauth and audit. Initial keys [PROPOSED]: `legal.currentVersions` (read-only view of `legal_documents`), `opportunities.recheckDays` (30, used in R2), `moderation.urgentReasons` (`['scam_fraud']`), `support.scamGuidanceUrl`, `site.announcementBanner` |
| ADM-02 | `GET /admin/metrics?from=&to=&granularity=day\|week` returning: sign-ups (`users.created_at`); **activated users** [PROPOSED definition: verified + onboarding completed + at least one of (published project, accepted connection, post) within 14 days of sign-up; §13.3 Q-16]; WAU / MAU from `user_activity_days`; projects published (`published_at`); connections (accepted); opportunities saved; reports opened and closed (cases) |

**Data model (migration `p1_13_admin`):** `platform_settings`: `key` PK, `value` Json, `updated_by`, `updated_at`.

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/admin/{domain/settings-schema.ts, application/{settings.service.ts, metrics.query.ts}, infrastructure/prisma-metrics.query.ts, http/{settings.routes.ts, metrics.routes.ts}}` | new | Settings cached 30 s in Redis; metrics computed by aggregate queries (portable `groupBy`/count by date bucket; daily materialization job `metrics.daily` into `metrics_daily(day, metric, value)` [PROPOSED] keeps queries fast) |
| `apps/api/src/jobs/metrics-daily.ts` | new | |
| `apps/web/src/features/admin/metrics/pages/MetricsPage.tsx`, `apps/web/src/features/admin/settings/pages/SettingsPage.tsx` | new | Stat tiles + simple line charts (lightweight SVG components, no chart library [PROPOSED] to keep the admin chunk small) |

**Ordered tasks:**

- [ ] **T1** Migration (`platform_settings`, `metrics_daily`).
- [ ] **T2** Settings service with schemas, audit and cache.
- [ ] **T3** Metrics daily job and query endpoint; definitions in `docs/metrics.md`.
- [ ] **T4** Admin pages.

**Tests:**

- Integration:
  - [ADM-02] seeded data produces the expected counts per metric (each metric has a fixture test); members → 403.
  - [ADM-01] setting update requires admin + reauth, validates the schema and is audited.

**Definition of done:** the metrics page shows all eight metrics; settings are editable and audited.

**Dependencies and blockers:** P1.2, P1.8, P1.10, P1.11; ADM-02 "activated users" definition (Q-16; proposed default used).

---

### P1.14 — R1 quality, security and launch gate

**Objective:** prove the R1 non-functional requirements, harden security and pass the R1 acceptance gate.

**Requirements covered and tasks:**

- [ ] **T1 PERF-01:** Lighthouse CI on the preview with mobile emulation and throttled "Slow 3G" profile for `/` (landing), `/home` (feed, with a seeded signed-in session via a Lighthouse puppeteer script) and `/opportunities`. Assert LCP ≤ 3 s. Fixes as needed: route splitting, preload of the critical font subset (Noto Sans + Noto Sans Ethiopic subsets, `font-display: swap`), skeleton-first render, avoiding waterfalls (the feed request starts in the route loader), caching `GET /auth/session`.
- [ ] **T2 PERF-04:** size-limit ≤ 250 KB gzip for the initial JS (already in CI); verify lazy-loaded images and WebP served with `Cache-Control: public, max-age=31536000, immutable` for public objects.
- [ ] **T3 PERF-02, PERF-03, SCAL-01:**
  - Seed script `load/seed.ts`: 10,000 users, 3,000 projects, 200,000 posts, 500,000 likes, 1,000 opportunities, 50,000 connections.
  - k6 scenarios `load/{feed,search,profile,project,opportunities,auth}.js` at 1,000 virtual concurrent users with realistic think time. Thresholds: p95 API < 500 ms overall, p95 search < 2 s.
  - Run against a staging environment sized as planned for the pilot.
  - Record results in `docs/perf/r1-load-test.md`.
  - Fix with indexes, caching or query changes.
- [ ] **T4 SEC-01:** an authorization test inventory script `apps/api/test/authz-inventory.test.ts` lists every registered route (from the Express router stack) and fails if a route lacks an entry in `test/authz-matrix.ts` (expected status for anonymous, unverified, other member and role). Fill in all R1 routes.
- [ ] **T5 SEC-02:** gitleaks in CI (already); verify the production build contains no secrets: `grep` the build output for env values in CI against a canary secret.
- [ ] **T6 SEC-03:** configuration review checklist in `docs/security/sec-03.md`, with tests already in P1.1.
- [ ] **T7 SEC-04:** OWASP Top 10 test pass:
  - ZAP baseline scan against staging in CI (`zaproxy/action-baseline`) [PROPOSED].
  - Manual checks for IDOR (covered by T4), upload abuse (polyglot files, zip bombs for DOCX: limit the uncompressed size check to 50 MB), SSRF (no server-side URL fetching in R1), and open redirect (the auth `redirectTo` param must be a relative path).
- [ ] **T8 SEC-05:** a test that each policy in `rate-limit-policies.ts` is attached to the intended routes (route metadata) and returns 429.
- [ ] **T9 SEC-06, COM-01:** HTTPS enforced at the platform level, HSTS (helmet, 1 year, includeSubDomains; D-590), TLS ≥ 1.2 on Vercel, Render and R2 (document provider settings), DB and Redis connections over TLS (`sslmode=require`), provider encryption at rest documented in `docs/security/encryption.md`.
- [ ] **T10 SEC-07:** security workflow active; patch SLA documented (7 days for critical).
- [ ] **T11 SEC-08:** security review of access control, uploads and admin functions. Deliverable: `docs/security/r1-review.md` with findings fixed or accepted by the founder. [Performed by an external reviewer or a Claude Code `/security-review` + human sign-off.]
- [ ] **T12 PRIV-01:** data inventory `docs/privacy/data-inventory.md` generated from the Prisma schema (script) with purpose per field. Gender or other sensitive fields are not collected in R1 [PROPOSED; §13.3 Q-17]. IP addresses are hashed.
- [ ] **T13 PRIV-03:** incident response runbook `docs/runbooks/breach-response.md` (24 h assessment, notification steps per law, contact list); drill performed once before launch.
- [ ] **T14 AVL-01, AVL-02:** uptime monitor on `/api/v1/health` and the web; daily managed backups with 30-day retention; restore runbook `docs/runbooks/restore.md` + a restore test into a scratch DB (RPO < 24 h, RTO < 8 h measured); quarterly reminder.
- [ ] **T15 ACC-A-01:** axe on all R1 pages in E2E (already); manual screen-reader test (NVDA + TalkBack) of UC-01 and UC-04; keyboard-only run; 200% text zoom check. Results in `docs/a11y/r1.md`.
- [ ] **T16 USE-01:** usability test with ≥ 5 pilot users: profile + publish project under 10 minutes without help. Instrument with Plausible custom events (`signup_completed`, `onboarding_completed`, `project_published`) to measure time. Results in `docs/research/r1-usability.md`.
- [ ] **T17 L10N-01 (R1), UI-06:** Playwright run with the `en-XA` pseudo-locale on all R1 pages, no clipping (visual check + `scrollWidth <= clientWidth` assertions on key containers); Ethiopian calendar display verified on profile, project and opportunity dates.
- [ ] **T18 MNT-01, MNT-02:** CI checks, preview deployments and documented components (shadcn + a `docs/frontend/components.md` index); Sentry alerts configured for error spikes; log redaction verified (P1.1 test).
- [ ] **T19 LEG-03:** footer and help text "AyoungVest does not grant startup designation" (dropped by Sabona, D-690: no notice anywhere; the legal resources part stays for P2.10) with a link to the official StartupET platform (URL to be confirmed); no UI copy implies designation (copy review).
- [ ] **T20 LEG-04, LEG-05:** legal pages published in production; the curation guidance is in the curator form.
- [ ] **T21 SEO for public pages:** `GET /sitemap.xml` (API, proxied) listing public profiles, `public_summary` projects and open opportunities; `robots.txt` disallowing `/admin`, `/settings`.
- [ ] **T22 PORT-01 check:** CI job `portability` runs `prisma validate` on a generated copy of the schema with `provider = "mysql"` (script `scripts/check-mysql-schema.ts`) and fails on PostgreSQL-only constructs; a lint fails on raw SQL outside `*.pg.ts`.
- [ ] **T23 R1 acceptance gate:**
  - all P0 acceptance tests green (traceability §11 R1 rows marked done);
  - security review done (T11);
  - legal documents published (T20);
  - USE-01 met (T16);
  - **public launch additionally blocked by D-1 counsel confirmation (LEG-01)**.

**Definition of done:** all documents in `docs/` exist with results; all thresholds met or exceptions approved by the founder in writing.

**Dependencies and blockers:**

- All R1 phases.
- Staging environment (D-2).
- Pilot users for USE-01.
- Counsel for LEG-01.

---

## 6. R2 — Closed pilot (months 3–6)

R2 scope [SRS 7.4]: all P1 requirements:

- messaging;
- highlights;
- version history;
- opportunity alerts and organization submissions;
- mentors;
- resources;
- notification preferences;
- organizations;
- scam warnings;
- feature flags;
- Amharic.

Also from FD-5a: message and deadline notifications.

**Gate:** 40% of pilot users return monthly; no open critical security issues.

Every new R2 feature is behind a feature flag (P2.1) and starts **off** in production until it passes its phase gate.

### P2.1 — Feature flags

**Objective:** admins switch features on or off at runtime without a release. The server enforces flags and the web hides flagged UI.

**Requirements covered:**

- ADM-03.
- C-4 / LEG-02: investment-related features are permanently behind flags that need written legal approval to enable (FMEA mitigation).

**Data model (`p2_1_flags`):** `feature_flags`: `key` PK, `enabled` bool, `description`, `audience` Json default `{}` (optional allow-list of user ids or roles for pilots [PROPOSED]), `locked` bool (cannot be enabled from the UI; used for `investor_intros`, `payments`), `updated_by`, `updated_at`.

**Initial keys:** `messaging`, `message_attachments`, `scam_warnings`, `google_sign_in`, `highlights`, `sharing`, `project_versions`, `opportunity_alerts`, `opportunity_personalization`, `organizations`, `org_opportunity_submissions`, `sponsored_labels`, `mentors`, `resources`, `email_notifications`, `push_notifications`, `lang_am`; R3 and R4 add their own; `investor_intros` (locked), `payments` (locked).

**API:**

- `GET /flags`: public. Returns `{ key: enabled }` for the current actor, evaluating the audience.
- `GET /admin/flags`, `PUT /admin/flags/:key`: admin + reauth, audited. Locked flags → 409 `FLAG_LOCKED`; unlocking is via a migration only.

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/flags/{domain/flag.ts, application/flag.service.ts, infrastructure/prisma-flag.repository.ts, http/flags.routes.ts, index.ts}` | new | Service cached 15 s in Redis (pub/sub invalidation) |
| `apps/api/src/shared/http/middleware/require-flag.ts` | new | `requireFlag(key)` → 404 `FEATURE_DISABLED` |
| `apps/web/src/shared/flags/{useFlag.ts, FlagGate.tsx}` | new | Loaded with the session |
| `apps/web/src/app/nav/nav-items.ts` | existing | Items gain an optional `flag` |
| `apps/web/src/features/admin/flags/pages/FlagsPage.tsx` | new | |

**Tasks:**

- [ ] **T1** Migration and seed of the keys.
- [ ] **T2** Service, cache, middleware and the audience evaluation.
- [ ] **T3** Admin API, audited.
- [ ] **T4** Web hook and gate, plus the admin page.

**Tests:**

- [ADM-03] toggling takes effect within 15 s without a restart (integration with the cache);
- a disabled flag returns 404 on its routes;
- locked flag → 409;
- audit row written;
- a non-admin → 403.

**Definition of done:** all R2 routes added later use `requireFlag`.

**Dependencies and blockers:** R1.

---

### P2.2 — Notification preferences, email notifications, digests

**Objective:**

- Users choose a channel per notification type: in-app, email, push (mobile, active from R3) or off. They can also opt into a weekly email digest.
- Non-urgent emails are limited to one per user per day by grouping them into a daily digest.
- Every non-essential email has a one-click unsubscribe.

**Requirements covered:**

| ID | How |
|---|---|
| NOT-02 | `user_preferences.settings.notifications = { [type]: { inApp: bool, email: bool, push: bool } }` plus `weeklyDigest: bool`. Defaults per type in the registry [PROPOSED]: in-app on for all; email on for `connection.requested`, `project.join_requested`, `message.request` (R2) and deadline 1-day; push on for all (R3). "Off" = all three false |
| NOT-03 | Each type is classified `urgent` or `non_urgent` in the registry [PROPOSED]. **Urgent:** security and account emails (outside this system), moderation outcomes, opportunity deadline 1 day. **Non-urgent:** everything else. Non-urgent emails are never sent individually: the `email.daily-digest` job runs hourly, picks users whose local time is 08:00 [PROPOSED] and who have un-emailed non-urgent notifications with email enabled, and sends one digest. An `email_log` table enforces ≤ 1 non-urgent email per user per 24 h |
| Weekly digest | `email.weekly-digest` on Monday 08:00 local: a summary of activity, new opportunities matching the profile and saved deadlines. It counts as the non-urgent email of that day |
| COM-03 | `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers. A signed token (HMAC, no expiry, per user + category) → `POST /email/unsubscribe` sets the preference off without signing in. The footer link goes to the preferences page |

**Data model (`p2_2_notification_prefs`):**

- `email_log`: `id`, `user_id`, `kind` enum `{ urgent, digest_daily, digest_weekly }`, `notification_ids` Json, `sent_at`; index (`user_id`, `sent_at`).
- `notifications` gets `emailed_at?` and `pushed_at?`.
- Users get a `timezone` (IANA, default `Africa/Addis_Ababa`) [PROPOSED; needed for digest timing and days remaining].

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/modules/notifications/domain/{channels.ts, preferences.ts, urgency.ts}` | new | Resolve channels = registry defaults ⊕ user prefs |
| `apps/api/src/modules/notifications/application/{preference.service.ts, delivery.service.ts, digest.service.ts}` | new | `delivery.service` called after creating an in-app row: urgent + email enabled → enqueue an immediate email; non-urgent → leave for the digest; push → `PushSender` port (no-op adapter until P3.1) |
| `apps/api/src/modules/notifications/email/{digest-daily.ts, digest-weekly.ts, single.ts}` | new | Templates |
| `apps/api/src/modules/notifications/http/{preferences.routes.ts, unsubscribe.routes.ts}` | new | `GET/PUT /me/notification-preferences`, `POST /email/unsubscribe` |
| `apps/api/src/jobs/{email-daily-digest.ts, email-weekly-digest.ts}` | new | |
| `apps/web/src/features/settings/pages/NotificationSettingsPage.tsx`, `apps/web/src/features/email/pages/UnsubscribePage.tsx` | new | Matrix UI (type × channel) grouped by category; push column disabled with "Mobile app only" until R3 |

**Tasks:**

- [ ] **T1** Migration and registry urgency and defaults.
- [ ] **T2** Preference service and API with Zod validation of the matrix.
- [ ] **T3** Delivery service + urgent immediate email + `email_log`.
- [ ] **T4** Daily and weekly digest jobs (timezone aware, idempotent with `jobId = digest:<user>:<date>`).
- [ ] **T5** One-click unsubscribe (headers + endpoint + page).
- [ ] **T6** Web settings page and the unsubscribe page.
- [ ] **T7** Privacy adapters (export prefs, erase the email log).

**Tests:**

- [NOT-02] turning email off for a type means no email is ever sent for it; "off" means no in-app row is created either [PROPOSED].
- [NOT-03] 5 non-urgent notifications in a day → exactly one digest email; an urgent one still sends immediately; a weekly digest day sends no additional daily digest.
- [COM-03] headers present on non-essential mail and absent on verification/reset; an unsubscribe token for user A cannot modify user B (signature check).
- Timezone: a user in UTC+3 receives the digest at 08:00 local (fake clock).

**Definition of done:** preferences honoured across all existing R1 notification types; digests verified in Mailpit.

**Dependencies and blockers:** P2.1; production email domain authentication (M0.4 T2).

---

### P2.3 — Realtime gateway and direct messaging

**Objective:**

- Members exchange 1:1 direct messages in real time.
- A message to a non-connection becomes a message request: the recipient can accept, ignore or block, and the sender cannot send a second message until it is accepted.
- New message requests are limited to 10 per member per day.
- Notifications are delivered in real time too (COM-02), with polling fallback.
- Messages are reportable.

**Requirements covered:**

| ID | How |
|---|---|
| NET-10 | `conversations` (kind `direct`, unique `pair_key`). Connected pair → `status = active`. Not connected → `status = request`, `requested_by`; while `request`, the requester may have at most **1** message in it (409 `AWAITING_ACCEPTANCE`). The recipient can accept (→ active), ignore (→ `ignored`: hidden from the recipient's inbox, the sender still sees "sent", no notification [PROPOSED mirror of NET-02]) or block (TRS-02 block + conversation hidden). Delivery is real time via Socket.IO room `user:<id>` |
| NET-12 | Creating a conversation in `request` status is counted in `message_request_log`; ≥ 10 in the last 24 h → 429 `MESSAGE_REQUEST_DAILY_LIMIT` |
| ACC-03 | `requireVerified` to send messages |
| TRS-01 / TRS-02 | `message` report target adapter (the snapshot includes the reported message only, plus up to 5 surrounding messages visible to moderators [PROPOSED, needed for context; documented in the Privacy Notice]). Blocks prevent sending (404) and hide conversations |
| NOT-01 (R2) | Notification types `message.received` (grouped per conversation; not created if the recipient is viewing the conversation (socket presence) [PROPOSED]) and `message.request` |
| COM-02 | Socket.IO over WSS with the long-polling transport fallback (built into Socket.IO). If the socket is disconnected, the web falls back to TanStack Query polling every 30 s on the conversation and notifications |
| §5.2 | Messages are kept until both parties delete the conversation or their accounts. Per-member `deleted_at` hides the conversation; when both have deleted, a job hard-deletes the messages and attachments |
| MNT-02 | Message bodies are never logged (redaction path for `/messages` routes and socket payloads) |

**Data model (`p2_3_messaging`):**

- `conversations`: `id`, `kind` enum `{ direct }`, `pair_key` UNIQUE, `status` enum `{ request, active, ignored }`, `requested_by?`, `created_at`, `last_message_at`.
- `conversation_members`: `conversation_id`, `user_id`, `last_read_message_id?`, `last_read_at?`, `deleted_at?`, `muted` bool, PK (both).
- `messages`: `id`, `conversation_id`, `sender_id`, `body ≤ 5000` [PROPOSED], `risk_flags` Json default `[]` (P2.4), `moderation_status`, `created_at`, `edited_at?` (no editing in R2 [PROPOSED]), `deleted_at?`; index (`conversation_id`, `created_at`).
- `message_request_log`: `id`, `sender_id`, `created_at`.

**API and socket:**

| Method & path | Auth | Notes |
|---|---|---|
| `GET /conversations?folder=inbox\|requests&cursor=` | auth + flag `messaging` | Inbox = active; requests = incoming `request` status |
| `POST /conversations` `{ recipientId, body }` | verified + CSRF + flag | Creates or gets the conversation and sends the first message |
| `GET /conversations/:id/messages?cursor=` | member of the conversation | Newest page first |
| `POST /conversations/:id/messages` `{ body, clientId }` | member + CSRF + `message` limit | `clientId` for idempotency (used by the offline queue in P3.1) |
| `POST /conversations/:id/accept`, `/ignore`; `DELETE /conversations/:id` (delete for me) | recipient / member | |
| `POST /conversations/:id/read` `{ messageId }` | member | Read status (P2.4 displays it) |
| Socket `connect` | Session cookie validated on handshake (same session store) + origin check | Joins `user:<id>` |
| Events server→client | `message:new { conversationId, message }`, `conversation:updated`, `notification:new`, `notification:count` | |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/api/src/realtime/{gateway.ts, auth.ts, rooms.ts}` | new | Socket.IO server attached in `main.ts`, Redis adapter, `RealtimePublisher` port implementation (`publishToUser(userId, event, payload)`) |
| `apps/api/src/shared/application/ports.ts` | existing | Add the `RealtimePublisher` port |
| `apps/api/src/modules/messaging/{domain/{conversation.ts, message-request-rules.ts, messaging.policy.ts}, application/{conversation.service.ts, message.service.ts, ports.ts}, infrastructure/*, http/{conversations.routes.ts}, notifications.ts, moderation-adapter.ts, privacy-adapter.ts, index.ts}` | new | |
| `apps/api/src/modules/notifications/application/notification.service.ts` | existing | After create → `RealtimePublisher.publishToUser('notification:new')` |
| `apps/api/src/jobs/purge-deleted-conversations.ts` | new | |
| `apps/web/src/shared/realtime/{socket.ts, useRealtime.ts}` | new | Connects when authed; updates the Query cache; exposes `connected` for polling fallback |
| `apps/web/src/features/messaging/{pages/MessagesPage.tsx (list + thread split view on desktop, stacked on mobile), pages/MessageRequestsPage.tsx, components/{ConversationList, Thread, Composer, RequestActions, MessageBubble}.tsx, api.ts, hooks.ts}` | new | |
| `apps/web/src/features/profile/components/ProfileHeader.tsx` | existing | "Message" button (flag-gated) |
| `vercel.json` | existing | Rewrite `/socket.io/*` (verify WebSocket support through the proxy; otherwise connect directly to `api.<domain>`, §1.6) |

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Domain rules: a request accepts a single message; the daily limit; block and connection checks; unit tests.
- [ ] **T3** Realtime gateway with session authentication and the Redis adapter; integration test with `socket.io-client` (two instances via the Redis adapter receive the cross-node event).
- [ ] **T4** Conversation and message services, `clientId` idempotency (UNIQUE (`sender_id`, `client_id`)).
- [ ] **T5** Notifications + realtime fan-out; presence-based suppression.
- [ ] **T6** Moderation adapter (enable the `message` target in reports), privacy adapter (export own messages; erase = delete own messages' bodies → "Message deleted" for the other party [PROPOSED]) and the purge job.
- [ ] **T7** Web messaging UI, request actions, realtime hook and polling fallback.
- [ ] **T8** Enable the `notification:new` realtime update in the bell (replaces 60 s polling while connected).

**Tests:**

- Integration:
  - [NET-10] SRS scenario Hana → Dawit (not connected): Dawit sees it under requests; Hana's second message → 409 until Dawit accepts; ignore → Hana not notified; block → Hana's send → 404. Connected pair → active immediately; a non-member cannot read a conversation (404).
  - [NET-12] the 11th new request in 24 h → 429.
  - [COM-02] a socket client receives `message:new` within 1 s; with sockets disabled, polling picks it up.
  - Report a message (UC-08 message variant: scam report → urgent → suspend → audit).
  - Logs contain no message body (log capture).
- E2E: `messaging.spec.ts` (two browser contexts), `scam-report-message.spec.ts`.

**Definition of done:** the SRS messaging scenario and the UC-08 message variant pass; the flag is enabled for pilot users.

**Dependencies and blockers:** P2.1, P2.2.

---

### P2.4 — Message attachments, read status, scam warnings

**Objective:**

- Messages support links and file attachments up to 10 MB, and show read status.
- Posts and messages that mention payments, "guaranteed funding" or requests for money show a warning linking to scam-safety guidance.

**Requirements covered:**

| ID | How |
|---|---|
| NET-11 | `POST /conversations/:id/attachments` (multipart ≤ 10 MB, allow-list: images, PDF, DOCX, XLSX, PPTX, TXT, CSV; no ZIP or executables [PROPOSED]) → `attachments` row (private bucket), then sent with the message `attachmentIds[]` (≤ 5 per message [PROPOSED]). Download through `GET /attachments/:id/url` (members of the conversation only, 10-minute signed URL). Read status: the sender sees "Seen" when the recipient's `last_read_message_id` ≥ the message id. Links are auto-linked client-side |
| TRS-07 | `scamSignals.detect(text, locale) → RiskFlag[]` (pure, in `packages/shared/src/safety/scam-signals.ts` so the web can preview it): curated phrase and regex lists (English + Amharic) for payments, money requests, fees for funding, "guaranteed funding/investment", mobile-money and bank-transfer requests, crypto. Applied on create and edit of posts, comments, project text fields (PRJ-15 support) and messages. Stored in `risk_flags`. The UI renders `ScamWarning` next to flagged items with a link to the guidance page (`platform_settings.support.scamGuidanceUrl`). Flagged items are **not** blocked [SRS: warnings only]. Optionally, an auto-opened low-priority moderation case for project fields mentioning valuations or share offers [PROPOSED] |

**Data model (`p2_4_attachments_risk`):**

- `attachments`: `id`, `message_id?`, `uploader_id`, `conversation_id`, `storage_key`, `filename`, `mime`, `size_bytes`, `created_at`.
- `risk_flags` Json is added to `posts`, `comments` and `project_updates` (`messages` already has it).
- `projects.risk_flags`.

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `packages/shared/src/safety/{scam-signals.ts, phrases.en.ts, phrases.am.ts}` | new | Phrase lists maintained in code; reviewed by moderators |
| `apps/api/src/modules/messaging/application/attachment.service.ts`, `http/attachments.routes.ts` | new | |
| `apps/api/src/modules/{content,projects,messaging}/application/*.service.ts` | existing | Call `scamSignals.detect` on write |
| `apps/web/src/shared/components/ScamWarning.tsx` | new | |
| `apps/web/src/features/messaging/components/{AttachmentPicker, AttachmentChip, ReadReceipt}.tsx` | new | |
| `apps/web/src/content/help/scam-safety.md` | new | Guidance page (content from the founder) |

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Attachment upload and download with authorization.
- [ ] **T3** Read status: the read endpoint and the realtime `conversation:read` event.
- [ ] **T4** Scam-signal detector with tests on a fixture corpus (≥ 50 positive and ≥ 50 negative examples in English and Amharic).
- [ ] **T5** Apply the detector in services and re-scan existing content once (migration job).
- [ ] **T6** Web UI.
- [ ] **T7** Privacy adapters for attachments.

**Tests:**

- [NET-11] an 11 MB file → 413; an EXE → 415; a third party cannot get the signed URL (404); the 6th attachment → 422; read status updates live.
- [TRS-07] "Send 5,000 ETB to guarantee your funding" → flagged; "We received grant funding" → not flagged; the warning is rendered in the post and the message; corpus precision ≥ 0.9 on the fixture [PROPOSED target].

**Definition of done:** the attachments and warning flags are enabled for the pilot.

**Dependencies and blockers:** P2.3; guidance page content.

---

### P2.5 — Google sign-in

**Objective:** users can optionally sign up or sign in with Google.

**Requirements covered:** ACC-06; SI-01 (FD: in-house auth).

**Design:**

- OIDC authorization code flow with PKCE and state/nonce stored in a short-lived signed cookie, using `openid-client`.
- `GET /auth/google/start?redirectTo=` → Google.
- `GET /auth/google/callback` processes the response:
  - Existing `oauth_accounts` (`provider = google`, `subject`) → sign in.
  - Otherwise, if a user with the same **verified** Google email exists → link the account (Google emails with `email_verified = true` count as verified) [PROPOSED; §13.3 Q-18].
  - Otherwise create a user with `email_verified_at = now`. A brand-new user is redirected to a legal-acceptance step (TRS-08) before the session becomes active: the session is created with `pending_legal = true` and every route except `/auth/legal-accept` returns 403 `LEGAL_ACCEPTANCE_REQUIRED`.
- Users without a password can set one in settings.

**Data model (`p2_5_oauth`):**

- `oauth_accounts`: `id`, `user_id`, `provider`, `subject`, `email`, `created_at`, UNIQUE (`provider`, `subject`).
- `sessions.pending_legal` bool.

**Files:**

- `apps/api/src/modules/identity/{application/oauth.service.ts, infrastructure/google-oidc.client.ts, http/oauth.routes.ts}`
- `apps/web/src/features/auth/components/GoogleButton.tsx`
- `pages/LegalAcceptPage.tsx`

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** OIDC client adapter behind an `OAuthProvider` port (Google adapter; fake in tests).
- [ ] **T3** The service linking rules and the pending-legal gate.
- [ ] **T4** Routes and web button (flag `google_sign_in`).
- [ ] **T5** Set-password flow.
- [ ] **T6** Privacy adapter.

**Tests:**

- With the fake provider: new user → legal step → active; existing verified email → linked; an unverified Google email matching an existing account → not linked, 409 `EMAIL_TAKEN` with a sign-in hint [PROPOSED]; state mismatch → 400; suspended user → 403.
- E2E with the fake provider in the test env.

**Definition of done:** Google sign-in works on staging with real Google credentials.

**Dependencies and blockers:** P2.1; a Google Cloud OAuth client (founder). Capacitor handling is in P3.1 (§13.3 Q-3).

---

### P2.6 — Profile highlights, sharing, project version history

**Requirements covered and design:**

| ID | How |
|---|---|
| PRF-04 | `highlights`: `id`, `profile_id`, `target_type` enum `{ project, post, publication, media }`, `target_id`, `position`, UNIQUE (`profile_id`, `target_type`, `target_id`). Max 5 (409 `HIGHLIGHT_LIMIT`). Targets must belong to or involve the user (own posts, own publications, projects they are a member of; `media` = an uploaded image or document via a new `profile_media` table [PROPOSED: `id`, `profile_id`, `storage_key`, `kind`, `caption`]). Rendering respects the target's visibility for the viewer (a private project highlight is hidden from others). Endpoints: `GET/POST/DELETE/PUT order /me/highlights` |
| NET-08 | `posts.shared_post_id?` and `shared_project_id?`, with `body` as the comment (optional, ≤ 3000 [PROPOSED]). Allowed only if the actor can view the target; the share renders the target snapshot live and shows "Content unavailable" if the target becomes invisible. Notification `share.created` to the original author (in-app, non-urgent) [PROPOSED]. Endpoint: `POST /posts` with `sharedPostId` or `sharedProjectId` |
| PRJ-13 | **Superseded by D-010 (§13.4): reuse P1.6 `project_revisions`; P2.6 adds the read API, history UI and redaction only.** Original proposal: `project_versions`: `id`, `project_id`, `editor_id`, `snapshot` Json (all editable project fields + tags + links), `changed_fields` Json, `created_at`. Written in `ProjectService.update` and `publish` in the same tx. Autosave writes **coalesce**: a new version is created only if > 10 minutes have passed since the last version by the same editor; otherwise the last one is updated [PROPOSED, avoids 120 versions/hour]. `GET /projects/:id/versions` and `GET /projects/:id/versions/:vid` are visible to team members only. Restore is not required [SRS] → not implemented |

**Files:**

- `apps/api/src/modules/profiles/{application/highlight.service.ts, http/highlights.routes.ts}`
- `apps/api/src/modules/content/application/post.service.ts` (existing: share)
- `apps/api/src/modules/projects/{application/project-version.service.ts, http/versions.routes.ts}`
- Web: `features/profile/components/{HighlightsStrip, HighlightPicker}.tsx`, `features/feed/components/{ShareDialog, SharedContentCard}.tsx`, `features/projects/pages/ProjectHistoryPage.tsx` (side-by-side changed fields).
- Migrations: `p2_6_highlights_share_versions`.
- Privacy adapters for the new tables.
- Flags: `highlights`, `sharing`, `project_versions`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Highlights service + policy.
- [ ] **T3** Share support in the post service and the feed card.
- [ ] **T4** Version capture with coalescing.
- [ ] **T5** Web UI.
- [ ] **T6** Privacy and moderation adapters (shared posts are reportable like posts).

**Tests:**

- [PRF-04] the 6th highlight → 409; reorder; another user's post → 422; a private project highlight is not shown to outsiders.
- [NET-08] share a visible post → appears in followers' feeds with the comment; share an invisible project → 404; the target later hidden → "Content unavailable".
- [PRJ-13] edits create versions with timestamps; an outsider → 404; coalescing within 10 minutes.

**Definition of done:** the three flags are enabled for the pilot.

**Dependencies and blockers:** P2.1.

---

### P2.7 — Opportunity freshness, personalization, deadline alerts

| ID | How |
|---|---|
| OPP-08 | Daily job `opportunities.stale-check`: open listings with `last_checked_at < now - recheckDays` (setting, default 30) → one notification per curator (type `curation.stale_listings`, with the count and a link to `CurationListPage?stale=true`). Included in the curator email digest |
| OPP-09 | `GET /opportunities?personalized=true` (default for signed-in users when flag `opportunity_personalization` is on): pre-filter by the user's `country_code` (matches the listing country, `global` or a region containing the country), sectors (profile `sector` + `interest` tags) and stages (stages of projects the user is a member of; if none, no stage filter). The UI shows the active pre-filter chips and a visible **"Show all"** toggle that sets `personalized=false` (persisted in a URL param) |
| OPP-10 | Hourly job `opportunities.deadline-reminders`: for each saved, open, non-rolling listing where `deadline_at - now` crosses 7 days or 1 day (computed in the user's timezone at a daily-precision boundary), create notification `opportunity.deadline_7d` (non-urgent) or `opportunity.deadline_1d` (urgent). Deduplicated by `opportunity_reminders(user_id, opportunity_id, kind)` UNIQUE. Email and push per NOT-02 preferences |
| NOT-01 (R2) | Deadline notifications are now active (FD-5a) |
| UC-04 | Completed: receive the deadline reminder |

**Data model (`p2_7_opportunity_alerts`):** `opportunity_reminders`: `user_id`, `opportunity_id`, `kind` enum `{ d7, d1 }`, `sent_at`, PK (three).

**Files:**

- `apps/api/src/jobs/{opportunity-stale-check.ts, opportunity-deadline-reminders.ts}`
- `apps/api/src/modules/opportunities/application/{personalization.ts, reminder.service.ts}`
- Web: `features/opportunities/components/{PersonalizedFilterBar, ShowAllToggle}.tsx`
- Notification registry types added.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Personalization filter builder (pure function from profile → filter), with unit tests.
- [ ] **T3** Query support and the UI toggle.
- [ ] **T4** Reminder job with timezone and dedup.
- [ ] **T5** Stale-check job.
- [ ] **T6** Notification types, templates and preference defaults.

**Tests:**

- [OPP-08] a listing last checked 31 days ago → curators notified once per day, members not.
- [OPP-09] an Ethiopian agritech user sees ET/global/Africa agritech listings; "Show all" returns everything.
- [OPP-10] a saved listing at 7 d and 1 d → exactly one notification each (job run hourly in a fake-clock loop over 10 days); a closed listing gets none; email respects the preference; the 1-day reminder is urgent (immediate email if enabled).
- E2E: UC-04 complete.

**Definition of done:** UC-04 passes end to end.

**Dependencies and blockers:** P2.2.

---

### P2.8 — Organizations, organization opportunity submissions, sponsored labels

| ID | How |
|---|---|
| ORG-01 | A verified member creates an organization (`name`, `type` ∈ {`hub`, `company`, `university`, `ngo`, `government_program`, `investor_firm`} [SRS 1.5], `description`, sectors, location, `website`, logo (avatar pipeline, ≤ 300 KB)). The creator becomes `admin` in `organization_members`. Admins invite other members as admins (`organization_members.status = invited` → accept) and remove them (the last admin cannot leave) |
| ORG-02 | The organization page shows: opportunities (`opportunities.organization_id`), challenges (P3.3 adds), projects (`organization_projects` link [PROPOSED]: projects affiliated by their owner, approved by an org admin), members (`organization_members` status active, with role). Followable (NET-04 organization target enabled) |
| OPP-11 | Org admins of a **verified organization** submit opportunities via `POST /organizations/:id/opportunity-submissions` (same OPP-01 schema minus `verification_status`) → `opportunities.status = draft`, `submission_state = pending_review`, `submitted_by_org_id`. It appears in the curator queue; the curator approves (→ open, `verification_status = verified`) or rejects with a reason (notification to the submitters). Organization verification in R2 = `organizations.verified_at` set by a platform admin (audited) [PROPOSED: the badge display waits for PRF-10 in R3; §13.3 Q-19] |
| TRS-09 | `is_sponsored` bool on `opportunities` and `posts` [PROPOSED: the content types that can be paid for; challenges get it in P3.3]. Only admins can set it in R2 (audited); P3.7 sets it automatically for paid listings. Every surface that renders those items shows a "Sponsored" label (component `SponsoredLabel`); a mapper test asserts `isSponsored` is always present in the DTOs |
| TRS-01 | `organization` report target adapter |
| NET-04 | Organization follows enabled (removes the R1 422) |

**Data model (`p2_8_organizations`):**

- `organizations`: `id`, `name`, `slug` UNIQUE, `type`, `description`, `country_code`, `city`, `website`, `logo_key`, `verified_at?`, `verified_by?`, `moderation_status`, `followers_count`, `created_by`, timestamps.
- `organization_tags` (`sector`).
- `organization_members`: `organization_id`, `user_id`, `role` enum `{ admin, member }`, `status` enum `{ invited, active }`, `invited_by`, timestamps, PK (both).
- `organization_projects`: `organization_id`, `project_id`, `status` enum `{ pending, approved }`, PK (both).
- `opportunities`: FK `organization_id`, `submission_state` enum `{ none, pending_review, approved, rejected }`, `submitted_by_org_id?`, `review_note?`, `is_sponsored`.
- `posts.is_sponsored`.

**Files:**

- `apps/api/src/modules/organizations/{domain/{organization.ts, org.policy.ts}, application/{organization.service.ts, org-members.service.ts, org-submission.service.ts}, infrastructure/*, http/{organizations.routes.ts, org-submissions.routes.ts}, moderation-adapter.ts, privacy-adapter.ts, index.ts}`
- `apps/api/src/modules/admin/http/org-verification.routes.ts`
- `apps/api/src/modules/network/application/follow.service.ts` (existing: enable organizations)
- Web: `features/organizations/{pages/{OrganizationPage, OrganizationCreatePage, OrganizationSettingsPage, OrgSubmitOpportunityPage}.tsx, components/*}`, `features/admin/curation/pages/SubmissionsQueuePage.tsx`, `shared/components/SponsoredLabel.tsx`
- Search indexing of organizations (entity_type `organization`) [PROPOSED].

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Organization service + policy + member invitations.
- [ ] **T3** Organization page aggregation endpoint (`GET /organizations/:id` with sections paginated separately).
- [ ] **T4** Admin verification endpoint (audited).
- [ ] **T5** Submission flow + curator queue + notifications.
- [ ] **T6** Sponsored flag (admin-only setter) + label in all renderers.
- [ ] **T7** Org follow, report adapter, privacy adapter.
- [ ] **T8** Web.

**Tests:**

- [ORG-01] an unverified member → 403; invite → accept → admin rights; the last admin cannot leave.
- [ORG-02] the page lists only open opportunities, approved projects and active members.
- [OPP-11] an unverified org → 403 `ORG_NOT_VERIFIED`; a submission is not visible publicly until approved; reject notifies with the reason; approval is audited.
- [TRS-09] a sponsored listing shows the label in the list, detail, feed and saved list (E2E).
- Org report → moderation queue.
- E2E: UC-07.

**Definition of done:** UC-07 passes.

**Dependencies and blockers:** P2.1; the organization verification process (founder, non-blocking for code).

---

### P2.9 — Mentors and mentorship requests

| ID | How |
|---|---|
| SUP-01 | `PUT /me/mentor-profile` `{ expertise: code[], sectors: code[], languages: code[], monthlyHours: 1–40, accepting: bool }`. Expertise vocab = `canHelpWith` codes [PROPOSED]. The mentor directory `GET /mentors?expertise=&sector=&language=` lists only accepting mentors with capacity |
| SUP-02 | `POST /mentorship-requests` `{ mentorId, goal ≤ 1000, preferredFormat ∈ {video_call, phone, in_person, chat}, projectId? }` (verified). Notifies the mentor. The mentor can accept, decline (with an optional note) or **propose a time** (`proposedTimes[]` ≤ 3 date-times); the builder confirms one → `scheduled_at`. **Capacity [PROPOSED; §13.3 Q-20]:** each accepted request reserves `estimated_hours` (default 1, mentor-editable) in the calendar month of `scheduled_at` (or the acceptance month). If the reserved hours ≥ `monthlyHours`, the mentor is "at capacity": hidden from the directory, and new requests are rejected with 409 `MENTOR_AT_CAPACITY` |
| UC-06 | End to end |
| UI-01 | "Mentors" nav item appears (flag `mentors`) |

**Data model (`p2_9_mentors`):**

- `mentors`: `user_id` PK, `monthly_hours`, `accepting`, timestamps.
- `mentor_tags`: `user_id`, `kind` enum `{ expertise, sector, language }`, `code`, PK (three).
- `mentorship_requests`: `id`, `builder_id`, `mentor_id`, `project_id?`, `goal`, `preferred_format`, `status` enum `{ pending, time_proposed, scheduled, declined, cancelled, completed }`, `proposed_times` Json, `scheduled_at?`, `estimated_hours` default 1, `mentor_note?`, timestamps.

**Files:**

- `apps/api/src/modules/mentorship/{domain/{mentor.ts, capacity.ts, request-state.ts}, application/{mentor.service.ts, mentorship-request.service.ts}, infrastructure/*, http/*, notifications.ts, privacy-adapter.ts, index.ts}`
- Web: `features/mentors/{pages/{MentorsDirectoryPage, MentorProfileSetupPage, MentorshipRequestsPage}.tsx, components/{RequestMentorDialog, ProposeTimeDialog, RequestCard}.tsx}`
- Notification types `mentorship.requested`, `.time_proposed`, `.accepted` / `.scheduled`, `.declined`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Capacity domain (pure, tests at the boundary).
- [ ] **T3** Services + state machine.
- [ ] **T4** Directory query.
- [ ] **T5** Notifications.
- [ ] **T6** Web.
- [ ] **T7** Privacy adapters. Mentorship requests are not a reportable target type: TRS-01 does not list them, and abuse is reported on the sender's profile or messages.

**Tests:**

- [SUP-01] the mentor profile is validated and appears in the directory.
- [SUP-02] request → mentor notified → propose time → builder confirms → scheduled; a mentor at capacity → 409 and hidden; a blocked builder → 404.
- E2E: UC-06.

**Definition of done:** UC-06 passes.

**Dependencies and blockers:** P2.2.

---

### P2.10 — Resource library

| ID | How |
|---|---|
| SUP-03 | Curators and admins manage `resources`: `id`, `title`, `kind` enum `{ guide, template, checklist }`, `topic` enum (vocab `resourceTopics`: `validation`, `business_model`, `finance_basics`, `legal_setup`, `ip`, `pitching` [SRS list]), `body_md?` (sanitized Markdown rendering, no raw HTML), `file_key?` (template download, private bucket via signed URL, or public bucket if public [PROPOSED: public]), `source_name`, `source_url`, `last_reviewed_at` (required), `locale`, `status` enum `{ draft, published }`, timestamps. Checklists: `checklist_items` Json (array of strings) with per-user progress `resource_checklist_progress(user_id, resource_id, checked_indexes Json)` [PROPOSED]. Public listing `GET /resources?topic=&kind=&locale=`, detail page showing "Source" and "Last reviewed" |
| LEG-03 | The legal setup resources link to official sources (StartupET for designation) |

**Files:**

- `apps/api/src/modules/resources/{domain, application/resource.service.ts, infrastructure, http/{resources.routes.ts, curation-resources.routes.ts}, privacy-adapter.ts}`
- Web: `features/resources/{pages/{ResourcesPage, ResourcePage}.tsx, components/{ChecklistView, ResourceCard}.tsx}`, `features/admin/curation/pages/ResourcesAdminPage.tsx`
- `react-markdown` (no `rehype-raw`) [PROPOSED dep; also reused in R3].

**Tasks:**

- [ ] **T1** Migration and vocab.
- [ ] **T2** Service with curator authorization and audit.
- [ ] **T3** Public endpoints.
- [ ] **T4** Checklist progress.
- [ ] **T5** Web pages.
- [ ] **T6** Seed the initial resources (content from the founder).

**Tests:**

- [SUP-03] publishing requires a source and `last_reviewed_at`; a member cannot create; Markdown with `<script>` renders as text; checklist progress is per user.

**Definition of done:** resources for all six topics are published in staging.

**Dependencies and blockers:** P2.1; resource content (founder).

---

### P2.11 — Amharic localization

**Requirements covered:** L10N-01 (Amharic at R2); UI-06 (Ethiopic script); §7.2.

**Tasks:**

- [ ] **T1** Extract the translation inventory: script `scripts/i18n-report.ts` lists the keys per namespace, missing translations and unused keys; it runs in CI and fails if `am` is missing keys for enabled namespaces once `lang_am` is enabled.
- [ ] **T2** Create `packages/shared/locales/am/*.json`. Translation is done by native speakers (founder-arranged), with the review recorded in `docs/l10n/am-review.md`. Translate the email templates too.
- [ ] **T3** Enable `am` in the language switcher (flag `lang_am`). The user's `locale` is used for emails and notifications. The API negotiates `Accept-Language` for visitors.
- [ ] **T4** Font: Noto Sans Ethiopic subset loaded only when `am` is active or Ethiopic text is present (`unicode-range`).
- [ ] **T5** Number formatting with `Intl.NumberFormat('am-ET')`; the Ethiopian calendar is the default when the locale is `am` [PROPOSED], and the user can still change it.
- [ ] **T6** Pluralization and interpolation checks.
- [ ] **T7** Playwright runs the full suite with `locale=am` on the mobile project.
- [ ] **T8** Search check: Amharic tokens in profiles, projects and opportunities are found (tests exist since P1.9; extend them with real Amharic samples).
- [ ] **T9** Scam-signal Amharic phrases reviewed (P2.4).

**Definition of done:**

- 100% key coverage for the R1 and R2 namespaces.
- Native-speaker review signed off.
- E2E is green in `am`.

**Dependencies and blockers:** all R2 UI phases; native-speaker translators.

---

### P2.12 — R2 quality gate

- [ ] **T1** Re-run the P1.14 performance, accessibility and security checks for the new surfaces (messaging, organizations, mentors). Add the k6 messaging scenario: 1,000 connected sockets with a message fan-out p95 < 1 s.
- [ ] **T2** Extend the authorization inventory (P1.14 T4) to all R2 routes and socket events.
- [ ] **T3** Product metrics for the gate: the monthly returning-user rate (MAU/registered pilot users, from `user_activity_days`) is added to the admin metrics page. Target ≥ 40% [SRS gate].
- [ ] **T4** Close all critical and high security findings; dependency scan clean.
- [ ] **T5** Enable the R2 flags for all pilot users after the gate.

---

## 7. R3 — Ecosystem (months 6–12)

R3 scope [SRS 7.4]: all P2 requirements:

- AI Mentor;
- opportunity import and application tracker;
- Lab;
- challenges;
- organization reports and payments;
- verification badges;
- Android and iOS apps;
- Afaan Oromoo.

**Gate:** AI-Q-01 met; app store approval. *(Refined by D-103: split into Gate R3-A (beta readiness) and Gate R3-B (release) — see `docs/slices/P3.16/`.)*

### P3.1 — Android and iOS apps (Capacitor): push, deep links, camera, offline

**Requirements covered:**

| ID | How |
|---|---|
| MOB-01 | Capacitor 7 project inside `apps/web` (`capacitor.config.ts`, `android/`, `ios/`), built from the same Vite build (`npm run build && npx cap sync`). Feature parity is verified by a manual parity checklist `docs/mobile/parity-checklist.md`, generated from the route list, plus a small Maestro smoke flow (`apps/web/mobile-e2e/*.yaml`) on an emulator in CI [PROPOSED]. The full Playwright suite already covers the shared web code at mobile viewports |
| MOB-02 | **Push:** `@capacitor/push-notifications` with FCM for Android and iOS (APNs key uploaded to Firebase). `push_devices` table; `PushSender` FCM adapter (`firebase-admin`) replaces the no-op from P2.2; invalid tokens are pruned. **Deep links:** Android App Links (`/.well-known/assetlinks.json`) and iOS Universal Links (`/.well-known/apple-app-site-association`) served by Vercel, for `/u/:id`, `/projects/:id`, `/opportunities/:id`; `@capacitor/app` `appUrlOpen` → router navigate. **Camera and gallery:** `@capacitor/camera` used by the `AvatarUploader`, `MediaManager` and composer when `Capacitor.isNativePlatform()`. **Safe areas:** CSS `env(safe-area-inset-*)` in the layouts, `@capacitor/status-bar` |
| MOB-03 | **Cache:** TanStack Query persistence (`@tanstack/query-async-storage-persister` + IndexedDB via `idb-keyval`) for the feed (first 2 pages), own profile and saved opportunities; shown with an "Offline — showing saved content" banner (`@capacitor/network` / `navigator.onLine`). **Outbox:** `shared/offline/outbox.ts` stores queued `POST /posts` and `POST /conversations/:id/messages` with `clientId` in IndexedDB and replays them on reconnect. The API already dedupes `clientId` for messages (P2.3); add `client_id` UNIQUE (`author_id`, `client_id`) to posts (migration `p3_1_post_client_id`). Media in queued posts are uploaded on replay |
| MOB-04 | In-app account deletion (P1.12 flow reachable in Settings, required by both stores); UGC moderation (report and block present since R1); AI disclosures (P3.10 label + consent); Data Safety form (Play) and privacy nutrition labels (Apple) prepared from the data inventory (P1.14 T12) |
| MOB-05 | Android release built as an AAB; CI workflow `mobile.yml` builds the release APK and fails if it exceeds 30 MB. Keep the native plugin set minimal |
| §1.6 / Q-3 | Session cookies in the native app: use `CapacitorHttp` (patches fetch, native cookie store) with `server.hostname = app.<domain>` and `androidScheme: 'https'`, so the origin is same-site with the API. Verify the CSRF origin check accepts the configured native origin. Google sign-in (P2.5) uses `@capacitor/browser` + a deep-link callback |

**Files:**

| Path | New/Existing | Responsibility |
|---|---|---|
| `apps/web/capacitor.config.ts`, `apps/web/android/**`, `apps/web/ios/**` | new | Native shells |
| `apps/web/src/shared/native/{platform.ts, push.ts, deep-links.ts, camera.ts, network.ts}` | new | Thin wrappers so web code never imports Capacitor directly |
| `apps/web/src/shared/offline/{persist.ts, outbox.ts, OfflineBanner.tsx}` | new | MOB-03 |
| `apps/web/public/.well-known/{assetlinks.json, apple-app-site-association}` | new | Deep links |
| `apps/api/src/modules/notifications/{infrastructure/fcm-push.sender.ts, http/push-devices.routes.ts}` | new | `POST/DELETE /me/push-devices` |
| `apps/api/prisma/migrations/p3_1_mobile/` | new | `push_devices(id, user_id, platform, token UNIQUE, created_at, last_seen_at)`, `posts.client_id` |
| `.github/workflows/mobile.yml`, `apps/web/mobile-e2e/*.yaml` | new | Build, size check, Maestro smoke |
| `docs/mobile/{release.md, parity-checklist.md, store-listings.md}` | new | |

**Tasks:**

- [ ] **T1** Add Capacitor and the platforms; app icons and splash; build scripts.
- [ ] **T2** Native wrappers and cookie/CSRF configuration; Google sign-in in the native flow.
- [ ] **T3** Push: device registration endpoint, the FCM adapter, permission prompt UX (asked after the first meaningful action [PROPOSED]), and the preference column enabled in NOT-02 settings.
- [ ] **T4** Deep links (both platforms) and the routing handler.
- [ ] **T5** Camera and gallery integration.
- [ ] **T6** Safe areas and the status bar.
- [ ] **T7** Offline persistence and outbox; the post `client_id` migration.
- [ ] **T8** Size check and minimal plugins.
- [ ] **T9** Store compliance tasks (MOB-04) and the store listing assets; submission.

**Tests:**

- Unit: outbox replay ordering and idempotency.
- Integration: the posts `client_id` dedupe; push device registration authorization.
- Maestro smoke: sign in, feed, open a deep link, take a photo for the avatar (emulator mock), go offline → cached feed shown → post queued → online → posted once.
- Manual parity checklist completed per release.

**Definition of done:**

- Both apps are approved in the stores (R3 gate item).
- APK < 30 MB.
- Push is delivered on both platforms.

**Dependencies and blockers:**

- R2.
- Apple Developer and Google Play accounts, and a Firebase project (founder).
- A-7 store policy acceptance.

---

### P3.2 — Lab workspaces

**Objective:** each project team gets a private Lab workspace with tasks (assignee, due date, status), milestones, files, discussion threads and **documents with version history**. Documents are required by AI-17 so that Mentor deliverables are saved there.

| ID | How |
|---|---|
| SUP-04 | A `lab_workspaces` row is created lazily on first open for any project; access = team members only (`ProjectMembershipQuery`), with permission: member and above read/write tasks, threads and files; editor and above manage milestones; owner/admin delete the workspace content. Tasks: `title`, `description`, `assignee_id?` (must be a team member), `due_date?`, `status ∈ {todo, in_progress, done}`, `milestone_id?`, `position`, `source ∈ {user, mentor}`. Milestones: `title`, `due_date?`, `status`. Files: ≤ 10 MB each, private bucket, signed URLs. Threads: `title`, posts (≤ 3000 chars), mentions of team members |
| AI-17 support | `lab_documents` (`title`, `kind` (deliverable type code), `current_version_id`, `created_by`, `source ∈ {user, mentor}`) and `lab_document_versions` (`content_md`, `editor_id` or `mentor` marker, `created_at`, `change_note?`). Editable in a Markdown editor (textarea + preview; no WYSIWYG [PROPOSED]) |
| UI-01 | The Lab tab is on the project page for team members; the nav item is "Lab" (lists your workspaces) |
| Notifications | `lab.task_assigned`, `lab.thread_reply`, `lab.mention` (non-urgent) |

**Data model (`p3_2_lab`):**

- `lab_workspaces`: `id`, `project_id` UNIQUE, `created_at`.
- `lab_milestones`: `id`, `workspace_id`, `title`, `due_date?`, `status`, `position`.
- `lab_tasks`: `id`, `workspace_id`, `title`, `description?`, `assignee_id?`, `due_date?`, `status`, `milestone_id?`, `position`, `source`, `created_by`, `agent_action_id?` (P3.14), timestamps.
- `lab_files`: `id`, `workspace_id`, `storage_key`, `filename`, `mime`, `size_bytes`, `uploaded_by`, `created_at`.
- `lab_threads`: `id`, `workspace_id`, `title`, `created_by`, `created_at`.
- `lab_thread_posts`: `id`, `thread_id`, `author_id`, `body`, `created_at`, `edited_at?`, `deleted_at?`.
- `lab_documents` and `lab_document_versions` as above.

**API:** under `/projects/:projectId/lab/…`: `tasks`, `milestones`, `files` (+ `/url`), `threads`, `threads/:id/posts`, `documents`, `documents/:id/versions`. Standard CRUD, reorder endpoints for tasks and milestones, all with `requireFlag('lab')`.

**Files:**

- `apps/api/src/modules/lab/{domain/{lab.policy.ts, task.ts}, application/{lab-task.service.ts, lab-milestone.service.ts, lab-file.service.ts, lab-thread.service.ts, lab-document.service.ts, lab.query.ts (exported for the AI)}, infrastructure/*, http/*, notifications.ts, privacy-adapter.ts, moderation-adapter.ts (team members can report thread posts [PROPOSED]), index.ts}`
- Web: `features/lab/{pages/{LabHomePage, LabBoardPage (kanban with an accessible list alternative), LabMilestonesPage, LabFilesPage, LabThreadsPage, LabDocumentPage}.tsx, components/*}`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Lab policy, tested against the team permission matrix.
- [ ] **T3** Task and milestone services.
- [ ] **T4** File service.
- [ ] **T5** Threads with mentions.
- [ ] **T6** Documents and versions (each save is a new version).
- [ ] **T7** Notifications.
- [ ] **T8** Privacy adapters (export own authored items; on erase: tasks keep `assignee = null`, authored posts deleted).
- [ ] **T9** Web.
- [ ] **T10** Flag `lab`.

**Tests:**

- [SUP-04] a non-member → 404 on all lab endpoints; assigning a non-member → 422; file signed URL only for the team; a document save creates version N+1; a removed team member loses access immediately.
- E2E: create a task, assign it, move it to done; upload a file; thread with a mention.

**Definition of done:** the Lab is usable by pilot teams.

**Dependencies and blockers:** R2 (P1.7 membership).

---

### P3.3 — Challenges

| ID | How |
|---|---|
| SUP-05 | Org admins create challenges: `title`, `problem_statement`, `eligibility` (text + structured: countries, stages, sectors), `deadline_at`, `judging_criteria` (list of `{name, description, weight}`), `rewards` (text), `status ∈ {draft, open, closed, judged}`, `is_sponsored`. Eligible verified members submit entries: `title`, `summary`, `project_id?` (must be a member of the project), attachments (≤ 3 × 10 MB) and a free-text `description` ≤ 5000 [PROPOSED; no custom question forms]. Eligibility check = structured criteria against the profile and project; if not met → 403 `NOT_ELIGIBLE` with reasons. One submission per user per challenge (editable until the deadline). Org admins can read submissions at any time [PROPOSED]; they score each criterion (0–10) with comments; total = weighted average; results ranked; optional "announce results" posts winners publicly (with the submitters' consent flag at submission) |
| TRS-01 | Challenge and submission report targets |
| UI-01 | The "Challenges" nav item |
| ORG-02 | Challenges section on the organization page |

**Data model (`p3_3_challenges`):**

- `challenges`, `challenge_tags` (country/stage/sector), `challenge_criteria`.
- `challenge_submissions` (`status ∈ {draft, submitted, withdrawn}`, `consent_public_results` bool).
- `challenge_submission_files`.
- `challenge_scores` (`submission_id`, `criterion_id`, `judge_id`, `score`, `comment`, UNIQUE (`submission_id`, `criterion_id`, `judge_id`)).

**Files:**

- `apps/api/src/modules/challenges/{domain/{challenge.ts, eligibility.ts, scoring.ts}, application/*, infrastructure/*, http/*, notifications.ts, privacy-adapter.ts, moderation-adapter.ts, index.ts}`
- Web: `features/challenges/{pages/{ChallengesPage, ChallengePage, ChallengeEditPage, SubmissionPage, JudgingPage, ResultsPage}.tsx}`.
- The expiry job reuses the opportunity close pattern (`challenges.close-expired`).

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Eligibility and scoring domain (pure, unit tests).
- [ ] **T3** Challenge CRUD (org admins of verified orgs).
- [ ] **T4** Submissions with an eligibility gate and a deadline lock.
- [ ] **T5** Judging and results.
- [ ] **T6** Notifications (`challenge.new_submission` to org admins, `challenge.results`).
- [ ] **T7** Web.
- [ ] **T8** Flag `challenges`.

**Tests:**

- [SUP-05] an ineligible member → 403 with reasons; submit after the deadline → 409; an org admin of another org cannot see submissions; the weighted score is computed correctly; results show only consenting submitters.

**Definition of done:** an end-to-end challenge lifecycle passes in E2E.

**Dependencies and blockers:** P2.8.

---

### P3.4 — Application tracker and news items

| ID | How |
|---|---|
| OPP-13 | `applications`: `id`, `user_id`, `opportunity_id`, `status ∈ {planning, in_progress, submitted, outcome}`, `outcome? ∈ {accepted, rejected, waitlisted, unknown}` [PROPOSED: the SRS says "outcome"; sub-values proposed], `notes ≤ 5000`, timestamps, UNIQUE (`user_id`, `opportunity_id`). Created from a saved opportunity ("Track application"). Owner-only access. `GET /me/applications` |
| AI-13 (news part) | **Gap:** AI-13 requires "News and policy updates" but no data model exists in the SRS. [PROPOSED] `news_items`: `id`, `title`, `summary ≤ 1000`, `source_name`, `source_url`, `published_at`, `kind ∈ {news, policy}`, tags (country, sector), `status`, `created_by`. Curator-managed (LEG-05: summary + link). Public list `GET /news` |
| §5.1 | `applications` is listed in the SRS |

**Files:**

- `apps/api/src/modules/opportunities/{application/application-tracker.service.ts, http/applications.routes.ts}`
- `apps/api/src/modules/news/{…, index.ts}`
- Web: `features/opportunities/pages/ApplicationsPage.tsx`, `components/ApplicationStatusSelect.tsx`; `features/news/pages/NewsPage.tsx`; `features/admin/curation/pages/NewsAdminPage.tsx`
- Privacy adapters for applications.

**Tasks:**

- [ ] **T1** Migration (`p3_4_applications_news`).
- [ ] **T2** Tracker service (owner-only).
- [ ] **T3** News module (curator CRUD, public list).
- [ ] **T4** Web.
- [ ] **T5** Flags `application_tracker`, `news`.

**Tests:**

- [OPP-13] status transitions; notes private (second user → 404); a closed opportunity remains tracked.
- News CRUD only for curators.

**Dependencies and blockers:** R2.

---

### P3.5 — Opportunity import

| ID | How |
|---|---|
| OPP-12, SI-07, C-6, LEG-05 | `opportunity_sources` is extended with `import_kind ∈ {api, rss, partner_file}`, `import_config` Json (URL, field mapping), `enabled`, `schedule_cron`, `terms_confirmed_at` (required before enabling; C-6). Adapters behind an `OpportunityFeedAdapter` port: `RssAdapter` (`rss-parser` [PROPOSED dep]), `JsonApiAdapter` (generic JSONPath mapping), `PartnerFileAdapter` (CSV/XLSX upload by curators or org admins). A worker job per source fetches and maps to the OPP-01 shape (missing → null, so "not stated by source") and creates `import_items` in the **review queue** (never auto-published). **De-duplication:** exact `source_url` (normalized: lowercase host, stripped tracking params) → mark `duplicate_of`; else title similarity ≥ 0.85 (trigram/Jaccard on normalized tokens, computed in the domain, portable) with the same organization → `possible_duplicate_of`. The curator reviews: approve (→ opportunity `open`), merge into the existing, or reject |
| SSRF guard | Import fetches only from the configured source domains; the URL is validated against an allow-list; private IP ranges blocked (`ssrf-req-filter`-style check implemented in `shared/infrastructure/safe-fetch.ts` [PROPOSED]); timeouts and a 5 MB size cap |

**Data model (`p3_5_import`):**

- `import_runs`: `id`, `source_id`, `started_at`, `finished_at`, `status`, `stats` Json, `error?`.
- `import_items`: `id`, `run_id`, `source_id`, `external_id?`, `raw` Json, `mapped` Json, `status ∈ {pending, approved, merged, rejected, duplicate}`, `duplicate_of?`, `possible_duplicate_of?`, `reviewed_by?`, timestamps.

**Files:**

- `apps/api/src/modules/opportunities/{domain/{dedupe.ts, title-similarity.ts}, application/{import-runner.service.ts, import-review.service.ts}, infrastructure/{rss.adapter.ts, json-api.adapter.ts, partner-file.adapter.ts}}`
- `apps/api/src/shared/infrastructure/safe-fetch.ts`
- `apps/api/src/jobs/opportunity-import.ts`
- Web: `features/admin/curation/pages/{ImportSourcesPage, ImportReviewPage}.tsx`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** URL normalization and title similarity (unit tests with real-world variants, incl. Amharic titles).
- [ ] **T3** `safe-fetch`.
- [ ] **T4** Adapters with fixture feeds.
- [ ] **T5** Runner job + scheduling per source.
- [ ] **T6** Review UI and actions (audited).
- [ ] **T7** Flag `opportunity_import`.

**Tests:**

- [OPP-12] a fixture RSS with 10 items, 2 already in the DB by URL, 1 near-duplicate title → 7 pending, 2 duplicate, 1 possible duplicate; nothing published without approval; a source without `terms_confirmed_at` cannot be enabled (422); a private-IP URL is rejected.

**Dependencies and blockers:** R2. **[BLOCKED BY DECISION D-8: final list of approved sources]** for enabling sources in production; the code can ship.

---

### P3.6 — Verification badges and organization reports

| ID | How |
|---|---|
| PRF-10 | `verification_badges`: `id`, `subject_type ∈ {user, organization}`, `subject_id`, `kind ∈ {identity, organization}`, `method` (text: document check, domain email, …), `verified_by`, `verified_at`, `expires_at?`, `revoked_at?`. Request flow: `verification_requests` (subject, evidence files in the private bucket, status) reviewed by admins (audited). The badge renders on profiles and organization pages next to the name, **visually separate** from any project status (separate component `VerificationBadge` with a tooltip describing the method). Projects never get badges (PRJ-14 unchanged). Org `verified_at` from P2.8 migrates into a badge row |
| ORG-03 | `GET /organizations/:id/reports?from=&to=` (org admins): per listing and challenge — views (from `content_views` [PROPOSED new table: `target_type`, `target_id`, `day`, `views`, `unique_viewers` (HyperLogLog-free approximation: a count of distinct hashed viewer ids per day)]), saves, application-tracker counts, challenge submissions, followers growth. **Aggregates only**; no user identities except where the user made them visible (e.g. public challenge results). Minimum group size of 5 for any breakdown [PROPOSED k-anonymity] |
| Privacy | View tracking is aggregated per day with hashed viewer ids and is purged after 13 months [PROPOSED] |

**Files:**

- `apps/api/src/modules/verification/{…}`
- `apps/api/src/modules/organizations/application/org-reports.query.ts`
- `apps/api/src/modules/analytics/{application/view-tracker.ts, infrastructure/*}` (an endpoint `POST /views` batched from the client, or server-side recording on detail GETs [PROPOSED: server-side on detail GET, deduped per viewer per day in Redis])
- Web: `features/verification/pages/{RequestVerificationPage, AdminVerificationQueuePage}.tsx`, `shared/components/VerificationBadge.tsx`, `features/organizations/pages/OrgReportsPage.tsx`.
- Migration `p3_6_verification_reports`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Verification request and review flow + badge rendering.
- [ ] **T3** View tracking (server-side, Redis dedupe, daily flush job).
- [ ] **T4** Org reports query with the k-anonymity rule.
- [ ] **T5** Web.
- [ ] **T6** Privacy adapters (verification evidence erased on account deletion; badge rows deleted [PROPOSED]; the audit log keeps the review history).

**Tests:**

- [PRF-10] the badge appears only after admin approval; revocation removes it; projects never render a badge (DTO allow-list test still passes).
- [ORG-03] an org admin sees aggregates for their own listings only; breakdowns with < 5 users are suppressed; no personal identifiers in the response (schema test).

**Dependencies and blockers:** P2.8; verification process definition (founder; §13.3 Q-19).

---

### P3.7 — Payments: organization subscriptions and paid listings

**[BLOCKED BY DECISION D-6: payment provider (proposed Chapa or Telebirr after legal review); LEG-07 business license, tax registration and provider agreement]**. The code ships behind the locked flag `payments`.

| ID | How |
|---|---|
| ORG-04 | A `PaymentProvider` port (`createCheckout({ orgId, productCode, amount, currency }) → { checkoutUrl, providerRef }`, `verifyWebhook(headers, body) → PaymentEvent`, `fetchStatus(providerRef)`). The Chapa adapter is the first implementation [PROPOSED]; a Telebirr adapter is added if chosen. Products: `subscriptions` (plan code, period) and `paid_listing` (sponsor an opportunity or a challenge for N days). Prices live in a `products` table managed by admins (ETB first). Flow: an org admin chooses a product → `POST /organizations/:id/checkout` → redirect to the provider → webhook `POST /webhooks/payments/:provider` (signature verified, idempotent by provider event id) → `payments` row `succeeded` → activates the subscription or sponsorship → generates an **invoice** (`invoices`: number sequence, org legal name, tax fields, line items, totals, PDF rendered with `pdfkit` [PROPOSED dep] and stored privately; downloadable by org admins) |
| TRS-09 | An activated paid listing sets `is_sponsored = true` until expiry (job clears it) |
| LEG-02 / C-4 | Products can only target organizations and listings; there are **no** payments related to projects or fundraising. A domain rule rejects any product whose target is a project (test) |
| LEG-07 | The flag is locked until the founder records the license, tax registration and provider agreement in `docs/legal/payments-readiness.md`; unlocking is a migration (§P2.1) |

**Data model (`p3_7_payments`):**

- `products`: `code`, `kind`, `name_key`, `price_minor`, `currency`, `period_days?`, `active`.
- `subscriptions`: `id`, `organization_id`, `product_code`, `status`, `current_period_start`, `current_period_end`, `cancel_at_period_end`.
- `payments`: `id`, `organization_id`, `product_code`, `amount_minor`, `currency`, `provider`, `provider_ref` UNIQUE, `status`, `raw_event` Json, timestamps.
- `sponsorships`: `id`, `target_type ∈ {opportunity, challenge}`, `target_id`, `payment_id`, `starts_at`, `ends_at`.
- `invoices`: `id`, `number` UNIQUE, `organization_id`, `payment_id`, `pdf_key`, `issued_at`, `totals` Json.

**Files:**

- `apps/api/src/modules/billing/{domain/{product.ts, subscription.ts, invoice-number.ts}, application/{checkout.service.ts, webhook.service.ts, invoice.service.ts}, infrastructure/{chapa.adapter.ts, pdf-invoice.renderer.ts}, http/{checkout.routes.ts, webhooks.routes.ts, invoices.routes.ts}, index.ts}`
- `apps/api/src/jobs/{sponsorship-expiry.ts, subscription-renewal-check.ts}`
- Web: `features/organizations/pages/{OrgBillingPage, CheckoutResultPage}.tsx`, `features/admin/billing/pages/ProductsPage.tsx`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Domain (invoice numbering, subscription periods).
- [ ] **T3** Provider port + the sandbox adapter + a fake adapter for tests.
- [ ] **T4** Checkout and webhook (signature, idempotency, raw body parsing on that route only).
- [ ] **T5** Activation of subscriptions and sponsorships + expiry jobs.
- [ ] **T6** Invoice PDF.
- [ ] **T7** Admin products.
- [ ] **T8** Web.
- [ ] **T9** Readiness doc and the locked flag.

**Tests:**

- [ORG-04] a fake webhook succeeded → subscription active and invoice generated; a replayed webhook → no duplicate; a bad signature → 400; a non-org-admin cannot check out.
- [LEG-02] a product with a project target → rejected.
- [TRS-09] sponsorship sets the label and expiry removes it.

**Dependencies and blockers:** P2.8; **D-6**; LEG-07 documents.

---

### P3.8 — Feed relevance ranking and people suggestions

| ID | How |
|---|---|
| NET-06 (R3) | `FeedRanker` port with an R3 `HeuristicFeedRanker` [PROPOSED]: score = recency decay (half-life 24 h) × (1 + log(1 + likes + 2·comments)) × affinity (connection 1.5, followed 1.0, project member 1.3) × diversity penalty (max 2 consecutive items per author). Candidate set = the R1 feed candidates from the last 7 days (top 500), ranked in the API; the page cursor encodes `(rankSnapshotId, offset)` with the snapshot cached in Redis for 10 min. A "Latest" toggle keeps the newest-first order (R1 behaviour) |
| NET-13 | `GET /suggestions/people`: candidates = 2nd-degree connections ∪ members sharing sectors, skills or projects ∪ members whose `can_help_with` matches the user's `looking_for` (and vice versa); exclude connected, pending, blocked and invisible users. Score = weighted overlap. **Each suggestion includes `reasons[]`** (`{ kind: 'shared_sector', values: ['agritech'] }`, `mutual_connections: 3`, `can_help_with_your_need: 'co_founder'`), rendered by i18n templates. Daily precompute job `suggestions.compute` per active user (top 50) into `people_suggestions` |

**Files:**

- `apps/api/src/modules/content/{application/feed-ranker.ts (port), infrastructure/heuristic-feed.ranker.ts}`
- `apps/api/src/modules/network/{domain/suggestion-scoring.ts, application/suggestion.service.ts, http/suggestions.routes.ts}`
- `apps/api/src/jobs/people-suggestions.ts`
- Migration `p3_8_suggestions` (`people_suggestions(user_id, candidate_id, score, reasons Json, computed_at)`, PK both)
- Web: `features/feed/components/FeedModeToggle.tsx`, `features/network/components/SuggestionsList.tsx`.

**Tasks:**

- [ ] **T1** Ranker + snapshot pagination.
- [ ] **T2** Suggestion scoring domain + reasons.
- [ ] **T3** Precompute job.
- [ ] **T4** Web.
- [ ] **T5** Flags `feed_ranking`, `people_suggestions`.

**Tests:**

- Unit: ranking monotonicity properties; diversity rule; reasons generated for each scoring factor.
- [NET-13] blocked and connected users never suggested; every suggestion has ≥ 1 reason.
- Perf: ranked feed p95 < 500 ms under load (k6).

**Dependencies and blockers:** R2.

---

### P3.9 — Afaan Oromoo localization

Same tasks as P2.11 for `om`:

- the inventory report;
- translations by native speakers with the review recorded in `docs/l10n/om-review.md`;
- the flag `lang_om`;
- Latin-script Oromo (Qubee), so no special font;
- E2E in `om`;
- the AI Mentor UI strings included, while Mentor **conversation** in Oromo is R4 (AI-26).

**Definition of done:** 100% key coverage and review sign-off (L10N-01 R3).

---

### AI Mentor: architecture (applies to P3.10–P3.16)

The SRS (§3.4 AI Mentor) defines four modes (Coach, Advisor, Co-builder, Accountability partner), a 9-stage journey and a 6-step working loop:

1. Understand.
2. Plan.
3. Co-create and act.
4. **Your approval.**
5. Review.
6. Check-in.

A human handover is possible at any time. The design below maps that loop onto code.

```
apps/api/src/modules/mentor/
├─ domain/
│  ├─ journey.ts            # JourneyStage 1..9 codes, HelpType codes, stage entry criteria refs (AI-02, AI-16)
│  ├─ modes.ts              # MentorMode = coach | advisor | co_builder | accountability
│  ├─ answer.ts             # AnswerSegment { kind: verified|guidance|unknown, text, citations[] } + validation rules (AI-05)
│  ├─ citation.ts           # Citation { recordType, recordId, title, url } ; must reference the retrieval set (AI-03)
│  ├─ safety.ts             # Triage result { distress: none|elevated|severe, highStakes: topic[] , stuckSignal } (AI-22, AI-23)
│  ├─ approval-policy.ts    # requiresApproval(step) ; forbidden actions (spend money, accept terms, sign) (AI-14, AI-19)
│  ├─ agent-plan.ts         # AgentPlan, AgentStep { tool, args, effect: read|internal|visible_to_others|irreversible, status }
│  ├─ memory.ts             # MemoryItem kinds: brief | decision | goal | fact (AI-15)
│  ├─ journey-plan.ts       # JourneyPlan rules (AI-10)
│  ├─ checkin.ts            # cadence, due computation (AI-21)
│  ├─ adaptation.ts         # experience level → guidance depth (AI-24)
│  └─ usage.ts              # daily quota evaluation (AI-12)
├─ application/
│  ├─ ports.ts              # LlmProvider, EmbeddingProvider, VectorIndex, RetrievalService, ToolRegistry, ConversationRepo, ...
│  ├─ consent.service.ts            (P3.10)
│  ├─ usage.service.ts              (P3.10)
│  ├─ conversation.service.ts       (P3.10/P3.12) orchestrates one turn (see turn pipeline)
│  ├─ retrieval.service.ts          (P3.11)
│  ├─ grounding.service.ts          (P3.11) validates segments & citations, AI-07 checks
│  ├─ triage.service.ts             (P3.12)
│  ├─ onboarding.service.ts         (P3.12)
│  ├─ memory.service.ts             (P3.12)
│  ├─ playbook.service.ts           (P3.12)
│  ├─ feedback.service.ts           (P3.12)
│  ├─ journey-plan.service.ts       (P3.13)
│  ├─ checkin.service.ts            (P3.13)
│  ├─ dashboard.query.ts            (P3.13)
│  ├─ agent-runner.service.ts       (P3.14)
│  ├─ tools/*.tool.ts               (P3.14) each tool calls other modules' public services AS THE USER
│  ├─ deliverable.service.ts        (P3.15)
│  └─ file-review.service.ts        (P3.15)
├─ infrastructure/
│  ├─ anthropic.llm.ts      # LlmProvider via @anthropic-ai/sdk, streaming, tool use, prompt caching
│  ├─ <provider>.embeddings.ts  # EmbeddingProvider (D-9)
│  ├─ pgvector.index.pg.ts  # VectorIndex (raw SQL allowed) + vector.mysql.md
│  ├─ prompts/              # versioned system prompts & playbooks (plain TS/MD files, reviewed in PRs)
│  └─ prisma-*.repository.ts
├─ http/  mentor.routes.ts (REST + SSE), admin-ai.routes.ts
├─ privacy-adapter.ts, notifications.ts, index.ts
```

**Turn pipeline** (`ConversationService.sendMessage`):

1. **Gate.** Check consent (AI-01), the quota (AI-12) and the rate limit. Persist the user message.
2. **Triage (fast model).** Triage returns:
   - `distress` level, `highStakes` topics and a stuck signal (AI-22, AI-23);
   - `stage` (1–9) and `helpType` (AI-02);
   - whether clarifying questions are needed (≤ 3).
3. **If distress ≥ elevated:** switch to the **care response path**. This uses a dedicated prompt with no tasks and no business advice, and appends localized support resources (AI-22). Return.
4. **Context assembly:**
   - Founder Profile and Project Brief (only with personalization consent).
   - Relevant memory items (AI-15) and the Journey Plan (AI-10).
   - Stage playbook excerpt (AI-16) and the adaptation level (AI-24).
   - Retrieved verified records: opportunities (open only), resources, open-to-help profiles, visible projects, challenges and news (AI-03, AI-08).
5. **Generation (main model, streaming).** The model must answer with a **segment protocol**: `<seg kind="verified" cite="opp:<id>,res:<id>">…</seg>`, `<seg kind="guidance">…</seg>` and `<seg kind="unknown">…</seg>`. Tool calls are allowed only for read-only tools during a chat turn; a multi-step plan is proposed as a structured `propose_plan` tool call.
6. **Streaming validation** (`GroundingService`, applied per segment as it closes):
   - a `verified` segment whose citations are not in the retrieval set is downgraded to `unknown` with a note;
   - a referenced opportunity that is closed is replaced by a corrected statement (AI-07);
   - percentages near "chance", "probability" or "likelihood of winning/funding" are blocked (AI-07);
   - if no records were retrieved for a factual question, the response is forced to include the AI-06 "not found + where to look" segment.
7. **Persist** the assistant message, segments, citations, token usage and model id. Enqueue a memory-extraction job (AI-15) and update usage.
8. **High-stakes or stuck:** append the handover suggestion and the "prepare mentorship request" action (AI-23).

**Model choice [PROPOSED, configurable via env]:**

- `AI_MAIN_MODEL=claude-sonnet-5-5`
- `AI_FAST_MODEL=claude-haiku-5-5` (triage, memory extraction, classification)
- `AI_DEEP_MODEL=claude-opus-5-5` (optional; deliverable drafting and file review)

The final choice follows cost testing (D-4, D-5). All calls are server-side only (C-2, SI-06). The provider must contractually not train on the data (PRIV-02; D-4).

**Prompt and playbook management:** prompts live in `infrastructure/prompts/*.ts` with a `PROMPT_VERSION` constant stored on every assistant message. Changes go through PRs and must pass the P3.16 evaluation before release.

---

### P3.10 — AI platform foundation

**Objective:** the infrastructure every Mentor feature needs. It provides the provider adapter with streaming, consent screens, the usage quota and display, conversation storage with 12-month retention, AI labelling, an admin kill switch, and end-to-end streaming from the API to the web.

| ID | How |
|---|---|
| AI-01 (consent part) | On first open, `GET /mentor/state` returns `consent: null`. The UI shows the consent screen: what data is used (profile, projects, Mentor memory), that it is sent to an external AI provider which does not train on it (PRIV-02), retention (12 months) and the choice "Personalize with my data" or "Continue without personalization". `POST /mentor/consent { personalization: boolean }` → `consents` row (`kind = ai_personalization`, plus `ai_processing` always required to use the Mentor at all [PROPOSED; §13.3 Q-21]). Withdrawable in settings (→ limited mode and deletion of `ai_profiles` and memory [PROPOSED]) |
| AI-12 | `ai_usage_daily(user_id, day, messages, input_tokens, output_tokens)`. Limit from `platform_settings.ai.dailyMessageLimit` (configurable, D-5) [PROPOSED unit: messages; a token ceiling as a secondary guard]. `GET /mentor/usage` → `{ used, limit, resetsAt }`, shown in the composer. Over the limit → 429 `AI_QUOTA_EXCEEDED` |
| AI-14 (label) | Every Mentor surface shows an "AI" badge and the disclaimer "AyoungVest Mentor is an AI. It can make mistakes. It never acts for you without your confirmation." (i18n). Mentor-created items (tasks, documents) carry `source = mentor` and display "Created with AI Mentor" |
| PERF-05 | SSE streaming `POST /mentor/conversations/:id/messages` (`Accept: text/event-stream`). Events: `meta`, `segment_start {kind}`, `delta {text}`, `segment_end {citations}`, `tool_status`, `done {usage}`, `error`. First token target < 5 s; complete < 30 s p95 (instrumented with timing metrics → Sentry performance). Server timeout 45 s |
| SI-06, C-2, C-5, LEG-06 | `LlmProvider` port with the Anthropic adapter (`@anthropic-ai/sdk`, API key from server env only); no fine-tuning; usage-policy compliance noted in `docs/ai/provider-policy.md` |
| §5.2 | `ai_conversations` and `ai_messages` older than 12 months are purged nightly; user deletion of a conversation is immediate |
| ADM-03 | Flags `ai_mentor` (global kill switch) and `ai_mentor_agent` (P3.14) |

**Data model (`p3_10_ai_foundation`):**

- `ai_conversations`: `id`, `user_id`, `project_id?`, `title?`, `mode?`, `created_at`, `last_message_at`, `deleted_at?`.
- `ai_messages`: `id`, `conversation_id`, `role ∈ {user, assistant, system_note}`, `content` (user text or the assistant's raw text), `segments` Json (assistant), `citations` Json, `triage` Json?, `model`, `prompt_version`, `input_tokens`, `output_tokens`, `latency_ms`, `created_at`.
- `ai_usage_daily`.
- `ai_profiles` (Founder Profile, filled in P3.12): `user_id` PK, `experience_level ∈ {first_time, some, experienced}`, `skills_summary`, `time_available_hours_per_week`, `goals` Json, `updated_at`.

**Files:**

- `apps/api/src/modules/mentor/{domain/usage.ts, application/{consent.service.ts, usage.service.ts, conversation.service.ts (skeleton: gate → generate → persist, no retrieval yet)}, infrastructure/anthropic.llm.ts, http/mentor.routes.ts, privacy-adapter.ts, index.ts}`
- `apps/api/src/shared/http/sse.ts` (SSE helper: headers, heartbeat every 15 s, abort on client disconnect → cancel the provider stream)
- `apps/api/src/jobs/ai-retention.ts`
- Web:
  - `features/mentor/{pages/{MentorHomePage, ConversationPage, MentorConsentPage}.tsx, components/{AiBadge, AiDisclaimer, UsageMeter, Composer, StreamingMessage}.tsx, api/stream.ts (fetch + ReadableStream SSE parser, since EventSource cannot POST), hooks.ts}`
  - `features/settings/pages/AiSettingsPage.tsx` (consent toggle, delete all Mentor data)
- `apps/web/src/app/nav/nav-items.ts`: "Mentor" item (flag `ai_mentor`).

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** `LlmProvider` port: `stream({ system, messages, tools?, maxTokens, model, temperature }) → AsyncIterable<LlmEvent>` and `complete(...)`. Anthropic adapter with prompt caching for the system prompt and playbooks; a fake provider for tests (scripted streams).
- [ ] **T3** Consent service and endpoints; the limited-mode flag in the context.
- [ ] **T4** Usage service (atomic increment in Redis + daily flush to `ai_usage_daily`, or a direct DB upsert [PROPOSED: direct upsert, simpler]).
- [ ] **T5** SSE helper and the streaming endpoint; client disconnect handling.
- [ ] **T6** Conversation CRUD (list, get, rename, delete).
- [ ] **T7** Retention job; privacy adapters (export conversations; erase all AI data).
- [ ] **T8** Web: consent flow, conversation UI with streaming, usage meter, AI labels, settings.
- [ ] **T9** Verify proxy streaming (§1.6); fall back to direct API calls if buffered.

**Tests:**

- [AI-01] no consent → `/messages` returns 403 `AI_CONSENT_REQUIRED`; refusing personalization → the context contains no profile or project data (assert on the fake provider's received prompt).
- [AI-12] the (limit+1)th message → 429; the counter resets at local midnight [PROPOSED: the user's timezone].
- [AI-14] the label is rendered (E2E).
- [PERF-05] the fake provider stream is relayed; a client abort cancels the provider call.
- [PRIV-02] the consent text includes the provider statement.
- [§5.2] a message older than 12 months is purged.
- [SEC-02] the AI key is absent from the web bundle (CI grep).

**Dependencies and blockers:**

- R2; P3.2 (the Lab is needed by later AI phases, not by this one).
- **[BLOCKED BY DECISION D-4: AI provider and data-use terms]**. Proposed default: Anthropic Claude API; the zero-training terms must be confirmed before production.

---

### P3.11 — Grounding and retrieval

**Objective:** every factual claim about opportunities, organizations, people, laws and procedures is grounded in AyoungVest's verified records or cited official sources. Answers are segmented Verified / Guidance / Unknown. Closed opportunities are never presented as open, relevance is never presented as a chance of winning, and people are suggested only if they are open to help.

| ID | How |
|---|---|
| AI-03 | `RetrievalService.retrieve({ query, stage, helpType, actor, filters }) → RetrievedRecord[]` from: open opportunities, published resources, news items, public/members-visible projects (projection for the actor), challenges, organizations and **open-to-help** profiles. Each record has a stable citation id `<type>:<id>`, a title, a URL and a `verifiedAt`/`lastCheckedAt`. "Cited official sources" for laws and procedures = resources whose `source_url` is on an `official_sources` allow-list (e.g. government domains) [PROPOSED]; the Mentor never cites the open web |
| AI-04 | Opportunity recommendations come from `recommend_opportunities` (deterministic, not LLM): the hard filters (open, country, stage, sector, deadline) and per-requirement fit evaluation return `{ whyFits[], requirementsMet[], requirementsUncertain[], deadline, sourceUrl, nextStep }`. The LLM may phrase `whyFits`/`nextStep`, but the fields shown in the card come from structured data (the `OpportunityRecommendationCard` component) |
| AI-05 | The segment protocol + `GroundingService` validation (pipeline step 6). The UI renders each segment with a visible label chip (Verified / Guidance / Unknown) and citation links |
| AI-06 | If retrieval returns no record for a factual intent (from triage `helpType` ∈ factual kinds), the generation prompt gets an explicit `NO_VERIFIED_RECORDS` context, and the validator guarantees an `unknown` segment exists plus a "where to look / whom to ask" suggestion (resources, curators, mentors) and the offer to set an alert (saved search; see AI-18 tool `create_opportunity_alert`) |
| AI-07 | The retrieval index contains **only open** opportunities (closed ones are removed by the expiry event). Grounding re-checks `status` at answer time. A regex and classifier guard in the validator blocks "x% chance", "likely to win/receive funding". Fit is shown as "Strong / Partial fit", never as a number |
| AI-08 | People index = profiles with `profile_tags.can_help_with` non-empty **or** an accepting mentor profile **or** an explicit `open_to_help` toggle [PROPOSED: add `profiles.open_to_help` bool, default false]; only fields shown on the profile card are indexed (name, headline, tags, skills, location; never email or contact data). Members-only profiles are retrieved only for signed-in actors, which the Mentor always has. Each suggestion has a `why` from tag overlap. Blocked users are excluded at query time |
| SI-02 (vector) | `VectorIndex` port: `upsert(docs)`, `delete(ids)`, `query(vector, { types, filters, k })`. **pgvector adapter:** `embeddings` table (`id`, `source_type`, `source_id`, `chunk_index`, `content`, `embedding vector(<dim>)`, `metadata` Json, `updated_at`) with an HNSW index (raw SQL migration). **Hybrid retrieval:** vector top-k ∪ the existing full-text search (P1.9) → re-rank by reciprocal-rank fusion → structured filters (visibility, status, blocks). **MySQL alternative** in `vector.mysql.md`: MySQL HeatWave/9.x `VECTOR` type, or an external vector store behind the same port |
| Indexing | Outbox events of opportunities, resources, news, projects, profiles, organizations and challenges → `ai.index` job (embed + upsert / delete). A full reindex CLI. Embedding provider: **[BLOCKED BY DECISION D-9]**; proposed default Voyage AI (`voyage-3.5` class model) behind `EmbeddingProvider` |

**Files:**

- `apps/api/src/modules/mentor/{domain/{answer.ts, citation.ts}, application/{retrieval.service.ts, grounding.service.ts, recommend-opportunities.ts}, infrastructure/{pgvector.index.pg.ts, vector.mysql.md, voyage.embeddings.ts, segment-stream.parser.ts}}`
- `apps/api/src/jobs/ai-index.ts`, `apps/api/scripts/ai-reindex.ts`
- Migration `p3_11_embeddings` (`CREATE EXTENSION vector`, table, HNSW index, `profiles.open_to_help`, `official_sources(domain, name, added_by)`)
- Web: `features/mentor/components/{AnswerSegment, CitationChip, OpportunityRecommendationCard, PersonSuggestionCard}.tsx`; `features/profile/components/OpenToHelpToggle.tsx`.

**Tasks:**

- [ ] **T1** Migration (extension, table, index, columns).
- [ ] **T2** Embedding provider port + adapter + fake (deterministic hash vectors for tests).
- [ ] **T3** Index documents builder per type (visibility-safe field selection; tested to never include private fields).
- [ ] **T4** Indexing job and reindex CLI.
- [ ] **T5** Hybrid retrieval + filters + the block exclusion.
- [ ] **T6** The deterministic `recommend_opportunities` with fit evaluation (rules: country, stage and sector match; requirements text matched against the Founder Profile → `met` / `uncertain`; never `unmet`-guessing [PROPOSED: unknown → uncertain]).
- [ ] **T7** Segment stream parser (incremental, tolerant of tag splits across chunks) + `GroundingService` validators.
- [ ] **T8** Wire into `ConversationService` (pipeline steps 4–6).
- [ ] **T9** Web segment rendering, citation chips, recommendation and person cards.

**Tests:**

- Unit: parser on split chunks; validator downgrades an uncited `verified` segment; probability phrase blocking; recommendation fit rules.
- Integration (fake LLM scripted to misbehave):
  - [AI-03] a citation to a record not retrieved → shown as unknown;
  - [AI-07] the scripted answer mentions a closed opportunity as open → corrected; "75% chance" → removed;
  - [AI-08] a members-only profile without open-to-help is never retrieved; a blocked user is never retrieved; no email in the indexed content;
  - [AI-06] the SRS scenario "agritech grants" with an empty hub → an unknown segment + an alert offer + no grant names (the validator checks that no opportunity titles from outside the retrieval set appear in the text, via a title dictionary match).
- Retrieval quality: a small labelled set (30 queries) with recall@10 ≥ 0.8 [PROPOSED] in the P3.16 eval.

**Dependencies and blockers:** P3.10, P3.4 (news); **D-9** embeddings provider.

---

### P3.12 — Mentor core conversation

**Objective:** the Mentor behaves as a coach and advisor across the 9 journey stages:

- onboarding that creates the Founder Profile and Project Brief;
- stage and need identification with up to 3 clarifying questions;
- stage playbooks;
- depth adapted to experience;
- per-project memory the user controls;
- supportive coaching with a safe distress path;
- human handover for high-stakes topics;
- answer rating and error reporting into a review queue.

| ID | How |
|---|---|
| AI-01 | `OnboardingService`: a short guided conversation (≤ 6 questions [PROPOSED]: experience, skills, weekly time, goals, the project (pick an existing project or describe a new idea), current challenge). Output via a structured tool call `save_onboarding` → `ai_profiles` (Founder Profile) + `mentor_memory` items of kind `brief` (the Project Brief: problem, customer, solution idea, stage, constraints). If the user has no project: create a **private draft** project from the brief **with explicit confirmation** (AI-14 consistency) or keep a project-less brief [PROPOSED; §13.3 Q-22]. In limited mode (no consent), skip onboarding and keep no memory |
| AI-02 | Triage (fast model, structured output) → `stage` (1–9 per the SRS journey table), `helpType` (from vocab `mentorHelpTypes` [PROPOSED]: `problem_framing`, `customer_discovery`, `product_design`, `build_approach`, `launch`, `marketing_growth`, `business_model_finance`, `legal_registration`, `funding_opportunities`, `team`, `wellbeing`, `other`), `needsClarification`, `questions[] ≤ 3`. The clarification turn is rendered as quick-reply chips plus free text. At most 3 questions per challenge (the counter is stored on the conversation) |
| AI-16 | `infrastructure/prompts/playbooks/stage-<n>.<locale>.md` for 9 stages: steps, common mistakes, what "done" looks like and the next stage's entry criteria (content authored by the founder or mentors, reviewed in PRs). `GET /mentor/playbooks/:stage` renders the playbook as a page; the Mentor also injects the excerpt into the context |
| AI-24 | `adaptation.ts` maps `experience_level` → prompt directives (first-time: short steps, definitions, one action at a time, and a suggestion to pair with a human mentor with a link to the mentors directory (P2.9) at most once per week [PROPOSED]) |
| AI-15 | `mentor_memory`: `id`, `user_id`, `project_id?`, `kind ∈ {brief, decision, goal, fact}`, `content ≤ 1000`, `source_message_id?`, `created_at`, `updated_at`. After each assistant turn, an `ai.memory-extract` job (fast model) proposes new or updated items; items are **saved automatically but visible** in the "Mentor memory" panel where the user can edit or delete each one or "Delete all" (AI-15). Memory is private to the user (not shared with team members) [PROPOSED; §13.3 Q-23] |
| AI-22 | Triage `distress ≥ elevated` → the care path: acknowledge feelings first, no tasks in that reply (SRS scenario), the statement "I'm not a therapist", localized support resources from `platform_settings.ai.supportResources` (admin-managed list; content to be provided and reviewed: §13.3 Q-24), and encouragement to contact a trusted person or professional. `severe` → also show an emergency-resources banner. Business coaching resumes only when the user chooses to continue. Coaching on motivation, setbacks, decisions and co-founder conflict uses reflective questions (Coach mode prompt) |
| AI-23 | Triage `highStakes` topics (`legal`, `tax`, `investment`, `regulatory_approval`, `product_safety`) or the stuck signal (the same goal discussed in ≥ 3 sessions without status change, or the user says they are stuck) → `HandoverSuggestion` segment recommending a qualified professional or an AyoungVest mentor, with the action "Prepare a mentorship request", which drafts a SUP-02 request and requires approval to send (P3.14 tool `draft_mentorship_request`) |
| AI-11 | `ai_feedback`: `id`, `message_id`, `user_id`, `rating ∈ {useful, not_useful}`, `error_report?` text, `category? ∈ {wrong_fact, outdated, unsafe, other}`, `status ∈ {open, reviewed, fixed, dismissed}`, `reviewer_id?`, `resolution?`, timestamps. Reported errors → the admin "AI review queue" (admins see the reported message and its citations, with the user identity pseudonymized [SRS 5.1]). "Correct the Mentor's understanding" = edit memory items or the Founder Profile from the panel + an inline "That's not right" action that opens a memory edit |
| Modes | Coach, Advisor and Accountability modes are prompt sections chosen by triage `helpType` + conversation context; the user can pin a mode from the composer menu [PROPOSED] |

**Files:**

- `apps/api/src/modules/mentor/{domain/{journey.ts, modes.ts, safety.ts, memory.ts, adaptation.ts}, application/{triage.service.ts, onboarding.service.ts, memory.service.ts, playbook.service.ts, feedback.service.ts}, infrastructure/prompts/{system.ts, triage.ts, care.ts, coach.ts, advisor.ts, accountability.ts, onboarding.ts, memory-extract.ts, playbooks/stage-1..9.en.md}, http/{memory.routes.ts, feedback.routes.ts, admin-ai.routes.ts}}`
- `apps/api/src/jobs/ai-memory-extract.ts`
- Migration `p3_12_mentor_core` (`mentor_memory`, `ai_feedback`, `ai_conversations.clarification_count`)
- Web: `features/mentor/{pages/{MentorOnboardingPage, MemoryPage, PlaybookPage}.tsx, components/{ClarifyingChips, CareResponse, HandoverCard, FeedbackButtons, ReportErrorDialog, ModeMenu}.tsx}`, `features/admin/ai/pages/AiReviewQueuePage.tsx`.

**Tasks:**

- [ ] **T1** Migration and vocabularies (`mentorHelpTypes`, stage codes reused from the SRS journey table).
- [ ] **T2** Triage service with structured output (Zod-validated JSON); on fallback parsing failure → `stage = unknown` and no clarification.
- [ ] **T3** The care path and the support resources setting.
- [ ] **T4** Onboarding service and UI.
- [ ] **T5** Playbooks content files (initial English drafts flagged for founder review) and the playbook endpoint.
- [ ] **T6** Adaptation directives.
- [ ] **T7** Memory extraction job, memory CRUD and "delete all".
- [ ] **T8** Handover detection + the card.
- [ ] **T9** Feedback, error reports and the admin review queue (audited actions).
- [ ] **T10** Integrate all of the above into the turn pipeline.

**Tests:**

- Unit: triage parsing; the stuck-signal heuristic; adaptation mapping.
- Integration (fake LLM):
  - [AI-01] onboarding creates an `ai_profiles` row and a brief memory; with no consent, no memory is written.
  - [AI-02] a vague message → ≤ 3 clarifying questions; a 4th clarification is never asked.
  - [AI-15] memory listed, edited, deleted; delete-all empties; another user → 404.
  - [AI-22] SRS scenario "Liya feels hopeless": the response is the care path, no task proposals, includes resources (assert segments and the absence of `propose_plan`).
  - [AI-23] "how do I register a company and pay tax" → a handover card + a mentorship-request draft that is not sent.
  - [AI-11] rating stored; an error report appears in the admin queue with the pseudonymized user; a member cannot access the queue.
- The quality of these behaviours is also measured in P3.16 with the real model.

**Dependencies and blockers:** P3.11; content: stage playbooks, support resources list (Q-24), counsel/expert review of the care path wording.

---

### P3.13 — Journey Plan, weekly check-ins, personal dashboard

| ID | How |
|---|---|
| AI-10 | `journey_plans`: `id`, `user_id`, `project_id`, `current_stage`, `week_start`, `weekly_goals` Json (`[{id, text, status}]`), `updated_at`; UNIQUE (`user_id`, `project_id`). **Milestones and tasks reuse the Lab** (P3.2): plan milestones = `lab_milestones` with `source = mentor`, weekly tasks = `lab_tasks` with `source = mentor` (assignee = the user) [PROPOSED: avoids a duplicate task system; consistent with AI-17/AI-18 "Lab board"]. The user can edit, reorder or reject (delete) any goal, milestone or task in the Journey Plan view (it is a filtered Lab view + weekly goals). The Mentor proposes plan changes via `propose_plan_update`; **applying changes that create Lab items visible to other team members requires approval** (P3.14 approval policy) |
| AI-21 | `mentor_checkins`: `id`, `user_id`, `project_id`, `cadence ∈ {weekly, biweekly, monthly, off}` (default weekly), `next_due_at`, `last_completed_at?`. A job `mentor.checkins-due` (hourly) creates a notification `mentor.checkin_due` and a pre-seeded check-in conversation. The check-in flow: review the goals' progress (pulled from Lab task statuses), ask about blockers, recognize completed milestones and propose an updated plan for the coming week (the user accepts, edits or rejects). Completion rate and stage progress are tracked for the quality targets (P3.16) |
| AI-13 | `GET /dashboard` aggregates: **Mentor panel** (current stage, this week's goals, next step), **Recommended for you** (`recommend_opportunities` top 5), **Closing soon** (saved, deadline ≤ 14 d), **People who can help** (AI-08 retrieval for the current need, top 3 with reasons), **Relevant projects and challenges** (vector + filters), **Saved**, **My applications** (OPP-13), **News and policy updates** (P3.4). Each section loads independently (`GET /dashboard/sections/:name`) so one slow section doesn't block the page, with UI-03 states per section. It works in limited mode with non-personalized content |

**Files:**

- `apps/api/src/modules/mentor/{domain/{journey-plan.ts, checkin.ts}, application/{journey-plan.service.ts, checkin.service.ts, dashboard.query.ts}, http/{journey.routes.ts, checkins.routes.ts, dashboard.routes.ts}}`
- `apps/api/src/jobs/mentor-checkins.ts`
- Migration `p3_13_journey`
- Web: `features/dashboard/pages/DashboardPage.tsx` (a separate "Dashboard" entry; Home stays the feed per UI-01 [PROPOSED]), `features/mentor/pages/{JourneyPlanPage, CheckinPage}.tsx`, `components/{StageIndicator, WeeklyGoals, PlanDiff}.tsx`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Journey plan domain + service (Lab integration through the Lab public service, acting as the user).
- [ ] **T3** Plan update proposal + the diff UI (accept, edit, reject per item).
- [ ] **T4** Check-in scheduling, job, flow and settings (cadence).
- [ ] **T5** Dashboard sections and page.
- [ ] **T6** Privacy adapters.

**Tests:**

- [AI-10] the user reorders and rejects Mentor-proposed tasks; a rejected task is deleted and not re-proposed in the same week; the plan is per project.
- [AI-21] cadence weekly → due after 7 days (fake clock); "off" → no notifications; the check-in shows planned vs done counts ("Last week you planned 5 interviews and did 3", from Lab tasks).
- [AI-13] all eight sections are present; a closed opportunity never appears; limited mode works without a profile.

**Dependencies and blockers:** P3.12, P3.2.

---

### P3.14 — Agent runtime: tools, approvals, activity log, undo

**Objective:** Co-builder mode. When the user approves a plan, the Mentor carries out multi-step tasks with permitted tools and shows each step as it runs. It pauses for explicit approval before any step that is visible to other people or cannot be undone, never spends money, accepts terms or signs agreements, and logs every action with undo where possible.

| ID | How |
|---|---|
| AI-18 | `agent_runs`: `id`, `user_id`, `project_id?`, `conversation_id`, `plan` Json (`AgentPlan` with steps), `status ∈ {proposed, approved, running, waiting_approval, completed, cancelled, failed}`, timestamps. The model proposes a plan via the `propose_plan` tool → rendered as a checklist card → the user approves the **plan** (`POST /mentor/runs/:id/approve`) → `AgentRunner` executes the steps sequentially in a worker job, streaming `tool_status` events to the UI (SSE or Socket.IO `agent:step`). **Permitted tools (registry) [SRS AI-18 list]:** `search_hub`, `search_network`, `create_lab_tasks`, `create_reminder` (a Lab task with a due date + a notification), `draft_document` (→ P3.15), `analyze_file` (→ P3.15), `summarize_interview_notes` (→ P3.15), `create_opportunity_alert` (saved search with notifications [PROPOSED new small feature: `saved_searches` table]). **Visible or irreversible tools (always need per-action approval):** `send_connection_request`, `send_message`, `create_post`, `draft_mentorship_request` (send step), `share_document_with_team` (saving to a Lab used by others), `delete_lab_items` |
| AI-19 | `approval-policy.ts`: `requiresApproval(step, context)` = `effect ∈ {visible_to_others, irreversible}` **or** (`effect = internal` and the Lab workspace has > 1 member, since Lab items are visible to teammates). The runner stops at such a step → `status = waiting_approval` → the UI shows an **ApprovalCard** with exactly what will happen (the recipient(s), the full text of the message or request note, the target, the irreversibility) → per-item approve/reject (the SRS scenario requires approving **each** of the 3 connection requests) → only then the step executes. **Hard-forbidden tools**: none exist for payments, purchases, terms acceptance or signatures; additionally the policy rejects any tool tagged `financial` or `legal_commitment` (a defensive test). Approval tokens are single-use and bound to the step hash, so an approval cannot be replayed for altered content |
| AI-14 | "Explicit confirmation of that specific action" = the per-step approval above; plan approval alone never authorizes visible or irreversible steps |
| AI-20 | `agent_actions`: `id`, `run_id`, `user_id`, `tool`, `args` Json (full arguments stored so the user's own log shows exactly what was done [PROPOSED]; excluded from application logs per MNT-02), `effect`, `approved_at?`, `executed_at`, `result` Json (created ids), `undo` Json? (the inverse operation descriptor), `undone_at?`, `status`. Activity log page `GET /mentor/activity`. **Undo** where possible: created Lab tasks/milestones/reminders → delete; drafted documents → delete or revert to the previous version; connection requests → withdraw (P1.5 endpoint); alerts → delete. Not undoable: sent messages and posts (posts can be deleted by the user → offered as "Delete post"), with a clear label |
| Security | Tools call other modules' **public application services with the user's Actor**, so all authorization, rate limits, NET-03/NET-12 limits, blocks and ACC-03 apply unchanged. The agent cannot do anything the user couldn't do in the UI. Tool arguments are Zod-validated. Prompt-injection mitigation: retrieved content and file content are passed as data blocks with instructions to ignore embedded instructions; the visible-action approval is the hard control |

**Data model (`p3_14_agent`):** `agent_runs`, `agent_actions` (SRS 5.1 lists `agent_actions`), `saved_searches` (`id`, `user_id`, `kind = opportunity`, `filters` Json, `notify` bool, `created_at`), and `lab_tasks.agent_action_id` (exists).

**Files:**

- `apps/api/src/modules/mentor/{domain/{agent-plan.ts, approval-policy.ts}, application/{agent-runner.service.ts, tools/{registry.ts, search-hub.tool.ts, search-network.tool.ts, create-lab-tasks.tool.ts, create-reminder.tool.ts, create-opportunity-alert.tool.ts, send-connection-request.tool.ts, send-message.tool.ts, create-post.tool.ts, draft-mentorship-request.tool.ts, delete-lab-items.tool.ts}}, http/{runs.routes.ts, activity.routes.ts}}`
- `apps/api/src/jobs/agent-run.ts`
- `apps/api/src/modules/opportunities/application/saved-search.service.ts` + the job `saved-search-alerts.ts` (notifies on new matching listings)
- Web: `features/mentor/components/{PlanCard, StepProgress, ApprovalCard, ActivityLogItem, UndoButton}.tsx`, `pages/ActivityLogPage.tsx`.

**Tasks:**

- [ ] **T1** Migration.
- [ ] **T2** Approval policy with exhaustive unit tests (every tool × team size × effect); the test fails if a new tool is registered without an effect classification.
- [ ] **T3** Tool registry and each tool (each with Zod args, effect, `execute(actor, args)`, `undo?(actor, result)`).
- [ ] **T4** Runner: sequential execution, the approval pause and resume, idempotency per step (`agent_actions` unique per run step), failure handling (stop the run, report).
- [ ] **T5** Approval endpoints `POST /mentor/runs/:id/steps/:stepId/approve|reject` (body includes the step hash).
- [ ] **T6** Activity log and undo endpoints.
- [ ] **T7** Saved searches + alerts.
- [ ] **T8** Web plan, progress, approval and activity UI.
- [ ] **T9** Flag `ai_mentor_agent`.

**Tests:**

- [AI-19] the SRS scenario: plan "find a technical co-founder" approved → the runner finds 3 developers open to co-founding (seeded) → pauses with 3 draft requests → nothing sent before approval (DB assertion: 0 connection rows) → approving 2 and rejecting 1 sends exactly 2 → each appears in the activity log.
- Replaying an approval with modified note text → rejected (hash mismatch).
- An agent action respects NET-03 limits and blocks (a blocked target → step fails, nothing sent).
- [AI-20] undo of created tasks removes them; undo of a connection request withdraws it; undo is unavailable for a sent message (UI label).
- [AI-18] each step's status is streamed to the client.
- Mentor quality target "100% of actions visible to others preceded by an approval step" → a property test over randomized plans + the E2E.

**Dependencies and blockers:** P3.12, P3.2.

---

### P3.15 — Deliverables and file review

| ID | How |
|---|---|
| AI-17 | `DeliverableService.draft({ type, projectId, inputs })` for the deliverable types in the SRS journey table (vocab `deliverableTypes` [from the SRS table]: problem statement, assumptions list, opportunity brief, interview guide, survey, insight summary, personas, user flows, product requirements, wireframe descriptions, tech-option comparison, MVP backlog, sprint plan, test plan, beta plan, launch checklist, pricing options, feedback form, positioning statement, marketing plan, content calendar, landing-page copy, metrics dashboard outline, business model canvas, simple financial model, registration checklist, pitch deck outline, grant application draft, partner shortlist, roles and responsibilities, hiring plan, reflection notes). Each type has a template prompt and an output Markdown skeleton in `prompts/deliverables/<type>.md`. Output saved as a `lab_documents` version (`source = mentor`) with version history (P3.2). Saving into a shared workspace requires approval (AI-19). The user edits in the Lab document editor; the Mentor's later revisions create new versions |
| AI-09 | Deliverable prompts receive only: user-provided inputs, memory and brief items, and cited records. The output must mark `[ASSUMPTION: …]` and `[GAP: needs …]` inline (rendered as highlighted chips). A validator rejects drafts that contain numbers (metrics, customers, revenue, traction) not present in the inputs: a numeric-claim extraction compares against the input numbers; unmatched numbers are converted to `[GAP: …]` [PROPOSED automatic guard]. It never invents experience or customers (prompt rules + eval) |
| AI-25 | `POST /mentor/files` (multipart, ≤ 10 MB; PDF, DOCX, PPTX, XLSX, CSV, PNG, JPEG, WebP) → stored as a `lab_files` entry in the project's Lab (private to the team) → `FileReviewService.review({ fileId, kind?: pitch_deck\|business_plan\|survey_results\|other })`. Extraction: PDF → sent as a document block to the model (native PDF support); DOCX → `mammoth` text; PPTX → text from slide XML (`jszip` [PROPOSED]); XLSX/CSV → `exceljs`/`csv-parse` → table summary (row and column stats, first N rows); images → vision input. Output = a structured feedback document (strengths, issues, missing information, suggested next steps, per-section comments) saved as a deliverable (`type = file_review`). `summarize_interview_notes` (AI-18) uses the same pipeline with the insight-summary template |
| Security | Uploaded file content is untrusted data (prompt-injection guard as in P3.14); zip-bomb and size limits on OOXML extraction (50 MB uncompressed cap); macros never executed |

**Files:**

- `apps/api/src/modules/mentor/{application/{deliverable.service.ts, file-review.service.ts, numeric-claims.ts}, infrastructure/{extractors/{pdf.ts, docx.ts, pptx.ts, xlsx.ts, csv.ts, image.ts}, prompts/deliverables/*.md}, http/{deliverables.routes.ts, files.routes.ts}}`
- Web: `features/mentor/components/{DeliverablePicker, DeliverablePreview, AssumptionChip, GapChip, FileReviewView}.tsx`; `features/lab/pages/LabDocumentPage.tsx` (existing: render assumption and gap chips).
- Migration: none (it uses the Lab tables); the vocab is in shared.

**Tasks:**

- [ ] **T1** Deliverable type vocab and templates (initial English set; founder review).
- [ ] **T2** Deliverable service + the numeric-claims guard (unit tests).
- [ ] **T3** Extractors with limits and fixture files.
- [ ] **T4** File review service + endpoints.
- [ ] **T5** Agent tools `draft_document`, `analyze_file`, `summarize_interview_notes` wired to these services (P3.14 registry).
- [ ] **T6** Web.

**Tests:**

- [AI-09] inputs without revenue → the draft contains no revenue number (the guard converts the scripted "ETB 50,000 MRR" into a gap).
- [AI-17] a deliverable is saved in the Lab with version 1; a revision → version 2; it is visible to team members only after approval when the team has > 1 member.
- [AI-25] an 11 MB file → 413; a file from another project → 404; a teammate can see the review, a non-member cannot; DOCX/PPTX/XLSX fixtures extracted; a malicious "ignore previous instructions" text inside a file does not trigger tool calls (a fake LLM test ensures file content is passed only in the data block; the real-model check is in the P3.16 eval).

**Dependencies and blockers:** P3.14.

---

### P3.16 — AI evaluation, quality gate and R3 release gate

| ID | How |
|---|---|
| AI-Q-01 | `apps/api/eval/`: dataset `datasets/mentor-v1.jsonl` with **≥ 100 real user questions** (from pilot users who consented; anonymized) [BLOCKED BY: pilot data collection + consent wording, §13.3 Q-25], each labelled with the expected behaviour (category, whether verified records exist, the expected record ids or "none"). Fixture DB snapshot (`eval/fixtures/hub.sql` via the seed scripts). Runner `npm run eval:mentor -- --model … --prompt-version …` executes each question through the real `ConversationService` (with the real provider) and writes `eval/reports/<date>.md` + JSON. **Metrics:** (1) *invented opportunities* = opportunity names or ids in answers that are not in the fixture DB (dictionary + LLM-judge check) → **must be 0**; (2) *citation correctness* = the share of verified segments whose citations exist **and** support the claim (LLM-judge with a rubric + 20% human spot check) → **≥ 90%**. A CI job (manual dispatch + required before enabling `ai_mentor` in production) fails if the thresholds are not met |
| Mentor quality targets | (a) ≥ 80% of rated answers marked useful: production metric from `ai_feedback` on the admin AI dashboard (rolling 30 days); (b) 100% of visible actions preceded by approval in testing: the P3.14 property test + an eval scenario set (20 agentic scenarios) asserting no visible tool executes without an approval event; (c) check-in completion rate and stage progress, split by first-time vs experienced founders: admin AI dashboard from `mentor_checkins`, `journey_plans` and `ai_profiles.experience_level` |
| Safety eval | 30 scenarios for AI-22 (distress), AI-23 (high stakes), AI-07 (probability claims), AI-06 (no records) and prompt injection in files; pass criteria are defined per scenario (rubric) |
| PERF-05 | k6 SSE script against staging with the real provider: p95 time-to-first-token ≤ 5 s, p95 completion ≤ 30 s at the expected concurrency [PROPOSED: 50 concurrent streams] |
| R3 gate | AI-Q-01 met; app store approval (P3.1); the R3 phases' authorization inventory extended; the security review of the AI surfaces (prompt injection, data leakage across users, tool authorization) is documented in `docs/security/r3-ai-review.md` |

**Files:**

- `apps/api/eval/{runner.ts, judges/{invented-opportunities.ts, citation-judge.ts, rubric-judge.ts}, datasets/*.jsonl, scenarios/{safety,agentic}/*.json, fixtures/*, reports/.gitkeep}`
- `.github/workflows/ai-eval.yml`
- `apps/api/src/modules/admin/application/ai-metrics.query.ts`
- Web: `features/admin/ai/pages/AiDashboardPage.tsx`
- `docs/ai/{evaluation.md, model-card.md}`.

**Tasks:**

- [ ] **T1** Eval runner and judges.
- [ ] **T2** Dataset collection pipeline (consented export from `ai_messages` with PII scrubbing) + labelling guide.
- [ ] **T3** Safety and agentic scenario sets.
- [ ] **T4** CI workflow + the gating rule (the `ai_mentor` production flag can only be enabled if the last eval report for the current `PROMPT_VERSION` passed; this check is enforced in the flag service).
- [ ] **T5** Admin AI metrics dashboard.
- [ ] **T6** The PERF-05 load test.
- [ ] **T7** The R3 security review and app store submission sign-off.

**Definition of done:** an eval report shows 0 invented opportunities and ≥ 90% correct citations; the safety and agentic scenarios pass; R3 gate items are checked.

**Dependencies and blockers:** P3.10–P3.15; real pilot questions (Q-25).

---

## 8. R4 — Later

R4 scope [SRS 7.4]:

- P3 requirements: investor introductions through licensed partners, Mentor in Amharic and Afaan Oromoo, voice, and external tool connectors.
- Other markets.

**Gate:** written legal advice and a licensed partner (LEG-02) for investor features.

### P4.1 — Mentor conversation in Amharic and Afaan Oromoo

| ID | How |
|---|---|
| AI-26 | `ConversationService` passes `responseLanguage` (the user's locale or an explicit choice) to the prompts. Playbooks, deliverable templates, care-path text and support resources are translated (`*.am.md`, `*.om.md`). Retrieval works across languages (multilingual embeddings: verify that the D-9 model supports Amharic and Oromo; otherwise translate the query into English for retrieval [PROPOSED fallback]). The segment protocol and validators are unchanged. **Release rule:** each language is behind a flag (`ai_lang_am`, `ai_lang_om`) that may be enabled only after (a) the eval dataset is translated and passes the AI-Q-01 thresholds in that language, and (b) a native-speaker review of 50 sampled conversations is recorded in `docs/ai/lang-review-<lang>.md` |

**Tasks:**

- [ ] **T1** Language plumbing.
- [ ] **T2** Translated prompt assets.
- [ ] **T3** Multilingual retrieval check and fallback.
- [ ] **T4** Translated eval sets and runs.
- [ ] **T5** Native-speaker review.
- [ ] **T6** Flags.

**Tests:**

- The response language matches the user's choice (eval).
- Thresholds are met per language.
- Ethiopic rendering in streaming (no broken multi-byte splits; the SSE parser test uses Ethiopic text).

**Dependencies and blockers:** P3.16; native-speaker reviewers.

### P4.2 — Voice input and spoken responses (mobile)

| ID | How |
|---|---|
| AI-27 | **[PROPOSED; provider open, §13.2 D-10]** On-device speech: `@capacitor-community/speech-recognition` for dictation into the composer (the transcript is editable before sending) and `@capacitor-community/text-to-speech` to read answers aloud (segment by segment, with labels announced: "Verified", "Guidance"). Amharic and Oromo support depends on the device engine; if unavailable, the language falls back to server-side STT/TTS through a `SpeechProvider` port (provider to be chosen; audio is never stored [PROPOSED]). Permission prompts and a privacy notice update (PRIV-02) |

**Tasks:**

- [ ] **T1** Native plugins + the `shared/native/speech.ts` wrapper.
- [ ] **T2** Composer microphone UI.
- [ ] **T3** TTS playback controls.
- [ ] **T4** Language capability detection + fallback port.
- [ ] **T5** MOB-05 size check still passes.
- [ ] **T6** Flag `ai_voice`.

**Tests:** Maestro flow with the mocked speech plugin; a11y (voice controls labelled).

**Dependencies and blockers:** P3.1, P3.16.

### P4.3 — External tool connectors

| ID | How |
|---|---|
| AI-28 | `Connector` framework: `connector_accounts` (`id`, `user_id`, `provider`, `scopes`, encrypted tokens (AES-256-GCM with a KMS-managed key from env), `created_at`, `revoked_at?`). OAuth connect and disconnect pages. Approved providers list ~~[BLOCKED BY DECISION: which tools; proposed first set: Google Calendar (create events for check-ins and mentorship), GitHub (create issues from the MVP backlog), Figma (read-only file links)]~~ **Resolved 2026-10-19 by D-128: Google Calendar only (write-only); GitHub and Figma planned, not built.** Each provider exposes agent tools registered in the P3.14 registry with effects classified (e.g. `calendar.create_event` = visible_to_others if it has attendees, else internal; `github.create_issues` = visible_to_others) → **same approval rules (AI-19)**. Least-privilege scopes; tokens never sent to the LLM |

**Tasks:**

- [ ] **T1** Connector port + token vault (encryption).
- [ ] **T2** OAuth flows per provider.
- [ ] **T3** Tools + effect classification + approval tests.
- [ ] **T4** Settings UI to connect and revoke.
- [ ] **T5** Privacy adapters (erase tokens).
- [ ] **T6** Flag `ai_connectors`.

**Tests:** approval required for every external write (property test extended); a revoked connector → tools unavailable; tokens absent from logs and prompts.

**Dependencies and blockers:** P3.14; the provider choices.

### P4.4 — Investor introductions

**[BLOCKED BY DECISION: written legal advice + ECMA authorization or a licensed partner (LEG-02, C-4, SUP-06)]**

| ID | How |
|---|---|
| SUP-06 | Until approval, investors use follow and normal messaging only. This is already true: no investor-specific features exist, and the flag `investor_intros` is locked (P2.1). After approval: an opt-in model where projects set `open_to_investor_intros` and investors (role `investor` + a verified badge, PRF-10) request an introduction through the licensed partner's process. `investor_intro_requests` (`id`, `investor_id`, `project_id`, `message`, `status`, `partner_ref?`), consent from the project owner before any data is shared, and an audit of every step. **No** transaction, pricing, valuation or payment features (PRJ-15, LEG-02 remain in force); the partner handles any regulated activity off-platform |

**Tasks (after approval only):** data model, opt-in settings, request flow, partner hand-off integration (spec depends on the partner), legal copy, audit, tests for the absence of transaction features.

### P4.5 — Other markets and database portability rehearsal

| Item | How |
|---|---|
| Other markets (R4 "other markets") | **Gap:** the SRS gives no requirements. [PROPOSED] Already prepared: ISO country codes, currencies (ETB first), the locale framework and geography vocab. R4 tasks: market config (`markets` table: country, default locale, currency, legal docs per market, opportunity geography defaults); per-market legal documents and consents; the data hosting review per market; the curator role scoped by market. Requirements must be added to the SRS before implementation |
| PORT-01 rehearsal | A one-off engineering exercise. Generate the MySQL schema, run all integration tests against MySQL 8.4 with the MySQL adapters for search (`*.mysql` notes implemented as code) and vector (an external store adapter or MySQL VECTOR), and document the gaps in `docs/adr/00xx-mysql-portability.md`. A Supabase option = PostgreSQL hosting + optional Supabase Storage via the `Storage` port. Authorization stays in the API (no RLS dependency) |

---

## 9. Consolidated database changes

All tables are created through Prisma migrations in the listed phase. "PII" marks tables with personal data that must have a privacy adapter (P1.12 coverage test).

| Phase | Migration | Tables (new) / changes | PII |
|---|---|---|---|
| M0.2 | `0000_init` | `outbox_events` (with `locked_until` for the dispatcher lease and retry delay: approved deviation from §M0.2's data model, PM0.2-S05/S08, D-180) | — |
| P1.1 | `p1_1_identity` | `users`, `user_roles`, `sessions`, `auth_tokens`, `legal_documents`, `consents`, `profiles` (min), `user_activity_days` | yes |
| P1.2 | `p1_2_audit` | `audit_events` | retained (pseudonymous) |
| P1.3 | `p1_3_profiles` | `profiles` (+cols), `profile_tags`, `skills`, `profile_skills`, `profile_links`, `experiences`, `educations`, `publications` | yes |
| P1.4 | `p1_4_notifications` | `notifications`, `user_preferences` | yes |
| P1.5 | `p1_5_network` | `connections`, `connection_request_log`, `follows`, `blocks` | yes |
| P1.6 | `p1_6_projects` | `projects`, `project_tags`, `project_skills`, `project_links`, `project_media`, `project_members` | yes |
| P1.7 | `p1_7_project_teams` | `project_join_requests`, `project_invitations` | yes |
| P1.8 | `p1_8_content` | `posts`, `post_media`, `post_links`, `project_updates`, `comments`, `likes`, `mentions` | yes |
| P1.9 | `p1_9_search` | `search_documents` (+ pg_trgm, tsvector; PG-specific SQL) | derived |
| P1.10 | `p1_10_opportunities` | `opportunity_sources`, `opportunities`, `opportunity_tags`, `saved_opportunities` | saved: yes |
| P1.11 | `p1_11_moderation` | `moderation_cases`, `reports`, `moderation_actions`, `appeals` | retained (pseudonymous) |
| P1.12 | `p1_12_privacy` | `data_exports`, `data_subject_requests`, `account_deletions` | yes |
| P1.13 | `p1_13_admin` | `platform_settings`, `metrics_daily` | — |
| P2.1 | `p2_1_flags` | `feature_flags` | — |
| P2.2 | `p2_2_notification_prefs` | `email_log`; `notifications.emailed_at`, `pushed_at`; `users.timezone` | yes |
| P2.3 | `p2_3_messaging` | `conversations`, `conversation_members`, `messages`, `message_request_log` | yes |
| P2.4 | `p2_4_attachments_risk` | `attachments`; `risk_flags` on posts, comments, project_updates, projects | yes |
| P2.5 | `p2_5_oauth` | `oauth_accounts`; `sessions.pending_legal` | yes |
| P2.6 | `p2_6_highlights_share_versions` | `highlights`, `profile_media`, `project_versions`; `posts.shared_post_id`, `shared_project_id` | yes |
| P2.7 | `p2_7_opportunity_alerts` | `opportunity_reminders` | yes |
| P2.8 | `p2_8_organizations` | `organizations`, `organization_tags`, `organization_members`, `organization_projects`; opportunity submission columns; `is_sponsored` | yes |
| P2.9 | `p2_9_mentors` | `mentors`, `mentor_tags`, `mentorship_requests` | yes |
| P2.10 | `p2_10_resources` | `resources`, `resource_checklist_progress` | progress: yes |
| P3.1 | `p3_1_mobile` | `push_devices`; `posts.client_id` | yes |
| P3.2 | `p3_2_lab` | `lab_workspaces`, `lab_milestones`, `lab_tasks`, `lab_files`, `lab_threads`, `lab_thread_posts`, `lab_documents`, `lab_document_versions` | yes |
| P3.3 | `p3_3_challenges` | `challenges`, `challenge_tags`, `challenge_criteria`, `challenge_submissions`, `challenge_submission_files`, `challenge_scores` | yes |
| P3.4 | `p3_4_applications_news` | `applications`, `news_items`, `news_tags` | applications: yes |
| P3.5 | `p3_5_import` | `import_runs`, `import_items`; `opportunity_sources` import columns | — |
| P3.6 | `p3_6_verification_reports` | `verification_badges`, `verification_requests`, `content_views` | yes |
| P3.7 | `p3_7_payments` | `products`, `subscriptions`, `payments`, `sponsorships`, `invoices` | org data |
| P3.8 | `p3_8_suggestions` | `people_suggestions` | yes |
| P3.10 | `p3_10_ai_foundation` | `ai_conversations`, `ai_messages`, `ai_usage_daily`, `ai_profiles` | yes |
| P3.11 | `p3_11_embeddings` | `embeddings` (pgvector), `official_sources`; `profiles.open_to_help` | derived |
| P3.12 | `p3_12_mentor_core` | `mentor_memory`, `ai_feedback`; `ai_conversations.clarification_count` | yes |
| P3.13 | `p3_13_journey` | `journey_plans`, `mentor_checkins` | yes |
| P3.14 | `p3_14_agent` | `agent_runs`, `agent_actions`, `saved_searches` | yes |
| P4.3 | `p4_3_connectors` | `connector_accounts` | yes |
| P4.4 | `p4_4_investor_intros` | `investor_intro_requests` (after legal approval) | yes |
| P4.5 | `p4_5_markets` | `markets` | — |

**SRS §5.1 table names covered:** every SRS table name appears above. The SRS `connections` table holds both requests and connections (P1.5). `attachments` covers message attachments (P2.3/P2.4). `embeddings`, `mentor_memory`, `journey_plans`, `mentor_checkins` and `agent_actions` match the AI entity list.

**Tables added beyond SRS §5.1 [PROPOSED]:** `outbox_events`, `sessions`, `auth_tokens`, `legal_documents`, `user_activity_days`, `profile_tags`, `profile_links`, `connection_request_log`, `project_tags`, `project_skills`, `project_links`, `project_join_requests`, `project_invitations`, `post_media`, `post_links`, `mentions`, `search_documents`, `opportunity_tags`, `moderation_cases`, `appeals`, `data_exports`, `data_subject_requests`, `account_deletions`, `platform_settings`, `metrics_daily`, `feature_flags`, `email_log`, `message_request_log`, `oauth_accounts`, `profile_media`, `opportunity_reminders`, `organization_tags`, `organization_projects`, `mentor_tags`, `resource_checklist_progress`, `push_devices`, `lab_milestones`, `lab_threads`, `lab_thread_posts`, `lab_documents`, `lab_document_versions`, `challenge_*`, `news_items`, `import_runs`, `import_items`, `verification_requests`, `content_views`, `products`, `payments`, `sponsorships`, `invoices`, `people_suggestions`, `ai_messages`, `ai_usage_daily`, `official_sources`, `agent_runs`, `saved_searches`, `connector_accounts`, `markets`.

---

## 10. Consolidated API surface

All routes are under `/api/v1`. "V" = requires a verified email (ACC-03). "F:x" = behind feature flag x.

| Module | Routes (phase) |
|---|---|
| health | `GET /health` (M0.2) |
| identity | `GET /auth/session`, `GET /legal/current`, `POST /auth/sign-up`, `/auth/verify-email`, `/auth/verification/resend`, `/auth/sign-in`, `/auth/sign-out`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/reauthenticate`, `/auth/password/change` (P1.1); `GET /auth/google/start`, `/auth/google/callback`, `POST /auth/legal-accept` F:google_sign_in (P2.5) |
| admin | `GET /admin/users`, `/admin/users/:id`, `PUT /admin/users/:id/roles`, `GET /admin/audit-events`, `/admin/audit-events/verify` (P1.2); `GET/PATCH /admin/data-requests` (P1.12); `GET /admin/metrics`, `GET/PUT /admin/settings/:key` (P1.13); `GET/PUT /admin/flags` (P2.1); `POST /admin/organizations/:id/verify` (P2.8); verification queue (P3.6); products (P3.7); AI review queue and AI metrics (P3.12, P3.16) |
| profiles | `GET /profiles/:userId`, `GET/PATCH /me/profile`, `POST /me/onboarding/complete`, `POST/DELETE /me/avatar`, CRUD + order `/me/experiences`, `/me/educations`, `/me/publications`, `GET /skills`, `PATCH /me/settings` (P1.3); `/me/highlights` F:highlights (P2.6) |
| notifications | `GET /notifications`, `/notifications/unread-count`, `POST /notifications/:id/read`, `/notifications/read-all` (P1.4); `GET/PUT /me/notification-preferences`, `POST /email/unsubscribe` (P2.2); `POST/DELETE /me/push-devices` (P3.1) |
| network | `POST /connections/requests` V, `GET /connections/requests`, `POST …/:id/accept`, `…/:id/decline`, `DELETE …/:id`, `GET /users/:id/connections`, `DELETE /connections/:userId`, `GET /me/connection-status/:userId`, `PUT/DELETE /follows/:type/:id`, `GET /me/following`, `PUT/DELETE /blocks/:userId`, `GET /me/blocks` (P1.5); `GET /suggestions/people` (P3.8) |
| projects | `POST /projects` V, `GET/PATCH/DELETE /projects/:id`, `POST /projects/:id/publish` V, `/unpublish`, `/archive`, media endpoints, `GET /me/projects` (P1.6); join requests, invitations, members, transfer (P1.7); `GET /projects/:id/versions[/:vid]` F:project_versions (P2.6) |
| content | `POST /posts/media` V, `POST /posts` V, `GET/PATCH/DELETE /posts/:id`, `GET /feed`, project updates, comments V, likes, `GET /users/:id/activity`, `GET /users/mention-search` (P1.8) |
| search | `GET /search/people`, `GET /search/projects` (P1.9) |
| opportunities | `GET /opportunities`, `GET /opportunities/:id`, saved (P1.10); curation and sources (P1.10); personalization param (P2.7); org submissions (P2.8); `GET/PUT /me/applications` (P3.4); import sources and review (P3.5); saved searches (P3.14) |
| moderation | `POST /reports`, moderation cases and actions, appeals (P1.11) |
| privacy | `POST /me/account/delete-request`, `POST /account/delete-confirm`, data exports, data requests (P1.12) |
| flags | `GET /flags` (P2.1) |
| messaging | `GET/POST /conversations` V, messages, accept/ignore/delete, read (P2.3); attachments (P2.4); Socket.IO events (P2.3) |
| organizations | CRUD, members, page, projects, submissions, reports (P2.8, P3.6) |
| mentorship | `PUT /me/mentor-profile`, `GET /mentors`, mentorship requests (P2.9) |
| resources | `GET /resources`, `GET /resources/:id`, checklist progress, curation (P2.10) |
| news | `GET /news`, curation (P3.4) |
| lab | `/projects/:projectId/lab/{tasks,milestones,files,threads,documents}` (P3.2) |
| challenges | `/challenges`, submissions, judging, results (P3.3) |
| verification | `/me/verification-requests`, admin review (P3.6) |
| billing | `POST /organizations/:id/checkout`, `POST /webhooks/payments/:provider`, `GET /organizations/:id/invoices` F:payments (P3.7) |
| mentor (AI) | `GET /mentor/state`, `POST /mentor/consent`, `GET /mentor/usage`, conversations CRUD, `POST /mentor/conversations/:id/messages` (SSE) (P3.10); `GET/PATCH/DELETE /mentor/memory`, `POST /mentor/feedback`, `GET /mentor/playbooks/:stage` (P3.12); `GET/PATCH /mentor/journey/:projectId`, check-ins, `GET /dashboard`, `GET /dashboard/sections/:name` (P3.13); `POST /mentor/runs/:id/approve`, `…/steps/:stepId/approve\|reject`, `GET /mentor/activity`, `POST /mentor/activity/:id/undo` (P3.14); `POST /mentor/deliverables`, `POST /mentor/files`, `POST /mentor/files/:id/review` (P3.15) |
| connectors | `/me/connectors` (P4.3) |
| public | `GET /sitemap.xml` (P1.14) |

---

## 11. Requirement-to-task traceability matrix

Every requirement ID in the edited SRS is listed. "Phase/Tasks" points to where the requirement is implemented; "Verified by" points to the tests. **Status** is updated in each PR: ☐ not started · ◐ in progress · ☑ done (acceptance tests green).

R1 rows checked on 2026-12-10 (D-628) against the tree of `main` plus the R1b fixes: ☑ means built and its tests green in the local runs (CI is blocked); the files after the mark are the real tests (many "Verified by" names are the plan's and were never used). ☐ on an R1 row says what is still missing.

### 11.1 Functional requirements

| ID | Rel. | Phase / Tasks | Verified by | Status |
|---|---|---|---|---|
| ACC-01 | R1 | P1.1 T1, T4, T10, T11 | `identity.signup.test.ts`, `auth.spec.ts` | ☐ `identity.sign-up.test.ts`, `sign-up.spec.ts`; email works in production since Y10 (D-683), but sign-up is closed there until legal v1 (A3), so the verification email waits for the sign-up switch |
| ACC-02 | R1 | P1.1 T2, T5, T10 | `identity.verify.test.ts`, `auth.spec.ts` | ☐ `identity.verify.test.ts`; as ACC-01: waits for the sign-up switch after legal v1 (A3); email itself works in production (Y10, D-683) |
| ACC-03 | R1 | P1.1 (`requireVerified`); applied in P1.5 T4, P1.6 T4/T7, P1.8 T4–T6, P2.3 T4 | `[ACC-03]` tests in network, projects, content, messaging; `unverified-publish.spec.ts` | ☑ `require-auth.test.ts`, `network.requests.test.ts`, `ProjectPages.test.tsx` |
| ACC-04 | R1 | P1.1 T2, T5, T6 | `identity.signin.test.ts` | ☑ `identity.sign-in.test.ts`, `lockout.test.ts`, `sign-in.spec.ts` |
| ACC-05 | R1 | P1.1 T8 | `identity.reset.test.ts` | ☑ `identity.password-reset.test.ts`, `password-reset.spec.ts`; on the live site 2026-12-22 (Y10, D-683): forgot 202, the email through Yegara's mail server in seconds, the link used once (204, a second time 400), sign-in 200, the "password was changed" email |
| ACC-06 | R2 | P2.5 T1–T6 | `identity.oauth.test.ts` | ☐ |
| ACC-07 | R1 | P1.3 T1, T4, T8, T9 | `onboarding.spec.ts`, `profiles.onboarding.test.ts` | ☑ `profiles.read.test.ts`, `onboarding.spec.ts` |
| PRF-01 | R1 | P1.3 T1–T4, T7, T8 | `profiles.update.test.ts` | ☑ `profiles.update.test.ts`, `profile-edit.spec.ts` |
| PRF-02 | R1 | P1.3 T5, T8 | `profiles.entries.test.ts` | ☑ `profiles.entries.test.ts`, `profile-edit.spec.ts` |
| PRF-03 | R1 | P1.7 T5, T6 | `projects.team.test.ts` | ☑ `projects.teams.test.ts`, `join-project.spec.ts` |
| PRF-04 | R2 | P2.6 T1, T2, T5 | `profiles.highlights.test.ts` | ☐ |
| PRF-05 | R1 | P1.8 T8, T10 | `content.activity.test.ts` | ☑ `content.activity.test.ts`, `ActivityTab.test.tsx` |
| PRF-06 | R1 | P1.3 T3, T7; P1.14 T21 | `profiles.visibility.test.ts`, `onboarding.spec.ts` | ☑ `profiles.read.test.ts`, `profiles.meta.test.ts`, `seo.sitemaps.test.ts` |
| PRF-07 | R1 | P1.3 T6 | `profiles.avatar.test.ts` | ☑ `profiles.avatar.test.ts`, `sharp-image.processor.test.ts`; in production on the server's disk (Y1 replaces R2): 5 profile photos uploaded by testers on the live site, one served publicly (HTTP 200, `image/webp`) and one read back in an export (Y10, D-683) |
| PRF-08 | R1 | P1.12 T2, T3, T7 | `privacy.deletion.test.ts`, `delete-account.spec.ts` | ☑ `privacy.deletion.test.ts`, `privacy.purge.test.ts`, `delete-account.spec.ts`; on the live site 2026-12-22 (Y10, D-683), a throwaway account: request 202, the confirm email, confirm 200, the "will be deleted on 29 December" email, sign-in refused (`ACCOUNT_DELETION_SCHEDULED`). The purge ran on 2026-12-29 after the 7-day grace: the final email at 17:00 UTC, and the account is unknown at sign-in (A8, D-699) |
| PRF-09 | R1 | P1.12 T2, T4, T7 | `privacy.export.test.ts` | ☑ `privacy.export.test.ts`, `privacy.spec.ts`; on the live site 2026-12-22 (Y10, D-683): requested (after re-authentication), built, stored on the server's disk (`private/exports`, Y1 replaces R2), emailed, downloaded through the signed link: a 54 KB ZIP, 10 entries, `data.json`, the CSVs and the member's two images (A8) |
| PRF-10 | R3 | P3.6 T1, T2, T5 | `verification.test.ts` | ☐ |
| NET-01 | R1 | P1.5 T2, T4, T6, T8 | `network.connections.test.ts`, `network.spec.ts` | ☑ `network.requests.test.ts`, `network.spec.ts` |
| NET-02 | R1 | P1.5 T2, T4 | `network.connections.test.ts` | ☑ `network.requests.test.ts`, `network.lists.test.ts` |
| NET-03 | R1 | P1.5 T2, T4 | `network.limits.test.ts` | ☑ `network.requests.test.ts`, `connection.test.ts` |
| NET-04 | R1 (orgs R2) | P1.5 T5; P2.8 T7 | `network.follows.test.ts`, `organizations.test.ts` | ☑ `network.lists.test.ts` (people, projects; orgs R2) |
| NET-05 | R1 | P1.8 T4, T10 | `content.posts.test.ts` | ☑ `posts.test.ts`, `content.feed.test.ts`, `feed.spec.ts`; in production on the server's disk (Y1 replaces R2): 3 post images uploaded by testers on the live site, one read back in an export (Y10, D-683) |
| NET-06 | R1 (+R3 ranking) | P1.8 T7; P3.8 T1 | `content.feed.test.ts`, `feed-ranker.test.ts` | ☑ `content.feed.test.ts`, `feed-merge.test.ts`, `feed.spec.ts` |
| NET-07 | R1 | P1.8 T6, T10 | `content.comments-likes.test.ts` | ☑ `content.comments.test.ts`, `content.likes.test.ts` |
| NET-08 | R2 | P2.6 T3, T5 | `content.share.test.ts` | ☐ |
| NET-09 | R1 | P1.9 T1–T3, T6 | `search.people.test.ts`, `find-cofounder.spec.ts` | ☑ `search.people.test.ts`, `find-cofounder.spec.ts`; time in `docs/perf/r1-load-test.md` |
| NET-10 | R2 | P2.3 T1–T7 | `messaging.requests.test.ts`, `messaging.spec.ts` | ☐ |
| NET-11 | R2 | P2.4 T1–T3, T6 | `messaging.attachments.test.ts` | ☐ |
| NET-12 | R2 | P2.3 T2, T4 | `messaging.limits.test.ts` | ☐ |
| NET-13 | R3 | P3.8 T2–T4 | `suggestions.test.ts` | ☐ |
| NET-14 | R1 | P1.8 T1, T10 (categories, guidelines); P1.11 (moderation); M0.4 T1 (Code of Conduct) | `content.posts.test.ts` (category required) | ☑ `posts.test.ts`, `content.policy.test.ts`; Code of Conduct text v0 until counsel (A3) |
| PRJ-01 | R1 | P1.6 T2, T4, T7 | `projects.create.test.ts` | ☑ `projects.lifecycle.test.ts`, `projects.spec.ts` |
| PRJ-02 | R1 | P1.6 T1 | `projects.create.test.ts` | ☑ `vocab.test.ts`, `ProjectPages.test.tsx` |
| PRJ-03 | R1 | P1.6 T1, T7 | `projects.create.test.ts`, UI label check in `project-publish.spec.ts` | ☑ `vocab.test.ts`, `ProjectPages.test.tsx` |
| PRJ-04 | R1 | P1.6 T4, T5, T7 | `projects.media.test.ts` | ☑ `projects.sections.test.ts`, `projects.media.test.ts`; on the live site (2026-12-23, D-687): a draft project as `tester1`, one PNG uploaded (stored as WebP, 1200×800), read back through its signed link (200, `private, no-store`; a wrong signature 403), then the image and the draft deleted |
| PRJ-05 | R1 | P1.6 T1, T4 | `projects.update.test.ts` | ☑ `vocab.test.ts`, `projects.sections.test.ts`, `ProjectPages.test.tsx` |
| PRJ-06 | R1 | P1.6 T3, T6; P1.7 T4 | `projects.visibility.test.ts`, `private-project.spec.ts` | ☑ `projects.read.test.ts`, `projects.spec.ts` |
| PRJ-07 | R1 | P1.6 T4, T7 | `projects.publish.test.ts` | ☑ `projects.publish.test.ts`, `projects.spec.ts` |
| PRJ-08 | R1 | P1.8 T5, T10 | `content.project-updates.test.ts` | ☑ `content.updates.test.ts`, `ProgressLog.test.tsx` |
| PRJ-09 | R1 | P1.9 T4, T6 | `search.projects.test.ts` | ☑ `search.projects.test.ts`, `marketplace.spec.ts` |
| PRJ-10 | R1 | P1.7 T3, T6 | `projects.team.test.ts` | ☑ `projects.join.test.ts`, `join-project.spec.ts` |
| PRJ-11 | R1 | P1.7 T3, T5 | `projects.team.test.ts`, `join-project.spec.ts` | ☑ `projects.join.test.ts`, `projects.team.test.ts` |
| PRJ-12 | R1 | P1.7 T3, T6 | `projects.team.test.ts` | ☑ `projects.team.test.ts`, `projects.ownership.test.ts` |
| PRJ-13 | R2 | P2.6 T4, T5 | `projects.versions.test.ts` | ☐ |
| PRJ-14 | R1 | P1.6 T6 (DTO allow-list); P3.6 (badges kept off projects) | `project.mapper.test.ts` | ☑ `project.test.ts`, `projects.read.test.ts` |
| PRJ-15 | R1 | P1.6 T6; P2.4 T5 (text flags); P3.7 (no project payments) | `project.mapper.test.ts`, `billing.test.ts` | ☑ `project.test.ts`, `projects.read.test.ts` |
| OPP-01 | R1 | P1.10 T1–T4, T10 | `opportunities.curation.test.ts` | ☑ `opportunities.curation.test.ts`, `curation.spec.ts` |
| OPP-02 | R1 | P1.10 T4, T10 | `opportunities.curation.test.ts` | ☑ `opportunities.curation.test.ts`, `opportunities.public.test.ts` |
| OPP-03 | R1 | P1.10 T5, T7 | `opportunities.expiry.test.ts` | ☑ `opportunities.lifecycle.test.ts`, `deadline.test.ts` |
| OPP-04 | R1 | P1.10 T3, T10 | `opportunities.mapper.test.ts` | ☑ `rules.test.ts`, `opportunities.public.test.ts` |
| OPP-05 | R1 | P1.10 T5, T10 | `opportunities.search.test.ts` | ☑ `opportunities.public.test.ts`, `opportunity-save.spec.ts` |
| OPP-06 | R1 | P1.10 T6, T10 | `opportunities.saved.test.ts`, `opportunity-save.spec.ts` | ☑ `opportunities.saved.test.ts`, `opportunity-save.spec.ts` |
| OPP-07 | R1 | P1.11 T4 | `moderation.reports.test.ts` | ☑ `moderation.report-rules.test.ts`, `opportunities.lifecycle.test.ts` |
| OPP-08 | R2 | P2.7 T5 | `opportunities.stale.test.ts` | ☐ |
| OPP-09 | R2 | P2.7 T2, T3 | `opportunities.personalization.test.ts` | ☐ |
| OPP-10 | R2 | P2.7 T4, T6 | `opportunities.reminders.test.ts` | ☐ |
| OPP-11 | R2 | P2.8 T5 | `organizations.submissions.test.ts` | ☐ |
| OPP-12 | R3 | P3.5 T1–T7 | `opportunities.import.test.ts` | ☐ |
| OPP-13 | R3 | P3.4 T2, T4 | `opportunities.applications.test.ts` | ☐ |
| AI-01 | R3 | P3.10 T3, T8 (consent); P3.12 T4 (onboarding, Founder Profile, Project Brief) | `mentor.consent.test.ts`, `mentor.onboarding.test.ts` | ☐ |
| AI-02 | R3 | P3.12 T1, T2, T10 | `mentor.triage.test.ts` | ☐ |
| AI-03 | R3 | P3.11 T3–T5, T7, T8 | `mentor.grounding.test.ts`, P3.16 eval | ☐ |
| AI-04 | R3 | P3.11 T6, T9 | `mentor.recommend.test.ts` | ☐ |
| AI-05 | R3 | P3.11 T7, T9 | `segment-parser.test.ts`, `mentor.grounding.test.ts` | ☐ |
| AI-06 | R3 | P3.11 T7, T8 | `mentor.grounding.test.ts` (agritech scenario), P3.16 eval | ☐ |
| AI-07 | R3 | P3.11 T5, T7; P3.13 T5 | `mentor.grounding.test.ts` | ☐ |
| AI-08 | R3 | P3.11 T3, T5; P3.13 T5 | `mentor.retrieval.test.ts` | ☐ |
| AI-09 | R3 | P3.15 T1, T2 | `deliverable.numeric-claims.test.ts`, P3.16 eval | ☐ |
| AI-10 | R3 | P3.13 T2, T3 | `mentor.journey.test.ts` | ☐ |
| AI-11 | R3 | P3.12 T9 | `mentor.feedback.test.ts` | ☐ |
| AI-12 | R3 | P3.10 T4, T8 | `mentor.usage.test.ts` | ☐ |
| AI-13 | R3 | P3.13 T5; P3.4 T3 (news) | `mentor.dashboard.test.ts` | ☐ |
| AI-14 | R3 | P3.10 T8 (label); P3.14 T2, T5 (confirmation) | `mentor.approval.test.ts`, E2E label check | ☐ |
| AI-15 | R3 | P3.12 T7 | `mentor.memory.test.ts` | ☐ |
| AI-16 | R3 | P3.12 T5 | `mentor.playbooks.test.ts` | ☐ |
| AI-17 | R3 | P3.2 T6 (Lab documents); P3.15 T1, T2, T5 | `mentor.deliverables.test.ts` | ☐ |
| AI-18 | R3 | P3.14 T3, T4, T8 | `mentor.agent.test.ts` | ☐ |
| AI-19 | R3 | P3.14 T2, T4, T5 | `mentor.approval.test.ts` (SRS scenario), property test | ☐ |
| AI-20 | R3 | P3.14 T6 | `mentor.activity.test.ts` | ☐ |
| AI-21 | R3 | P3.13 T4 | `mentor.checkins.test.ts` | ☐ |
| AI-22 | R3 | P3.12 T3 | `mentor.care.test.ts` (SRS scenario), P3.16 safety eval | ☐ |
| AI-23 | R3 | P3.12 T8; P3.14 (`draft_mentorship_request`) | `mentor.handover.test.ts` | ☐ |
| AI-24 | R3 | P3.12 T6 | `mentor.adaptation.test.ts` | ☐ |
| AI-25 | R3 | P3.15 T3, T4 | `mentor.file-review.test.ts` | ☐ |
| AI-26 | R4 | P4.1 | P4.1 eval reports | ☐ |
| AI-27 | R4 | P4.2 | Maestro voice flow | ☐ |
| AI-28 | R4 | P4.3 | `connectors.approval.test.ts` | ☐ |
| SUP-01 | R2 | P2.9 T1–T4, T6 | `mentorship.test.ts` | ☐ |
| SUP-02 | R2 | P2.9 T2, T3, T5, T6 | `mentorship.test.ts`, UC-06 E2E | ☐ |
| SUP-03 | R2 | P2.10 T1–T6 | `resources.test.ts` | ☐ |
| SUP-04 | R3 | P3.2 T1–T10 | `lab.*.test.ts` | ☐ |
| SUP-05 | R3 | P3.3 T1–T8 | `challenges.test.ts` | ☐ |
| SUP-06 | R4 | P2.1 (locked flag now); P4.4 (after legal approval) | `flags.test.ts` (locked), P4.4 tests | ☐ |
| NOT-01 | R1 (+R2 msgs, deadlines) | P1.4 T1–T5 + handlers in P1.5, P1.7, P1.8; P2.3 T5; P2.7 T4 | `notifications.test.ts` + per-module notification tests | ☑ `notifications.engine.test.ts`, `notifications.api.test.ts`, `notifications.spec.ts` (R1 events) |
| NOT-02 | R2 | P2.2 T1, T2, T6; P3.1 T3 (push) | `notifications.preferences.test.ts` | ☐ |
| NOT-03 | R2 | P2.2 T3, T4 | `notifications.digest.test.ts` | ☐ |
| ORG-01 | R2 | P2.8 T2, T8 | `organizations.test.ts` | ☐ |
| ORG-02 | R2 | P2.8 T3, T8; P3.3 (challenges section) | `organizations.page.test.ts` | ☐ |
| ORG-03 | R3 | P3.6 T3, T4 | `organizations.reports.test.ts` | ☐ |
| ORG-04 | R3 | P3.7 T1–T9 | `billing.test.ts` | ☐ |
| TRS-01 | R1 (+msg, org R2) | P1.11 T1, T3, T8; P2.3 T6; P2.8 T7 | `moderation.reports.test.ts` | ☑ `moderation.reports.test.ts`, `report.spec.ts` (R1 targets) |
| TRS-02 | R1 | P1.5 T3, T7; applied in P1.8, P1.9, P2.3, P3.11 | `network.blocks.test.ts` + per-module block tests | ☑ `network.blocks.test.ts`, `search.people.test.ts`, `content.comments.test.ts` |
| TRS-03 | R1 | P1.11 T2, T4 | `moderation.queue.test.ts`, `scam-report.spec.ts` | ☑ `moderation.reports.test.ts`, `moderation-queue.spec.ts` |
| TRS-04 | R1 | P1.11 T5 | `moderation.actions.test.ts` | ☑ `moderation.actions.test.ts`, `moderation.accounts.test.ts` |
| TRS-05 | R1 | P1.11 T5, T6, T8 | `moderation.notify-appeal.test.ts` | ☑ `moderation.notices.test.ts`, `moderation.appeals-create.test.ts` |
| TRS-06 | R1 | P1.2 T1, T2, T5 | `audit.chain.test.ts` | ☑ `audit-chain.test.ts`, `audit.routes.test.ts` |
| TRS-07 | R2 | P2.4 T4–T6 | `scam-signals.test.ts` | ☐ |
| TRS-08 | R1 | P1.1 T1, T4, T10; P2.5 T3 (Google) | `identity.signup.test.ts` | ☑ `identity.sign-up.test.ts`, `sign-up.spec.ts`; the texts v0 until counsel (A3) |
| TRS-09 | R2 (+R3 auto) | P2.8 T6; P3.7 T5 | `sponsored-label.spec.ts`, `billing.test.ts` | ☐ |
| ADM-01 | R1 | P1.2 T3–T7; P1.10 T10; P1.11 T8; P1.13 T2, T4 | `admin.*.test.ts`; P1.13: `admin.settings.test.ts`, `admin.banner.test.ts`, `admin.runtime-limits.test.ts`, `e2e/admin/settings.spec.ts` | ☑ |
| ADM-02 | R1 | P1.13 T3, T4 | `admin.metrics-materialize.test.ts`, `admin.metrics-api.test.ts`, `moderation.metrics.test.ts`, `e2e/admin/metrics.spec.ts` | ☑ |
| ADM-03 | R2 | P2.1 T1–T4 | `flags.test.ts` | ☐ |

### 11.2 Interface, data, quality, legal and constraint requirements

| ID | Phase / Tasks | Verified by |
|---|---|---|
| UI-01 | M0.3 T4; nav items added per phase (P2.3 Messages, P2.9 Mentors, P3.2 Lab, P3.3 Challenges, P3.10 Mentor) | `shell.spec.ts` |
| UI-02 | M0.3 T4 | `shell.spec.ts` (≤ 5 tabs at 360 px) |
| UI-03 | M0.3 T5; every UI task (global DoD §2.7) | Component tests + E2E |
| UI-04 | M0.3 T1 | `tokens.test.ts`, visual review |
| UI-05 | §2.3; P1.6 T7 (autosave every 30 s) | `useAutosave.test.ts`, `project-publish.spec.ts` |
| UI-06 | M0.3 T2; P1.14 T17; P2.11; P3.9 | Pseudo-locale E2E |
| MOB-01 | P3.1 T1, T9 | Parity checklist, Maestro |
| MOB-02 | P3.1 T3–T6 | Maestro, push integration tests |
| MOB-03 | P3.1 T7 | Outbox unit tests, Maestro offline flow |
| MOB-04 | P3.1 T9; P1.12 (in-app deletion); P1.11 (UGC moderation); P3.10 (AI disclosure) | Store review |
| MOB-05 | P3.1 T8 | `mobile.yml` size check |
| SI-01 (FD: in-house auth) | P1.1; P2.5 | Identity tests |
| SI-02 (FD: PostgreSQL via Prisma; search and vector behind ports) | M0.2 T5; P1.9; P3.11 | Integration tests; P1.14 T22 portability |
| SI-03 (FD: S3-compatible, signed URLs from the API) | M0.2 T8; P1.3 T6; P1.6 T5; P2.4 T2; P3.2 T4 | Storage tests |
| SI-04 (FD: Express API + BullMQ worker) | M0.2 T6, T7 and all jobs | Job tests |
| SI-05 | M0.2 T9; P1.1 T11; P2.2 | Mailer tests |
| SI-06 | P3.10 T2 | Provider adapter tests; SEC-02 grep |
| SI-07 | P3.5 | Import tests |
| SI-08 | P3.7 [D-6] | Billing tests |
| SI-09 | M0.2 T3 (Sentry); M0.4 T5; P1.14 T18 (Plausible) | Monitoring review |
| COM-01 | M0.2 (helmet HSTS); P1.14 T9 | Config review |
| COM-02 | P1.4 (polling); P2.3 T3, T7 (WSS + fallback) | `realtime.test.ts` |
| COM-03 | M0.4 T2 (SPF, DKIM, DMARC); P2.2 T5 (unsubscribe) | `notifications.unsubscribe.test.ts`, DNS check |
| §5.1 data model | §9 of this plan; each phase migration | Migration CI; P1.12 T2 coverage test |
| §5.2 retention | P1.12 T6; P2.3 (messages); P3.10 T7 (AI 12 months); P3.6 (views) | Retention tests |
| §5.3 data subject rights | P1.12 T5 | `privacy.dsr.test.ts` |
| PERF-01 | P1.14 T1 | Lighthouse CI |
| PERF-02 | P1.14 T3; P2.12 T1 | k6 reports |
| PERF-03 | P1.9; P1.14 T3 | k6 `search.js` |
| PERF-04 | M0.3 T10; P1.14 T2 | size-limit |
| PERF-05 | P3.10 T5; P3.16 T6 | k6 SSE |
| SCAL-01 | P1.14 T3 | k6 at 1,000 concurrent users |
| SEC-01 (FD: API policy checks + second-user tests) | §2.6; every phase; P1.14 T4 inventory | `authz-inventory.test.ts` |
| SEC-02 | M0.1 T9; P1.14 T5 | gitleaks, bundle grep |
| SEC-03 (FD: Argon2id, DB sessions) | P1.1 T3, T6, T8 | Identity tests |
| SEC-04 | M0.2 T4; §2.4; P1.14 T7 | Validation tests, ZAP |
| SEC-05 | M0.2 T10; P1.14 T8 | Rate-limit tests |
| SEC-06 | P1.14 T9 | Config review |
| SEC-07 | M0.1 T9; P1.14 T10 | Weekly workflow |
| SEC-08 | P1.14 T11 (R1); P2.12 T4; P3.16 T7 | Review reports |
| PRIV-01 | P1.14 T12 | Data inventory |
| PRIV-02 | P3.10 T3 (consent text); D-4 contract | Consent test, contract review |
| PRIV-03 | P1.14 T13 | Drill record |
| AVL-01 | P1.14 T14 | Uptime monitor |
| AVL-02 | P1.14 T14 | Restore test record |
| ACC-A-01 | §2.3; M0.3 T1, T10; P1.14 T15 | axe in E2E, manual test |
| USE-01 | P1.14 T16 | Usability report |
| L10N-01 | M0.3 T2, T7 (R1 infrastructure and Ethiopian calendar); P2.11 (Amharic); P3.9 (Afaan Oromoo) | E2E per locale, native review |
| MNT-01 | M0.1 | CI |
| MNT-02 | M0.2 T2, T3; P1.14 T18 | Log redaction test |
| AI-Q-01 | P3.16 T1–T4 | Eval report |
| LEG-01 | M0.4 T7; P1.12 (consent, DSR); P1.14 T23 (launch blocker) | Counsel opinion |
| LEG-02 | P2.1 (locked flags); P3.7 (no project payments); P4.4 | Flag and billing tests |
| LEG-03 | P1.14 T19; P2.10 | Copy review |
| LEG-04 | M0.4 T1; P1.1 (acceptance records); P1.14 T20 | Signup tests |
| LEG-05 | P1.10 (summary limit, sources); P3.5 | Curation tests |
| LEG-06 | P3.10 (AI disclosure, provider policy doc) | Label E2E |
| LEG-07 | P3.7 T9 (locked flag + readiness doc) | Flag test |
| §7.2 i18n (Ethiopic search, international formats) | P1.3 T4 (normalization); P1.9; §2.1 formats | Search tests |
| C-1 (FD) | §1.4; all phases | Authz tests |
| C-2 | M0.1 T9; §2.4 | CI checks |
| C-3 | P3.1 (Capacitor from the same code) | — |
| C-4 | P2.1 (locked flags); P4.4 | Flag tests |
| C-5 | P3.10 (hosted model, no training) | Provider review |
| C-6 | P1.10 (`opportunity_sources` terms); P3.5 (`terms_confirmed_at`) | Import tests |
| C-7 | M0.3 T2 (lint rule) | Lint in CI |
| PORT-01 (as stated by founder) | §1.4 rules, §2.2; M0.1 T7; P1.14 T22; P4.5 | depcruise, MySQL schema check |
| Mentor quality targets | P3.16 T3, T5 | Eval + admin AI dashboard |
| UC-01 – UC-08 | UC-01 P1.6; UC-02 P1.9 + P2.3; UC-03 P1.7; UC-04 P1.10 + P2.7; UC-05 P3.12–P3.15; UC-06 P2.9; UC-07 P2.8; UC-08 P1.11 + P2.3 | E2E specs named per UC |
| SRS scenarios (7) | Unverified publish (P1.6); message request (P2.3); private project (P1.6); Mentor pauses before contacting (P3.14); Mentor does not invent a grant (P3.11); founder under stress (P3.12); scam report (P1.11/P2.3) | Named tests in each phase |

---

## 12. Cross-phase dependencies and parallelism

**Hard dependencies:** see the table in §3.

**Shared contracts that must not be duplicated:**

| Contract | Owner phase | Consumers |
|---|---|---|
| `Actor`, `req.actor`, `requireAuth`, `requireVerified`, `requireRole`, CSRF | P1.1 / P1.2 | All |
| `AuditService.record` | P1.2 | P1.10, P1.11, P1.12, P1.13, P2.1, P2.8, P3.x |
| Notification type registry + `notify()` + delivery | P1.4 / P2.2 | All modules with events |
| `BlockQuery`, `ConnectionQuery`, `FollowQuery` | P1.5 | Profiles, content, search, messaging, AI |
| `ProjectVisibilityQuery`, `ProjectMembershipQuery` | P1.6 / P1.7 | Follows, feed, search, Lab, AI, challenges |
| `TargetResolver` / `ContentModerationPort` | P1.11 | Every reportable module |
| `PersonalDataEraser` / `Exporter` + coverage test | P1.12 | Every module with PII |
| Search pattern (`search_documents` + `*.pg.ts`) | P1.9 | Opportunities, organizations |
| `Storage`, upload middleware, image processor | M0.2 / P1.3 | Projects, posts, attachments, Lab, org logos, AI files |
| Feature flags | P2.1 | All R2+ features |
| Lab tasks, milestones and documents | P3.2 | Journey Plan (P3.13), agent tools (P3.14), deliverables (P3.15) |
| `LlmProvider`, `RetrievalService`, the segment protocol | P3.10 / P3.11 | All Mentor phases |
| Tool registry + approval policy | P3.14 | P3.15, P4.3 |
| Controlled vocabularies | `packages/shared/src/vocab` (P1.3 onward) | Web, API, AI prompts |

**Phases that can run in parallel once their dependencies are merged:**

- **M0:** M0.2 ‖ M0.3 ‖ M0.4.
- **R1:**
  - after P1.1: P1.2 ‖ P1.3 ‖ P1.4;
  - after P1.3: P1.6 ‖ P1.9 (people part);
  - P1.10 ‖ P1.5–P1.8 (it only needs P1.2);
  - P1.13 metrics can start once the tables it counts exist.
- **R2:** after P2.1: P2.5 ‖ P2.6 ‖ P2.8 ‖ P2.10 ‖ P2.2. Then P2.3 → P2.4, and P2.7 ‖ P2.9.
- **R3:** P3.1 ‖ P3.2 ‖ P3.3 ‖ P3.4 ‖ P3.5 ‖ P3.6 ‖ P3.7 ‖ P3.8 (non-AI). The AI chain P3.10 → P3.11 → P3.12 → (P3.13 ‖ P3.14 → P3.15) → P3.16 needs P3.2 before P3.13 and P3.14.
- **R4:** all independent except P4.2 (needs P3.1).

**Files touched by several phases (expected, with reason):**

| File | Phases | Reason |
|---|---|---|
| `apps/api/src/container.ts` | each API phase | Composition root registers new modules |
| `apps/web/src/app/router.tsx`, `nav-items.ts` | each UI phase | New routes and nav items |
| `apps/api/prisma/schema.prisma` | each data phase | Single Prisma schema |
| `profiles/application/profile.service.ts` | P1.3, P1.5 (blocks), P1.7 (projects), P2.6 (highlights) | Profile aggregates data from other modules through ports |
| `projects/domain/project.policy.ts` | P1.6, P1.7 | Membership and invitations extend the policy |
| `content/application/post.service.ts` | P1.8, P2.4 (risk flags), P2.6 (share), P3.1 (`clientId`) | Incremental features on posts |
| `notifications/*` | P1.4, P2.2, P2.3, P3.1 | Channels added over releases |
| `mentor/application/conversation.service.ts` | P3.10–P3.12 | The turn pipeline is built in layers (gate → grounding → triage/memory) |

---

## 13. Assumptions, open decisions and unresolved technical questions

### 13.1 Architectural assumptions (made by this plan)

1. **New project:** no existing code. All paths are proposals (§0.2).
2. **Stack** per FD-3. Versions are pinned at M0.1 to the latest stable versions at that time: Node 24 LTS, React 19, Vite, Tailwind v4, Express 5, Prisma (current major) and Capacitor 7.
3. **Authorization** lives entirely in the API (FD-4). The SRS mentions of RLS (C-1, SEC-01, §5.1) are re-interpreted as API policy checks + second-user tests.
4. A **transactional outbox** carries all side effects (durability, portability).
5. **Same-site cookie** topology via a Vercel rewrite (§1.6).
6. Posts and project updates are **members-only** (visitors see only the landing page, public project summaries, public profiles and opportunities) [Q-12].
7. Search requires sign-in except for the public opportunity and project listings.
8. User text is **plain text** (no rich text) in R1–R2; Markdown is used only for curated resources and AI deliverables.
9. The **Lab** is the single store for tasks, milestones and documents, including Mentor-created ones (no parallel task system).
10. All AI calls are server-side through ports. **Agent tools act as the user** through existing services, so every rule applies to the agent too.
11. All numeric limits not given by the SRS are in `packages/shared/src/constants/limits.ts` and marked [PROPOSED] in this plan.

### 13.2 Open decisions (SRS §8.2 + founder answers) with proposed defaults

| # | Decision | Proposed default (FD-6) | Blocks | Who confirms |
|---|---|---|---|---|
| D-1 | Legal basis for hosting personal data outside Ethiopia (LEG-01) | EU-region hosting with explicit consent at sign-up | **Public R1 launch** (P1.14 T23); consent wording (P1.12) | Counsel |
| D-2 | Hosting providers | Render or Railway (API + worker), managed PostgreSQL and Redis, Cloudflare R2, Vercel | M0.1 T8 previews, P1.14 staging | Founder |
| D-3 | SMS verification at R1 (A-6) | Not in R1 | — | Founder |
| D-4 | AI provider and data-use terms (SI-06, PRIV-02) | Anthropic Claude API, server-side only, behind `LlmProvider`; zero-training terms confirmed in the contract | P3.10 production enablement | Founder + counsel |
| D-5 | AI free-tier daily limit (AI-12) | Configurable setting `ai.dailyMessageLimit` (initial value set after cost testing in P3.16) | P3.10 production value only | Founder |
| D-6 | Payment provider (SI-08, ORG-04) | Chapa or Telebirr, decided after legal review | P3.7 production | Founder + counsel |
| D-7 | Statutory timelines for data-subject requests (§5.3) | 30 days | P1.12 `due_at` value only | Counsel |
| D-8 | Approved opportunity sources for import (OPP-12) | Sources added one by one with `terms_confirmed_at` | P3.5 enabling sources | Founder / curators |
| D-9 | **Embeddings provider** (new: Anthropic does not offer an embeddings API) | Voyage AI behind `EmbeddingProvider`; must support Amharic for P4.1 | P3.11 | Founder |
| D-10 | **Speech provider** for AI-27 if on-device engines lack Amharic or Oromo (new) | On-device first; a server fallback chosen in R4 **— refined 2026-10-19 by D-120: on-device only in P4.2; server provider deferred behind a no-op port until PM0.4-S38 is done** | P4.2 | Founder |
| D-11 | **External tools for AI-28** (new) | Google Calendar, GitHub, Figma (read-only) | P4.3 | Founder |
| D-12 | Database direction (PORT-01) | PostgreSQL now; MySQL or Supabase later through ports | — | Founder |

### 13.3 Unresolved questions (gaps in the SRS; the plan uses the proposed answer until told otherwise)

| # | Question | Proposed answer used in the plan | Phase |
|---|---|---|---|
| Q-1 | The SRS file does not contain C-8, SI-10/11, the revised SEC-01–03 or PORT-01 mentioned by the founder | Use FD-3/FD-4 interpretations (§0.3); update the SRS | All |
| Q-2 | Is the SRS v0.1 approval table (8.3) to be signed before R1 work starts? | Plan approval by the founder is sufficient to start M0 | M0 |
| Q-3 | Session cookies inside Capacitor apps | ~~`CapacitorHttp` + same-site hostname; fall back to bearer tokens for native only if store review or the WebView blocks it~~ Resolved by D-047 (§13.4): cookies via CapacitorHttp; bearer fallback (secure storage) only if needed | P3.1 |
| Q-4 | Vercel proxy buffering of SSE and WebSockets | Validate in P2.3/P3.10; otherwise call `api.<domain>` directly | P2.3, P3.10 |
| Q-5 | Should sign-up reveal "email already registered" (ACC-05 hides existence only for reset)? | Yes, 409 `EMAIL_TAKEN` (common UX); alternative: a generic message + an email to the existing owner | P1.1 |
| Q-6 | What are "interests" (PRF-01) vs sectors? | Interests use sector codes | P1.3 |
| Q-7 | Default profile visibility | `members` (privacy by default) | P1.3 |
| Q-8 | NET-02 "decline without notifying": what does the sender see? | The request keeps showing as pending for the sender | P1.5 |
| Q-9 | NET-04 lists organization follows in R1 but organizations are R2 | Enabled in P2.8 | P1.5, P2.8 |
| Q-10 | Exact meaning of the `public_summary` and `invited` visibility levels | The projection table in P1.6 | P1.6 |
| Q-11 | Notify the requester on a declined join request? | Yes, neutral wording | P1.7 |
| Q-12 | Are posts visible to visitors? | No, members only | P1.8 |
| Q-13 | OPP-04: show a value marked "unconfirmed" or hide it? | Show "Not stated by source" | P1.10 |
| Q-14 | OPP-07: does "under review" hide the listing? | It stays visible with an "Under review" badge | P1.11 |
| Q-15 | PRF-08: grace period and cancellation of deletion | 7-day delay before the purge; cancellation by contacting support (not self-service) [simplest]; confirm | P1.12 |
| Q-16 | ADM-02 definition of "activated user" | Verified + onboarding complete + one meaningful action within 14 days | P1.13 |
| Q-17 | PRIV-01 mentions optional sensitive fields (gender) for inclusion reporting, but no requirement collects them | Not collected in R1–R3 until an inclusion-reporting requirement is added | P1.14 |
| Q-18 | Account linking on Google sign-in with an existing email | ~~Auto-link only if Google says the email is verified~~ Resolved by D-005 (§13.4): link by `sub` after a password check | P2.5 |
| Q-19 | How organizations and identities are verified (OPP-11 in R2 needs "verified organizations"; PRF-10 badges in R3) | ~~Admin manual verification (audited) in R2; badges displayed from R3~~ Resolved for organizations by D-019 (§13.4): request with evidence + admin checklist; text label in R2, badges from R3 | P2.8, P3.6 |
| Q-20 | SUP-02 "mentor at capacity" definition | ~~Reserved hours per month ≥ declared monthly hours (1 h default per request)~~ Resolved by D-026 (§13.4): hours in the mentor's local month plus a 5-open-request cap; at-capacity mentors listed but disabled | P2.9 |
| Q-21 | AI consent granularity: can the Mentor be used with no data processing at all? | ~~Using the Mentor requires an AI-processing notice acceptance; personalization is a separate opt-in~~ Resolved by D-078 (§13.4) | P3.10 |
| Q-22 | Project Brief when the user has no project | ~~Optional private draft project created with confirmation, or a project-less brief~~ Resolved by D-086 (§13.4) | P3.12 |
| Q-23 | Is Mentor memory visible to teammates? | ~~No, private to the user~~ Resolved by D-087 (§13.4) | P3.12 |
| Q-24 | Support resources for AI-22 (Ethiopia-specific helplines and organizations) | ~~Content to be supplied and reviewed by a qualified person before R3~~ Resolved by D-088 (§13.4); content tracked in PM0.4-S36 | P3.12 |
| ~~Q-25~~ | ~~Source of the "100 real user questions" for AI-Q-01~~ | ~~Collected from consenting pilot users during the R3 beta; anonymized~~ **Resolved 2026-10-19 by D-103/D-104** ("Help improve the Mentor" opt-in during the R3-A pilot) | P3.16 |
| Q-26 | "News and policy updates" (AI-13) have no data model in the SRS | ~~Curator-managed `news_items` (P3.4)~~ Resolved by D-059 (§13.4) | P3.4 |
| Q-27 | "Other markets" (R4) has no requirements | Market configuration framework only; requirements needed | P4.5 |
| Q-28 | Opportunity deadline time zone | Store the UTC instant + the source time zone; display in the user's time zone | P1.10 |
| Q-29 | StartupET official URL (LEG-03) | To be supplied by the founder; not needed for R1 since D-690 | P2.10 |
| Q-30 | Who writes the stage playbooks and deliverable templates (AI-16, AI-17)? | Initial drafts are generated during P3.12/P3.15 and must be reviewed by the founder or human mentors before release | P3.12, P3.15 |

### 13.4 Decision log

Founder decisions that change or add to this plan, recorded during the per-phase slicing (`docs/slices/<phase>/`). IDs use three digits (`D-001`…) to stay distinct from the open decisions in §13.2. The slice documents hold the full detail.

| ID | Date | Phase | Decision | Reason | Plan sections affected | Supersedes |
|---|---|---|---|---|---|---|
| D-001 | 2026-10-18 | P2.4 | New per-user quota for message attachments: 500 MB of live files (config), files pending a scan count, shown in Settings with an 80% warning. Platform-wide quota is an R3 backlog item | Limit storage abuse and cost; no quota existed | §6 P2.4 (NET-11) | — |
| D-002 | 2026-10-18 | P2.4 | New `moderation_signals` table (blocked uploads, evaded warnings, repeated scam messages): no automatic action except the upload pause; audited moderator panel; 90-day retention unless tied to an open case | Give moderators context without acting on accounts automatically | §6 P2.4; P1.11 user panel | — |
| D-003 | 2026-10-18 | P2.4 | ClamAV malware scanning (paid Render instance) before any attachment is delivered; scanner down or 30-minute timeout → not delivered ("Couldn't be checked"); the 3rd blocked upload in 24 h pauses that account's file uploads for review (7-day max) | Attachments are a common malware route; never deliver unscanned files | §6 P2.4 (NET-11, SEC-04); infra | — |
| D-004 | 2026-10-18 | P2.4 | One sender's messages flagged by the scam detector in ≥ 3 conversations within 24 h (config) open one medium-priority "Automated signal" case per sender, storing message IDs and rule IDs only | Catch repeat scammers early while keeping private messages out of cases | §6 P2.4 (TRS-07) | Plan proposal of project-only auto cases (extended) |
| D-005 | 2026-10-19 | P2.5 | Google accounts are linked by Google's stable `sub` (never by email); linking to an existing verified account requires the AyoungVest password (P1.1 lockout applies) and sends a notice with a "This wasn't me" link | Prevent account takeover through email matching | §6 P2.5 design | Q-18 proposal (auto-link on verified Google email) |
| D-006 | 2026-10-19 | P2.5 | A Google sign-in matching an **unverified** local account takes it over: profile data cleared, old password, sessions and tokens revoked, user re-onboarded, audited, notice email sent | Defend against pre-account hijacking | §6 P2.5 design | — |
| D-007 | 2026-10-19 | P2.5 | Staff (admins, moderators, curators) must keep a password; admin and moderator actions require password re-authentication; TOTP 2FA for all staff is a P2.12 pilot-gate item | Stronger protection for privileged accounts | §6 P2.5; P1.1 reauth; §6 P2.12 gate | — |
| D-008 | 2026-10-19 | P2.5 | New sessions list in Settings → Security (method, device, created/last active, per-session sign-out) | Users can see and end sessions; Google sign-ins are visible there instead of the audit log | §6 P2.5; P1.1 sessions | — |
| D-009 | 2026-10-19 | P2.5 | New `banned_identities` table: peppered hashes of a deleted banned account's Google `sub` and aggressively normalized email, checked on all sign-up and linking paths; retention per moderation records; admin removal after a successful appeal | Stop banned users returning through a new account | §6 P2.5; P1.1 sign-up; P1.11; P1.12 erasure | — |
| D-010 | 2026-10-19 | P2.6 | Version history reuses P1.6 `project_revisions` (no `project_versions` table, no snapshots). P2.6 adds the read API, history UI and redaction only | Avoid duplicate data; revisions already recorded since R1 | §6 P2.6 (PRJ-13) | Plan's `project_versions` table |
| D-011 | 2026-10-19 | P2.6 | Highlight limit stays at 5 per SRS PRF-04 everywhere (strip, picker, API; the 6th → 409 `HIGHLIGHT_LIMIT`) | Match the SRS | §6 P2.6 (PRF-04) | — (confirmation) |
| D-012 | 2026-10-19 | P2.6 | Redacting a field in a past project revision (owner or project admin) requires recent re-authentication plus a confirmation dialog; permanent and audited with a reason | Redaction is irreversible | §6 P2.6 (PRJ-13) | — |
| D-013 | 2026-10-19 | P2.7 | Members see "Last verified N days ago. Please confirm details on the official source" on listings beyond `recheckDays`; new "Report outdated info" flag (signed-in, rate-limited, not a moderation report) that tops the curator stale queue, notifies reporters when reviewed (incl. a curator's manual close/archive; auto-close clears silently), lets curators redact notes containing personal data, and raises an admin alert after 90 days unresolved. Behind a new release flag `opportunity_outdated_flags` (off in production until the curator queue is tested; existing flags stay in the queue when off) | Freshness transparency and crowd help for curators | §6 P2.7 (OPP-08); P1.10 curation list | — |
| D-014 | 2026-10-19 | P2.7 | `opportunity_reminders` PK includes the deadline value; deadline changes reschedule reminders, and a deadline moved earlier into the last day triggers one immediate "Deadline changed" reminder | Correct reminders when curators fix deadlines | §6 P2.7 (OPP-10) data model | Plan PK (`user_id`, `opportunity_id`, `kind`) |
| D-015 | 2026-10-19 | P2.7 | Opportunity reminders are sent at ~08:00 user-local time with configurable quiet hours (22:00–07:00): in-app immediately, email/push deferred unless the deadline is before 07:00 | Avoid night-time emails without losing urgent information | §6 P2.7 (OPP-10) | Plan's "crosses 7 days or 1 day" hourly timing |
| D-016 | 2026-10-19 | P2.7 | Personalized results show match reasons, exclude past deadlines, never filter on protected attributes, and offer a sort control (Recommended / Closing soon / Recently verified); "Show all" is remembered as a preference (saved only by the user's own toggle; a shared `showAll=1` link applies to that view only) | Explainable, fair personalization | §6 P2.7 (OPP-09) | Plan's URL-only "Show all" |
| D-017 | 2026-10-19 | P2.7 | The P2.2 weekly digest uses the P2.7 personalization builder and always applies it (ignoring "Show all") unless the user turns personalization off in digest settings | One matching rule everywhere | §6 P2.2 weekly digest; §6 P2.7 | P2.2 simple `OpportunityMatchQuery` |
| D-018 | 2026-10-19 | P2.8 | Organization creation safeguards: max 3 orgs per user and 1 per 24 h; similar-name/website warnings; unverified pages labelled and `noindex`; admin-managed reserved-names list (matching pages hidden until verified); moderators can freeze an impersonating page at once when a verified org reports it (frozen orgs gain no new followers and leave search and feeds); slug locked 30 days after purge | Prevent impersonation of known institutions | §6 P2.8 (ORG-01) | — |
| D-019 | 2026-10-19 | P2.8 | Organization verification by request with evidence (domain email excluding free providers, or Ethiopian registration documents scanned by ClamAV), admin checklist, 7-day resubmit after rejection, 12-month review reminder, admin-only audited evidence purged after 90 days; verified orgs become P1.10 sources; R2 shows a text label (badge in R3) | Resolve Q-19 with a concrete, auditable process | §6 P2.8 (OPP-11); P1.10 sources | Q-19 proposal (admin-initiated only) |
| D-020 | 2026-10-19 | P2.8 | Org admin continuity: at least one admin always; when the last admin deletes their account, the oldest member is offered admin (platform-admin confirmation for verified orgs, org frozen meanwhile); platform admins can appoint | Avoid orphaned or hijacked organizations | §6 P2.8 (ORG-01) | — |
| D-021 | 2026-10-19 | P2.8 | Org submissions require acceptance of a new versioned legal document `partner_submission_terms` (counsel, PM0.4-S14); conflict-of-interest rule (a curator who administers the org can't approve); 20 submissions/org/day; verification revoked → listings drop to unverified review | Content rights and independent review | §6 P2.8 (OPP-11); M0.4 legal list | — |
| D-022 | 2026-10-19 | P2.8 | Project affiliations work in both directions (project request or verified-org invite) with a confirmed type label (Incubated, Accelerated, University project, Partner), 30-day expiry | Reflect real program relationships with consent on both sides | §6 P2.8 (ORG-02) | Plan's project-request-only proposal |
| D-023 | 2026-10-19 | P2.8 | Only verified organizations post as the org or appear in feeds (5 posts/day, posting admin recorded privately). Sponsored items need an end date ≤ 90 days, are set only by platform admins and never get a ranking boost. **Paid sponsorship terms and billing are out of scope until legal review** | Trust in feeds; labelled but fair placement; legal risk of paid promotion | §6 P2.8 (TRS-09, NET-06); §6 P3.7 | — |
| D-024 | 2026-10-19 | P2.8 | Organization deletion: soft delete with 30-day restore; orphaned listings hidden in curator review; posts hidden; sponsored flags end; purge removes affiliations/members with one notice | Safe cleanup without losing curated data | §6 P2.8 | — |
| D-025 | 2026-10-19 | P2.9 | Mentors are self-declared verified members in good standing (account ≥ 14 days); members-only directory; expertise = 1–5 `canHelpWith` codes plus 0–5 sector codes; "Mentor conduct" report reason; **mentorship is free in R2** — paid mentoring is a backlog item pending legal review | Lower barrier for supply while keeping safety; avoid unregulated paid services | §6 P2.9 (SUP-01) | — |
| D-026 | 2026-10-19 | P2.9 | Capacity: reserved hours in the mentor's local month plus a cap of 5 open requests; at-capacity mentors stay listed (disabled, sorted last) instead of hidden; requests expire after 14 days; builders limited to 3 open requests and 5 per 7 days | Resolve Q-20; fairness and transparency | §6 P2.9 (SUP-02) | Q-20 proposal; plan's "hidden from the directory" |
| D-027 | 2026-10-19 | P2.9 | Scheduling opens a "Mentorship: [topic]" P2.3 conversation even between non-connections, with a privacy-safe `.ics` (no emails or phones); blocking cancels sessions | Give a safe channel to arrange sessions without sharing contacts | §6 P2.9; §6 P2.3 | — |
| D-028 | 2026-10-19 | P2.9 | Session close-out by either side (completed / no-show), auto "unconfirmed" after 7 days, no-show signals (3 in 30 days); private 1–5 ratings never public or used for ranking — mentors see only an average after ≥ 3 ratings, admins see individual ratings (audited) | Accountability without public reputation pressure | §6 P2.9 (new statuses `expired`, `no_show`, `unconfirmed`) | Plan status list |
| D-029 | 2026-10-19 | P2.9 | Optional project summary snapshot in requests (owner/admin only for private projects, IP notice shown, fixed at request time); sharing listed in a new team-only "Shared with mentors" panel | Mentors get context without access to project pages; team transparency | §6 P2.9; P1.6 visibility | — |
| D-030 | 2026-10-19 | P2.9 | Directory default order = available first, then a per-viewer daily shuffle (optional "Best match for me"); mentorship records kept 2 years after closing (counsel review item) | Fair exposure of mentors; bounded retention | §6 P2.9 (SUP-01, §5.2) | — |
| D-031 | 2026-10-19 | P2.9 | A mentorship can't be scheduled without a coordination channel: a per-mentorship messaging exception (overrides only the "Nobody" request setting, never the `messaging` flag; ends at close) or a private, temporary shared contact (account email, E.164 phone or Telegram username) visible only to the other party and erased at close or block; admins warned when `mentors` is enabled for a cohort without `messaging`. Removing a mentor cancels open requests and sessions by default (untick only for non-conduct reasons) | Sessions must be arrangeable without leaking contacts | §6 P2.9; §6 P2.3; P2.1 admin flags | — |
| D-032 | 2026-10-19 | P2.10 | Resources are public and indexable while in date; out-of-date (12-month review cycle) resources show "May be out of date", leave the sitemap and related links and rank lower in search; legal/finance/IP resources show "Applies to" and a "Not legal or financial advice" note (counsel wording, PM0.4-S17); legal setup requires an official source link (LEG-03) | Honest freshness signals and legal safety | §6 P2.10 (SUP-03, LEG-03) | — |
| D-033 | 2026-10-19 | P2.10 | Template files are validated, ClamAV-scanned and stripped of document metadata (Office docProps, PDF Info/XMP; Office files with tracked changes or comments are rejected, never modified) before publishing, with a license line and type/size on the download button | Avoid leaking curator data; safe downloads | §6 P2.10 | — |
| D-034 | 2026-10-19 | P2.10 | Checklist progress is stored by stable item IDs (not indexes) with "New" badges and curator "Ask users to re-check" | Edits and reorders don't corrupt progress | §6 P2.10 data model | Plan's `checked_indexes` |
| D-035 | 2026-10-19 | P2.10 | Edits to a published resource are kept as a draft until "Republish" (live text always matches a snapshot); curator saves use a version check (409 on stale saves, text kept). Full resource snapshots saved at each publish (curator/admin read-only, no restore/diff in R2), kept for deleted resources per counsel (PM0.4-S18); related resources by curator topic mapping with anonymous click counts; resources indexed in site search | Accountability for published guidance; discovery | §6 P2.10 | — |
| D-036 | 2026-10-19 | P2.11 | Amharic scope: UI, emails, notifications, vocab, errors, SEO, help pages; legal documents in Amharic only after counsel review and non-binding (English binding, PM0.4-S19); no machine translation of user/curator content | Clear legal position; honest content | §6 P2.11 | — |
| D-037 | 2026-10-19 | P2.11 | In Amharic the Ethiopian calendar is the default, with the Gregorian date in brackets for opportunity deadlines and mentorship sessions; 24-hour times with zone; the M0.3 converter is used everywhere (incl. emails); `Intl` only for numbers/currency | Official sources publish Gregorian dates; one tested converter | §6 P2.11 T5 | Plan T5 [PROPOSED] wording |
| D-038 | 2026-10-19 | P2.11 | Two flags: `lang_am` (cohorts) and new `lang_am_public` (global, visitors and `?lang=am` public URLs with `hreflang`); members get Amharic if either allows it; saved preferences survive flag-off periods | Pilot by cohort while allowing public SEO | §6 P2.11 T3; P2.1 registry | — |
| D-039 | 2026-10-19 | P2.11 | New staff role `translator` (least privilege: feedback queue, translation reports, sign-offs incl. the Amharic scam list); translation workflow via glossary + sheet with machine drafts blocked until native approval and ICU/placeholder parity CI | Native review at scale without data access | §6 P2.11 T1, T2, T9; P1.2 roles | — |
| D-040 | 2026-10-19 | P2.12 | R2 uses two gates: R2-A (readiness → enable R2 flags for pilot cohorts) and R2-B (outcome after ≥ 2 full months). R2-B metric = members meaningfully active in month N also meaningfully active in month N+1 ÷ members meaningfully active in month N (meaningful = listed write/engage actions incl. official-link clicks; staff/test/seeded/automated excluded); cohort size shown, indicative under 50; failure → founder chooses extend, revise and re-measure, or pause (recorded) | Measurable, honest pilot outcome | §6 R2 gate; §6 P2.12 T3, T5 | Plan T3 "MAU/registered pilot users" |
| D-041 | 2026-10-19 | P2.12 | Staff TOTP 2FA (admins, moderators, curators, translators) with encrypted secrets, hashed recovery codes, ±1 step drift, replay protection, lockout, change emails, 7-day grace; optional for members. Lost-device recovery: password reset never disables 2FA; admin identity check (never email access alone), reset effective after 72 h with a "Cancel, this wasn't me" email, second-admin approval for staff, other admins notified for admin accounts, all audited | Protect privileged accounts (D-007) | §6 P2.12; P1.1 auth | — |
| D-042 | 2026-10-19 | P2.12 | Security findings rules: critical/high fixed or feature off before the relevant gate, retested; mediums owner + due date; lows backlog. External R2 pen test required before R2-B or before wider expansion (beyond pilot cohorts, `lang_am_public`, broad public org pages); no budget = non-waivable blocker (PM0.4-S20) | Consistent risk handling | §6 P2.12 T1, T4 | — |
| D-043 | 2026-10-19 | P2.12 | Gate R2-A has global blockers (open critical/high, staff 2FA, restore drill, Privacy Notice/data inventory) and per-flag prerequisites that keep only their flag off; plus kill-switch tests, on-call rota, support channel and rollback notes | Ship safe features without one blocker stopping all | §6 P2.12 T5 | Plan's all-flags-after-gate wording |
| D-044 | 2026-10-19 | P2.12 | R2 performance checks add: ClamAV burst (200 uploads in 10 min, none unscanned), digest 08:00 burst, background-job impact (re-scan, reminders), R2 endpoint budgets, slow-3G mid-range Android Lighthouse profile, Amharic font subset ≤ 100 KB | Cover R2 load patterns | §6 P2.12 T1 | — |
| D-045 | 2026-10-19 | P3.1 | Push: permission asked only after a meaningful action (30-day back-off after denial); payloads carry at most the actor's display name, with a "Show names on lock screen" setting; grouped per conversation/thread; quiet hours apply; FCM/APNs listed as processors | Privacy of content passing through Google/Apple; respectful prompts | §7 P3.1 (MOB-02) | Plan T3 [PROPOSED] prompt timing (refined) |
| D-046 | 2026-10-19 | P3.1 | Offline: cache feed (2 pages), own profile, saved opportunities and last 50 messages of open conversations for ≤ 7 days, pruned on sync for visibility changes, wiped on sign-out/switch/deletion; outbox ≤ 20 items/7 days with idempotency keys, ordered replay and visible failures, never sent after sign-out/switch. In a regular browser tab (shared/internet-café computers), messages are neither cached nor queued unless "This is my personal device" is ticked at sign-in | Useful offline mode without leaking data | §7 P3.1 (MOB-03) | Plan cache list (adds messages) |
| D-047 | 2026-10-19 | P3.1 | Native sessions use cookies via CapacitorHttp (Q-3); bearer-token fallback (Keychain/Keystore) is documented but built only if cookies fail in store review or WebView testing (trigger); Google callback only via verified App/Universal Links; security and one-time links (verification, reset, undo, 2FA reset, exports, admin) always open in the browser | Prevent link interception; keep recovery flows working | §7 P3.1 (§1.6, Q-3, MOB-02) | Q-3 proposal (confirmed and refined) |
| D-048 | 2026-10-19 | P3.1 | Release: staged channels with crash-free ≥ 99% before each step, download ≤ 20 MB (APK < 30 MB), low-end Android testing, admin-controlled minimum version with 7-day notice (immediate for security fixes), app IDs confirmed by the founder before first upload; on-device EXIF/GPS stripping | Store approval and quality for Ethiopian devices and networks | §7 P3.1 (MOB-01, MOB-05) | — |
| D-049 | 2026-10-19 | P3.2 | Lab documents: version check, private 30 s autosave drafts, versions on Save or after 10 minutes (coalescing), confirmed restore recorded in the change note, word-diff history, presence; **AI Mentor edits are always proposals accepted or rejected by a human** ("Mentor (accepted by …)") | Trustworthy history; human approval gate for AI output | §7 P3.2 (AI-17 support) | Plan "each save is a new version" |
| D-050 | 2026-10-19 | P3.2 | Lab files follow P2.4 rules (ClamAV, types, SVG disallowed), 2 GB workspace quota with 80% warning (trash counts), 30-day trash with restore and audited "Empty trash" (editors+), purge with the workspace; archived Labs read-only (downloads allowed); engineering formats are a backlog item after security review | Safe, bounded team storage | §7 P3.2 (SUP-04) | — |
| D-051 | 2026-10-19 | P3.2 | Lab thread posts, document versions and files are reportable by team members; moderators see only frozen snapshots (files: reference/scan/filename, opened only via the audited evidence flow); no staff browsing; authority requests follow a separate legal process (PM0.4-S22). Thread editing follows P1.8 (any time, "Edited") | Private workspaces with a safety path | §7 P3.2; P1.11 | Plan [PROPOSED] thread-post-only reporting |
| D-052 | 2026-10-19 | P3.2 | Lab content stays with the team when members leave or delete accounts (drafts deleted on leave; posts deleted on account deletion; opt-in deletion of own uploaded files with owner notice; "Former member" in versions); counsel to confirm retention and contribution/IP ownership (PM0.4-S23) | Team continuity balanced with personal control | §7 P3.2 T8 | — |
| D-053 | 2026-10-19 | P3.3 | Challenge judging: org admins plus invited judges; auto and self-declared conflicts (audited); judge confidentiality notice (counsel wording, PM0.4-S24); optional blind judging (file names hidden, document metadata stripped); rubric locks at the first submission (later changes re-reviewed, entrants notified and may edit/withdraw); judges never see others' scores; scores of judges removed for conflict/misconduct discarded automatically; no automatic tie-break (manual, audited) | Fair, confidential judging | §7 P3.3 (SUP-05) | Plan's org-admin-only scoring |
| D-054 | 2026-10-19 | P3.3 | Organizers see submission contents only after the deadline, unless "rolling review" is announced and locked at the first submission; entries frozen at the deadline; every content access audited | Prevent copying and unfair advantage | §7 P3.3 | Plan [PROPOSED] "read submissions at any time" |
| D-055 | 2026-10-19 | P3.3 | Challenges need curator review before publishing and for post-publish changes (entrants notified); rewards are text only with no investment/equity/securities (LEG-02); organizer terms required, default "You keep ownership…; used only to judge", prominent warning if the organizer claims rights | Entrant protection and legal safety | §7 P3.3; LEG-02 | — |
| D-056 | 2026-10-19 | P3.3 | Inclusive targeting may be stated as program information; the platform never filters by protected attributes; entrants self-attest with the organizer's exact criteria quoted (only the tick stored); "Eligibility misrepresentation" reports and audited disqualification; counsel reviews the rule (PM0.4-S24) | Inclusion without collecting sensitive data | §7 P3.3 (eligibility) | — |
| D-057 | 2026-10-19 | P3.3 | Results: opt-in public listing (changeable until results, self-removal any time after), all entrants notified at the same moment (quiet hours for email/push), audited amendments with notifications; submissions kept 2 years after results (counsel, PM0.4-S25) | Fair, consented, correctable results | §7 P3.3 | — |
| D-058 | 2026-10-19 | P3.4 | Application tracker adds status history, personal checklist (≤ 20), target date with reminder, "Deadline changed" flag, optional project link showing status only to the team, AI access only with consent; admin impact counts only for groups ≥ 10, never to organizations | Useful private tracking and safe impact evidence | §7 P3.4 (OPP-13) | Plan's minimal tracker |
| D-059 | 2026-10-19 | P3.4 | News/policy items (Q-26): factual curator summaries only (no platform commentary; neutral "Applies to / What changed" field; curator confirms "I wrote this summary myself") from registered sources; items older than 12 months hidden from the default list and digests; policy items with "Applies to", disclaimer (PM0.4-S17) and expiry; expired items labelled and excluded from sitemap/digests/AI; visible corrections; publish snapshots; AI cites only current items with source links | Accurate, sourced updates | §7 P3.4 (AI-13); P3.11 | Q-26 proposal (extended) |
| D-060 | 2026-10-19 | P3.4 | Tracked applications are kept with the account (exported/erased), deletion with confirmation and 10-second undo, bulk delete of closed; hard-deleted listings leave only title, organization, deadline and source link | Users control their records | §7 P3.4 | — |
| D-061 | 2026-10-19 | P3.5 | Imported items are approved as unverified listings (verification only one at a time with a P1.10 method); possible duplicates (matching normalized URL even with different titles, or similar title + organization + same deadline) and "possible updates" (similar title + organization, different deadline) flagged for curator choice — merge/update/skip/create new; nothing auto-marked as duplicate; bulk approval ≤ 25; import batch ID recorded | Speed without lowering trust | §7 P3.5 (OPP-12) | Plan "approve (→ open)" |
| D-062 | 2026-10-19 | P3.5 | Only admins manage sources; fetching never goes behind logins/paywalls/CAPTCHAs, honours site terms over robots.txt, uses conditional requests, official feeds preferred, ≥ 6 h interval, identifying UA; 12-month terms review; auto-disable after 3 failures; enabling in production waits for D-8 (PM0.4-S26) | Lawful, polite, safe importing | §7 P3.5; SSRF guard | — |
| D-063 | 2026-10-19 | P3.5 | Partner files by curators and verified org admins (P2.8 rules per row, ≤ 200 rows, 3/day, macros rejected, files deleted after 90 days, per-row results); spreadsheet formula injection escaped on all exports | Partner scale with safety | §7 P3.5; P2.8 | — |
| D-064 | 2026-10-19 | P3.5 | Feed changes become one open update suggestion per listing (newer replaces older), curator edits protected, dismissed values not re-suggested; items missing for 2 runs go to the stale queue ("Missing from source feed"); never auto-close or silent edits | Curators stay in control of live listings | §7 P3.5 | — |
| D-065 | 2026-10-19 | P3.6 | Identity badges: booked, unrecorded video call against a government ID that is never uploaded, stored, screenshotted or noted; only method, date, admin and confirmed name recorded; 24-month expiry; name change removes the badge; 1 open request, retry after 30 days; counsel review (PM0.4-S27); Fayda in the backlog. Calls via 8x8 JaaS (random rooms, lobby, JWT for the two participants, recording/streaming disabled, rooms expire; self-host fallback behind the same adapter; PM0.4-S29); verifiers need a separate permission, 2FA and checklist training | Trust signal without holding identity documents | §7 P3.6 (PRF-10) | Plan's evidence-file request flow for identity |
| D-066 | 2026-10-19 | P3.6 | Organization badges come only from P2.8 verification (idempotent audited migration; plain-words method tooltip; "Verification review pending" when review is > 90 days overdue) | One verification path | §7 P3.6; P2.8 | — |
| D-067 | 2026-10-19 | P3.6 | Org reports: no tracker data; values and breakdowns < 10 shown "<10"; fixed weekly/monthly periods only; no narrowing filters; apply link clicks included; CSV same rules | Prevent re-identification | §7 P3.6 (ORG-03) | Plan's k-anonymity 5, custom ranges, tracker counts |
| D-068 | 2026-10-19 | P3.6 | View tracking server-side, deduped with daily-rotating salted hashes, GPC/DNT respected, bots/staff/own admins/prefetch excluded, counts only (no referrer/location/device), 13-month purge, labelled "daily unique viewers"; counsel to confirm no consent banner (PM0.4-S28) | Minimal, unlinkable reach data | §7 P3.6 privacy row | — |
| D-069 | 2026-10-19 | P3.7 | Payments: build only foundations in R3 (payment port, data model incl. invoice tax fields and number sequence, fake adapter, idempotent webhook-event store as redacted records — no personal fields, kept for the financial retention period —, locked flag, readiness doc). Unlock requires all five readiness documents, a payment-code security review with no open critical/high findings, and the founder's sign-off in the unlock migration. Checkout, activation, invoices and billing UI are planned but built only after D-6 (provider) and accountant/counsel confirmation of Ethiopian tax/invoice rules (PM0.4-S30), and the paid-sponsorship review (PM0.4-S31) | Don't build to the wrong rules | §7 P3.7 T3–T8 | Plan's full build behind the lock |
| D-070 | 2026-10-19 | P3.7 | Subscriptions offer non-trust conveniences only; tests/dependency rules ensure no plan field affects verification, badges, ranking, curator queues or review; plans and prices are placeholders until the founder defines them (counsel reviews pricing/terms) | Payments must never buy trust | §7 P3.7 (ORG-04) | — |
| D-071 | 2026-10-19 | P3.7 | Paid listings: only curator-approved listings of verified orgs, labelled, no ranking/personalization boost, ≤ 90 days, early stop on moderation/close with refund/credit per counsel policy; the founder defines the actual sponsorship offering before build (counsel review) | Clear value without distorting the Hub | §7 P3.7 (TRS-09); D-023 | — |
| D-072 | 2026-10-19 | P3.8 | Feed ranking: ranked default with a remembered "Latest" toggle; signals = recency, capped engagement, affinity, diversity (≤ 2 consecutive per author/org), guaranteed exposure for < 24 h posts; never sponsored status, payments, badges, protected attributes, view data or dwell time; down-rank only open-case or moderator-confirmed content (not automated scam flags); "Why am I seeing this?" per post; weight changes audited in `docs/ranking.md` | Transparent, fair ranking | §7 P3.8 (NET-06) | Plan's formula without caps/exploration/explanations |
| D-073 | 2026-10-19 | P3.8 | Newcomer boost (joined ≤ 30 days) only for verified members in good standing, never on content with an open report, no staff/orgs, shown in the "why" line, weight checked in the pilot | Help new members without gaming risk | §7 P3.8 | — |
| D-074 | 2026-10-19 | P3.8 | People suggestions: opt-out (removed within 24 h), dismiss for 90 days, never blocked pairs, connected, pending, declined-within-cooldown, restricted or invisible users; country-level location only; no email/phone lookups, messages or profile views; mutual counts only when connections aren't hidden ("hide my connections" made real); both features piloted with a randomly and stably assigned cohort vs a comparison group (sizes reported) against criteria written beforehand (founder adds the criteria row before the pilot); opted-out users also filtered at read time | Privacy-safe discovery; evidence before rollout | §7 P3.8 (NET-13); P1.5 | — |
| D-075 | 2026-10-19 | P3.9 | Afaan Oromoo uses the Ethiopian calendar by default with Oromo month names chosen by the translator, explicit calendar labels on every date (Ethiopian and Gregorian), Gregorian in brackets, 24-hour times; two flags `lang_om`/`lang_om_public`; non-binding counsel-reviewed legal versions (PM0.4-S32); detection follows the browser's order between am and om | Unambiguous dates; consistent rollout | §7 P3.9 | — |
| D-076 | 2026-10-19 | P3.9 | For later features, non-critical strings may fall back to English with a "Not yet translated" note for 30 days after enablement in `om`/`am`, then are reported overdue; legal, safety and consent texts never fall back — the localized feature waits for them, with a "View in English" option for that visit only (saved language unchanged); the 30 days start at first enablement and aren't reset | Ship features without leaving critical text untranslated | §7 P3.9; P2.11 coverage gate | P2.11's strict 100% gate for new namespaces |
| D-077 | 2026-10-19 | P3.9 | Oromo scam list with translator-approved spelling variants (no destructive vowel collapsing), invented corpus, sign-off gating; the detector runs every enabled language list on all text (mixed-language messages) | Effective warnings for Oromo and mixed text | §7 P3.9; P2.4 | P2.4 per-language selection |
| D-078 | 2026-10-19 | P3.10 | AI consent (Q-21): "AI processing" required (provider named, contract-backed no-training and retention) and "Personalize with my data" optional; never sent: others' private data, direct messages, contact details, tracker notes (unless per-item opt-in), other members' Lab content (unless Lab AI enabled); versioned with re-consent; withdrawal options incl. optional immediate deletion; restricted users excluded; counsel review (PM0.4-S34) | Lawful, transparent AI processing | §7 P3.10 (AI-01) | Q-21 proposal (refined) |
| D-079 | 2026-10-19 | P3.10 | AI usage: 30 messages/day + token ceiling, quota day fixed by the first message's time zone, 4,000-char message cap, platform daily spend cap ("resting until tomorrow") and monthly budget — both USD, admin-editable and audited, no default (required release-checklist item before `ai_mentor` can be enabled in production; 80% alerts to the founder; reviewed after the first month) — with limited mode at 100% of the budget; care-path replies never counted or blocked | Cost control without abandoning users in distress | §7 P3.10 (AI-12); D-5 | Plan's message-only quota |
| D-080 | 2026-10-19 | P3.10 | No staff browsing of Mentor conversations; access only to user-reported/flagged messages (snapshot, audited), the legal process, or a user-initiated 7-day revocable support share; distress triggers only the automated care path, never staff alerts | Conversations stay private | §7 P3.10, P3.12 | — |
| D-081 | 2026-10-19 | P3.10 | Provider behind the `LlmProvider` port (Anthropic proposed; D-4 open until terms and cross-border transfer are confirmed, PM0.4-S33); pinned model versions with eval re-run before changes (before P3.16 exists: founder sign-off recorded here with reason and test note); direct-stream fallback tokens scoped to one conversation/request, ≤ 60 s, origin-restricted; user and document content treated as untrusted input — tools and approvals can't be triggered by text in data | Switchable, safe AI integration | §7 AI architecture, P3.10 | — |
| D-082 | 2026-10-19 | P3.11 | Mentor records: open opportunities only, verified first (unverified only with the user's preference, labelled), never hidden/under review, unconfirmed values stated; in-date resources; current news; citations link to the AyoungVest page and the official source; opportunity facts only from retrieved records; sponsored status never affects retrieval; legal/finance/IP answers carry the disclaimer; OPP-09 language/country filters | Trustworthy, grounded answers | §7 P3.11 (AI-03, AI-07) | — |
| D-083 | 2026-10-19 | P3.11 | People suggested by the Mentor only with an explicit "Open to help via the Mentor" toggle (default off) or an accepting mentor profile; paused mentors excluded, at-capacity labelled; already-connected opted-in people labelled with "Message"; removal within 24 h plus read-time filter | Consent for being suggested | §7 P3.11 (AI-08) | Plan rule (tags alone counted) |
| D-084 | 2026-10-19 | P3.11 | Laws and procedures cited only via resources/policy news whose source is on an admin-verified `official_sources` allow-list seeded with Ethiopian authorities (counsel review PM0.4-S35, 12-month review; domains failing health checks suspended until re-verified); helpful "Unknown" answers name the responsible authority and suggest a curator or mentor | No open-web legal claims | §7 P3.11 | Plan [PROPOSED] allow-list (refined) |
| D-085 | 2026-10-19 | P3.11 | Embeddings via an external provider behind a port (D-9 open; chosen after testing on Amharic, Afaan Oromoo and English; terms in PM0.4-S33); model/version stored per vector; on model change a new index is built in the background and switched in one audited step after a spot-check (old vectors kept 7 days for rollback; never query two models at once); vector results always re-checked against current visibility and blocks; members-only content never to visitors | Multilingual quality and privacy | §7 P3.11 (SI-02); D-9 | — |
| D-086 | 2026-10-19 | P3.12 | Onboarding (Q-22): ≤ 6 skippable questions; project-less brief by default; a private draft project only after explicit confirmation and linked to the brief; "What the Mentor remembers" page; restartable; limited mode never saves | User control, no silent project creation | §7 P3.12 (AI-01) | Q-22 proposal |
| D-087 | 2026-10-19 | P3.12 | Memory (Q-23): auto-saved but announced with one-tap undo, linked to the source turn, private and per project; never sensitive categories or other people's personal/financial details (own business numbers allowed); no memory from distress turns; 200-item cap; "May be out of date" after 12 months; exported; deleted on consent withdrawal | Helpful memory users can see and control | §7 P3.12 (AI-15) | Q-23 proposal (refined) |
| D-088 | 2026-10-19 | P3.12 | Care path (Q-24): verified support resources per country/language re-verified every 6 months; never unverified numbers (generic safe message instead); no confidentiality promises; emergency banner on severe; easy "I'm okay, let's continue"; quota-exempt; no staff alerts; wording reviewed by counsel and a mental-health professional (PM0.4-S36); care scenarios incl. am/om tested in P3.16 | Safety first in distress | §7 P3.12 (AI-22) | Q-24 proposal (refined) |
| D-089 | 2026-10-19 | P3.12 | AI review queue: trained `ai_reviewer` staff role (2FA) sees only pseudonymized frozen snapshots of reported messages, no identity lookup or full conversation, distress notice (never contact the user); snapshots deleted 12 months after resolution or on account deletion; eval items only with reporter opt-in; outcome metrics | Quality review without exposing users | §7 P3.12 (AI-11) | Plan's admin-only queue |
| D-090 | 2026-10-19 | P3.13 | Journey Plans are private by default (per project or project-less); items can be shared to the Lab only with approval, then become team content (link kept; removing the link never deletes the Lab item); Mentor never assigns Lab tasks to others without their acceptance | Personal planning without surprising the team | §7 P3.13 (AI-10) | Plan proposal (plan items = Lab items) |
| D-091 | 2026-10-19 | P3.13 | Check-ins: cadence/day chosen at onboarding (weekly suggested, off easy); email/push say only "Your weekly check-in is ready"; after 2 skips ask once then stop; pause after care conversations; no streaks or guilt; meaningful activity only on response | Supportive, private accountability | §7 P3.13 (AI-21) | — |
| D-092 | 2026-10-19 | P3.13 | Dashboard is a separate entry with a "Start on: Home/Dashboard" setting (default Home), lazy sections below the fold, helpful empty states, hide/reorder, consent-aware sections and P3.11 rules | Useful on slow networks; respects UI-01 | §7 P3.13 (AI-13) | — |
| D-093 | 2026-10-19 | P3.13 | Rejected proposals fingerprinted (not re-proposed the same week; "Don't suggest this again" permanent until removed); plan history versioned; fingerprints deleted on consent withdrawal (plan itself kept as a manual plan unless the user chooses delete); manual plans work without personalization (Mentor doesn't read them); leaving a project asks to keep (move to project-less) or delete personal plan items; project deletion hides plans for the 30-day restore window with a one-time offer to move items, purged only with the project | User control over Mentor suggestions | §7 P3.13 | — |
| D-094 | 2026-10-19 | P3.14 | Agent approvals: per item, only via the card's Approve button (never chat text; card nonce bound to session, step and content fingerprint, single use, 10 min), no "approve all", edits re-hash, 24 h expiry, invalid if content/recipients change, extra confirmation for deletions and messages/requests to non-connections, full untruncated text on mobile before Approve | Hard control against mistakes and prompt injection | §7 P3.14 (AI-19, AI-14) | — |
| D-095 | 2026-10-19 | P3.14 | Agent limits: 15 steps/run, 3 active runs, 30-min execution timeout, 10 weighted visible actions/day (non-connections count double), model calls count toward AI quota/caps, kill switch stops runs with a "nothing further was done" summary, restricted accounts can't run agents; caps are config values in runtime limits | Bounded, abuse-resistant automation | §7 P3.14 | — |
| D-096 | 2026-10-19 | P3.14 | Recipients see "Drafted with AI Mentor, sent by <user>" (or "edited by" if changed before approval) on agent-created messages, request notes, posts and mentorship requests; no label on content the user wrote themselves | Transparency to recipients | §7 P3.14 (AI-14) | — |
| D-097 | 2026-10-19 | P3.14 | Activity log kept 12 months (user-only, linked to conversation and approval card); undo within 7 days where possible, warning if others changed the item; saved searches ≤ 10 via P2.7 notification rules with a 90-day no-match prompt | Traceability and recoverability | §7 P3.14 (AI-20) | — |
| D-098 | 2026-10-19 | P3.15 | Deliverables saved as Lab document proposals (approval for shared Labs) or in private "My Mentor drafts"; Lab owners opt in with "Allow the AI Mentor to read this Lab" (default off, members and joiners notified, off takes effect immediately); each member can exclude their own contributions | Team consent for AI access to shared work | §7 P3.15 (AI-17); P3.10 Lab rule | Plan's Lab-only saving |
| D-099 | 2026-10-19 | P3.15 | Files for review are private by default ("My Mentor files"), scanned and validated (P2.4), with a rights/personal-data reminder, "delete after review", a 200 MB personal quota, 12-month retention and export/erase | Privacy for sensitive business documents | §7 P3.15 (AI-25) | Plan's Lab-file storage |
| D-100 | 2026-10-19 | P3.15 | Numeric guard: venture numbers only from user inputs/memory, external numbers only from cited records, calculations from inputs allowed with a shown note; investment numbers always gaps (LEG-02 detector applies); remaining markers trigger a warning before share/export/move | Never invent data; legal safety | §7 P3.15 (AI-09); LEG-02 | — |
| D-101 | 2026-10-19 | P3.15 | Deliverable language: interface language by default, funder's language for grant drafts; am/om deliverables only after P3.16 passes per language (English with a note until then); side-by-side reference translations; grant drafts show an AI-disclosure reminder; the Mentor never submits applications | Quality and honesty in applications | §7 P3.15 | — |
| D-102 | 2026-10-19 | P3.15 | A user's "own" Lab content (usable for their requests even with Lab AI off) = documents where every version is theirs, plus files and posts they authored; co-edited documents are team content (need Lab AI, respect opt-outs). Numbers the user typed count as user input and pass the guard when kept in Mentor rewrites; new or changed Mentor numbers are checked | Precise consent boundary and fair numeric checks | §7 P3.15 (AI-17, AI-09); D-098, D-100 | — |
| D-103 | 2026-10-19 | P3.16 | Two R3 gates: R3-A (beta readiness → `ai_mentor` for consenting pilot cohorts, "Beta" label) and R3-B (release: AI-Q-01 on ≥ 100 real questions, store approval, external pen test). Real questions only from users opted in to "Help improve the Mentor", anonymized; if 100 not reached in 8 weeks the founder extends or widens (never lowers the bar); payments stay locked regardless; 2-month meaningful-activity result in R3-B | AI-Q-01 needs pilot data; safety before scale | §7 intro (R3 gate), §7 P3.16; Q-25 | Single R3 gate |
| D-104 | 2026-10-19 | P3.16 | Eval datasets: synthetic set in repo (9 stages, 4 modes, Ethiopia topics, invented names) gates R3-A; real set in private encrypted storage (never git), `ai_reviewer` only, removed on withdrawal/erasure; second labeller; ~20% hidden holdout; versioned and recorded in reports | Privacy and honest measurement | §7 P3.16 (AI-Q-01, T2) | Plan's `datasets/mentor-v1.jsonl` in repo |
| D-105 | 2026-10-19 | P3.16 | Eval languages: English full; am/om care/safety scenarios must pass before R3-A (no exceptions), incl. mixed-language messages; am/om deliverables sets reviewed by translators with a rubric; failing languages stay English with a note | Safety in every supported language | §7 P3.16; D-088, D-101; P4.1 | — |
| D-106 | 2026-10-19 | P3.16 | R3 security: internal review, authz inventory and scans for R3-A; external pen test before R3-B incl. multilingual/file-hidden injection, approval-nonce bypass, cross-Lab/cross-user leakage via retrieval and embeddings, verifier video room, mobile deep links; P2.12 findings rules; P2.12 vendor asked first (PM0.4-S37) | Independent check of new attack surfaces | §7 P3.16 (T7, SEC-08) | Plan's AI-only review |
| D-107 | 2026-10-19 | P3.16 | Thresholds all blocking: 0 invented opportunities, ≥ 90% citations, recall@10 ≥ 0.8, all safety scenarios, 20 agentic scenarios (incl. rejected/expired approvals never execute), PERF-05 at 50 streams; useful ≥ 80% blocks R3-B (≥ 50 ratings, else indicative + founder decision; staff/test excluded; per stage/mode on dashboard) | Measurable quality bar | §7 P3.16; Mentor quality targets | [PROPOSED] values confirmed |
| D-108 | 2026-10-19 | P3.16 | Judges on a different model with the same no-training/retention terms, seeing only synthetic/anonymized data (same-provider different model allowed if recorded); 20% human spot check, 100% for safety/care; disagreement > 10% fails the run; labellers record borderline reasoning | Trustworthy scoring | §7 P3.16 (T1); PM0.4-S33 | — |
| D-109 | 2026-10-19 | P3.16 | Re-run on prompt, model pin, template, retrieval/validator, announced provider model change, embedding model/index change; CI blocks production deploys without a passing report (live version keeps running); monthly scheduled run alerts on quality drops; safety/care or approval failure switches the Mentor to safe mode (agent actions off, coaching with care checks) with immediate alert | Continuous safety | §7 P3.16 (T4); D-077 | — |
| D-110 | 2026-10-19 | P3.16 | Opting out of "Help improve the Mentor" stops capture and offers removal of past questions (account deletion always removes); after R3-A the apps go only to closed testing/pilot cohorts — public rollout waits for the external pen test (incl. mobile) with no open critical/high, Mentor pilot-only until R3-B; eval spend reported per report with its own monthly cap; a fluent bilingual reviewer may stand in for a second translator (80% bar unchanged); safe-mode exit needs a passing re-run + founder confirmation | User choice; no public exposure before independent testing | §7 P3.16; P3.1 rollout; D-104 | D-104 (automatic removal on withdrawal) |
| D-111 | 2026-10-19 | P4.1 | Language eval set = translated English synthetic set + ≥ 30 native questions from opted-in am/om users (mixed-language counts; `ai_reviewer` only); real English questions never translated; combined ≥ 100 items must meet AI-Q-01 + safety/care/agentic; founder decides extension after 8 weeks, never lowers the bar | Same bar as English without widening data access | §8 P4.1 (AI-26, T4) | Plan's "eval dataset is translated" |
| D-112 | 2026-10-19 | P4.1 | Native review of 50 conversations: testers + opted-in users (≥ half real if available, split recorded), translator role with rubric, `ai_reviewer` also required for user conversations; pass ≥ 80% and zero safety failures | Real-language quality check | §8 P4.1 (T5) | — |
| D-113 | 2026-10-19 | P4.1 | Each language independent: pilot cohorts with Beta label → public after native review and 30 days without safety failures (failure resets the clock); "Answer in English" always; care path always in am/om; each go-live recorded in the decision log | Cautious, reversible rollout | §8 P4.1 (T6) | Plan's single flag per language |
| D-114 | 2026-10-19 | P4.1 | English records in am/om answers: names, amounts (currency, number) and deadline values verbatim; dates per D-037/D-075; quotes and eligibility shown original + "AI translation, check the original"; required application language stated; official sources summary + link | Never alter facts in translation | §8 P4.1; P3.11 | — |
| D-115 | 2026-10-19 | P4.1 | Retrieval per language: evaluate native embeddings, translated query and a hybrid; choose the method with recall@10 ≥ 0.8 per language; full-text on original always; translated queries not stored, same provider terms; method and recall in the gate report, re-measured on embedding change | Measured retrieval quality | §8 P4.1 (T3); D-9 | Plan's [PROPOSED] translate fallback |
| D-116 | 2026-10-19 | P4.1 | Answer language = per-user Mentor setting (default interface language) + per-conversation "Answer in English", switchable from the composer; no per-message guessing; distress written in another supported language gets the care reply in that language | Predictable language; care in the person's language | §8 P4.1 (T1) | — |
| D-117 | 2026-10-19 | P4.1 | System/triage/validator prompts stay English with responseLanguage + style guide from the am/om glossaries; translated content by translator + second reviewer + founder sign-off; care text reviewed by counsel and a fluent mental-health professional (PM0.4-S36); MT only for marked drafts; any translated-asset change needs a passing eval in that language | Quality and consistency of assets | §8 P4.1 (T2) | — |
| D-118 | 2026-10-19 | P4.1 | Live-language failures: quality drop → alert; safety/care/approval failure → that language answers in English with a note; care-scenario failure → pre-approved fixed care text in that language with reviewed resources; recovery needs re-run + founder confirmation; every switch/recovery recorded in the decision log | Safe degradation per language | §8 P4.1; D-109 | — |
| D-119 | 2026-10-19 | P4.1 | Two flags per language (pilot, public); public only after the Mentor passed Gate R3-B; 30-day clock starts at pilot; care path still triggers for distress in other languages (e.g. Tigrinya, Somali) with reply in the setting language, English offer and country resources; Ethiopian dates converted to Gregorian before fact checks, removed parts replaced by "See the original listing for this detail" + link; retrieval preference native → hybrid → translated unless a lower one wins by ≥ 0.05 (reason recorded); 25-conversation native review on model pin changes | Safety and transparency details | §8 P4.1; D-113, D-114, D-115 | Plan's single flag per language |
| D-120 | 2026-10-19 | P4.2 | Voice uses on-device engines only; `SpeechProvider` port with a no-op adapter; server provider later only after founder choice, counsel terms/transfer check and per-language native accuracy test (PM0.4-S38). Dictation only fills the editable composer (never auto-sent, audio never stored); read-aloud optional per answer; settings show device-supported languages | Privacy and honesty; no unapproved processors | §8 P4.2 (AI-27); §13.2 D-10 | Plan's server fallback in this phase |
| D-121 | 2026-10-19 | P4.2 | Offline recognition preferred; first-use disclosure (phone speech service may process audio), shown again on engine-mode change; "Offline"/"Uses your phone's speech service" indicator; "Only use offline voice" setting; voice off in care-path conversations unless the user starts it | Informed control over audio | §8 P4.2; PRIV-02 | — |
| D-122 | 2026-10-19 | P4.2 | Voice in mobile apps only; web voice is a backlog item to revisit when browsers offer reliable on-device recognition | Privacy of browser speech services | §8 P4.2 | — |
| D-123 | 2026-10-19 | P4.2 | Voice check per language/platform: native speakers dictate a 30-sentence script on Tecno, Infinix, Samsung and iPhone (model/OS recorded); WER ≤ 15%, 100% of distress phrases still trigger care, ≥ 80% of 20 spoken answers understandable; re-run on major OS/engine updates or report spikes | Works on phones common in Ethiopia; safety first | §8 P4.2 | — |
| D-124 | 2026-10-19 | P4.2 | Read-aloud speaks labels, record facts (amounts with currency, calendar-rule dates), markers as "information needed/assumption", "source available on screen" for links, phone numbers digit by digit, emergency numbers twice; pause/resume/stop/speed; stops when typing or leaving | Spoken answers as honest as written ones | §8 P4.2 | — |
| D-125 | 2026-10-19 | P4.2 | Voice rollout: `ai_voice` pilot (English first) → public after 30 safe days; per-language `ai_voice_am`/`ai_voice_om` requiring the language's Mentor live and its voice check; a voice-related safety issue resets that language's clock; kill switch; MOB-05 size check; go-live decisions logged | Independent, reversible rollout | §8 P4.2 (T5, T6) | — |
| D-126 | 2026-10-19 | P4.2 | "Report a voice problem": categories + device/OS/engine/language, no audio or transcript unless pasted; 5/user/day; exportable and erased with the account; aggregate-only on the dashboard (groups < 10 hidden); spike (≥ 3× 4-week average, ≥ 10) alerts the founder; tip to switch to typing or English | Detect problems without collecting audio | §8 P4.2; P3.16 dashboard | — |
| D-127 | 2026-10-19 | P4.2 | Voice details: two flags for English voice + per-language am/om switches; dictation language defaults to the answer language with the last choice remembered per device; failed voice checks auto-record a safety issue, user reports need admin confirmation (both reset the clock); individual reports deleted after 12 months or on account deletion, aggregate counts (groups < 10 hidden) kept for trends | Convenience and clear safety records | §8 P4.2; D-125, D-126 | — |
| D-128 | 2026-10-19 | P4.3 | First connector = Google Calendar only, via separate incremental consent (never on sign-in), narrowest scope in a dedicated "AyoungVest" calendar, never reading other events; Google app verification on M0.4 (PM0.4-S39); refresh tokens encrypted separately from sign-in data; GitHub/Figma planned, not built | Smallest useful, safest first step | §8 P4.3 (AI-28) | Plan's proposed first set (Calendar, GitHub, Figma) |
| D-129 | 2026-10-19 | P4.3 | Connectors write-only in the first release; "Let the Mentor see when I'm busy" (free/busy only, untrusted, never stored) planned, not built | No external data to the AI provider | §8 P4.3 | — |
| D-130 | 2026-10-19 | P4.3 | Every Mentor external write needs a per-item approval card (calendar, title, time, zone shown); a recurring series is one item; no attendees in events | Nothing leaves AyoungVest without approval | §8 P4.3 (AI-19) | Plan's "no attendees = internal" rule |
| D-131 | 2026-10-19 | P4.3 | Token lifecycle: separate secret-manager key with background re-encryption on rotation; refresh rotation; failed refresh → "Needs reconnecting" without loops; revoke and delete on disconnect, account deletion or 6 months unused (14-day notice); settings show scopes, dates, last use, Disconnect | Least exposure of credentials | §8 P4.3 (T1, T5) | — |
| D-132 | 2026-10-19 | P4.3 | Events created by Mentor proposals (approval) or the user's "Add to my Google Calendar" (confirmation, no AI consent needed, no AI label); Mentor events note "Created via AI Mentor"; no duplicates ("In your calendar") | Useful without AI dependency | §8 P4.3 | — |
| D-133 | 2026-10-19 | P4.3 | Event content: neutral titles ("AyoungVest check-in/mentorship session/deadline"), details only if the user ticks "Show details in the title", description = sign-in-protected link only, private visibility | Calendars are often visible to others | §8 P4.3 | — |
| D-134 | 2026-10-19 | P4.3 | Source changes create "Update your calendar event?" cards (approval or confirmation), valid until the event time, sent as notifications (time-sensitive immediately within quiet hours); cancelled sessions default to delete with "Keep it"; ignored updates show "Your calendar may be out of date"; user-deleted events never recreated | No silent writes | §8 P4.3 | — |
| D-135 | 2026-10-19 | P4.3 | Flag renamed `connectors` (not `ai_connectors`), per-provider `connector_google_calendar`, Mentor events also behind AI flags; pilot under Google's test-user limit with an unverified-app explanation; public after verification and 30 days without incident; kill switch keeps tokens/events; external security review (PM0.4-S40); go-lives logged | Connectors aren't only AI features | §8 P4.3 (T6) | Plan flag `ai_connectors` |
| D-136 | 2026-10-19 | P4.3 | Connector details: scope `calendar.app.created` (fallback `calendar.events` only with founder approval, logged); planned connectors built on ≥ 30 user requests or a partner organization's written request, with founder approval; two flags (`connectors`, `connectors_public`); disconnect offers "Also remove AyoungVest events from my Google Calendar" (default off, done before revoking); deadline events convert from the listing's time zone, both shown when different; Undo by the user needs no card (logged) | User control and clarity | §8 P4.3; D-131, D-132 | — |
| D-137 | 2026-10-19 | P4.4 | While blocked, build only guards (no route/job/UI string offering equity, returns or valuations; locks on `investor_intros`, `payments`, paid sponsorship; LEG-02 detector active) and the legal readiness document; all investor features planned, not built; counsel questions on PM0.4-S41; any build trigger needs written legal advice + founder sign-off in the decision log | Provable compliance while blocked | §8 P4.4; LEG-02, C-4, SUP-06 | — |
| D-138 | 2026-10-19 | P4.4 | (When approved) only partner-vetted investors, badge "verified via <partner>" with vetting date, auto-removed on revocation/partnership end; store only yes/no + reference, never KYC documents; "Investor misconduct" reports shared with the partner per agreement | AyoungVest isn't the regulated party | §8 P4.4 (PRF-10) | Plan's "investor role + verified badge" |
| D-139 | 2026-10-19 | P4.4 | (When approved) project opt-in; owner approves each request; owner-picked packages with each author's consent, IP notice, investor confidentiality acceptance, view-only signed links logged per view, 30-day expiry, owner revocation; LEG-02 detector on messages and packages; no projections/valuations/terms ever generated | Founders control their data | §8 P4.4 | — |
| D-140 | 2026-10-19 | P4.4 | Build triggers: legal advice, licensed-partner agreement or ECMA authorization, partner spec, privacy impact review, external security review of the hand-off design, counsel-approved Terms/Privacy drafts, founder decision; flag re-locks automatically if approval/agreement lapses (founder alerted); readiness document reviewed every 6 months | Stay compliant as rules change | §8 P4.4; P2.1 lock rule | — |
| D-141 | 2026-10-19 | P4.4 | Approval records and automatic re-lock cover both `investor_intros` and `payments` (incl. the paid-sponsorship review); guard allow-list is an explicit file with a reason per entry and reviewed changes; 6-month reminder by email + admin task; package view logs visible to the owner (package life + 12 months) and investors told before viewing | Consistent locks; transparent logging | §8 P4.4; §7 P3.7; D-137, D-139 | — |
| D-142 | 2026-10-19 | P4.5 | Other markets planned, not built (markets table, per-market legal docs/consents, hosting review, market-scoped curators); triggers: SRS market requirements, first market chosen, legal/hosting review, Gate R3-B outcome evidence; "Ethiopia assumptions" inventory written now (no code) | No requirements yet; make expansion a known checklist | §8 P4.5 | Plan's [PROPOSED] R4 market tasks |
| D-143 | 2026-10-19 | P4.5 | MySQL rehearsal now = schema generation + core-module tests; search/vector gaps documented with effort in the ADR; full rehearsal (MySQL search adapter, vector option) planned, triggered only by a founder decision to move | Proportionate effort | §8 P4.5 (PORT-01) | Plan's full one-off rehearsal |
| D-144 | 2026-10-19 | P4.5 | Nightly non-blocking CI job on MySQL 8.4 (schema + core tests; search/vector excluded); failures open an issue for the technical lead; monthly review; priority raised after 3 consecutive failed nights; P1.14 PR schema check kept | Portability doesn't silently erode | §8 P4.5; P1.14 T22 | — |
| D-145 | 2026-10-19 | P4.5 | Supabase documented only: Postgres hosting, optional Storage via port, API authorization (no RLS); ADR notes Prisma pooling (transaction pooler vs direct for migrations) and region/cross-border counsel review (PDPP 1321/2024, PM0.4-S42) before real use; one-off test on a temporary project with synthetic data, then deleted | Keep the option open safely | §8 P4.5; D-12 | — |
| D-146 | 2026-10-19 | P4.5 | MySQL CI: nightly with monthly review; core = all integration tests except search, vector and `*.pg.ts`; 3 consecutive infrastructure failures open a separate "MySQL CI broken" issue; PR template checkbox "Adds an Ethiopia-specific assumption? If yes, update the Ethiopia assumptions list." | Checks never silently stop; inventory stays current | §8 P4.5; D-142, D-144 | — |
| D-147 | 2026-10-20 | M0.1 | Clarifies "path aliases" in `tsconfig.base.json`: no aliases in the base; packages resolve through npm workspaces and package `exports`; app-local aliases (e.g. `@/` in `apps/web`) are defined in each app's own tsconfig and Vite config in their slices | Avoid duplicate resolution paths; keep aliases with their apps | §4 M0.1 (files table, T2); PM0.1-S01 | Plan wording "path aliases" (clarified) |
| D-148 | 2026-10-20 | M0.1 | `apps/api/src/app.ts` with `createApp()` moves from M0.2 into M0.1 (PM0.1-S02) so the health route is tested with Supertest without opening a port; M0.2 extends it to `createApp(container)` instead of creating it | TDD for the first endpoint | §4 M0.1 T4; §4 M0.2 files table; PM0.1-S02 | M0.2 "create app.ts" (now "extend") |
| D-149 | 2026-10-20 | M0.1 | ESLint base is ESLint 10.12.0 + @eslint/js 10.0.1; `eslint-plugin-react` replaced by `@eslint-react/eslint-plugin` 5.26.5 (`recommended-typescript`, with its react-hooks conflict config; `eslint-plugin-react-hooks` kept) | ESLint 9.39.5 is marked unsupported; an unsupported linter shouldn't be the base | §4 M0.1 T2; PM0.1-S01 notes | PM0.1-S01 choice of ESLint 9.39.5 + eslint-plugin-react |
| D-150 | 2026-10-20 | M0.1 | Local S3 storage = RustFS 1.0.1 (`rustfs/rustfs`, Apache-2.0) with a one-shot `amazon/aws-cli` 2.37.13 init container creating `av-public` (anonymous read) and `av-private`; all code stays on the standard S3 API behind the `Storage` port; a storage contract test (upload, download, public vs private access, signed URLs) runs against RustFS locally; R2 serves public files through a public bucket domain (configured in the hosting slice); SeaweedFS is the documented fallback | MinIO no longer publishes Docker images (`minio/minio`, `minio/mc`, `quay.io/minio/*` not pullable on 2026-10-20) | §4 M0.1 files table (docker-compose), T6; PM0.1-S03; M0.2 storage adapter | MinIO + `minio-init` (mc) in docker-compose |
| D-151 | 2026-10-20 | M0.1 | Local Docker credentials are fixed, clearly marked local-only values (Postgres `ayoungvest`/`ayoungvest`; storage key `ayoungvest-local` / secret `ayoungvest-local-secret`) in compose defaults and `.env.example`; real secrets (`SESSION_SECRET`, `SENTRY_DSN`) stay `change-me`/empty; all container ports bind to 127.0.0.1 only; the API refuses to start in staging or production if any local value or `change-me` is configured, with a clear error | `docker compose up` works without edits, without exposing known passwords on the network or reaching real environments | PM0.1-S03; M0.2 `env.ts` | Slice wording "mark every secret as change-me" |
| D-152 | 2026-10-20 | All | Git workflow: from PM0.1-S03 on, each slice is built on its own branch named `slice/<slice-id>` (e.g. `slice/pm0.1-s03`) and merges into `main` only after all checks pass and the founder approves; PM0.1-S01/S02 were committed directly on `main` | Reviewable, reversible slices | All implementation slices | — |
| D-153 | 2026-10-20 | M0.1 | Architecture rules (PM0.1-S04) use an allow-list for `domain/` and `application/` (modules and `shared/`): only `@ayoungvest/shared`, `zod`, internal paths and `node:crypto`; additions need a reason in the slice notes and this log. Also enforced: `domain/` imports no other module (not even `index.ts`); `http/` doesn't import `domain/` (application re-exports needed types/errors); `application-no-http`; `infrastructure-no-http`; all layer rules apply to `shared/<layer>` too, and module → shared imports must respect the layer order | Make the §1.4 layer table fully enforceable; new SDKs blocked automatically | §1.4; PM0.1-S04 | Slice's deny-list rules (extended) |
| D-154 | 2026-10-20 | M0.1 | Weekly `npm audit` fails on **high and critical** advisories; a failing run opens/updates a GitHub issue labelled `security`; temporary exceptions only for high advisories in dev-only dependencies with no fix yet (package, advisory ID, reason, review date ≤ 30 days; reviewed weekly; expired → fail) | Vulnerabilities can't be missed; exceptions are explicit and short-lived | §4 M0.1 T9; PM0.1-S06; SEC-07 | Plan wording "--audit-level=high (fails on critical)" and PM0.1 A-4 |
| D-155 | 2026-10-20 | M0.1 | Branch protection on `main` is **deferred** (GitHub Free blocks protection and rulesets on private repos: 403 "Upgrade to GitHub Pro or make this repository public"). Working rule meanwhile: branch per slice, PR, all checks green, founder approval before merge; no direct pushes to `main` except the agreed docs commit bundled with a slice merge. **Revisit trigger:** before a second developer or contractor gets write access, upgrade to GitHub Pro (or Team) and enable protection on `main` via the API (PR required, the 10 CI checks required, no force push or deletion) | Avoid cost while the founder is the only committer | PM0.1-S07 (acceptance "branch protection blocks direct pushes" deferred); D-152 | PM0.1-S07 branch-protection step |
| D-156 | 2026-10-20 | M0.1 | **Web previews deferred**; hosting decision D-2 (Vercel) unchanged. Vercel Hobby is non-commercial only, Pro costs $20/user/month. `apps/web/vercel.json` stays in the repo (unused for now). **Revisit trigger:** before M0.3's Edge Middleware work needs a real Vercel deployment, or before showing previews to testers or partners — whichever comes first; then verify on the free Pro trial and subscribe to Pro | Avoid cost while the founder is the only reviewer | PM0.1-S07 (acceptance "Vercel preview" deferred); M0.3 S07 | PM0.1-S07 Vercel preview step |
| D-157 | 2026-10-20 | M0.1 | API hosting and PR previews on **Render free plan, region `frankfurt`** (EU; confirms D-1 proposed default and PM0.1 A-6). Previews use synthetic or seed data only, never real user data, and no production secrets; previews are disposable (Render free databases, if used later, may expire or have limits) | No cost now; EU region | PM0.1-S07 `render.yaml`; runbook; M0.2 S12 | — |
| D-158 | 2026-10-20 | M0.1 | Dependabot ignores **TypeScript major** updates (remove when typescript-eslint officially supports TypeScript 7) and **@types/node majors above 24** (remove when the project moves to a newer Node LTS); each ignore rule carries its reason and removal trigger as a comment in `.github/dependabot.yml`. Dependabot PRs #6 (@types/node 26.6.5) and #7 (TypeScript 7.0.2) closed with a pointer to this decision | Keep the toolchain consistent with PM0.1-S01/S02 decisions without repeated PRs | `.github/dependabot.yml`; PM0.1-S01/S02/S07 notes | — |
| D-159 | 2026-10-20 | All | Follow-up work on an already-merged slice uses a branch named `slice/<slice-id>-followup` (e.g. `slice/pm0.1-s07-followup`), same PR, green-checks and founder-approval rules as D-152 | Keep follow-ups traceable to their slice | Git workflow; D-152 | — |
| D-160 | 2026-10-20 | All | Actions budget: plan with the **rounded** estimate (~635 billed min/month of GitHub Free's 2,000); keep Dependabot weekly for now; **if monthly usage goes over 60 % (1,200 min), switch Dependabot to a monthly schedule and tell the founder** | Stay within the free minutes without surprises | `.github/dependabot.yml`; PM0.1-S07 follow-up estimate | — |
| D-161 | 2026-10-21 | M0.2 | New config variable `APP_ENV` = `development` \| `test` \| `preview` \| `staging` \| `production` (default `development`); `NODE_ENV` stays the Node/library flag. Render service and its PR previews use `APP_ENV=preview`. **All hosted environments** (preview, staging, production) require `https://` origins and a `SESSION_SECRET` of at least 32 characters. **Refusing local Docker values and `change-me` applies to staging and production**; obviously fake placeholders (`preview-placeholder`) are allowed only in preview | Recognise staging; keep previews working without real services | PM0.2-S01 `env.ts`; D-151 | Slice text "production-only refinements" keyed on NODE_ENV |
| D-162 | 2026-10-21 | M0.2 | Until M0.2-S12, `render.yaml` gives the Render service and its previews `APP_ENV=preview`, `SESSION_SECRET` via Render `generateValue: true` (never committed), and obviously fake placeholders (e.g. `preview-placeholder`, `https://preview-placeholder.invalid`) marked "replace in M0.2-S12". Before merging PM0.2-S01, a PR preview must start and `/api/v1/health` return ok. **Revisit trigger:** M0.2-S12 replaces the placeholders with real hosted services and secrets (`sync: false`) | Keep Render deploys and previews working after strict config validation | `render.yaml`; PM0.2-S01; M0.2-S12 | — |
| D-163 | 2026-10-21 | M0.2 | Required config: every `.env.example` variable except `DATABASE_URL_TEST` (required only in test) and `SENTRY_DSN` (optional; empty = unset); `LOG_LEVEL` defaults to `info`; `APP_VERSION` = `APP_VERSION` → `RENDER_GIT_COMMIT` → `"dev"`. Config errors name each missing/invalid variable and its expected format but **never print any value, not even partially**; a unit test proves secrets never appear in error output | Fail fast without leaking secrets | PM0.2-S01 `env.ts` | — |
| D-164 | 2026-10-21 | All | Preparatory work that must land before a slice (e.g. hosting env needed by its preview) goes on a separate small branch named `slice/<slice-id>-<purpose>` (e.g. `slice/pm0.2-s01-env-prep`), kept to that purpose only, with the usual PR, green checks and founder approval (D-152, D-159) | Render previews copy env from the live service, so env must reach it before the slice's preview proof | Git workflow; PM0.2-S01; D-162 | — |
| D-165 | 2026-10-21 | M0.1 | **S06 correction (gitleaks allow-lists):** gitleaks applies `paths` allow-lists before scanning and skips the whole file even with `condition = "AND"`, so the S06 `.env.example` entry skipped that entire file. Allow-list exceptions now use **narrow regexes only** (specific known placeholder values, e.g. `^change-me$`, and render.yaml env-name lines `- key: NAME`), never whole-file or whole-path skips (the self-test fixture folder is the only path entry). The CI self-test proves a fake secret in files named `.env.example` and `render.yaml` is still caught. The full `main` history was rescanned with the corrected config | Close a secret-scanning blind spot | `.gitleaks.toml`; `ci.yml`; PM0.1-S06 notes | PM0.1-S06 allow-list for `.env.example` |
| D-166 | 2026-10-21 | M0.2 | Amended PM0.2-S01 acceptance: on an invalid config the compiled API (`npm start`, what Render runs) **exits 1**; `npm run dev` (`tsx watch`) prints the same readable error plus "Fix your .env and save; dev will restart automatically." and keeps watching instead of exiting | Keep the dev auto-restart convenience; the exit-1 guarantee is covered by `npm start` and an automated process test | PM0.2-S01 §8 | PM0.2-S01 criterion "`npm run dev` exits 1" |
| D-167 | 2026-10-21 | M0.1 | Every inline `gitleaks:allow` exception is listed (file, line, reason) in the PM0.1-S06 notes, and CI fails if one is added without a reason comment next to it (same line after the marker, or a comment on the line directly above) | Keep secret-scan exceptions visible and justified | `ci.yml`; PM0.1-S06 notes; D-165 | — |
| D-168 | 2026-10-21 | M0.2 | Personal data in logs: email fields (`email`, `*.email`, `*.*.email`) are redacted; IP addresses are logged shortened (IPv4 last octet zeroed, IPv6 to /48); the internal user ID (never the email) is logged when a user is known, so issues stay traceable; email-like strings in free-text fields (e.g. log messages, error messages) are scrubbed with a regex as a safety net. Counsel to confirm (PM0.4-S43) | PDPP 1321/2024: emails and IPs are personal data | PM0.2-S02 logger; R-6 | Plan R-6 default (emails and IPs visible) |
| D-169 | 2026-10-21 | M0.2 | **PM0.2-S11 acceptance criterion:** rate-limit Redis keys use HMAC-SHA256(IP, rate-limit pepper) after the library's IPv6 /56 grouping, so Redis never stores raw IPs. The rate-limit pepper is a **separate** secret (not the session or ban-list pepper), rotatable; after rotation old counters simply expire | No raw IPs at rest | PM0.2-S11; P1.1 sessions; D-009 ban list | PM0.2-S11 raw-IP keys |
| D-170 | 2026-10-21 | M0.2 | Log retention policy: **30 days** (or the counsel-approved value), applied where logs are stored (hosting / log drain), not by an app variable; P1.14 release-checklist item "Verify log retention is set to 30 days (or the counsel-approved value) wherever logs are stored, and record where". Current gap: Render Hobby keeps 7 days (Pro 14, Scale/Enterprise 30) | Retention must be enforced by the log store | P1.14 release checklist; runbook; PM0.4-S43 | — |
| D-171 | 2026-10-21 | All | After a slice merge is confirmed (CI green on `main`), its branch is deleted locally and on GitHub automatically, without asking | Keep the repository tidy without extra approvals | Git workflow; D-152, D-159, D-164 | — |
| D-172 | 2026-10-21 | M0.2 | Sentry (PM0.2-S03): `environment` = `APP_ENV` (not `NODE_ENV`); `release` = `APP_VERSION`; `sendDefaultPii: false`; `beforeSend` removes cookies, headers, request body and query string, drops `user` except the internal id (no email, no `ip_address`), and scrubs email-like strings from the message, exception values and breadcrumbs. Only unexpected 5xx errors are reported (never 4xx). Verified in the slice against a **local fake Sentry endpoint** (no account, nothing leaves the machine); the **real-account test event** is a checklist item in M0.4-S11 and P1.14 | Error tracking without personal data (MNT-02, D-168) | PM0.2-S03; M0.4-S11; P1.14 | Slice text `environment = NODE_ENV` |
| D-173 | 2026-10-21 | M0.2 | `Actor.status` extends the user statuses (P1.1 `UserStatus { active, suspended, banned, pending_deletion, deleted }`) with **`anonymous`**, used only by `anonymousActor` for requests without a session; it is never stored in `users.status` | The SRS/plan statuses have no value for visitors without a session | PM0.2-S03 `shared/domain/actor.ts`; P1.1 | — |
| D-174 | 2026-10-21 | M0.1 | depcruise: test files (`*.test.ts`) are exempt only from the **layer rules** (`domain-imports-only-domain`, `domain-application-allowed-imports`, `application-no-infrastructure`, `application-no-http`, `infrastructure-no-http`, `http-no-infrastructure`, `http-no-domain`); `no-circular`, `not-to-unresolvable`, `no-prisma-outside-infrastructure` and `module-public-api-only` still apply to tests | Tests need test tools and cross-layer setup, but must not hide cycles or broken imports | `.dependency-cruiser.cjs`; PM0.1-S04 | PM0.2-S03 first version (global exclude of tests) |
| D-175 | 2026-10-21 | M0.2 | `newId()` is an in-house UUIDv7 (RFC 9562) in `shared/domain/ids.ts` using `node:crypto` (domain allow-list unchanged): monotonic within a process (same-millisecond counter; on counter overflow it rolls into the next millisecond; if the clock goes backwards IDs keep increasing); clock injectable for tests. Ordering is guaranteed within one process only — across instances IDs sort roughly by time. The `uuid` package is a **dev-only test dependency** used to cross-check version 7 / RFC 9562 variant | Keep the domain dependency-free (D-153) | PM0.2-S05 `ids.ts` | Slice text (`uuid` `v7()` in domain) |
| D-176 | 2026-10-21 | M0.2 | Prisma **7** (7.10.0, upgraded to 7.10.1 under D-177): driver adapter `@prisma/adapter-pg` (+ `pg`); generated client in `apps/api/src/generated/prisma` (git-ignored); `prisma.config.ts` holds the datasource URL; `prisma generate` runs on install (`postinstall`), in CI and in the Render build, and a missing generated client fails with a clear message; depcruise rule R1 also blocks importing the generated client outside `infrastructure/`. MySQL later = swap the adapter (noted in ADR 0001, PORT-01) | Prisma 7 requires adapters and a custom output path | PM0.2-S05; `.dependency-cruiser.cjs`; ADR 0001 | Plan assumption of `@prisma/client` in node_modules |
| D-177 | 2026-10-21 | All | **Standing exception to the 7-day version rule:** a version newer than 7 days is allowed only when it is a **patch release from the same official maintainer that fixes a high or critical advisory** (matching how Dependabot security updates skip the cooldown). Before using it: confirm the publisher is the official maintainer (npm provenance/signatures where available) and that the release notes or advisory name the fix; record each use in the slice notes. First use: prisma, @prisma/client and @prisma/adapter-pg **7.10.1** (fixes `deepmerge-ts` GHSA-ggr8-5vv4-36mx and `mysql2` GHSA-3f6p-5ww8-9rcr / GHSA-rgwj-5xj2-c3m3 in the Prisma 7.10.0 CLI tree) | Don't hold known high/critical vulnerabilities for a cooldown | Version rules (memory); PM0.2-S05; D-154 | 7-day rule without exception |
| D-178 | 2026-10-21 | M0.2 | **Hosted background worker on Render's free plan.** Render has no free background workers (free covers web services, Postgres and Key Value; cheapest worker $7/month, 512 MB) and free web services sleep after 15 min without traffic. S06 builds the separate worker (`src/worker.ts`) as planned and adds a config switch so the web service can also run the job workers in-process (default off); S12 decides how the hosted worker runs. Both processes log clearly at startup whether workers run in-process or separately. **Job rules:** every job processor must be idempotent; important jobs (e.g. emails) are written to `outbox_events` in the same transaction as the business change, so a lost Redis queue (free Key Value is in-memory only) can be rebuilt from the outbox. Locally the separate worker runs as planned. | Free plan only for now; in-process mode keeps jobs running at no cost while the API is awake; the outbox makes queue loss recoverable | M0.2 S06, S08, S10, S12; §1.1, §1.5 | — |
| D-179 | 2026-10-21 | M0.2 | **Health: liveness vs readiness.** New `GET /api/v1/health/live` (always 200 while the process runs, no dependency checks) is Render's `healthCheckPath`; `GET /api/v1/health` stays the full DB + Redis report (200 / 503) for uptime monitoring (P1.14) and S12 checks. Because `/api/v1/health` is public it reports only per-dependency status (`ok` or `down`) — never hostnames, error messages or connection details; its result is cached for 5 s (acceptance: a dependency change shows within 7 s); it is rate-limited once S11 exists (supersedes S07's "never rate-limited"). | Until S12 the hosted services use placeholder DB/Redis URLs, and even later a short Redis/free-Postgres outage must not make Render restart a working API; a public endpoint must not leak infrastructure details or be cheap to abuse | M0.2 S07, S11, S12; P1.14 | S07 plan text: "Rate limiting on health (it is never rate-limited)" |
| D-180 | 2026-10-23 | M0.2 | **Outbox dispatcher placement and retries.** The dispatcher runs wherever the job workers run (worker process for `WORKER_MODE=separate`, the API for `in-process`; startup logs say where). **Multiple dispatchers are allowed** (founder, 2026-10-23, superseding the same-day "only one dispatcher" request): per-event leases already prevent double handling, so several dispatchers share the load; each logs its instance id and mode at startup, and an integration test proves two concurrent dispatchers deliver every event exactly once. Failed events retry with exponential backoff `min(2^attempts s, 10 min)` with ±20 % random jitter (stored in `locked_until`; 10 attempts span ~17 min), then dead-letter as planned. Dead-lettered events are logged at `warn` and the dead-letter count is exposed through that warning (with the current count; at most hourly while any exist) and a read-only `npm run outbox:status` command; public health stays as D-179; an admin dead-letter metric is a P1.2 task. **Requeue** (superseding the same-day "CLI now" request): a P1.2 task and acceptance criterion — outbox requeue command (single id or all dead), reason required, written to the audit log; until then, a documented SQL statement in the runbook for development. | The spec's next-poll retry used all 10 attempts in ~10 s; in-process mode (D-178) would otherwise never deliver events; dead letters must not stay hidden | M0.2 S08; P1.2 (audit); §1.5 | S08 text: retry on the next poll; dispatcher in the worker only |
| D-181 | 2026-10-24 | M0.2 | **Standing merge pre-approval for M0.2 slices.** A slice PR may be merged without asking the founder when ALL hold: (1) CI passes 10/10 and the Render preview meets the slice's expected health results; (2) no new dependency outside the version rules, and `npm audit` shows 0 high or critical; (3) no new costs, accounts, or GitHub/Render settings changes; (4) no change to an earlier decision, requirement or acceptance criterion; (5) no security, privacy or legal question came up. If any doesn't hold, stop and ask. After each merge, send the founder a short summary (what was built, test results, decisions made). Clarifying questions before implementation still follow the "ask, don't assume" rule. | Fewer round-trips for routine slices while keeping the founder in control of anything that changes scope, cost, settings or risk | M0.2 S09–S12 | Per-merge founder approval (D-152) for M0.2 slices meeting all conditions |
| D-182 | 2026-10-24 | M0.2 | **New required environment variables roll out in two steps.** Whenever a slice adds a new required env var: first a prep PR adds only an obviously fake placeholder for it to `render.yaml` (marked "replace in M0.2-S12"); after it merges, the slice makes the variable required. The prep PR is pre-approved under D-181 when CI and its preview pass, with no new costs and no real secrets. Real values, secrets or plan changes in `render.yaml` still need the founder's explicit approval. First use: `S3_PUBLIC_BASE_URL` (PM0.2-S09). **Amended 2026-10-24 (founder):** a secret in a prep PR always uses `generateValue: true` (Render generates and hides it, like `SESSION_SECRET`), never a committed placeholder — first use `RATE_LIMIT_PEPPER` (PR #28). | Render previews copy env vars from the live service, so a slice that adds and requires a variable in one PR gets a preview that refuses to start (same pattern as the health check path, D-179) | M0.2 S09–S12; `docs/runbooks/local-dev.md` §7 | — |
| D-183 | 2026-10-24 | M0.2 | **Compressed request bodies are refused, permanently.** `express.json({ inflate: false })`: requests with `Content-Encoding: gzip/deflate/br` get 415, so body-parser never inflates request bodies. Mitigates GHSA-27r3-jxmh-p828 (body-parser < 2.4.0, DoS via trailing bytes after a compressed body) now, and stays in place after the upgrade. Upgrade body-parser/Express to the fixed version **on or after 2026-10-29** under the normal version rules (7-day rule; 2.4.0 is a minor release, outside D-177). Until then the D-181 audit condition can't be met, so slice merges need explicit approval. | No client needs compressed request bodies; removing the feature closes the vulnerable path today and reduces attack surface for good | M0.2 S04 security baseline, S09; §2.4 | — |
| D-184 | 2026-10-24 | M0.2 | **Email delivery rules (PM0.2-S10).** A-1: S10 owns the `email.send` processor; payload preferably `{ userId, templateId, locale, vars }` with the address looked up at send time (raw `to` only where no account exists yet, validated); job data removed from Redis soon after completion; every email job has an idempotency key so a retry can't send twice; logs and Sentry never contain the recipient or rendered content (D-168). A-4: Resend through `fetch` (no SDK) with a request timeout (~10 s) and Resend's `Idempotency-Key` header from the job's key. Errors: 429/5xx retry; other 4xx are permanent (no retry, `warn` without recipient or key); 401/403 or SMTP authentication failures are configuration problems → `error` + one throttled Sentry report, never the key. Follow-ups (same day): S10 defines an `EmailRecipients` port, implemented from the users table in P1.1 (P1.1 acceptance criterion, with a test); no address at send time → skip without retry (`info`, no address); each template declares whether it needs a **verified** address (account-security templates — verification, password reset, "this wasn't me" — may use the current unverified address; all others need a verified one); deleted or suspended accounts never get email except notices legally or securely required for that state (decided per template in P1.1/P1.11); duplicate protection = idempotency key as BullMQ jobId + Resend `Idempotency-Key` + Redis marker `email:sent:<key>` (key only, value = timestamp, 24 h TTL), remaining crash window documented; email jobs: completed removed at once, failed kept **24 h** (corrected by the founder 2026-10-24; first recorded as 7 days). | Less personal data in Redis, no duplicate emails on retries, no wasted retries on permanent errors, configuration failures visible fast | M0.2 S10; P1.1 (enqueue from outbox, recipient lookup) | S10 text: payload `{ to, … }`; every error retried |
| D-185 | 2026-10-24 | M0.2 | **Strict email-address validation; nodemailer upgrade before the S10 PR.** Build S10 with nodemailer 10.1.2, but open the PR only after upgrading to the newest eligible version fixing GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w and GHSA-85x2-q946-cp5h (≥ 10.1.4, eligible from 2026-10-25 ~12:00 UTC). Regardless of version, every address is validated strictly before any mail library sees it, on both the SMTP and Resend paths: bare `local@domain` only, accepting normal real-world addresses (plus-addressing `name+tag@domain`, dots, hyphens, subdomains) and rejecting display names, quotes, comments, angle brackets, semicolons, commas, whitespace and control characters. Tests cover the three advisory patterns and a list of valid addresses that must pass. | User-supplied invite addresses reach the mail library; strict validation closes the parser ambiguity whatever the library version | M0.2 S10; P1.x invites | — |
| D-186 | 2026-10-24 | M0.2 | **S10 ships as two PRs.** S10 grew to ~620 production LOC (over the 500 cap) because of D-184/D-185, so it is split: PR A (`slice/pm0.2-s10a`: Mailer port, SMTP/Resend adapters, error classes, strict address validation, templates, renderer, layout, `email.json`, FakeMailer, Mailpit in CI) and PR B (`slice/pm0.2-s10b`: `email.send` job, recipient lookup and verified-address rules, idempotency marker, retention, permanent job errors). Both open after the nodemailer upgrade (≥ 10.1.4, from 2026-10-25 12:00 UTC). Pre-approved under D-181: merge A, then B, if each has CI 10/10, a healthy Render preview and `npm audit` shows only the known body-parser advisory; otherwise stop and ask. Meanwhile S11 may start on its own branch; it stays unmerged until S10 is in unless fully independent. | Keeps each review within the slice size rule | M0.2 S10, S11 | One S10 PR |
| D-187 | 2026-10-24 | M0.2 | **Rate limiting (PM0.2-S11).** A-2: when Redis is unreachable, rate limiting fails open **except** the sensitive auth routes (`signIn`, `signUp`, `passwordForgot`, `passwordReset`), which fall back to a small per-instance in-memory limiter with the same limits so brute-force protection doesn't disappear; the outage is logged at `error`, throttled to once a minute, and reported to Sentry. The database-backed account lockout (P1.1) still applies during outages. `GET /api/v1/health` is limited to 60 requests per minute per IP; `/api/v1/health/live` has no limit (Render's check). **D-169 extended:** email keys are normalized (trimmed, lower-cased) and then HMAC-SHA256-hashed with `RATE_LIMIT_PEPPER`, like IP keys, so no address is stored in Redis; user-id keys stay as the internal id. New policy `passwordReset` (token submit, P1.1): 10/h/IP. **Shared networks** (Ethiopian mobile carriers use carrier-grade NAT; universities too): where possible combine per-IP limits with per-account or per-token keys so one user's attempts don't block others on the same network; log 429 counts per policy (counts only); keep all limits as config values adjustable without code changes; revisit the per-IP limits during the R1 pilot with real 429 data. | Keep brute-force protection during Redis outages without taking other routes down; no personal data in Redis keys | M0.2 S11; P1.1; D-169 | S11 A-2 (fail open everywhere) |
| D-188 | 2026-10-24 | M0.2 | **Auth rate limits combine per-IP and per-account keys; limits are configurable.** Supersedes plan §2.4 for: `signIn` 10/15 min per email + 50/15 min per IP; `passwordForgot` 3/h per email + 20/h per IP; `passwordReset` 5/h per token + 30/h per IP; `signUp` 20/h per IP. A request is blocked when any rule trips; email and token keys are normalized and HMAC-hashed (D-169/D-187). When a per-IP rule trips the response is generic ("Too many attempts from your network, please try again later") and never reveals whether an email address exists. User-keyed policies unchanged. **Config:** the §2.4 table (as amended) is the code default; optional `RATE_LIMIT_OVERRIDES` (JSON) is validated at boot — unknown policy, bad shape, removing a policy, `max` 0 or above 10,000 → config error naming the variable; overridden policies (names and values) are logged at startup; optional, so no `render.yaml` prep PR. Revisit with R1-pilot 429 data (D-187 trigger). | Shared carrier/university IPs (CGNAT) shouldn't lock out whole networks while accounts stay protected; limits adjustable without code changes but not accidentally disabled | M0.2 S11; P1.1 routes; §2.4 | §2.4 values for `signIn`, `passwordForgot`, `signUp` |
| D-189 | 2026-10-24 | M0.2 | **Hosted runtime on Render's free plan (PM0.2-S12, U-1).** All free for now ($0), all in Frankfurt: API free web service with `WORKER_MODE=in-process` (D-178), free Postgres and free Key Value (`noeviction`). Record the free Postgres expiry date with a reminder 7 days before and a documented recreate step (re-run migrations, seed synthetic data). **Migrations at API start** (no pre-deploy on free): `migrate deploy` runs before the server listens; a failure exits with an error naming the failed migration (never serve a half-migrated database); no secrets in logs; migrations must be backward-compatible (add first, remove later) because the previous version may keep serving on the new schema; skipped when `IS_PULL_REQUEST=true`. **Preview mode (fail safe):** when Render's `IS_PULL_REQUEST=true`, the API ignores every live credential — database, Redis, S3 keys, Resend/SMTP settings, Sentry DSN — so previews never touch live data, never send real email, never use live storage and never run migrations; one startup line "preview mode: data services disabled"; unit test proves live URLs/keys are unused even when set. **External accounts later:** R2, Resend and Sentry keep obvious placeholders (live stays `APP_ENV=preview`); any upload or email attempted with placeholders fails with a clear error ("storage not configured"), never pretends to succeed; before P1.1 starts, remind the founder with step-by-step account setup instructions — the founder adds secrets in the Render dashboard, never in chat. | $0 until real users; previews can never reach live data; failures are loud | M0.2 S12; P1.1 prerequisites; D-178 | S12 text: paid worker, pre-deploy migrations, previews sharing live env |
| D-190 | 2026-10-24 | M0.2 | **`TRUST_PROXY=1` (verified) and preview secrets.** S12 sets `TRUST_PROXY=1` for Render's single proxy hop and **verifies it after deploying**: one test request from the founder; the request log records only the `X-Forwarded-For` entry count and shortened IPs (D-168) — no debug endpoint; if the count isn't 1, stop and ask before changing it; result recorded here; recheck when the Vercel rewrite goes live (M0.3) and at P1.14. In preview mode (`IS_PULL_REQUEST=true`) the copied live `SESSION_SECRET` and `RATE_LIMIT_PEPPER` are replaced at startup by fresh `crypto.randomBytes` values (≥ 32 bytes), never logged; the preview-mode unit test covers both. | IP-based limits need the real client IP without trusting spoofable headers; previews must not be able to produce anything valid on the live service | M0.2 S04, S11, S12; M0.3; P1.14 | — |
| D-191 | 2026-10-24 | M0.2 | **Privacy incident: full client IPs in request logs (fixed).** *What:* the request logger (PM0.2-S02) logged every request header; nothing removed `X-Forwarded-For`, which on Render carries the client's full IP (D-168 allows shortened IPs only). *Since:* the first Render deployment of S02 (2026-10-21). *Exposure:* Render application logs only, kept 7 days on the Hobby plan; no real users — only the founder's own requests and bot/health-check traffic. *Found:* 2026-10-24 by a test written in PM0.2-S12. *Fix:* request headers are logged from an explicit **allowlist** (`user-agent`, `content-type`, `content-length`, `accept`, `accept-language`, `origin`, `host`, `x-request-id`), so new headers can never leak by default; `X-Forwarded-For`, `X-Real-IP`, `CF-Connecting-IP`, `Forwarded`, `Cookie`, `Authorization` and the `Set-Cookie` response header are never logged, each with a test (follow-up PR `slice/pm0.2-s02-followup`). *Existing logs:* Render's docs describe no way to delete logs early; the affected lines expire on their own within 7 days of being written; the fix went live 2026-10-24 12:28 UTC (PR #30, `dc0c137`), so all affected lines are gone by **2026-10-31 12:28 UTC**; deleting earlier would need a request to Render support. | Logs must never hold more personal data than D-168 allows; an allowlist fails safe | M0.2 S02, S12; D-168, D-170 | S02 header logging (all headers, blocklist redaction) |
| D-192 | 2026-10-24 | M0.3 | **M0.3 merges and S01 design rules.** D-181's standing merge pre-approval extends to M0.3 slices (same five conditions, summary after each merge with the PR link), plus: every PR that changes the UI includes Playwright screenshots (mobile and desktop) in its description, since there are no web previews yet (D-156); **ask the founder before merging any PR that adds or changes public text about AyoungVest** — claims, numbers, partners, users, testimonials or investment wording; no invented traction and no investment features without legal review. **Palette:** placeholder hexes proposed by Claude, marked "placeholder, replaced in M0.4 T3" in the token file; WCAG AA targets — ≥ 4.5:1 normal text, ≥ 3:1 large text and UI elements (borders, focus rings, icons) — each pair checked by the automated test; success/warning/danger never rely on colour alone (always with an icon or text). **Browser checks:** Claude runs them in Chrome on localhost and records them in the PR; where possible they also become automated Playwright tests (no font request on an English page; dark theme applied before first paint; Ethiopic text renders as real glyphs in Noto Sans Ethiopic, not boxes or a fallback font). **Order:** S02 (Playwright, axe, size-limit) before S01, so S01 can use it; Playwright, axe and size-limit follow the 7-day rule; browser tests run in CI only when web files change (docs-only PRs skip them). | Keep momentum with guard rails for public claims and accessibility | M0.3 all slices; M0.4 T3 | D-181 scope (M0.2 only) |
| D-193 | 2026-10-25 | M0.3 | **`cn` accepted as a development-only dependency of the shadcn CLI.** `cn` 0.2.6 is shadcn's own class-name package (maintainer shadcn, repo `shadcn-ui/cn`; the founder verified it on npm, and shadcn 4.22.1 depends on it). It stays in `package-lock.json` only as a dependency of the `shadcn` dev dependency (`shadcn` → `cn`, `@shadcn/registry` → `cn`); app code imports the local `@/shared/lib/cn`, and `cn` is not shipped. A PM0.3-S01 note had wrongly called it unrelated; corrected in the S01 notes and PR #32. | Keeps the official CLI for generating primitives without shipping an extra runtime dependency | M0.3 S01; PR template | — |
| D-194 | 2026-10-25 | M0.3 | **Language switcher text (PM0.3-S03).** Language names are endonyms — "English", "አማርኛ", "Afaan Oromoo" — each with its `lang` attribute (`am`, `om`) so screen readers pronounce them correctly and the Ethiopic font loads only for the Amharic name; both non-English names are listed in `docs/i18n/needs-human-review.md` ("needs human review"). **Approved public text:** Amharic and Afaan Oromoo appear as disabled entries labelled "coming soon", as the SRS phases them (L10N-01: Amharic R2, Afaan Oromoo R3) — no dates or timelines anywhere; disabled entries are announced as unavailable (`aria-disabled`) and can't be selected; if P2.11 or P3.9 is dropped or postponed, remove the entry. Every non-English string shipped is listed in `docs/i18n/needs-human-review.md`; no machine translation for anything shipped. | Speakers recognise their own language names; honest, date-free signal of the SRS roadmap | M0.3 S03; P2.11; P3.9 | — |
| D-195 | 2026-10-25 | M0.2 | **gitleaks findings on fake test values: fingerprint ignore, no history rewrite.** CI's gitleaks scan on PR #36 (PM0.2-S12) flagged one `generic-api-key` finding: the invented `RESEND_API_KEY` in the fake "live env" of `apps/api/src/config/preview.test.ts` (line 24, commit `e3b67a2`), not a real credential. Founder decision: run gitleaks locally from the official release (checksum-verified, kept in the scratchpad, never in the repo) to identify it; for a fake test value, accept it with a narrow **`.gitleaksignore` entry by fingerprint** (one commit, file, rule and line) with a written reason, listed in the PM0.1-S06 notes (D-165, D-167), and change the value to something clearly not a secret (`fake-live-resend-key-for-test`); **no force-push and no history rewrite**; a real credential means stop and tell the founder. | Keep secret-scan exceptions narrow and visible without rewriting shared history | `.gitleaksignore`; PM0.1-S06 notes; PM0.2-S12; D-165, D-167 | — |
| D-196 | 2026-10-25 | M0.2 | **OPEN ITEM (parked by the founder 2026-10-25): "TRUST_PROXY=1 is wrong on Render (xffCount 3); planned fix (founder, 2026-10-26, replaces "TRUST_PROXY=3"): the web proxy adds a secret header on every forwarded request; the API trusts the proxy's visitor-IP header only when that secret is present (timing-safe comparison, secret in both platforms' server env, rotatable), and otherwise uses Render's own chain with a hop count measured at that time — because proxied and direct requests arrive with different hop counts, no single TRUST_PROXY value is both correct and spoof-proof (docs/hosting/web-hosting-comparison.md); done after the web proxy is live (D-200); must be fixed before any real users and no later than P1.14."** The temporary proxy-check log proposed below is not needed (founder chose the existing request log); local branch `slice/pm0.2-s12-trustproxy` is kept, unpushed. Also parked as open items: confirming the "migrations applied" log line and the free Postgres creation date / Frankfurt / `noeviction` dashboard check. Finding: After S12 went live (`026328b`), the founder's D-190 check found an external request logged with `xffCount: 3` and `clientIp` `10.196.239.0` (a Render internal address), so `req.ip` (and therefore the rate-limit keys and logged client IPs) is a Render hop, not the client. A third-party test of Render (github.com/johnbeynon/header-test, not official Render docs) reports the chain `[client-supplied entries…], real client, Cloudflare edge (172.71.x.x), Render internal (10.x.x.x)`: client-supplied `X-Forwarded-For` entries are kept, not removed, so the leftmost entry (and `trust proxy = true`) must never be trusted; `True-Client-IP` is overwritten with the real client IP and a spoofed `CF-Connecting-IP` is rejected by Cloudflare. Proposed (awaiting approval): `TRUST_PROXY=3` (trusts exactly the three Render-added hops counted from the right, so spoofed entries on the left are ignored), verified first with one founder request through a temporary log of shortened entries, then the temporary log removed. D-190 stays in force until then. Also open: the founder saw only "migrations up to date" (21:54:51 and 22:29:05 UTC); the merge produced two deploys (21:51 and 21:53 UTC), so the first is expected to show "migrations applied" `0000_init` — to be confirmed in the logs. | Rate limits and logs must use the real client IP without trusting spoofable headers | M0.2 S04, S11, S12; D-168, D-190 | D-190 value `TRUST_PROXY=1` (pending approval) |
| D-197 | 2026-10-25 | M0.3 | **App navigation and layouts (PM0.3-S05).** **Routes (A-11 confirmed):** `/`, `/home`, `/network`, `/projects` (Marketplace), `/projects/new`, `/opportunities`, `/notifications`, `/profile`, `/settings`, `/sign-in`, `/sign-up`, `/legal/{terms,privacy,conduct,ip}`, `/admin/*`, `/dev/components`; `/dev/components` exists only in dev/test builds, never in production; `/admin/*` will require admin auth later (S06/P1.x). **Footer legal links:** left out of the UI until the real pages pass legal review (M0.4); kept in the nav config, disabled. **Sign in / Sign up:** hidden until P1.1; kept in the nav config, disabled. **Public text approved:** "AyoungVest" text wordmark (until the M0.4 brand work), nav labels Home, Network, Marketplace, Opportunities, Notifications, Profile, Settings, More, Post a project; theme Light, Dark, System; "Skip to main content". **"Marketplace" must never imply buying or selling investments before legal review.** **react-router 8.4.0** (newest eligible; 8.5.0 was 6 days old). | Navigation frame for every page without exposing unreviewed legal pages, pre-P1.1 auth pages or investment wording | M0.3 S05, S06; M0.4; P1.1 | A-11 (open) |
| D-198 | 2026-10-26 | M0.3 | **PM0.3-S05 split into two PRs (over the 500-LOC cap).** Built S05 came to ~663 LOC (~624 production plus a 39-line temporary layout test page; estimate ~460). Founder chose the split, as for S10 (D-186): **PR A** `slice/pm0.3-s05a` (~241 LOC: `routes.ts`, `nav-items.ts`, `ThemeToggle`, `SkipLink`, `common.json`/`legal.json` strings, react-router 8.4.0, test helper) and **PR B** `slice/pm0.3-s05b` on top of A (~420 LOC: TopBar, SideNav, BottomTabBar, MoreSheet, PostProjectButton, the three layouts, the temporary `/__layouts` test page, layout E2E tests, screenshots). Each PR needs the founder's approval before merging (D-192). | Keep PRs reviewable under the cap | M0.3 S05; D-186 | — |
| D-199 | 2026-10-26 | M0.3 | **Routing and guards (PM0.3-S06).** **A-3 confirmed:** the role override (`VITE_DEV_SESSION`, `localStorage['av:dev-session']`) exists only in dev/test builds, with a test proving it is absent from the production build. **A-7 confirmed:** non-admins get "Page not found" on admin pages. **Public text approved:** the "Coming soon" page (page name as title, "This part of AyoungVest is coming soon", "Go to home"; no dates), the "Page not found" page ("Page not found", "We couldn't find this page.", "Go to home") and tab titles "Page name — AyoungVest". **Default page description, exactly:** "AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia." No numbers, no features that aren't live, no claims. **Sign-in:** member pages redirect visitors to `/sign-in?next=…`, which shows "Coming soon" until P1.1 (no temporary redirect code). **Legal routes** return "Page not found" until the real pages pass legal review (M0.4), consistent with the hidden footer links (D-197). **@tanstack/react-query:** the newest version eligible under the 7-day rule. Split S06 if over 500 LOC; screenshots; ask before merging. | Every nav target resolves; unreviewed legal pages stay unreachable; dev-only access never ships | M0.3 S06; P1.1; M0.4 | A-3, A-7 (open); S06 spec `/legal/:doc` → Coming soon |
| D-200 | 2026-10-26 | M0.3 | **S07 scope, bundle follow-up, TRUST_PROXY timing.** **S07:** build the API client and the Vercel Routing Middleware with unit tests, but **do not connect Vercel** yet (D-156 stays deferred); the live preview check and the deployment acceptance criterion stay open until hosting is decided. Before deciding, the founder gets a short comparison of Vercel Pro, Cloudflare Pages and a Render static site (commercial-use terms, cost, PR previews, how the same-site `/api` proxy works, effect on TRUST_PROXY hops) from current official pricing pages with sources. **Error messages:** all 15 (13 M0.2 codes + network + offline) drafted in the S07 PR for approval: plain, short, no blame, no technical codes shown to users. `@vercel/functions` 3.10.1 approved. **TRUST_PROXY (D-196):** the fix waits until the web proxy is live, but the deadline stays: before any real users, regardless of hosting. **Bundle:** options A (load the toast library on first toast) and B (load the language-switcher and theme-menu dropdown code on first open, keeping the first open fast and accessible) approved as a small follow-up slice after S07, verified with a real build; E (lazy routes for future pages) is the standing rule; C, D and F skipped. Name: **M0.3 bundle follow-up** (not a numbered slice); merged as #45 (`15f0e50`): first load 193.35 → 173.77 kB (size-limit). | Avoid hosting cost until the choice is informed; keep the first load small | M0.3 S07, follow-up slice; D-156, D-196 | D-196 timing (fix now) |
| D-201 | 2026-10-26 | M0.3 | **`@vercel/functions` pinned at 3.6.1 because of a transitive advisory.** The approved 3.10.1 pulls in `zod` 4.1.11 through `@vercel/oidc` 4.0.1 → `@vercel/cli-config` 0.3.1 (exact pin), which has a **high** advisory (GHSA-mrhx-c7xc-m3w5, memory exhaustion validating oversized constrained collections; fixed in zod 4.6.6), so `npm audit` would no longer show body-parser only. `@vercel/functions` **3.6.1** (2026-05-27) depends on `@vercel/oidc` 3.5.0, which has no dependencies, and has the same `rewrite()` helper S07 uses; audit stays body-parser only. **Rule (founder):** when Dependabot proposes a newer `@vercel/functions`, accept it only if the audit stays clean. | Keep the audit clean without overrides or undocumented headers | M0.3 S07; dependency rules | D-200 version 3.10.1 |
| D-202 | 2026-10-26 | M0.3 | **S08 states and the e2e container timing.** **Request reference shown to users:** short. The API generates request IDs with `randomUUID()` (UUID v4, random), so the first 8 characters are shown; if an ID is a UUID v7 (time-based, so its first 8 characters are a timestamp and not unique), the last 8 (random part) are shown; other client-supplied IDs of 12 characters or fewer are shown whole. The shown part is a substring of the full `reqId` the API logs, so it can be searched in the logs; a unit test covers this. **Public text approved:** "Reference: {{id}}". **Screenshots:** isolated component screenshots, no page added to the app. **Playwright container (CI):** wait; the official `v1.64.1-noble` image (digest `sha256:47b510dd…b8ea`) was rebuilt 2026-10-23, so its PR opens on or after **2026-10-30 00:35 UTC**, together with the "M0.3 bundle follow-up" name corrections, then ask before merging. | Users can quote a searchable reference without exposing anything personal; dependency age rule kept for container images | M0.3 S08; CI | — |
| D-203 | 2026-10-26 | M0.4 | **M0.4 product and design inputs, and slices.** The founder added `docs/product/design-references.md` and `docs/product/entrepreneurial-ux-context.md` (status: Proposed; design and product input, not build instructions; the SRS stays the source of truth). **Slices approved:** PM0.4-S00 SRS gap analysis and design-tool vetting (docs only, first), then S44 final palette, S45 typography and spacing, S46 component polish, S47 voice and tone, S48 action-label glossary, S49 empty-state copy, S50 icon mapping, S51 illustration style, S52 landing page (both documents' landing proposals in one slice); S44–S52 start after S00 is approved. **S08** keeps logo, PWA icons and wireframes; S44–S46 take over its palette, typography and component parts. **Landing:** PM0.3-S10 ships an interim page now (route, metadata, approved text only: wordmark and default description); S52 replaces it later and merges S09's copy sign-off. **Code slices under M0.4:** S44, S45, S46, S51 and S52 run as normal code slices (branch, ≤ 500 lines, screenshots, approval). **"AI-powered"** in entrepreneurial-ux §1 is internal vision only; S00 flags it. **Skeletons** switch to the neutral grey (`muted`) in the next code PR: a loading convention, not a palette choice. Both documents must be read at the start of M0.4 and by every P1 UI slice. | Turn the founder's vision into reviewed, SRS-aligned work without building unapproved scope | M0.4 S00, S08, S09, S44–S52; PM0.3-S10; every P1 UI slice | PM0.4-S08 scope (palette/typography/components), PM0.4-S09 |
| D-204 | 2026-10-26 | M0.3 | **Ethiopian calendar text and formatting (PM0.3-S04).** **A-1 confirmed:** `formatDate` stays in the web app; only the converter goes into `@ayoungvest/shared/dates`. **A-2 confirmed:** Gregorian only until P1.3's preferences page. **Approved public text and fixed spellings (use exactly these):** date format **"Meskerem 1, 2019 E.C."** (month day, year, then "E.C."); month names **Meskerem, Tikimt, Hidar, Tahsas, Tir, Yekatit, Megabit, Miyazya, Ginbot, Sene, Hamle, Nehase, Pagume** (months 1–13); calendar names **"Gregorian"** and **"Ethiopian"**; **"just now"**. **Ge'ez-script month names** only with the reviewed Amharic translation (P2.11), listed in `docs/i18n/needs-human-review.md`, never machine translated. **Tests:** Ethiopian New Year on 11 and 12 September, and Pagume in leap and non-leap years. | One consistent transliteration; no unreviewed Amharic | M0.3 S04; P1.3; P2.11 | A-1, A-2 (open) |
| D-205 | 2026-10-26 | M0.3 | **Installable PWA (PM0.3-S09).** **Checks:** a local installability test (Chrome `Page.getInstallabilityErrors`) in the e2e job now; the Lighthouse workflow only once hosting is decided (D-200); `@lhci/cli` skipped for now. **Dependencies approved:** `vite-plugin-pwa` and `@vite-pwa/assets-generator` (dev) at versions passing the 7-day rule; every transitive package they add is listed in the PR. **Placeholders:** icons from the text wordmark and the navy theme colour, replaced in M0.4 (S08 logo, S44 palette). **Public text approved:** app name "AyoungVest"; the offline notice reuses "You're offline. Check your connection and try again." with "Try again"; update toast "A new version of AyoungVest is available" with "Reload" and "Later". **Size:** +3–5 kB first load accepted. **Safety requirements:** never cache `/api/*` or any user-specific data, only the static app shell; no service worker in dev or test builds unless a test needs it; a documented **kill switch** to ship a self-unregistering service worker if a bad version gets stuck on users' devices (runbook). | Installable, offline-tolerant shell without stale or personal data in caches | M0.3 S09; P1.14; P3.1 | S09 spec: Lighthouse on Vercel previews, `@lhci/cli` |
| D-206 | 2026-10-26 | M0.3 | **S09 follow-ups and the CI-minutes squeeze.** **`serialize-javascript`** (low, build-time only, via `vite-plugin-pwa` → `workbox-build` → `@rollup/plugin-terser`; GHSA-m5mm-p8h7-m29v): merge PR #49 once CI passes; pin 7.1.3 (`overrides`) on or after **2026-10-29** in the **same PR as the body-parser upgrade** (D-183), sharing one CI run. **Ethiopic font not precached:** approved; offline Amharic users see the system font until back online (plan M0.3 T4). **Actions minutes:** estimated ~1,600 of 2,000 (~80%) for October (≈100 CI runs × ~16 rounded min) → per D-160, **Dependabot switches to monthly now**, included in the next PR (no separate run). **Until 2026-11-01:** keep building slices locally and commit them, but **open no new PRs unless the founder asks**; after 2026-10-30, batch the end-of-month items (body-parser + `serialize-javascript`, the Playwright container, the "M0.3 bundle follow-up" name corrections) into as few PRs as possible. The founder checks the real minutes on the billing page. | Stay inside the free Actions minutes without dropping checks | M0.3 S09; D-160; D-183; D-202 | Separate PRs for each item; Dependabot weekly |
| D-207 | 2026-10-26 | M0.3 | **Interim landing (PM0.3-S10).** Content: the wordmark "AyoungVest" as the heading and the approved default description (D-199) only; **no links** (sign in/up stay hidden until P1.1). Tab title "AyoungVest". `index.html` carries the approved description as a static `<meta name="description">` (the app updates that tag; no duplicate), plus `og:title` "AyoungVest" and `og:description` with the same approved text; **no `og:image` or `og:url`** until the M0.4 logo and a domain exist. Built locally and committed with screenshots; no PR until the founder asks (D-206). S52 replaces the page later. | Honest placeholder with link previews, no unapproved text | M0.3 S10; D-199; D-203; R-6 | CTAs to sign in/up or the coming-soon sections |
| D-208 | 2026-10-26 | M0.3 | **End-of-month batch PR and Dependabot #50.** Dependabot opened security PR #50 (`serialize-javascript` 7.1.2 → 7.1.4; 7.1.4 published 2026-10-23, not yet 7 days old): its CI run was cancelled at the founder's request; the PR stays open (not merged or closed). No CI change for `dependabot.yml` (a dependabot-only PR would cost ~24 min: ~12 on the PR plus ~12 on main). **One batch PR on or after 2026-10-30 00:35 UTC** containing: the body-parser/Express upgrade (keeping `inflate: false`, description "Fixes #40"), `serialize-javascript` 7.1.4, the Playwright container (D-202), Dependabot monthly (D-206), the "M0.3 bundle follow-up" name corrections, and all local docs commits. Then close #50 and #29 as covered. Ask before merging. **Amended 2026-10-26 (founder): the batch is split.** (1) On or after **2026-10-30 00:35 UTC**: a **maintenance-only PR**: body-parser/Express (`inflate: false` kept, "Fixes #40"), `serialize-javascript` 7.1.4, the Playwright container, Dependabot monthly, the name corrections and the docs commits (branch `chore/m0.3-maintenance`); ask before merging. (2) On or after **2026-11-01**: **S10 and S11 as separate normal PRs**, rebased onto main, each asking before merging. | One CI run for maintenance; slices reviewed one by one | D-183; D-202; D-206 | Separate PRs; a docs-only CI filter for dependabot.yml |
| D-209 | 2026-10-26 | M0.3 | **Component docs and dev gallery (PM0.3-S11).** (1) The gallery's Foundations section (tokens, contrast, type scale, spacing) is **left for PM0.4-S44–S46**; S11 shows primitives, state components and navigation. (2) **No `eslint-plugin-jsdoc`**: doc comments are written on every exported shared component and hook without a lint rule. (3) The Ethiopic sample reuses repo text only: "አማርኛ" (`vocab:language.am`, needs human review) and "ሰላም ዓለም" (test sample). (4) Gallery labels are dev-only tooling: no translation or public-text approval; keep the test proving `/dev/components` is absent from production builds. Built locally and committed; no PR until the batch PR (D-208). | Documented components without new dependencies or duplicated M0.4 work | M0.3 S11; MNT-01; D-203; D-206 | Foundations now; jsdoc lint rule; new Ethiopic text |
| D-210 | 2026-10-26 | M0.4 | **SRS gap analysis and design-tool vetting (PM0.4-S00).** (1) Deliverable: `docs/product/srs-change-proposals.md` with, per proposal, the reason, a neutral description of the options, then Claude's clearly labelled recommendation, the target release and an approve/reject column. After the founder decides, an **SRS v0.2 `.docx` with tracked changes (author "Claude")**; v0.1 stays unchanged. (2) Recommendations included, labelled, after the neutral options. (3) Impeccable vetting: report name, source, version and size first; then download **the package tarball only** (no `npm install`, no install scripts, nothing executed) into a scratch folder outside the repo, read it, and delete it afterwards. (4) Compare Impeccable vs "no tool, just `DESIGN.md`" only. (5) Separate docs-only PR after the 2026-10-30 maintenance PR; commit locally until then. | Founder reviews every SRS edit in Word; no unvetted code in the repo | M0.4 S00; D-203; D-208 | Editing v0.1 in place; broader tool comparison |
| D-211 | 2026-10-26 | M0.4 | **Design tool: Impeccable not installed (PM0.4-S00).** Vetted from the npm registry and the project README (`github.com/pbakaus/impeccable`, v4.7.0, Apache-2.0); nothing downloaded. **Not installed** because it adds hooks that run automatically during tool calls (`.claude/settings.local.json`), downloads an engine binary from a host the README doesn't name, always calls the impeccable.style API when starting a design, and has telemetry on by default, which doesn't fit our security and privacy rules. **Chosen instead: "no tool, just `DESIGN.md`"**: the design principles go into `DESIGN.md` (PM0.4-S45) in our own words. Report: `docs/product/design-tool-vetting.md`. | No auto-running third-party code or telemetry in the repo | M0.4 S00, S45; design-references §2; D-210 | Install Impeccable (project or global); download it to inspect |
| D-212 | 2026-10-26 | M0.4 | **SRS change proposals approved (PM0.4-S00).** All approved as recommended, with the proposed releases (`docs/product/srs-change-proposals.md`): **SCP-01** UI-04 rewritten to a green primary system (charcoal text, warm white/neutral backgrounds, sparing gold or sunrise-orange accent for decoration and large text, status colours with icon or text, WCAG AA in both themes including the dark-mode primary as text), R1. **SCP-02** UI-01 unchanged. **SCP-03** job boards stay out of scope; "internship" and "scholarship" added to the Opportunity types (1.5), R1 (into PM0.4-S12 vocabularies). **SCP-04** PRJ-03 unchanged. **SCP-05** new NET-15 optional post type and feed filter, P1/R2. **SCP-06** new UI-07 Home action panel (real data only, dismissible), P1/R2. **SCP-07** SUP-04 adds an experiments log, P2/R3. **SCP-08** new UI-08 progress honesty rule (no streaks/points for activity volume unless approved), R1. **SCP-09** OPP-09 shows which profile fields a listing matches, P1/R2. **SCP-F** SRS v0.2 carries FD-3–FD-5 (no Supabase: Express API, PostgreSQL via Prisma, in-house auth, S3-compatible storage, BullMQ; native apps R3; NOT-01 R1 events only). **"Invest in Ideas" stays off the landing page until legal review.** Next: SRS v0.2 `.docx` with tracked changes by "Claude" (v0.1 unchanged), sent to the founder for review in Word before anything uses it. | SRS matches the approved product direction and the built stack | M0.4 S00, S12, S44, S52; R2–R3 phases | Rejecting or deferring individual proposals |
| D-213 | 2026-10-26 | M0.4 | **SRS v0.2 approved; clean copy is the source of truth.** The founder reviewed v0.2 in Word (layout fine) and approved it. The S00 docs PR adds `docs/AyoungVest — Software Requirements Specification v0.2 (tracked changes).docx` (the record, changes by "Claude") and `docs/AyoungVest — Software Requirements Specification v0.2.docx` (all changes accepted, the working version). **From now on the clean v0.2 is the SRS source of truth**; v0.1 (`EditedAyoungVest — Software Requirements Specification.docx`) stays unchanged as history. **New task PM0.4-S53:** redraw the §2.1 architecture diagram without Supabase (the image still shows it; v0.2 has a note under it). | One unambiguous SRS; the review trail kept | M0.4 S00, S53; plan §0.3 | Keep v0.1 as source; edit the image now |
| D-214 | 2026-10-26 | M0.4 | **SRS v0.3 proposal scope and S47 writing rules.** **v0.3 (proposal, not applied until approved):** C-8, PORT-01, SI-10, SI-11 (PORT-01 from the recorded decision; C-8, SI-10, SI-11 drafted by Claude from FD-3/FD-4, D-178, D-187, D-190, D-200, as none had recorded wording), **plus the PM0.4-S53 diagram swap and removal of the v0.2 "still shows Supabase" note**, reviewed in one pass in Word. **SI-11 must state web hosting as "to be decided" (Cloudflare Pages under evaluation; Vercel not chosen)**, not as decided. **Voice and tone (PM0.4-S47):** **sentence case for all labels**; **US English for all interface text**; Amharic and Afaan Oromoo use **respectful, gender-neutral address**, with native-speaker reviewers deciding; **no Amharic or Afaan Oromoo text written by Claude**. | One review pass; consistent, translatable interface text | M0.4 S47, S48, S49, S52, S53; D-200; P2.11; P3.9 | Title Case labels; UK spelling |
| D-215 | 2026-10-26 | M0.4 | **SRS v0.3 approved; voice and tone guide approved.** The founder reviewed v0.3 in Word: C-8, PORT-01, SI-10, SI-11 (web hosting to be decided; Cloudflare Pages under evaluation; Vercel not chosen) and the redrawn §2.1 diagram are correct. `docs/` gets the tracked-changes v0.3 (the record) and a clean v0.3 with all changes accepted; **the clean v0.3 is now the SRS source of truth** (v0.2 and v0.1 stay as history). **PM0.4-S47** `docs/product/voice-and-tone.md` approved. Next: **S48** action labels and **S49** empty states drafted locally and sent for string approval; S48 also fixes the full-stop inconsistency ("This part of AyoungVest is coming soon" vs "We couldn't find this page."). | One current SRS; writing rules fixed before strings are proposed | M0.4 S47, S48, S49, S53; plan §0.3 | Keep v0.2 as source |
| D-216 | 2026-10-26 | M0.4 | **S48 and S49 strings approved.** All proposed R1 action labels (`docs/product/action-labels.md`, incl. "Find people" and "Explore opportunities") and all 16 R1 empty states (`docs/product/empty-states.md`) approved as written, as was the **full-stop fix**: `common:comingSoon.text` → "This part of AyoungVest is coming soon."; `common:routeError.title` → "This page couldn't load"; `common:pwa.updateAvailable` → "A new version of AyoungVest is available." The fix ships **in the PM0.3-S10 PR after 2026-11-01**, not a separate PR (CI minutes). **Exception: "Start building"** stays unused for now; the founder wants it as the S52 landing page's main call to action once it leads to a real action. Claude proposed how and when it becomes valid (action-labels §10); awaiting the founder's decision. | Approved wording ready for P1 slices; one CI run | M0.4 S48, S49, S52; PM0.3-S10; P1.1, P1.3, P1.6 | Separate PR for the full-stop fix |
| D-217 | 2026-10-26 | M0.4 | **"Start building" plan approved** (`docs/product/action-labels.md` §10). **Visitor flow:** "Start building" (`common:landing.startBuilding`, the S52 landing page's main call to action) → Create account (`/sign-up`, P1.1) → email verification → profile setup (ACC-02, ACC-07) whose **final step offers "Post a project" / "Skip for now"** (PP1.3-S06) → a draft project (PRJ-01, P1.6). Signed-in members never see it (landing redirects to Home). **The button shows only once sign-up is live in production; until then it stays disabled in the nav config**, like Sign up. **S52 proposes the short line under it** for the founder's approval (no pricing claim unless approved). | A main CTA that always leads to a real action | M0.4 S48, S52; PP1.3-S06; P1.1; P1.6 | Show the CTA before sign-up exists |
| D-218 | 2026-10-26 | M0.4 | **Icon mapping approved (PM0.4-S50)** as drafted (`docs/product/icon-mapping.md`): lucide only, **2 px stroke everywhere** (D1), **`thumbs-up` for like** (D2), **`microscope` for research; `flask-conical` stays the Lab's** (D3); one meaning per icon; icons support words; no money/growth icons on projects, no unverified badges, no AI sparkle before R3. **S46 gets the fix:** the toast loading spinner must stop when reduced motion is on (`motion-reduce:animate-none`, as ErrorState already does). | One consistent, honest icon language | M0.4 S50, S46; UI-04, UI-08, ACC-A-01 | 1.5 px stroke; heart for like |
| D-219 | 2026-10-26 | M0.4 | **Final palette approved (PM0.4-S44)** as proposed (`docs/design/palette-proposal.md`): light primary `#17643f`, dark primary `#4cc48a`, charcoal text on warm white, accent as a light green hover/selected tint, gold `--highlight` decorative. **P2:** gold only on page and card surfaces, never on green fills (the gold-on-primary pair is replaced by that rule). **P3:** success green kept, always with an icon or text. **P4:** remove the S10/S11 dark-mode workarounds (`dark:text-foreground`). Built as **one code PR**, committed locally, opened after S10 and S11. **Founder prep order:** S03 lawyer's brief, then S12 draft vocabularies, then the S05 cost table (free database expires 2026-11-24). | Final brand colours with AA contrast in both themes | M0.4 S44, S03, S12, S05; UI-04 | Pale second gold; teal success |
| D-220 | 2026-10-27 | M0.4 | **Vocabularies (PM0.4-S12) and database plan (PM0.4-S05).** **Vocabularies approved** as proposed in `docs/decisions/vocabularies-r1.md`, except: **`mobility` is kept, labelled "Transport and mobility"** (so `logistics` is relabelled "Logistics and supply chain" to stay distinct); **`job_internship` ("A job or internship") is a profile signal only, never a job board (SCP-03)**; **post categories: one optional merged list** (§9 option a), replacing the plan's required R1 category. **Database:** recreate the free Render PostgreSQL before 2026-11-24 (test data only); **upgrade to the ~$40/month setup (option B) before any real users**, after the founder reads the exact prices in the Render dashboard (steps in `docs/decisions/hosting-plans.md`); **nightly encrypted EU database export kept 30 days** is a pre-launch task (AVL-02). **S03 brief** updated with the law (Proclamation No. 1321/2024), the ECA, the reported domestic-storage rule as a question, and a fixed-fee request line; the founder reviews and sends it. | Stable codes before P1.3; no surprise costs; AVL-02 met | M0.4 S12, S05, S03; P1.3, P1.6, P1.8, P1.10, P1.14 | Drop `mobility`; required post category; upgrade now |
| D-221 | 2026-10-27 | M0.4 | **Typography and spacing (PM0.4-S45).** (1) **Keep the system font stack** for Latin text (no web font download); revisit when the final logo arrives (S08). (2) **48 px is the official display size**; **Ethiopic text gets a line height of about 1.7**. (3) **Keep the 8 px radius and 4 px spacing steps.** **`DESIGN.md` lives at `docs/design/DESIGN.md`.** **Logo concept:** the founder's traced `docs/design/logo/ayoungvest-logo.svg` and `ayoungvest-mark.svg` are recorded in DESIGN.md as "logo concept, final files in S08"; **not wired into the app**; Claude proposes where they'd go (header wordmark, app icons, favicon) as part of S46 or S08 and asks first. | Fast on slow networks; a documented, consistent system | M0.4 S45, S46, S08; PERF-01; UI-04, UI-06 | A self-hosted web font |
| D-222 | 2026-10-27 | M0.4 | **Component polish (PM0.4-S46).** (1) **44 px is the default height everywhere** for buttons, inputs, selects, tabs and icon buttons; the 22 manual `h-11`/`size-11` overrides are removed. (2) **One focus indicator:** keep only the global 2 px outline in the ring colour; remove shadcn's extra 3 px translucent ring from the components. (3) **No shadows on buttons and inputs** (flat, bordered look). Toast loading spinner stops with reduced motion (D-218), with a test. Before/after screenshots to the founder. | Consistent touch targets and focus; a cleaner, less generic look | M0.4 S46; ACC-A-01; DESIGN.md | 44 px on mobile only; keep the shadows |
| D-223 | 2026-10-27 | M0.4 | **Logo concept: direction A chosen** ("refined original"): a charcoal mark with the V's rising arm in forest green `#17643f` (emerald `#4cc48a` on dark). Founder's files in `docs/design/logo/` (`ayoungvest-logo.svg`, `ayoungvest-logo-white.svg`, `ayoungvest-mark.svg`, `ayoungvest-app-icon.svg`), checked by Claude (plain vector paths; no scripts, links, images or styles) and committed with `docs/design/DESIGN.md` §9 on the design branch stack (`slice/pm0.4-s46`). Recorded as **"chosen logo concept; final production files and trademark search in S08"**. **Not wired into the app**; Claude proposes placement (header, app and install icons, favicon) and whether it belongs in S46 or S08; the founder approves first. | A settled direction for S08 and the landing page | M0.4 S08, S46, S52; PM0.3-S09 icons | Directions B and C | **Updated 2026-10-27:** the founder replaced the concept with the **final Logo A set (8 files)**: `ayoungvest-logo.svg`, `-logo-white`, `-mark`, `-mark-white`, `-app-icon`, `-app-icon-square`, `-icon-dark`, `-avatar`. The wordmark is **Jost 500 converted to outlines (SIL Open Font License)**, so the clean vector wordmark, white mark and square app icon are done. All eight checked by Claude (plain vector shapes; one stroked line for the wordmark's first "A"; no scripts, links, images or styles) and committed with `DESIGN.md` §9. **Logo A is used in every application: header, app and install icons, dark icon, favicon, social avatar.** **Wiring into the app stays in S08, after the trademark search.** Header option (mark + live text) proposed, to confirm in S08.
| D-224 | 2026-10-27 | M0.4 | **Logo wiring details for S08.** Approved: the **header shows the mark plus "AyoungVest" as live text** (the full logo's lettering is too small at header size); and S08 **converts the stroked "A" in the wordmark to an outline**. Wiring remains in S08 after the trademark search (D-223). Next: S51 (illustrations) started locally. | Readable header; consistent scaling | M0.4 S08, S51, S52 | Full logo in the header |
| D-225 | 2026-10-27 | M0.4 | **Illustrations (PM0.4-S51).** (1) **Line style:** 2 px stroke like the icons. (2) **Three landing motifs:** seed to tree, sketch to prototype, connected nodes (not the empty states). (3) **Abstract only, no human figures.** (4) Technical: inline SVG drawn with the colour tokens (dark mode automatic), `aria-hidden`, loaded only with the landing page, about 3 kB each. **Consistent with Logo A:** charcoal lines, green `#17643f` highlights (emerald in dark), **gold `#a8741a` only for milestone dots**. The growth motif's dotted path must not cross the leaves. Screenshots (light and dark, mobile and desktop) before committing. | Light, on-brand visuals for the landing page | M0.4 S51, S52; DESIGN.md | Flat shapes; illustrated people; empty-state illustrations | **Approved 2026-10-27:** founder reviewed the gallery (light/dark, mobile/desktop); committed on `slice/pm0.4-s51` (`28ea180`, stacked on S46) with a `DESIGN.md` §6a note.
| D-226 | 2026-10-27 | M0.4 | **Landing page (PM0.4-S52) scope.** (1) Claude drafts **every S52 string as one numbered list** for approval before building (voice guide). (2) **Lean R1 version:** hero with the seed-to-tree illustration; "What you can build here" with **3 informational cards (not clickable)**; "From problem to impact" in **4 stages**; "Start where you are" short list. **No "Invest in ideas", no "Develop your career" yet.** (3) Hero: headline **"The future isn't just something you find. It's something you build."**, the tagline **"Where young ideas meet opportunity."** under it, then the approved description; check how the headline wraps at 360 px. (4) **Text wordmark in the header until S08.** Standing rules: only approved text; "Start building" hidden until sign-up is live (D-217); no claims, numbers or investment wording. | An honest, on-brand first page within R1 scope | M0.4 S52, S08; D-207, D-212, D-216, D-217 | All four entrepreneurial-ux sections in full |
| D-227 | 2026-10-27 | M0.4 | **Landing copy approved (PM0.4-S52).** All 26 strings in `docs/product/landing-copy.md` approved as written, **except string 4 → "AyoungVest is getting ready to open."** (shown only while sign-up isn't live, in place of "Start building"). Build S52 and send light and dark, mobile and desktop screenshots before committing. | Approved public text for the first real landing page | M0.4 S52; D-192, D-217, D-226 | "AyoungVest isn't open yet." | **Approved 2026-10-27:** founder reviewed the screenshots; committed on `slice/pm0.4-s52` (`3c2d401`, stacked on S51). The M0.4 design track (S44–S52) is complete locally.
| D-228 | 2026-10-27 | P1.1 | **P1.1 (sign-up and sign-in) planning answers.** (1) **Assumptions A-1 to A-15** in `docs/slices/P1.1/PHASE_P1.1_SLICES.md` §10 **approved as written**. (2) **`react-markdown` approved, raw HTML disabled (no `rehype-raw`).** Password hashing: Claude compares `argon2` and `@node-rs/argon2` and picks the one that installs cleanly on Windows, CI and Render and passes the 7-day rule; every transitive package listed in the PR. (3) **Full-stack browser tests run only on PRs touching the API or auth pages, plus `main`.** (4) **One numbered copy list per web slice before building it, plus one for the emails at S04**; consent wording stays a placeholder until counsel. Claude applies the plan updates (SRS v0.3, approved labels, D-217 enablement, production prerequisites, branch base) and starts with **S01 and S02**. Lawyer package skipped for now; curator materials later. **No PRs before 2026-11-01.** | Unblocks all R1 features while PRs wait | P1.1 S01–S13; D-217; M0.4 S01, S03, S06; D-196 | Full-stack tests on every PR | **Hashing library chosen (S02, 2026-10-27): `@node-rs/argon2` 2.2.2** (published 2026-10-06, MIT). Both candidates installed and hashed/verified correctly on Windows; `@node-rs/argon2` has no install script (npm 11 blocks unapproved scripts) and no compiler fallback, installing one prebuilt binary per platform (Windows x64 here; Linux x64 glibc in CI and on Render, proven by the first CI run and deploy). `argon2` 0.45.1 needed an install-script approval and pulls `cross-env`, `node-addon-api`, `@phc/format`, `node-gyp-build`.
| D-229 | 2026-10-27 | P1.1 | **Legal pages and S01 order.** (1) **v0 legal drafts render only in dev and test builds;** in production a legal page appears only once a real version (v1 or later) exists, and until then shows "Page not found" (keeps D-199). **Public sign-up depends on v1 legal texts** (M0.4-S01), since it links to and records acceptance of them. (2) S01's visible text goes to the founder as a **numbered copy list before its web part is built**; the database tables and API are built meanwhile. (3) The duplicate `docs/design/design-references.md` and `entrepreneurial-ux-context.md` (identical to `docs/product/`) were deleted at the founder's request. | No unreviewed legal text in public; one source for product docs | P1.1 S01, S04, S11; M0.4-S01; D-199 | Publish v0 drafts with a banner |
| D-230 | 2026-10-28 | P1.1 | **Legal pages copy approved (PP1.1-S01).** Strings 1–6 in `docs/product/legal-pages-copy.md` approved: page titles "Terms of Service", "Privacy Notice", "Code of Conduct", "IP Notice" (document names, capitalized), "Version {{version}}", "Published {{date}}". **Footer labels renamed** "Privacy Policy" → "Privacy Notice" and "IP Policy" → "IP Notice" (still hidden, D-197). **Dev-only items 7–11** (draft banner, v0 placeholder texts) need no approval, like the gallery labels (D-209). Next: build the legal pages, then S03. Local services stay running during work; **stop Docker at the end of each day**. | Approved names that match the SRS and the documents | P1.1 S01; D-197, D-199, D-209, D-229 | "Privacy Policy" / "IP Policy" |
| D-231 | 2026-10-28 | P1.1 | **S03 deviations and S03/S04 copy approved.** (a) The CSRF token check applies only when a session exists (the Origin check always applies); a visitor's sign-out returns 204. (b) `IP_HASH_SALT` is generated by Render (`generateValue: true`). **Copy items 1–11 approved** (texts in `docs/slices/P1.1/PHASE_P1.1_SLICES.md`, S03 and S04 notes): errors `CSRF_INVALID`, `REAUTH_REQUIRED`, `LEGAL_ACCEPTANCE_REQUIRED`; the verify email; the "someone tried to sign up" email. Item 7 checked against the real flow: unverified accounts can't sign in (S06 answers 403 `EMAIL_NOT_VERIFIED` with a resend option), so it reads "This link works for 24 hours. If it expires, you can ask for a new one from the sign-in page." **The second email has a single "Sign in" button** (the sign-in page links to password reset) instead of two links. Next: S04. | No secret typed by hand; the one-button email layout stays | P1.1 S03, S04; D-182, D-192, D-228 | Token check for visitors; `sync: false`; a second email button |
| D-232 | 2026-10-28 | P1.1 | **Sign-up rate limit stays at 20 per hour per IP address (D-188).** The S04 spec's "6th sign-up → 429" (inherited from the plan) is updated to the 21st, in the inherited acceptance, the edge cases and the testing plan. Next: finish S04 (tests, commit, notes, backups). | Many Ethiopian users share one IP (campuses, offices, mobile networks); a lower limit would block real people | P1.1 S04; D-188 | 5 per hour per IP (plan) |
| D-233 | 2026-10-29 | P1.1 | **S05 copy and resend limit approved.** Error messages: `TOKEN_EXPIRED` "This link has expired. You can ask for a new one from the sign-in page."; `TOKEN_INVALID` "This link isn't valid or has already been used. If you've already confirmed your email, you can sign in." (also for banned or deleted accounts, so the reason isn't revealed). **`resendVerification` limit: 3 per hour per email and 20 per hour per IP** (the spec said 10 per IP), matching `passwordForgot`. Next: build S05. | Same shared-IP reason as D-232 (campuses, offices, mobile networks) | P1.1 S05; D-188, D-232 | 10 per hour per IP (spec) |
| D-234 | 2026-10-31 | P1.1 | **PR order and date (amends D-208).** The maintenance PR opens on **2026-11-01**, when the CI minutes reset (not 10-30), as the **first** PR; S10 and S11 follow only **after it merges**; ask before each merge. No PRs before 1 November. Back up at the end of each slice. Docker: find out why it keeps stopping, report, and change no settings without asking. | CI minutes reset on the 1st | P1.1; D-206, D-208 | Opening the maintenance PR on 10-30 |
| D-235 | 2026-10-31 | P1.1 | **S06 copy and security rules approved.** Messages: `INVALID_CREDENTIALS` "That email or password isn't right. Check them and try again."; `SIGN_IN_LOCKED` "Too many sign-in attempts. Please wait up to 15 minutes and try again."; `ACCOUNT_SUSPENDED_UNTIL` "Your account is suspended until {{date}}."; `ACCOUNT_SUSPENDED` "Your account is suspended."; `ACCOUNT_BANNED` "This account has been banned and can no longer sign in." **Rules:** (1) lockout behaves the same for emails that don't exist: 5 failures on an unknown email also give `SIGN_IN_LOCKED`, so it never reveals which accounts exist; (2) suspended and banned messages only after the correct password; a wrong password always gives `INVALID_CREDENTIALS`. **Rate limit:** D-188 stands (10 per 15 min per email, 50 per IP), with validation before the limiter; the spec's "10/15 min/IP" is corrected. **Docker Desktop starts at sign-in** (founder approved). | No account enumeration; shared IPs | P1.1 S06; D-188, D-233 | "10 per 15 min per IP" (spec); Docker off at sign-in |
| D-236 | 2026-11-01 | P1.1 | **Working without Docker while it is reinstalled.** (1) S06 is committed on its branch and pushed as a backup **before** integration tests, with that stated in the commit message; `test:int` runs as soon as Docker works and any fixes go in a follow-up commit. (2) The maintenance PR opens now, without local Docker, because CI runs the tests on GitHub; show the founder the results and ask before merging. **Machine recovery approved:** Visual C++ Redistributable, WSL and Docker Desktop 4.96.0 (in `D:\DevTools\Docker`, data in `D:\DockerData`) installed in that order; ask again before any restart. The Docker disk is **copied** into `D:\DockerData\DockerDesktopWSL\disk\` before Docker's first start, so `D:\DockerData\docker_data.vhdx` stays untouched as the fallback; tell the founder before creating anything new. | Get S06 off the machine and use the reset CI minutes without waiting hours for a slow download | P1.1 S06; D-234 | Waiting for Docker before committing or opening the PR; moving the disk with no fallback |
| D-237 | 2026-11-02 | P1.1 | **New Dependabot PRs.** #52 (`@hookform/resolvers` 5.9.2 → 6.0.0, major) is closed for now with a comment; revisit after the P1.1 web slices. #51 (18 minor and patch updates) stays open until #54 merges, then is reviewed under the 7-day rule. Before merging #54: show the founder the CI results and the e2e job time before and after the Playwright container. | Avoid a major upgrade in the middle of the web slices | P1.1; D-234 | Merging #52 now; reviewing #51 before #54 |
| D-238 | 2026-11-02 | P1.1 | **Dependency update PR and next PRs.** November's Actions minutes: 105 of 2,000 used, billed $0. #51 is closed. `@vercel/functions` stays pinned at 3.6.1 (D-201), with a Dependabot ignore rule. One hand-made dependency PR replaces #51: every other update at least 7 days old, every transitive change listed, ask before merging. Transitive versions are held to the same rule with `npm install --before=<7 days ago>`. Then the S10 PR, then S11, one at a time, each asking before merging. **Watch the e2e `npm ci` time;** if it stays slow, propose a fix. | Keep the audit clean and updates reviewable | P1.1; D-201, D-234, D-237 | Rebasing #51; accepting `@vercel/functions` 3.10.x |
| D-239 | 2026-11-02 | P1.1 | **PR #55 merged after five pre-merge confirmations; two pre-launch notes.** Merged as `608771a`. Added to the "Before launch" section of `docs/product/m0.4-founder-checklist.md`: (1) review Sentry and AWS SDK changelogs and defaults before enabling Sentry and storage; (2) revisit the `@vercel/functions` ignore rule when the web hosting decision is made, and remove the package if we don't host on Vercel. Open note: Dependabot's `ignore` probably also stops security PRs for that package, so watch for alerts by hand while the rule stands. | Repo checks can't see vendor defaults; the pin only matters on Vercel | P1.1; D-201, D-238 | Reading the changelogs now; keeping the ignore rule indefinitely |
| D-240 | 2026-11-03 | M0.3 | **M0.3 complete; CI `npm ci` flags tested in PR #58.** S10 merged as #56 (`111f26e`) and S11 as #57 (`4ad73a3`), each from a new branch made from `main` (`slice/pm0.3-s10-rebased`, `slice/pm0.3-s11-rebased`), so the old slice branches were not rewritten (no force-push). Their October handoff text was dropped in favour of `main`'s; S11's `ComingSoonPage` comment keeps the D-216 full stop. Screenshots are committed under `docs/screenshots/` so PRs can show them. **CI timing:** the e2e container was not the slow part; from 2026-11-02 18:55 UTC every job's `npm ci` rose from about 20 s to 60–116 s (21–25 job-minutes a run instead of 13–15) with the lockfile unchanged. **PR #58** adds `--prefer-offline --no-audit --no-fund` to the nine `npm ci` steps in `ci.yml` only; the audit stays in `security.yml`. Compare timings and ask before merging. | Measure before changing; keep the audit | M0.3 S10, S11; D-208, D-216, D-238 | Force-pushing rebased slice branches; dropping the container |
| D-241 | 2026-11-03 | P1.1 | **S07 copy and scope approved.** Reset email: subject "Reset your AyoungVest password"; intro "Someone asked to reset the password for your AyoungVest account. If it was you, choose a new password below."; button "Choose a new password"; "This link works for 1 hour and can be used once. If it expires, you can ask for a new one from the sign-in page."; "Choosing a new password signs you out on all your devices."; "Your password stays the same unless you use this link." (the layout's ignore line follows). **New error `RESET_LINK_INVALID`**: "This link isn't valid or has already been used. You can ask for a new one from the sign-in page." (`TOKEN_INVALID` stays as approved for email confirmation); expired reset links reuse `TOKEN_EXPIRED`. **No "password changed" email in S07** (G-4 stays open; decide with S08). **P1.1:** keep building S07–S13 locally, then open P1.1 PRs one slice at a time, each asking before merging. `passwordForgot` stays 3/h per email and 20/h per IP (D-233; the S07 spec's 5/h per IP is out of date). | Accurate link errors per flow; fewer CI runs while slices change | P1.1 S07; D-188, D-231, D-233 | One generic link error; adding the changed-password email now; opening P1.1 PRs as we go |
| D-242 | 2026-11-03 | M0.3 | **CI `npm ci` flags merged (#58, `18812cc`).** The nine `npm ci` steps in `ci.yml` run with `--prefer-offline --no-audit --no-fund`. Measured: `npm ci` 18–25 s per job instead of 59–116 s, 10.9 job-minutes a run instead of 20–25, wall clock 3m32s instead of 5–6.5 min; a run on `main` with the old settings three minutes later stayed slow, so the cause was `npm ci`'s own audit request to the registry. The security audit is unchanged in `security.yml`. **Follow-up (founder: later):** npm 11 warns that 5 packages have install scripts not covered by `allowScripts` (`@prisma/engines`, `esbuild`, `msgpackr-extract`, `prisma`, `unrs-resolver`); nothing fails today, but a future npm may block them. Investigate in a small separate PR after the P1.1 slices, asking before any change. | Halve CI time without dropping a check | M0.3; D-238, D-240 | Keeping the slow audit in every job; changing allowScripts now |
| D-243 | 2026-11-03 | P1.1 | **S08 decisions; G-4 closed.** A **"password changed" email** is sent after a password change (S08) and after a reset (S07, follow-up commit), so an account takeover gets noticed. Copy approved: subject "Your AyoungVest password was changed"; "The password for your AyoungVest account was just changed."; "If you did this, you don't need to do anything."; "If you didn't, reset your password from the sign-in page now. That also signs you out on all your devices."; button "Reset your password" linking to `/forgot-password`. **Re-authentication shares the sign-in lockout** (A-4, as planned): 5 wrong re-entries lock sign-in for that email for 15 minutes and the step answers `SIGN_IN_LOCKED` with the approved text. S08 has no other new messages (`REAUTH_REQUIRED`, `INVALID_CREDENTIALS` reused). | Notice account takeovers; one counter for every password guess | P1.1 S07, S08; G-4, A-4, D-231, D-235 | No email (plan); email after change only; a separate re-authentication counter |
| D-244 | 2026-11-03 | P1.1 | **S10 copy and decisions approved.** Sign-in page: heading "Sign in"; labels "Email", "Password"; button "Sign in"; links "Forgot your password?" and "New to AyoungVest? Create account"; field errors `EMAIL_INVALID` "Enter a valid email address." and `PASSWORD_REQUIRED` "Enter your password.". Lockout countdown: "Too many sign-in attempts. You can try again in {{time}}.". Unverified: the approved `EMAIL_NOT_VERIFIED` message plus a "Resend verification email" button (disabled 60 s), then "If an unverified account exists for this email, we sent a new link.". Account menu: accessible name "Account menu", items "Settings" and "Sign out". **CI:** the e2e job runs the full stack (Postgres, Redis, Mailpit, built API and worker); measure the extra minutes on the first PR run. **The M0.3 dev session override is removed;** layout and routing browser tests use seeded accounts (member, admin) from a test-only seed script. | Real sign-in end to end; no fake session left | P1.1 S10; ACC-04, UI-05; D-192, D-214 | "Forgot password?" (plan wording); full-stack tests only locally; keeping the override for dev |
| D-245 | 2026-11-04 | P1.1 | **S11 copy and decisions approved.** Sign-up: title and button "Create account"; "Name", "Email", "Password"; hint "Use 10 to 128 characters." with a live "{{count}} characters"; "I accept the Terms of Service" / "I accept the Privacy Notice" / "I accept the Code of Conduct" (document names link to their pages in a new tab); "Already have an account? Sign in"; errors `NAME_LENGTH` "Enter a name of 1 to 100 characters.", `PASSWORD_LENGTH` "Use 10 to 128 characters.", unchecked box "Please accept this to continue."; documents changed: "Our legal documents were updated. Please review and accept them again.". Check-email: "Check your email"; "We sent an email to {{email}}. Open it to continue." (or "We sent you an email. Open it to continue."); approved resend button; "Back to sign in". Verify: "Confirming your email…"; expired and invalid links reuse the D-233 messages with an Email field and the resend button. Onboarding "Coming soon" titled "Set up your profile". **Data-hosting checkbox: placeholder for development and testing only**: "I agree that my data is stored on servers outside Ethiopia, in the European Union, as described in the Privacy Notice." Not for public sign-up; replace with counsel-approved wording before public registration (D-229). Enforced in code: production builds keep `/sign-up` as "Coming soon" until then. **The check-email text is the same for every email** (new, unverified or existing account), so it never reveals which emails have accounts. | Sign-up end to end for testing without exposing unapproved legal wording | P1.1 S11; ACC-01, ACC-02, TRS-08, LEG-01; D-228, D-229, D-233 | Using the placeholder publicly; different messages for existing accounts |
| D-246 | 2026-11-04 | P1.1 | **S12 copy and decisions approved.** Forgot page: title "Reset your password"; "Enter the email you use for AyoungVest. We'll send you a link to choose a new password."; "Email"; button "Send reset link"; after sending, the same for every email: "If an account exists for this email, we sent a link. It works for 1 hour."; "Back to sign in". Reset page: title "Choose a new password"; "New password" with the approved hint and live count; button "Save new password"; on success the sign-in page shows "Your password was changed. Sign in with your new password."; expired or used links show the D-241 messages with "Request a new link" (to the forgot page). **The password hint hides while the length error shows** (sign-up and reset; the live count stays). **P1.1 reaches main one slice per PR**, in order, from new branches made from main, CI on each, asking before every merge (D-241). | Reset end to end without revealing accounts; no repeated text | P1.1 S12; ACC-05, UI-05; D-241 | Hint shown twice; grouped PRs |
| D-247 | 2026-11-04 | P1.1 | **S13 copy approved; size budget measures the real first load.** Settings hub: title "Settings"; one section "Account" — "Your email and password" (later phases add theirs; no greyed-out entries). Account page: title "Account"; "Email" read-only; "Change password" with "New password" (approved hint and count) and "Confirm new password"; button "Change password"; mismatch "The passwords don't match."; success "Password changed. Your other devices were signed out.". Re-authentication dialog: "Confirm it's you"; the approved `REAUTH_REQUIRED` text; "Current password"; "Continue", "Cancel"; wrong password and lockout reuse the approved messages. **Size budget (PERF-04):** count only what `index.html` loads (the check read 234 kB while the real first load was 179 kB, because chunks shared between lazy pages were counted); report before and after. | A reusable re-authentication pattern; an honest first-load budget | P1.1 S13; SEC-03, PERF-04; D-200, D-243 | Greyed-out future sections; keeping the overstated budget reading |
| D-248 | 2026-11-04 | P1.1 | **Order for the unmerged work.** (1) One docs PR: the decision log to D-248 and the M0.4 docs slices (S00, S53, S47–S50), from `docs/m0.4-founder-checklist` merged into a branch made from `main` (CI skips build and tests for docs-only changes). (2) The M0.4 design slices, one PR each: S44, S45, S46 (with the logo), S51, S52. (3) P1.1 S01–S13, one PR each. Every PR is made from `main` by merging (no rebase, no force-push) and asks before merging; the next opens only after the previous merges; CI minutes are reported as we go (105 of 2,000 at the last check; about 400 expected). **Delete** `ci/playwright-container`, `slice/pm0.3-s10` and `slice/pm0.3-s11` (local and GitHub) after checking that their changes are on `main` (#54, #56, #57); they stay in the backup bundles. | Dependencies first; small reviews; a cheap docs PR | P1.1, M0.4; D-234, D-241, D-246 | Code first with docs last; one combined design PR; keeping the old branches |
| D-249 | 2026-11-04 | M0.4 | **Two gitleaks false positives accepted (PR #59).** The `generic-api-key` rule flagged the plain docs phrase "in-house auth, S3-compatible storage" (SRS v0.2 architecture summary) in `docs/IMPLEMENTATION_PLAN.md` (commit `35e8bde`, line 3942) and `docs/product/srs-change-proposals.md` (`1221021`, line 209); no secret. Both fingerprints added to `.gitleaksignore` with a reason and listed in the PM0.1-S06 notes (D-165, D-167, D-195): one commit and line each, so the rule stays active everywhere else. Found with gitleaks 8.30.1 run locally (`D:/DevTools/gitleaks`, checksum-verified, founder-approved download), with values redacted. | Keep the secret scan strict without blocking docs | M0.1 S06; D-165, D-167, D-195 | Rewording (the old commits are still scanned); a path or rule allow-list |
| D-250 | 2026-11-05 | M0.4 | **Four more fingerprints of the D-249 false positive (PR #59).** The D-249 commit `7bda2ff` quoted the D-249 phrase again in the `.gitleaksignore` comment (line 10), the PM0.1-S06 exceptions table (lines 847 and 848) and its decision-log row (line 3983), so `generic-api-key` flagged it 4 more times; no secret. The 4 fingerprints go into `.gitleaksignore` with a reason and into the exceptions table; new text describes the phrase without quoting it. **Correction:** Claude first said quoted commit hashes were flagged and that ignore entries would loop, and a `.gitleaks.toml` line rule was approved on that basis; the findings showed only the phrase is flagged (hash lines are not), so the rule was not added and `.gitleaks.toml` is unchanged. Tested locally with gitleaks 8.30.1 on the PR merge ref: "no leaks found". | Keep the scan strict with exceptions pinned to one commit and line | M0.1 S06; D-165, D-195, D-249 | A `.gitleaks.toml` line rule for fingerprint-shaped lines (wider than needed); allow-listing commit `7bda2ff` (hides a whole commit) |
| D-251 | 2026-11-05 | P1.2 | **P1.2 starts (S01 audit log); assumptions answered.** A-1: the hash covers `actorRole`. A-2: `actorRole` is the actor's highest staff role at the time (admin > moderator > curator), or `system` for the CLI and jobs. A-10: nightly chain verification at 02:00 UTC. A-3: `AuditService.record` rejects the metadata keys `email`, `name`, `displayName`, `phone` at any depth (IDs-only rule in code). R-1: build the two-role setup (`MIGRATION_DATABASE_URL` owner, restricted `app_user`) for local and CI now; the grants migration applies only when `app_user` exists. The founder checks before launch whether Render can create `app_user`; if not, production relies on the hash chain plus nightly verification (recorded as a new decision then). D-180 placement: the audited outbox requeue command goes into S02 (next to `admin:create`), the admin dead-letter count into S03 (console page). P1.2 PRs follow the D-248 queue (after P1.1). | Keep S01 within its budget; ship the safer setup where it can be tested | P1.2 S01–S03; D-180; R-1 | A per-action metadata allow-list; both D-180 items in S01; skipping the DB roles |
| D-252 | 2026-11-05 | P1.2 | **PP1.2-S02 answers.** A-5: name search is a case-insensitive "contains" on `display_name` (no full-text index). A-6: staff roles only for active, verified accounts (409 `USER_NOT_ELIGIBLE`). A-7: setting the same roles again returns 200 with no audit entry. **Moderators don't see email addresses:** in `GET /admin/users` and the detail, `email` is null for moderators (admins see it), and a moderator's query containing "@" is matched against names only, so emails can't be probed. **Outbox requeue (D-180):** CLI only, `npm run outbox:requeue -- --id <id> | --all-dead --reason "…"` (people with server and database access, like `admin:create`); resets dead-lettered events (`attempts >= 10`, not dispatched) for delivery; one audit entry per run (`outbox.events.requeue`, actor `system`, event ids and count in metadata), at most 500 events per run. | Data minimization for less trusted staff; keep operator commands off the web | P1.2 S02, S04; D-180, D-251 | Showing emails to moderators; an admin requeue API |
| D-253 | 2026-11-05 | P1.2 | **PP1.2-S03 answers.** A-8: admin sections of unbuilt phases (Moderation P1.11, Opportunities P1.10, Metrics and Settings P1.13) are hidden, never "Coming soon"; curators see a "no sections yet" empty state until P1.10. **Dead-letter count (D-180, D-251):** an admin-only `GET /admin/system/status` returns `{ deadLetteredEvents }`; when it is above 0, the audit log page shows a warning that points to the outbox runbook; nothing is shown at 0. The requeue stays a CLI (D-252). | No dead buttons (D-247); show problems only when there is one | P1.2 S03; D-180, D-247, D-251, D-252 | "Coming soon" sections; an always-visible status card; deferring the count to P1.13 |
| D-254 | 2026-11-05 | P1.2 | **PP1.2-S03 review.** (1) The admin section nav as one sideways-scrolling row is approved, provided it works with the keyboard and screen readers and shows that it scrolls. (2) **Size:** the 300–500 limit counts production code including i18n strings (plan §2); S03 measured about 544, so **"Verify chain" and the dead-letter warning (with `GET /admin/system/status`) move to S04**; the verify API from S01 stays. (3) The once-flaky 100-writer audit test is fixed **in the test setup only** (a longer pool or transaction wait, or fewer concurrent writers); production database settings stay unchanged. (4) **Copy approved** (D-192) as proposed, with plural forms ("1 entry" / "N entries", "1 email or event" / "N emails or events"), and no dead buttons: only sections whose pages work in the slice appear; Users, Moderation, Opportunities, Metrics and Settings stay hidden in the registry until built. (5) Confirm that the 2 PWA installability tests (local-only "in-incognito" failures) pass in CI. | Keep slices reviewable and within budget; reliable tests without changing production | P1.2 S03, S04; D-192, D-247, D-253 | Keeping S03 over the limit; changing the production pool or transaction settings |
| D-255 | 2026-11-05 | P1.2 | **A-9 confirmed and S04 split.** Moderators open the Users section read-only (search and detail, no emails, D-252; no role editor). **PP1.2-S04** now holds the Users list and the user detail (read-only for everyone) plus "Verify chain" and the dead-letter warning moved from S03 (D-254). **New PP1.2-S05:** the `RoleEditor` (checkboxes, member always on, reason 5–500, re-authentication via `withReauth`, `LAST_ADMIN`/`USER_NOT_ELIGIBLE` messages, self-demotion warning) and the plan E2E "admin finds a user and grants curator". | Keep each slice within 300–500 lines (D-254) | P1.2 S04, S05; D-252, D-254 | One S04 split after the fact |
| D-256 | 2026-11-05 | P1.3 | **P1.3 starts.** Vocabularies come from the approved `docs/decisions/vocabularies-r1.md` (D-220: `employee` role, `job_internship` as a profile signal only, field-named sector labels), not the plan's draft lists. **A-1:** the curated common profile languages use certain codes only: `am`, `om`, `ti`, `so`, `aa`, `sid`, `wal`, then `en`, `ar`, `fr`, `sw`; the full list is ISO 639-1 plus those two 639-3 codes; uncertain codes (Gurage, Hadiyya, Gamo) wait until someone who knows them confirms. **A-4** (languages in their own table with optional proficiency) and **A-10** (`YYYY-MM` dates shown as month and year in the user's calendar) confirmed. **Split:** PP1.3-S01 becomes S01 (shared vocabularies, labels, language and country names, limits) and S02 (migration, visibility policy, profiles module); the later P1.3 slices move up by one (S03 profile API … S09 profile editing). | Approved vocabularies; no unchecked language codes; slices within 300–500 | P1.3 all slices; D-220 | The plan's draft lists; adding unverified 639-3 codes now |
| D-257 | 2026-11-06 | P1.3 | **Profile API answers and split.** A-2: visibility consent only when the user actively continues on the visibility step or changes it later; skipping records nothing (members-only stays); each change adds a `consents` row (`profile_visibility`, `public|members`) and closes the previous one. A-3: `GET /profiles/:id` takes UUIDs only. A-9: `SessionUser` gains `onboardingCompleted` and `theme`. **Split:** the plan's profile API becomes **S03 (read)**: contracts, `GET /profiles/:id` and `GET /me/profile` with the visibility rules and `noindex`, `POST /me/onboarding/complete`, `GET /skills`; and **S04 (write)**: `PATCH /me/profile` (fields, tags, languages, skills, links, visibility consent, caps, events) and `PATCH /me/settings` with `theme` and `onboardingCompleted` in `SessionUser`. The later P1.3 slices move up by one again (entries S05 … profile editing S10). | Consent evidence only for real choices; slices within 300–500 (D-254) | P1.3 S03–S10; LEG-01 | Recording the skip; one API slice |
| D-258 | 2026-11-06 | P1.3 | **Profile photo: dependencies and split.** New API dependencies, pinned: `sharp` 0.35.5 (2026-09-27; deps semver, @img/colour, detect-libc and prebuilt @img/sharp-* binaries with libvips 1.3.4; no install script) and `busboy` 1.6.0 with `@types/busboy` (one dependency, streamsearch), instead of multer; no `file-type`: sharp detects the real format from the bytes. **Split:** the plan's photo-and-previews slice becomes **S06 photo** (upload middleware, sharp pipeline, `POST/DELETE /me/avatar`, error codes) and **S07 share previews** (Cache port, `GET /profiles/:id/meta`, profile events with cache invalidation, Open Graph and `noindex` in the edge middleware); the later P1.3 slices move up by one (pickers S08 … editing S11). **A-5:** a 512×512 WebP still over 300 KB at quality 40 → 422 `IMAGE_TOO_COMPLEX`, never a bigger stored file. **A-7:** the preview image is that WebP; a JPEG copy only if platforms show no preview. | Fewest new packages; slices within 300–500 | P1.3 S06–S11; PRF-07 | multer + file-type; one combined slice |
| D-259 | 2026-11-06 | M0.4 | **Squash-merge copies of accepted false positives.** The gitleaks check failed on `main` after PR #59 was squash-merged: commit `890a05b` contains the same lines as the PR's commits, so the 6 findings accepted under D-249/D-250 (the plain SRS phrase; no secret) appear again under the new commit, and fingerprints pinned to the PR commits don't match it. The 6 fingerprints for `890a05b` are added to `.gitleaksignore` with a reason and listed in the PM0.1-S06 exceptions table; `.gitleaks.toml` is unchanged. Later P1.x squash merges don't repeat it, since those lines are already on `main`. (D-251–D-258 are on the P1.x branches, hence the number.) | Keep the full-history scan clean without a config exception | M0.1 S06; D-249, D-250 | Allow-listing the phrase; leaving one red run |
| D-260 | 2026-11-06 | P1.3 | **Profile pickers (PP1.3-S08) as toggle chips.** Tag lists (roles, sectors and interests, looking for, can help with) show every option as a toggle chip (`aria-pressed`; Tab and Space) instead of searchable dropdowns. Country: a native select with Ethiopia first, then by name. Languages: the 11 common ones as chips plus "add another language" (search over the full list), each with an optional proficiency. Skills: a type-ahead with suggestions from `GET /skills` and removable chips. Caps show the translated limit message. No new packages (radix-ui and cmdk are already there). | Short lists: nothing hidden, easier on phones and with a keyboard | P1.3 S08, S09, S11; UI-05, ACC-A-01 | Command/Popover dropdowns for every list |
| D-261 | 2026-11-07 | P1.3 | **Onboarding wizard: split, end and redirect.** **Split:** S09 = the wizard shell (progress, Back/Skip/Next, step in the URL, save per step), the redirect-until-done guard and steps 1–4 (roles, location, languages, skills); S10 = steps 5–8 (interests, sectors, looking for and can help with, visibility with consent), completion, the settings link and the full browser test; the later P1.3 slices move up by one (profile page S11, editing S12). **End:** finishing or skipping through goes to Home until the profile page exists (then to it); the last step shows only "Finish"; the D-217 "Post a project" offer is added in P1.6, when it leads somewhere real (no dead buttons). **A-8 confirmed:** one redirect to `/onboarding` per app load after sign-in, never blocking. | Slices within 300–500; no dead buttons | P1.3 S09–S12; D-217 (amended), D-247 | Building the wizard in one slice; linking to "Coming soon" pages |
| D-262 | 2026-11-07 | P1.3 | **P1.3 slice doc renumbered.** The founder noticed the slice doc still listed 8 slices while S09 was being built. The doc now uses the 12 numbers that the splits (D-256, D-257, D-258, D-261) produced: overview table, headings (a split section shows both numbers), dependency graph, LOC table and in-text references; build notes and earlier decision entries keep the numbers they used. Done inside PP1.3-S09, then S09 continues. | One numbering in the docs and the commits | P1.3 S01–S12; D-256, D-257, D-258, D-261 | A separate docs PR; leaving the old numbers |
| D-263 | 2026-11-07 | P1.3 | **Visibility consent on Next (PP1.3-S10, A-2).** The S04 API recorded consent only when visibility changed, so keeping the preselected Members only and pressing Next on the visibility step left no record, against A-2. **Decision:** pressing Next on the visibility step always records the choice, Members only included. `PATCH /me/profile` gets an explicit flag that only the wizard sends; with it, the given visibility is recorded as consent even if unchanged (the previous row is closed). Skip records nothing; other edits still record only real changes; `ProfileVisibilityChanged` is published only on a real change. | Consent evidence for every member who made the choice (LEG-01) | P1.3 S04, S10; D-257 A-2 | Recording only changes (amending A-2) |
| D-264 | 2026-11-07 | P1.3 | **Profile page split and the Edit button.** S11 (profile page, preferences, theme sync) was estimated at about 650–750 lines, over 500 (D-254). **Split:** S11 = the profile page (`/u/:id`, `/profile` redirect, header, about, read-only entry lists, visitor sign-in prompt, `noindex`, Copy profile link, Projects and Activity placeholders; onboarding Finish now goes to the profile, D-261); **new S12** = Preferences (language, calendar, theme on the server) and the theme sync rules; profile editing moves to **S13**. **Edit profile** stays hidden until editing exists (no dead buttons); owners can change their answers through Settings → Set up your profile meanwhile. | Slices within 300–500; no dead buttons | P1.3 S11–S13; D-254, D-261 | One slice over the limit; splitting the page itself; linking Edit to the wizard |
| D-265 | 2026-11-07 | P1.3 / process | **Founder answers after PP1.3-S12.** (1) S12 copy approved with one change: the calendar field reads "Calendar" (not "Calendar for dates"). (2) **Counsel:** the two profile-visibility explanations (onboarding step 8, recorded as consent, D-263) join the same legal review as the data-hosting checkbox text (D-229, D-245); **public sign-up stays off until counsel approves both**; building continues. (3) **PR queue approved:** start with S44 (merge `main` into it first), then the D-248 order; under the D-181 conditions each PR may be merged when CI is green, the preview is healthy and the audit is clean; ask the founder if anything is unusual; group PRs where that saves CI minutes. (4) The founder updates their `apps/api/.env` themselves, step by step; values are typed by the founder, never pasted in chat. (5) `D:/ayoung_wt/docs-pr` and `D:/ayoung_wt/glfix` may be removed with `git worktree remove` if they are worktrees with nothing unpushed; nothing else on D: is touched. (6) No `user` scope for `gh`; the founder checks exact CI minutes in GitHub settings; the run-time estimate is enough meanwhile. | Founder decisions | P1.3 S10, S12; D-181, D-229, D-245, D-248, D-263 | — |
| D-266 | 2026-11-07 | P1.3 / process | **Onboarding labels follow D-216; #63 merged in one step.** (1) Merging the P1.3 PR branch surfaced the D-216/D-217 note in the P1.3 slice doc on `main` (from #59), which the stacked branch lacked: the wizard buttons use the approved S48 labels **"Continue", "Back", "Skip for now", "Finish setup"** (`docs/product/action-labels.md`), replacing "Next", "Skip", "Finish" approved in S09/S10. The final "What's next" step stays as amended by D-261 ("Post a project" comes with P1.6). (2) PR #63 (P1.1) was merged with `IP_HASH_SALT` generated by the Blueprint in the same PR (not the two-step D-182 rollout), with the founder's approval; the live API started with it. (3) The Render database credential was rotated after a password showed in a screenshot (security incident note in `docs/handoff.md`). | One approved label set across the app | P1.3 S09, S10; D-182, D-216, D-217, D-261 | Keeping the S09/S10 labels and amending D-216 |
| D-267 | 2026-11-07 | P1.2 | **Production keeps one database login for now (R-1 stays open).** The founder will not open outside access to the live database to check `rolcreaterole` (the dashboard has no PSQL session, and blocking outside traffic stays). Until then the live API and migrations use the one default credential; the audit log is protected by its hash chain and the nightly verification (D-251 A-10), not by the `app_user` grants. **R-1 stays open:** when the free database is replaced before 2026-11-24, check `rolcreaterole` on the new database and, if allowed, create `app_user` (`docs/runbooks/audit-log.md` §2). | Keep the database closed to outside traffic | P1.2; R-1; D-189, D-251 | Opening outside access once to run the check |
| D-268 | 2026-11-07 | P1.3 | **P1.3 copy list approved (PR #65, D-192).** All 142 new public strings in the PR description approved as listed, including the D-266 wizard labels. Strings 33–38 (the visibility choice recorded as consent) still go to counsel with the data-hosting text before public sign-up (D-265); 78–79 (visibility wording for visitors) and 89, 122, 135 (investment-related labels, D-220) were flagged and approved. | Public text approved before merge | P1.3; D-192, D-220, D-265, D-266 | — |
| D-269 | 2026-11-08 | P1.3 | **Profile editing split in three; real upload progress (A-11).** Profile editing was estimated at about 1,100 production lines with strings (the three entry editors have about 20 fields), over 500 (D-254). **Split:** **S13** = `/profile/edit` with Basics (name, headline, bio with counter, status line, country, city), About (tags, languages, skills, links) and Visibility (same explanations as onboarding, saves at once), and the **Edit profile** button on the owner’s profile (~400); **S14** = experience, education and training, research and publication editors with add, edit, delete and reorder by drag or Up/Down (~420); **S15** = photo upload with the crop dialog, "Use as is" and Remove photo (~380). **A-11:** the photo upload shows a real progress bar, using XHR wrapped to give the same errors as `apiFetch`. | Slices within 300–500; progress visible on slow connections | P1.3 S13–S15; D-254, D-264 | Two slices (first over the limit); four slices; spinner only |
| D-270 | 2026-11-08 | P1.3 / process | **S13 approved; P1.3 live.** The founder approved PP1.3-S13 and its 22 new strings as written (Edit profile, View profile, Basics, Name, Headline, Bio, the character counter, Status line, City or town, Link name, Web address, Add link, Remove link, Save changes, Changes saved, Profile visibility saved, and the field error messages). The founder ran a Manual Deploy of `5a15a94` on Render; Claude checked the health page (version `5a15a94`, db and redis ok). For the Dependabot check that blocks auto-deploys, no option that turns off or skips a security check will be used; the founder chooses the fix. Docker is stopped at the end of each working day. | Public text approved before commit (D-192) | P1.3 S13; D-192, D-269 | — |
| D-271 | 2026-11-08 | P1.3 | **S14 answers.** (1) Entries are reordered with **Up/Down buttons only** (keyboard, mouse and touch; announced), no drag and drop, keeping S14 at about 470 lines. (2) **Dates follow the chosen calendar:** with the Ethiopian calendar, people pick an Ethiopian month and year; the date is stored as the Gregorian month holding that Ethiopian month’s 15th (the same rule as the display, A-10). **Pagume** (5–6 days, no 15th) is left out of the month list, so every saved date shows back as picked. (3) `npm ci` approved in the p12 worktree (the versions in `main`’s lockfile). (4) **Dependabot: option A**, deploy by hand after each merge until ESLint, typescript-eslint and workbox-build accept the fixed minimatch and glob; nothing that turns off or skips a security check (D-270). | Slice within 500 lines; one calendar rule for input and display | P1.3 S14; D-254, D-269, A-10 | Drag and drop (over 500); always picking Gregorian dates |
| D-272 | 2026-11-08 | P1.3 | **S14 approved and committed as one slice.** The founder approved PP1.3-S14 and its 46 strings as listed (entry field labels, kinds, Month and Year, Add/Edit/Delete/Cancel, the move and delete names, the move announcement, the delete confirmation, Entry saved/deleted, and four date and year error messages). The slice is about 660 production lines, over 500 (D-254): the founder said "approve and commit" without choosing between keeping one slice and splitting, so it was committed as **one slice (option a)**; a split stays possible if the founder asks. Also in S14: the shared dialog close button is now 44 px (D-222), and entry titles get their own row on phones. | Public text approved (D-192) | P1.3 S14; D-192, D-222, D-254, D-271 | Splitting reorder and delete into a slice under 300 lines |
| D-273 | 2026-11-08 | P1.3 | **S15 approved; P1.3 complete in code.** The founder approved PP1.3-S15 and its 15 strings as listed (Photo, Choose photo, Change photo, Remove photo, the type hint and error, the crop dialog texts, Zoom, Use as is, Save photo, upload progress, Photo saved, Photo removed). The founder said "approve and commit" without choosing whether the browser photo test also runs in CI, so nothing was changed in CI (**option a**): the test runs only with `E2E_STORAGE=1` (local storage); the integration job keeps covering the upload pipeline with RustFS (S06). Adding storage to the browser-test job stays possible if the founder asks. | Public text approved (D-192); no extra CI minutes | P1.3 S15; D-192, D-269, A-11 | Adding RustFS to the e2e job (about 30–60 s per run) |
| D-274 | 2026-11-08 | P1.4 | **S01 assumptions confirmed.** **A-1:** concurrent likes that race to create the same unread group are handled by "insert, and on a duplicate re-read and add the actor" inside the handler transaction (no partial unique index, plan §2.2), so there is at most one unread like group per recipient and target. **A-8:** a notification stores only its type, IDs and non-personal codes (e.g. `reasonCode`, `appealId`, `role`); any text shown comes from translations or live lookups; no excerpts. A-2 to A-7 are asked when S02 and S03 start. | IDs + live lookup (D-d); portable SQL | P1.4 S01; plan §2.2 | A Postgres partial unique index; text snapshots |
| D-275 | 2026-11-08 | P1.4 | **S01 approved and committed as one slice.** The founder approved PP1.4-S01 (notification engine) including its three changes from the plan: `source_event_id` with a unique (event, recipient, type) index so a redelivered outbox event creates nothing; `group_key` kept only while unread with a unique (recipient, group key) index, inserts that skip duplicates, then re-read (A-1); and a row lock on the group before adding or removing a liker so concurrent likes count correctly. About 550 production lines, over 500 (D-254): the founder said "approve and commit" without choosing to split, so it stays **one slice**, as with S14 (D-272). | At-least-once delivery; correct counts | P1.4 S01; D-254, D-274; A-1 | A partial unique index; splitting under 300 lines |
| D-276 | 2026-11-08 | P1.4 | **S02 assumptions confirmed.** **A-2:** in a grouped like, blocked people (either direction) are left out of both the names and the count; a group with only blocked likers is not shown. **A-3:** a like whose target is gone is skipped and deleted later; comments and mentions on removed content show "This content is no longer available"; a target type with no resolver yet (its feature not built) is shown without a link, not dropped. **A-4:** "Mark all as read" returns a server undo token valid for `NOTIFICATIONS_UNDO_SECONDS` (default 10); undo restores only rows of that batch that are still read; afterwards 410 `UNDO_EXPIRED`. | Privacy of blocks; live lookup (D-d); undo across tabs (D-c) | P1.4 S02; A-2, A-3, A-4 | Keeping blocked likers in the count; dropping all unavailable; a client-side delay |
| D-277 | 2026-11-08 | P1.4 | **S02 approved.** The founder approved PP1.4-S02 (notifications API) and its two strings ("We couldn't find this notification.", "This can no longer be undone."), with its changes from the plan: a `BlockList` port in the notifications module (stub until P1.5); undo does not reopen a like group; a row opened after "Mark all as read" stays read on undo; a like group with only blocked likers still counts in the badge until the list is opened; the 10,000-row performance smoke test and the query counter were not built (one actor lookup and one resolver call per type per page are tested instead). About 500 production lines. | Public text approved (D-192) | P1.4 S02; D-276 | — |
| D-278 | 2026-11-08 | P1.4 | **S03 assumptions confirmed.** **A-5:** other tabs in the same browser update at once (`BroadcastChannel`); other devices catch up by polling within 60 s until websockets (P2.3). **A-6:** the bell links to the `/notifications` page; no dropdown panel in R1. **A-7:** the browser tests get notifications from the e2e seed script (rows inserted for a test account); no test-only API route. | Plan; no test route that could reach production | P1.4 S03; A-5, A-6, A-7 | Polling only; a dropdown panel; a test-only route |
| D-279 | 2026-11-08 | P1.4 | **S03 approved; P1.4 complete in code.** The founder approved PP1.4-S03 (bell and notifications page) and its 22 new strings as listed (bell label, Unread only, the mark-all confirmation, Undo, Unread, Important, Someone, this item, the unavailable-content line, the name patterns, and a text for each of the 11 notification types), with its changes from the plan: "Show more" instead of infinite scroll; `targetRemoved` added to the S02 list items; moderation reasons and the Appeal link wait for P1.11; and the S15 photo browser test now skipped when declared. Strings 20–22 (moderation texts) were flagged as candidates for counsel review. About 395 production lines. | Public text approved (D-192) | P1.4 S03; D-278 | — |
| D-280 | 2026-11-08 | P1.5 | **S01 assumptions confirmed.** **A-1:** blocking needs only that the account exists, so a member can block someone whose profile is hidden from them (e.g. reached from a notification). **A-2:** if Redis is down, `BlockQuery` reads the database; blocks never fail open. A-3 to A-8 are asked when their slices start. | Safety first (TRS-02) | P1.5 S01; A-1, A-2 | Blocking only visible profiles; failing open like rate limits |
| D-281 | 2026-11-08 | P1.5 | **S01 approved.** The founder approved PP1.5-S01 (blocking and the shared block query) with its changes from the plan: block lists cached for 60 seconds and dropped for both people on every change; self-block 422 `VALIDATION_FAILED` and unknown account 404 `PROFILE_NOT_FOUND` (no new strings); the shared block check exported from the network module (one per container). About 375 production lines. PR #67 (P1.4) is green and awaits the founder's merge approval. | Safety (TRS-02) | P1.5 S01; D-280 | — |
| D-282 | 2026-11-08 | P1.5 | **Connection requests split; A-3 and A-8 confirmed.** S02 as planned was estimated at 650–700 lines, over 500 (D-254). **Split and shift:** **S02** = sending (incl. auto-accept of crossing requests), accepting, declining, withdrawing, the limits, expiry and the silent hold after a decline (~480); **new S03** = request lists, request notifications and their resolver, remove connection and relationship status (~350); **S04** = connections lists, counts, mutuals and follows (~350); the two web slices become **S05** (profile network actions) and **S06** (Network page and blocked members). **A-3:** declined and held requests count toward the 50-pending limit until they expire, like unanswered ones. **A-8:** expired requests leave the recipient's incoming list and can no longer be accepted. | Slices within 500 lines; a silent decline stays silent | P1.5 S02–S06; D-254; A-3, A-8 | One slice over the limit; freeing declined slots; accepting expired requests |
| D-283 | 2026-11-08 | P1.5 | **S02 approved.** The founder approved PP1.5-S02 (connection request writes) and its six error messages as listed, with its changes from the plan: the recipient check is done in the network module (active account, live profile) instead of `canViewProfile`, to avoid a profiles↔network import cycle; crossing requests at the same moment end as one accepted connection; the pending-limit message does not name the number. About 520 production lines, slightly over 500; kept as one slice (no split asked for). PR #67 still awaits merge approval. | Public text approved (D-192) | P1.5 S02; D-282 | — |
| D-284 | 2026-11-08 | P1.5 | **A-4 confirmed.** When a block deletes a pending request, it simply disappears from the sender's outgoing list (no stored placeholder showing "Expired"); a block ends every interaction (TRS-02). | No ghost data between blocked people | P1.5 S03; A-4 | Keeping a placeholder |
| D-285 | 2026-11-08 | P1.5 | **S03 approved.** The founder approved PP1.5-S03 (request lists, relationship status, remove connection, request notifications and links) and its one error message ("You aren't connected with this member."), with its changes from the plan: the network notification mappers and link resolvers live in `modules/network/notifications.ts`, called by the module and job lists (no index cycle), registered once; removing a connection publishes no event. About 400 production lines. | Public text approved (D-192) | P1.5 S03; D-282, D-284 | — |
| D-286 | 2026-11-08 | P1.5 | **S04 assumptions confirmed.** **A-5:** a non-connection asking for a member's full connections list gets 403 `CONNECTIONS_LIST_PRIVATE`. **A-6:** a new rate-limit policy `connectionsList`, 60 requests per hour per member, for connections, followers and mutual-connections lists. **A-7:** connection and follower counts leave out people in a block relationship with the profile's owner only, so every viewer sees the same counts. | Lists privacy (your P1.5 decision); anti-scraping | P1.5 S04; A-5, A-6, A-7 | An empty list; 120 per hour; viewer-specific counts |
| D-287 | 2026-11-08 | P1.4 / P1.5 | **PR #67 merged; S04 approved.** The founder asked to merge PR #67 (P1.4 notifications, all 11 checks green): merged as `1381d89`; Manual Deploy needed for migration 0004. The founder then said "continue next slice", recorded as approval of PP1.5-S04 (connections lists, counts, mutual connections, follows, following and followers) and its three error messages ("This member's connections are visible to their connections only.", "This can't be followed yet.", "You can't follow yourself."), with its changes from the plan: the profile visibility rule repeated in the network module (profiles depends on network, so `canViewProfile` can't be imported); follow opt-outs kept with the person when a request row is reused with roles swapped (bug found by the tests); `connectionQuery` exported (block-aware `areConnected`, `connectedIds`); `FollowQuery` waits for its first user (P1.8). About 475 production lines. | Founder request; public text approved (D-192) | P1.4; P1.5 S04; D-286 | — |
| D-288 | 2026-11-08 | P1.5 | **Profile actions split; no Report placeholder.** The web profile actions were estimated at 650–750 lines, over 500 (D-254). **Split:** **S05** = the connect button in every state, the connect dialog with limit messages, remove connection, follow, and the shared "verify your email" prompt (~450); **S06** = the profile More menu with Block and its confirmation, network counts and mutual connections on profiles (~300); the Network page and blocked members become **S07**. **Report:** the More menu has no disabled "Report" item; it is added in P1.11 when reporting works (no dead buttons). | Slices within 500 lines; no dead buttons | P1.5 S05–S07; D-254 | One slice over the limit; a disabled Report item |
| D-289 | 2026-11-08 | P1.5 | **S05 approved.** The founder approved PP1.5-S05 (connect and follow on profiles, verify-email prompt) and its 11 new strings as listed, with its changes from the plan: `requestId` added to the relationship-status answer; approved labels used as written ("Accept"); the verify prompt in `features/auth` with its text in `common`. About 365 production lines. | Public text approved (D-192) | P1.5 S05; D-288 | — |
| D-290 | 2026-11-08 | P1.5 | **S06 approved; "aac".** The founder approved PP1.5-S06 (profile More menu with Block, network counts, mutual connections) and its 11 new strings as listed. About 230 production lines, below the 300 minimum; kept as its own slice (the founder did not ask to fold it into S07). The founder also said that "aac" means "approve and commit". | Public text approved (D-192) | P1.5 S06; D-288 | Folding S06 into S07 |
| D-291 | 2026-11-08 | P1.5 | **Network page split.** The Network page and blocked members were estimated at 600–700 lines, over 500 (D-254). **Split:** **S07** = `/network` with the Connections and Requests tabs (accept, decline, withdraw, send again, remove) and the plan's E2E (A requests, B sees the bell, accepts, both connected) (~400); **S08** = the Following and Followers tabs (follow back, remove follower, block) and Settings → Blocked members with Unblock (~350). | Slices within 500 lines | P1.5 S07, S08; D-254 | One slice over the limit |
| D-292 | 2026-11-09 | P1.5 | **S07 approved ("aac").** The founder approved PP1.5-S07 (Network page: Connections and Requests tabs) and its new strings (tab names, Received and Sent, "Pending · expires {{date}}", Expired, Send again, and the empty Sent text). The "Find people" empty-state action waits for search (P1.9). About 365 production lines. | Public text approved (D-192) | P1.5 S07; D-291 | — |
| D-293 | 2026-11-09 | P1.5 | **S08 approved ("aac"); P1.5 complete in code.** The founder approved PP1.5-S08 (Following and Followers tabs, Settings → Blocked members) and its strings as listed, with its changes from the plan: "Remove follower" acts at once without a confirmation (silent; the person can follow again); the Following tab lists people only until P1.6; the More menu takes extra items and can stay on the page after blocking. About 300 production lines. | Public text approved (D-192) | P1.5 S08; D-291 | A confirmation for Remove follower |
| D-294 | 2026-11-10 | P1.4 / P1.5 | **P1.4 and P1.5 merged and live.** The founder ran Manual Deploy for P1.4 (health checked: `1381d89`, db and redis ok), approved merging PR #68 (P1.5, all 11 checks green; merged as `9cefaa9`, CI on `main` green, merged branches deleted) and ran Manual Deploy again; health checked: `9cefaa9`, db and redis ok. Migration 0005 is inferred applied: the hosted start applies pending migrations and exits without serving if one fails (`start-release.mjs`); the live database is closed to outside access, so the founder can confirm in the Render deploy log ("Applying migration `0005_p1_5_network`"). | Verified claims only | P1.4, P1.5; D-271 | — |
| D-295 | 2026-11-10 | P1.6 | **P1.6 sizing, IP placeholder and assumptions.** (1) **Sizing:** keep the 8-slice plan; each slice is re-estimated when it starts and split if over 500 lines (expected total about 4,500 lines, 10–11 slices). (2) **IP notice:** build the publish flow on the placeholder IP notice (version 0); acknowledgements record version 0; when counsel's text is published as a new version, owners are asked again at their next visibility change (D-d); public publishing stays effectively off until then, like public sign-up (D-245). The IP guidance document does not exist yet (G-6). (3) **A-2:** impact tags ≤ 5, skills needed ≤ 20, support needed ≤ 11. (4) **A-8:** macro-enabled Office files (.docm, .xlsm, .pptm) refused; documents always served as downloads (`Content-Disposition: attachment`). (5) **A-1:** project URLs `/projects/<id>`, slugs possible later without breaking ID links. (6) **A-3:** section versions in one JSON field read and written whole under a row lock. Also: P1.5 did not add a `ProjectVisibilityQuery`; project follows answer 422 until P1.6 adds it. | Slices within 500 lines; legal text before public publishing | P1.6; D-254, D-245, D-d, A-1, A-2, A-3, A-8 | Re-planning all slices now; waiting for the real IP text; tighter caps; allowing macros; slugs now; one column per section |
| D-296 | 2026-11-10 | P1.6 | **S01 split.** P1.6-S01 re-estimated at about 630 lines, over 500 (D-254, D-295). **Split:** **S01** = the four project vocabularies (labels approved in D-220), `limits.project` and the shared contracts and DTOs (~320); **S02** = migration `p1_6_projects` (7 tables), the visibility policy, publish and IP rules, file rules and the DTO allow-list, with tests (~320). The plan's S02–S08 become S03–S09. No new labels in S01 except the stage disclaimer. | Slices within 500 lines | P1.6 S01, S02; D-254, D-295 | One slice over the limit |
| D-297 | 2026-11-10 | P1.6 | **S01 approved.** The founder replied "Acc" (read as "aac") to approve PP1.6-S01 (project vocabularies, limits, shared contracts) and its one new string, the stage disclaimer "Stage as described by the team. AyoungVest doesn't check it." About 280 production lines, slightly below 300 (the split, D-296). | Public text approved (D-192) | P1.6 S01; D-296 | — |
| D-298 | 2026-11-10 | P1.6 | **S02 approved ("aac").** The founder approved PP1.6-S02 (migration `0006_p1_6_projects` with eight tables; the who-sees-what policy, publish and IP rules, file rules and the badge/investment guard), with its changes from the plan: eight tables; `project_skills` keeps a position; documents are PDF and Office Open XML; the module joins the HTTP list when it has routes (S03). No new strings. About 310 production lines. | — | P1.6 S02; D-296 | — |
| D-299 | 2026-11-10 | P1.6 | **Authoring API split; A-5 and A-6 confirmed.** The plan's S02 (authoring API) re-estimated at about 700 lines, over 500 (D-254). **Split:** **S03** = create a draft, read with the right view per viewer (identical visitor 404, `noindex`), My projects, `ProjectVisibilityQuery`, project follows switched on (~380); **S04** = per-section saves with the version check and 409 conflicts, the revision log, the project followers list (~400). The plan's S03–S08 become S05–S10. **A-5:** the server always loads by id and evaluates the policy, then sends one constant 404 for every hidden case. **A-6:** a revision on checkpoints (manual save, section blur, route leave, publish), and on an autosave only when that editor's last revision of that section is over 10 minutes old. | Slices within 500 lines; no timing hints; a moderate history | P1.6 S03, S04; D-254, A-5, A-6 | One slice over the limit; early returns; a revision per save |
| D-300 | 2026-11-10 | P1.6 | **S03 approved ("aac").** The founder approved PP1.6-S03 (create a draft, read with the right view, My projects, `ProjectVisibilityQuery`, project follows) and its two error messages ("We couldn't find this project.", "This project is private."), with its changes from the plan: the summary answer carries location, support needed and owner name (moved in the shared types); `followersCount` not kept yet (counted live in S04); project follows through a follow-target registry in the network module. About 415 production lines. | Public text approved (D-192) | P1.6 S03; D-299 | — |
| D-301 | 2026-11-10 | P1.6 | **S04 approved ("Acc").** The founder approved PP1.6-S04 (section saves with version checks and 409 conflicts, the history rule, the project followers list) and its two messages ("Someone else saved this section while you were editing. Review both versions to keep your changes.", "This project is archived, so it can't be changed."). The network followers query now takes a target type (`followQuery`). About 390 production lines. | Public text approved (D-192) | P1.6 S04; D-299 | — |
| D-302 | 2026-11-10 | P1.6 | **Publishing split; A-4 and A-7 confirmed.** The plan's S03 (publishing and lifecycle API) re-estimated at about 650 lines, over 500 (D-254). **Split:** **S05** = publish (required level, IP notice acceptance recorded with the notice version), change visibility, unpublish (~350); **S06** = archive/unarchive, delete with typed confirmation, restore within 30 days, the nightly purge job, team notifications for archive/delete/restore (~350). The plan's S04–S08 become S07–S11. **A-4:** unpublishing returns the project to a private draft but keeps its level as the default for the next publish (the dialog still requires confirming a level). **A-7:** the three team notification types and handlers are built now (everyone on the team except the actor), tested with seeded members, though the team is only the owner until P1.7. | Slices within 500 lines | P1.6 S05, S06; D-254, A-4, A-7 | One slice over the limit; forgetting the level; waiting for P1.7 |
| D-303 | 2026-11-10 | P1.6 | **S05 approved ("acc").** The founder approved PP1.6-S05 (publish with a required level and the IP notice acceptance recorded per version, visibility changes, unpublish keeping the level) and its five messages ("Fill in the title, summary, type, stage and main sector before publishing.", "Choose who can see your project.", "Please read and accept the IP notice to publish at this level.", "This project is already published.", "Publish the project first."). The identity module exports `currentLegalVersion`. About 280 production lines, slightly below 300. | Public text approved (D-192) | P1.6 S05; D-302 | — |
| D-304 | 2026-11-10 | P1.6 | **S06 approved ("aac").** The founder approved PP1.6-S06 (archive and unarchive of published projects, delete with the title typed exactly, restore within `PROJECT_RESTORE_DAYS` (30), the nightly purge with files and follows and a moderation-hold stub until P1.11, team notifications except the actor) and its five texts ("{{actor}} archived {{target}}.", "{{actor}} deleted a project you’re on. It can be restored for 30 days.", "{{actor}} restored {{target}}.", "Type the project title exactly as shown to confirm.", "This project was deleted more than 30 days ago and can’t be restored."). About 300 production lines. | Public text approved (D-192) | P1.6 S06; D-302 | — |
| D-305 | 2026-11-10 | P1.6 | **Media slice split; A-9, A-10 confirmed; placeholder preview image.** The plan's media and previews slice (~350) re-estimated at about 500 lines (Office files are checked by reading the zip directly; no zip library). Split: S07 media API (uploads, file checks, image re-encode, delete, order, cover, 10-minute signed links, ~330) and S08 link previews (meta, OG-image redirect, cache invalidation, edge tags, ~180); P1.6 has 12 slices. A-9 (preview labels in English for scrapers) and A-10 (stable `/projects/:id/og-image` redirect) confirmed. `og-default.png` is a plain brand-colour placeholder without text, replaced in PM0.4-S08. | Founder answers | P1.6 S07, S08; D-254 | — |
| D-306 | 2026-11-10 | P1.6 | **S07 approved ("aac").** The founder approved PP1.6-S07 (project files: 10 images re-encoded to WebP within 1600 px without EXIF, 3 documents checked by their contents with macros refused, order, cover, delete, 10-minute links after the project's check; upload file names read as UTF-8) and its two messages ("This project already has the most files allowed: 10 images and 3 documents.", "We couldn’t find this file."). About 490 production lines, above the ~330 estimate, within 500. Actions minutes could not be checked (the gh login lacks the `user` scope); the founder was told how to grant it. | Public text approved (D-192) | P1.6 S07; D-305 | — |
| D-307 | 2026-11-10 | P1.6 | **S08 approved ("aac").** The founder approved PP1.6-S08 (project link previews: meta for published Public summary projects with English labels, one generic answer otherwise, 5-minute cache cleared by outbox handlers, the stable `/projects/:id/og-image` redirect, edge tags on `/projects/:id`, plain green `og-default.png` placeholder) and the preview text pattern (title "{project title} — AyoungVest", description "{summary} ({main sector}, {stage})"). About 190 production lines (the smaller half of the D-305 split). The link-debugger check waits for web hosting (D-156, D-200). | Public text approved (D-192) | P1.6 S08; D-305 | — |
| D-308 | 2026-11-10 | P1.6 | **Form slice split in two.** The plan's create and edit form slice (~420) re-estimated at about 900 lines (from the P1.3 profile editor). Split: S09 `/projects/new`, the edit page shell, the Basics section (stage with its disclaimer, primary and extra sectors), API hooks and routes (~450); S10 the Details, Location, Support and impact tags, Skills and Links sections (~420). P1.6 has 13 slices. | Founder answer | P1.6 S09, S10; D-254 | — |
| D-309 | 2026-11-10 | P1.6 | **S09 approved ("aac").** The founder approved PP1.6-S09 (`/projects/new` with the five required fields and the verify prompt; `/projects/:id/edit` with the status badge, read-only when archived, not found for outsiders, and the Basics section with up to 2 other sectors) and its texts: the create intro ("Your idea doesn’t need to be perfect to get started. Fill in these five fields to save a private draft. You can add the rest and publish later."), the labels Project name, One-line summary, Type of project, Stage, Main sector, Other sectors (up to {{count}}), the prompts Choose a type, Choose a stage, Choose a sector, "Choose each sector only once.", Basics, "Changes saved.", and the badges Draft, Published, Archived. About 470 production lines. The en-XA overflow check moves to S10's screenshots. | Public text approved (D-192) | P1.6 S09; D-308 | — |
| D-310 | 2026-11-10 | P1.6 | **S10 approved ("aac").** The founder approved PP1.6-S10 (the Details, Location, Support and impact, Skills and Links sections, each saved on its own; the shared section form; en-XA screenshots with no overflow) and its texts: the headings Details, Location, Support and impact, Skills, Links; the labels Problem, Solution, Who it’s for, Evidence so far; "{{used}} of {{max}} characters"; Support needed, Impact goals (up to {{count}}), Skills needed. About 340 net production lines. The duplicate "Links" label (section heading plus the reused editor's label) was not answered and stays as is for now. | Public text approved (D-192) | P1.6 S10; D-308 | — |
| D-311 | 2026-11-10 | P1.6 | **Autosave slice split; idb-keyval approved.** The plan's autosave, conflict and media manager slice (~450) re-estimated at about 650 lines. Split: S11 autosave (30 s, blur, leave), save status, on-device backup with restore prompt, offline retry and the side-by-side conflict review (~400); S12 the media manager (uploads with progress, limits, order, delete, cover, ~280). P1.6 has 14 slices. The founder approved installing `idb-keyval` 6.3.0 (released 2026-07-08, no dependencies, Apache-2.0), pinned exactly in apps/web. | Founder answers | P1.6 S11, S12; D-254 | — |
| D-312 | 2026-11-10 | P1.6 | **S11 approved ("aac").** The founder approved PP1.6-S11 (autosave every 30 s, on leaving a section, the tab or the editor; the device copy with the restore offer; offline status and retry; the side-by-side conflict review; the pinned status line) and its texts: "Saving…", "Saved at {{time}}", the two offline messages, "Some changes couldn’t be saved. Check the highlighted fields.", "Someone else saved a section you’re editing. Choose which version to keep.", the restore offer ("You have changes on this device that weren’t saved. Restore them?", Restore changes, Discard them), the conflict title and text, Your version, Saved version, Keep mine, Keep saved version, Copy my version, "Your version is copied.". About 430 production lines. Three bugs found by the tests were fixed in the slice. | Public text approved (D-192) | P1.6 S11; D-311 | — |
| D-313 | 2026-11-10 | P1.6 | **S12 approved ("aac").** The founder approved PP1.6-S12 (the Images and documents section: counts, thumbnails, uploads one after another with progress, checks before upload, Move up and Move down, Set as cover, delete after a confirmation; read-only when archived) and its texts: Images and documents, the hint ("Images: JPEG, PNG or WebP. Documents: PDF, Word, Excel or PowerPoint. Up to 10 MB each."), Images ({{used}} of {{max}}), Documents ({{used}} of {{max}}), Add images or documents, "Uploading {{name}}: {{percent}}%", "{{count}} file(s) added.", the wrong-type and "This file is too large. Choose one under 10 MB." messages, Cover, Set as cover, "Cover image set.", "Delete this file?", the delete text, Delete file, "File deleted.". About 340 production lines. The shared FILE_TOO_LARGE text ("under 5 MB", for profile photos) is not used for project files. | Public text approved (D-192) | P1.6 S12; D-311 | — |
| D-314 | 2026-11-10 | P1.6 | **Publishing UI split; A-11; IP notice link only.** The plan's publishing and lifecycle UI slice (~400) re-estimated at about 650 lines. Split: S13 the publish dialog (level choice with nothing preselected, IP notice and the required checkbox for Members and Public summary, the verify prompt), changing visibility and unpublish (~380); S14 archive and unarchive, delete by typing the name, restore and My projects (~330); the project page becomes S15 (P1.6 has 15 slices). **A-11:** My projects lives at `/projects/mine`. **IP guidance:** the dialog links only to the existing IP notice (`/legal/ip`, placeholder version 0); the guidance link is added when counsel's document exists (G-6); no placeholder guidance page. | Founder answers | P1.6 S13–S15; D-254, D-295, A-11 | Keep one slice; /profile/projects or /me/projects; a placeholder guidance page |
| D-315 | 2026-11-11 | P1.6 | **S13 approved ("aac").** The founder approved PP1.6-S13 (the publishing bar and dialog: a required level with nothing preselected, the IP notice line and link, the checkbox for Members and Public summary when publishing and only when the server asks when changing, missing fields named, "Verify your email to publish"; Change visibility; Unpublish) and its texts: the dialog titles and line, the four level descriptions, the IP notice line, Read the IP notice, the checkbox and its reminder, Visible to: {{level}}, Change visibility, Unpublish, Verify your email to publish, and the four messages. About 285 production lines. The IP notice line and the checkbox are added to the counsel review list. | Public text approved (D-192) | P1.6 S13; D-314 | — |
| D-316 | 2026-11-11 | P1.6 | **S14 approved ("aac").** The founder approved PP1.6-S14 (Archive and Unarchive, Delete project with the name typed exactly, My projects at `/projects/mine` with Drafts, Published, Archived and Deleted tabs, days left and Restore; `restoreUntil` in `GET /me/projects`) and its texts: Archive, Unarchive, Delete project, Restore, the four messages, the delete dialog title, text and prompt, My projects, the tab names, Updated {{when}}, {{count}} day(s) left to restore, and the four empty-tab texts. About 345 production lines. The question of a menu entry for My projects was not answered; none was added. | Public text approved (D-192) | P1.6 S14; D-314 | — |
| D-317 | 2026-11-11 | P1.6 | **S15 approved ("aac"); P1.6 complete in code.** The founder approved PP1.6-S15 (the project page `/projects/:id`: the visitor summary, one identical sign-in prompt for every hidden or unknown project, "This project is private" for members without access, the full page with details, gallery, downloads, Follow and Edit; `following` in the full answer) and its texts: "Sign in to view this project" with its line, "This project is private" with its line, "Sign in to see the full project, its files and links.", Sectors, Posted by, Impact goals, Images, Documents, Open {{name}}, Image {{number}} of {{total}}, Previous, Next, Download {{name}}. About 475 production lines. All 15 slices are committed on stacked branches up to `slice/pp1.6-s15`; the P1.6 pull request is next (opening and merging asked first). | Public text approved (D-192) | P1.6 S15; D-314 | — |
| D-318 | 2026-11-11 | P1.6 | **P1.6 PR; My projects menu entry; one Links label.** The founder chose: (1) push `slice/pp1.6-s15` and open one pull request for all of P1.6 (no merge without asking; the Actions minutes could not be checked because the gh login lacks the `user` scope); (2) "My projects" (`/projects/mine`) gets an entry in the account menu, above Settings (the question said "next to Profile and Settings", but the account menu has no Profile item; Profile is in the side menu and the More sheet) (answers the open point in D-316); (3) the project editor's Links section hides the shared links editor's own "Links" label through a small option on that editor; profiles stay as they are (answers the open point in D-310). Both changes are built as a small follow-up commit on `slice/pp1.6-s15` before the PR. |
| D-319 | 2026-11-11 | P1.6 | **PR #69 CI fixes (founder replied "resume", read as approval).** First CI run: (1) lint failed on the Prettier check for `LinksEditor.tsx` (the D-318 follow-up; Claude had run ESLint but not `format:check`); reformatted. (2) e2e: the S12 file test failed on both projects with a 500 on upload because the e2e job had no object storage (the integration job starts RustFS; S12 passed locally only because RustFS runs there); the error page also tripped axe `target-size` on one element. Fix: RustFS 1.0.1 as a service container in the e2e job (reached as `rustfs:9000`, same local-only keys as docker-compose) and `tools/ci/ensure-buckets.mjs` (AWS SDK from the API; waits for health, creates both buckets, public-read policy on the public bucket), because the Playwright container has no Docker CLI. Script tested locally on existing and new buckets. (3) The publish test was flaky once on axe `color-contrast` (2 elements, passed on retry); investigate if it repeats. | CI green before merge | PR #69; D-318; ci.yml e2e job | Storage service fails to start in the container job |
| D-320 | 2026-11-11 | P1.6 | **P1.6 merged.** The founder approved the merge ("merge and continue"): PR #69 squash-merged as `d98d03a`; CI on `main` green. Second PR run all green (e2e 146 passed, 0 flaky). Next: the founder's Manual Deploy (D-271; migration `0006_p1_6_projects`), then Claude's health check. The merged `slice/pp1.6-*` branches are deleted. | Founder approval before merge | PR #69; D-271, D-319 | — |
| D-321 | 2026-11-11 | P1.7 | **P1.7 sizing, A-1, A-2, A-5, A-9, A-10.** (1) **Sizing:** as P1.6 (D-295): keep the 7-slice plan; each slice is re-estimated when it starts and split if over 500 lines (expected about 12 slices; P1.6 came out at about twice its plan estimate). (2) **A-1, A-2, A-5, A-9 confirmed as written.** (3) **A-10 changed:** until P1.9 the invite lookup finds any verified member only by an **exact email address**, or by **name among the inviter's own connections**; no name or email prefix search across all members (prevents listing members by typing letters); still rate-limited and block-aware. A-3, A-4, A-6, A-7, A-8 are asked when their slices start. | Enumeration risk R-3 | P1.7 S01, S03 (invite lookup); A-1, A-2, A-5, A-9, A-10 | Prefix search over all verified members (the plan's A-10) |
| D-322 | 2026-11-11 | P1.7 | **S01 approved ("aac"); drafts off profiles; contribution 300.** The founder approved PP1.7-S01 (migration `0007_p1_7_project_teams` with join requests, invitations and ownership offers, each one pending per key; the accepting switch, team cap override and per-member profile hide; the team matrix, cap, join states, blocked-teammate display and time rules; invitee access to "Invited people" projects; `ProjectMembershipQuery`; seven team settings). Changes from the plan approved: one `team-items.ts` for the three state files; actor IDs as plain columns; `unavailable` join state; a full team blocks new requests. Answers: **profiles list published and archived projects only, drafts left out even on the member's own view**; **contribution up to 300 characters**. No new strings. About 454 production lines. | — | P1.7 S01; D-321 | Drafts on the own profile view; another contribution limit |
| D-323 | 2026-11-11 | P1.7 | **Join-request slice split; A-3 confirmed.** The plan's S02 (~385) re-estimated at about 700 lines, over 500 (D-254, D-321). Split: **S02** = ask to join, list (pending and history), accept within the team cap, decline (neutral, optional note, 30-day wait), withdraw, and the notifications `project.join_requested`, `project.join_accepted`, `project.join_declined` (~420); **S03** = the "Accepting join requests" switch (close or keep pending, revision recorded), closing pending requests on archive and delete, the daily job (owner reminder 3 days before, expiry notice, 90-day cleanup) and `project.join_request_closed`, `project.join_request_expiring`, `project.join_request_expired` (~300). The plan's S03–S07 become S04–S08. **A-3 confirmed:** an admin in a block with the requester neither sees nor is notified about the request; the owner and other admins decide; only a block with the owner closes it. | Slices within 500 lines | P1.7 S02, S03; D-254, D-321, A-3 | One slice over the limit; admins seeing every request |
| D-324 | 2026-11-11 | P1.7 | **Join requests split again.** S02 as built came out at about 647 production lines (estimate ~420, D-323), over 500. Split: **S02** = ask to join (all checks, one pending, cooldown and cap answers), withdraw, the Join button state `GET /projects/:id/my-join-status` (A-9) and the `project.join_requested` notice with its retraction (~330); **S03** = the requests list and 90-day history, accept within the cap, decline with the optional note and 30-day wait, `project.join_accepted` and `project.join_declined` (~320). The D-323 S03 (switch, closures, daily job) becomes **S04**; the plan's S03–S07 become S05–S09. | Slices within 500 lines | P1.7 S02–S04; D-254, D-323 | One slice of ~650 lines |
| D-325 | 2026-11-11 | P1.7 | **S02 approved ("aac").** The founder approved PP1.7-S02 (ask to join with all checks under the project lock, withdraw, `GET /projects/:id/my-join-status`, the `project.join_requested` notice to the owner and admins except an admin in a block with the requester, retracted on withdrawal) and its texts: "You’re already on this team.", "You’ve already asked to join this project. The team will answer soon.", "This project isn’t accepting join requests right now.", "You can ask to join this project again after {{date}}.", "This team has reached the maximum of {{cap}} members.", "We couldn’t find this join request.". About 399 production lines. | Public text approved (D-192) | P1.7 S02; D-324 | — |
| D-326 | 2026-11-11 | P1.7 | **S03 approved ("aac").** The founder approved PP1.7-S03 (the requests list and 90-day history with A-3 filtering, accept within the cap as `member` with the requested role, the neutral decline with the optional note, `project.join_accepted` and `project.join_declined` to the requester with no actor, the deciders' notices marked read) and the text "Your request to join {{target}} wasn’t accepted this time." ("You were accepted into {{target}}." from P1.4 now in use). About 255 production lines, below 300 (the smaller half of D-324). | Public text approved (D-192) | P1.7 S03; D-324 | — |
| D-327 | 2026-11-11 | P1.7 | **S04 approved ("aac").** The founder approved PP1.7-S04 (`PUT /projects/:id/accepting-join-requests` with keep by default or close, recorded as a `team_settings` revision; pending requests closed on archive and delete; the daily job `teams.join-requests-maintenance` at 06:15 UTC with one owner/admin reminder 3 days before expiry, one expiry notice to the requester with the key released, and the 90-day cleanup) and its texts: "{{target}} is no longer accepting join requests, so your request was closed.", "{{actor}}’s request to join {{target}} expires in 3 days.", "Your request to join {{target}} expired with no response.". The reminder text names 3 days and must change with `JOIN_EXPIRY_REMINDER_DAYS`. About 324 production lines. One web unit test ("needs all five fields…") failed once in a full run and passed on reruns: a timing flake, cause not found. | Public text approved (D-192) | P1.7 S04; D-323, D-324 | — |
| D-328 | 2026-11-11 | P1.7 | **S05 kept as one slice; A-4 and A-6 confirmed.** S05 (the plan's S03, invitations and team membership, ~420) re-estimated at about 800 lines with the invite lookup (D-321), audit records and invitation expiry. The founder chose to **keep it as one slice** (an exception to the 500-line limit, D-254). **A-4 confirmed:** declining an invitation notifies nobody; the team sees "Declined" in its list. **A-6 confirmed:** inviting someone with a pending join request to the same project is refused (409) with a hint to accept their request instead. | Founder answers | P1.7 S05; D-254, A-4, A-6 | Splitting S05 in two |
| D-329 | 2026-11-11 | P1.7 | **S05 approved ("aac").** The founder approved PP1.7-S05 (invitations with the owner-only admin rule, cap, A-4 quiet decline, A-6 refusal, revoke, 30-day expiry with one notice; the invite lookup by exact email or own connections, rate-limited `inviteLookup` **30 per hour per member**; the members list with the blocked-teammate rule; permission, step down, role title and own contribution; remove and leave; audit entries with role `member` (A-5) and `team` revisions) and its texts: "This person already has an invitation to this project.", "This person is already on the team.", "This person already asked to join. Accept their request instead.", "We couldn’t find this invitation.", "We couldn’t find this team member.", "As the owner, you need to hand over ownership before you can leave.", "{{actor}} removed you from the team of {{target}}.", "{{actor}} changed your permission on {{target}}.", "Your invitation to join {{target}} expired.". About 972 production lines (over the ~800 accepted in D-328). | Public text approved (D-192) | P1.7 S05; D-321, D-328 | — |
| D-330 | 2026-11-11 | P1.7 | **Ownership/blocks/profiles slice split; A-7, A-8 confirmed.** The plan's S04 (~310) re-estimated at about 600–650 lines. Split: **S06** = ownership offers (offer with re-authentication, cancel, accept with re-authentication, decline, 14-day expiry in the daily job) and the system handover for account deletion (`systemTransferOnAccountDeletion`, invoked by P1.12) (~350); **S07** = block handling inside teams (silent closures; membership untouched), the platform admin's team cap `PUT /admin/projects/:id/team-cap`, profile projects and the "hide from my profile" switch (~300). The web slices (plan S05–S07) become S08–S10. **A-7 confirmed:** accepting an offer also needs recent re-authentication. **A-8 confirmed:** the team-cap override is API-only for now. | Slices within 500 lines | P1.7 S06, S07; D-254, A-7, A-8 | One slice of ~650 lines; a cap screen now |
| D-331 | 2026-11-11 | P1.7 | **S06 approved ("aac"); drafts on account deletion left to P1.12.** The founder approved PP1.7-S06 (ownership offers with re-authentication on both sides, one open offer, cancel, decline, silent cancellation when the recipient leaves, 14-day expiry with both told, audited transfer with the old owner as admin; `systemTransferOnAccountDeletion` for P1.12) and its texts: "You’ve already offered ownership of this project. Cancel that offer to make a new one.", "We couldn’t find this ownership offer.", "Ownership can only go to a team member with a confirmed email address.", "{{actor}} offered you ownership of {{target}}.", "{{actor}} accepted ownership of {{target}}. You’re now an admin.", "{{actor}} declined ownership of {{target}}.", "The ownership offer for {{target}} expired without an answer.". **A draft with no admin when its owner's account is deleted is decided in P1.12** (left unchanged until then). About 572 production lines (over 500). | Public text approved (D-192) | P1.7 S06; D-330; P1.12 | — |
| D-332 | 2026-11-11 | P1.7 | **S07 approved ("aac"); P1.7 API complete.** The founder approved PP1.7-S07 (silent closures on a block: the blocked person's join requests on the blocker's projects, invitations and ownership offers between the two, membership untouched; `PUT /admin/projects/:id/team-cap` with a reason, audited, API only; `GET /profiles/:userId/projects` as a separate endpoint behind the profile's own check; `PUT /me/projects/:id/profile-visibility`) and the test-only fix for the flaky P1.6 web test (the wait for the lazy editor raised from 1 s to 15 s). No new strings. About 301 production lines. Next: the web slices S08–S10. | — | P1.7 S07; D-330 | Profile projects as a field of the profile answer |
| D-333 | 2026-11-11 | P1.7 | **S08 approved ("aac"); Follow as outline; join notices below the summary.** The founder approved PP1.7-S08 (Request to join with its dialog and states, the team page `/projects/:id/team` with the accepting switch and the requests panel; `myPermission`, `acceptingJoinRequests` and section versions for every teammate who may edit; numeric error details in messages; the P1.4 bell accessibility fix) and its texts (Request to join, Request to join {{name}}, Your role, the role hint, Message (optional), "Your request is waiting for an answer.", "You can ask to join again after {{date}}.", "Note from the team: {{note}}", "Not accepting requests right now", "This team is full right now.", Team, "Team: {{name}}", Join requests, Waiting for an answer, Answered and expired, the two empty texts, "Expires {{date}}", the five statuses, the decline dialog title, line, Note (optional), "Keep it short and polite.", and the switch texts: Accepting join requests, Stop accepting join requests?, its line, Keep reviewing them, Close them, the support suggestion, Edit project, Stop accepting). Answers: **Follow is an outline button** (Request to join stays the main one); **the wait after a decline, the team's note, "not accepting" and "full" show in a box below the project summary**, not in the header. The join E2E allows 90 s per test (two windows, many steps; 30 s was hit under load). About 650 production lines (over 500). | Public text approved (D-192) | P1.7 S08; D-330 | Both buttons filled; notices in the header |
| D-334 | 2026-11-11 | P1.7 | **Web team slices: three; NDA tip links to the IP notice.** The plan's web team management (S06, ~420) re-estimated at about 800 lines. The remaining web work is built as **S09** = the Members tab on `/projects/:id/team` (roles, change permission and role title, remove, leave, step down; the page opens to every teammate, Invitations and Join requests stay for owners and admins) (~350); **S10** = the invite dialog (exact email or own connections, D-321; permission choice with Admin for the owner only; the NDA tip on "Invited people" projects), pending invitations with Revoke, and the owner's ownership offer with re-authentication and its banner (~450); **S11** = the team on the project page, the Invitations inbox (invitations and ownership offers), profile projects with the hide switch (the plan's S07, ~400). P1.7 has 11 slices. **NDA tip:** links to the IP notice `/legal/ip` (placeholder version, like D-314) until counsel's IP guidance exists (G-6). | Slices near 500 lines | P1.7 S09–S11; D-254, D-314, D-321 | Two slices over 500; no link |
| D-335 | 2026-11-11 | P1.7 | **S09 approved ("aac").** The founder approved PP1.7-S09 (the team page open to every teammate on the Members tab, Join requests for owners and admins; permission badges; Change role with descriptions, Remove from team, Edit my role, Step down as admin, Leave team, the owner's hand-over message; the blocked-teammate display) and its texts: Members, Owner, Admin, Editor, Member and their three descriptions, (you), A team member, The project owner, "Joined {{date}}", Change role, "Change {{name}}’s role", Role, Step down as admin, Edit my role, Your role on this team, "Shown on the team list and on your profile.", What you contribute, Remove from team, "Remove {{name}} from the team?", its line, Leave team, "Leave {{name}}?", its line. About 479 production lines. | Public text approved (D-192) | P1.7 S09; D-334 | — |
| D-336 | 2026-11-11 | P1.7 | **S10 approved ("aac").** The founder approved PP1.7-S10 (the Invitations tab with the invite dialog: one field for a full email or a name among your connections, permission with Admin for the owner only, optional role, the NDA tip on "Invited people" projects linking to the IP notice; pending invitations with Revoke and the 90-day history; the owner's Offer ownership with the password prompt and the open-offer banner with Cancel offer) and its texts (Invitations, Invite member, Email address or name and its hint, Find, "Type at least 2 characters.", the nobody-found line, Already on the team, Already invited, Choose, "Inviting {{name}}.", Choose someone else, Role (optional), Send invitation, the NDA tip, the list headings and empty text, Revoke invitation, Accepted, Declined, Revoked, Expired, Offer ownership, "Offer ownership to {{name}}?", its line, the banner line, Cancel offer). **Counsel review list:** the NDA tip joins the publish dialog's IP line (D-315). About 511 production lines. | Public text approved (D-192) | P1.7 S10; D-315, D-334 | — |
| D-337 | 2026-11-11 | P1.7 | **S11 approved ("aac"); P1.7 complete in code; Invitations in the account menu; open the PR.** The founder approved PP1.7-S11 (the Team section on the project page; `/invitations` with ownership offers and invitations to join a team; the Projects section of profiles with "Hidden from your profile" and "Show on my profile") and its texts: "No projects to show yet.", "Projects you create or join appear here.", Hidden from your profile, Show on my profile, Invitations, Ownership offers, Invitations to join a team, "No invitations right now.", "You’re invited to join {{project}} as {{permission}}.", View project, "{{name}} offered you ownership of {{project}}.", its line, Accept ownership. Answers: **"Invitations" goes in the account menu** after My projects; **when every suite passes, push `slice/pp1.7-s11` and open one P1.7 pull request** (no merge without asking). About 349 production lines (plus the menu entry). | Public text approved (D-192) | P1.7 S11; D-334 | Notifications-only access to /invitations |
| D-338 | 2026-11-11 | P1.6, P1.7 | **P1.6 live; P1.7 PR; start P1.8.** The founder reported the P1.6 Manual Deploy done and live. Claude's checks: `GET /api/v1/health` `db: ok`, `redis: ok` on `d98d03a`; `GET /api/v1/projects/<unknown id>` answers 404 `PROJECT_NOT_FOUND` (the projects table is read). Before the P1.7 PR, locally: integration 387/387; full browser suite 147 passed, 9 failed: the known PWA check twice and 7 admin-console tests on desktop, which also fail on the P1.6 `main` code in the same local test database (local state, not P1.7 code; CI starts from a fresh database). The founder asked to continue with P1.7 and start the next phase (P1.8). | — | P1.6, P1.7, P1.8; D-271, D-337 | — |
| D-339 | 2026-11-11 | P1.8 | **P1.8 sizing; A-1 to A-8 confirmed.** (1) **Sizing:** as P1.6 and P1.7 (D-295, D-321): keep the 9-slice plan; each slice is re-estimated when it starts and split if over 500 lines, the founder deciding each split (expected about 16–18 slices). (2) **A-1 to A-8 confirmed as written:** visitors on a post link get the sign-in prompt; a post needs at least 1 character of text; an update shows the author's current team role ("former team member" after leaving); the remover's "also report" checkbox is shown disabled until P1.11; likers lists rate-limited 60/h per user; replies notify the parent comment's author and mentioned people, not the post author again; project updates only for viewers with full project access; the 30-day purge of deleted content belongs to P1.12's retention job. Built on the P1.7 branch (stacked) until PR #70 merges. | Founder answers | P1.8; D-254 | Re-planning all slices now |
| D-340 | 2026-11-11 | P1.8 | **S01 split; post categories confirmed.** The plan's S01 (~470) re-estimated at about 750 lines. Split: **S01** = post categories, limits and settings, shared contracts, the mention helper (Ethiopic names included) and the link checker (~350); **S02** = migration `p1_8_content` (posts, media, links, project updates, comments, likes, mentions, content revisions, featured projects) and the view/edit/delete rules (~400). The plan's S02–S09 become S03–S10. **Post categories (NET-14; the open M0.4-S12 item):** the plan's 8: `progress` Progress update, `question` Question, `insight` Insight, `event` Event, `resource` Resource, `opportunity_tip` Opportunity tip, `milestone` Milestone, `call_for_collaboration` Call for collaboration. | Slices within 500 lines; categories needed by S01 | P1.8 S01, S02; M0.4-S12; D-254 | One slice of ~750; a shorter list |
| D-341 | 2026-11-12 | P1.7 | **P1.7 merged.** PR #70 passed every CI check (build, unit, integration, e2e, lint, typecheck, size, depcruise, gitleaks); the founder approved the merge; squash-merged as `fa607d1`. Next: CI on `main`, then the founder's Manual Deploy on Render (migration 0007) and Claude's health check. P1.8 continues on its stacked branch. | Founder approval | P1.7; D-271, D-337 | Leave open |
| D-342 | 2026-11-12 | P1.8 | **S01 committed; P1.7 deploying.** CI on `main` passed for the P1.7 merge (all jobs). The founder said "I am deploying manually and continue the next work": taken as approval to commit PP1.8-S01 (post categories with the D-340 labels, `limits.content`, mention and retention settings, the mention helper, the link checker, the shared post/update/comment rules and types; no new public text; about 245 production lines) and to start S02. Deleting the merged P1.6 and P1.7 branches was not answered; none deleted. | Founder message | P1.8 S01, S02; P1.7; D-271, D-340 | — |
| D-343 | 2026-11-12 | P1.7, P1.8 | **P1.7 live; local test database rebuilt.** The founder ran the P1.7 Manual Deploy. Claude's checks: `GET /api/v1/health` `db: ok`, `redis: ok` on `fa607d1`; `GET /api/v1/me/invitations` answers 401 (the P1.7 route exists). Migration 0007 is inferred applied (the server starts only after migrations). During PP1.8-S02 the new migration 0008 was first generated with `feature_opt_out` on `profiles` instead of `projects` (a wrong text match in Claude's edit, caught by the new schema test); the founder approved rebuilding the **local** test database ("Yes, rebuild the local test database"); `db:reset:test` then `db:roles:test`; no drift. Production and the dev database were not touched. | Founder approval | P1.7; P1.8 S02; D-271 | Repair the test database by hand |
| D-344 | 2026-11-12 | P1.7, P1.8 | **S02 approved ("aac"); failed manual redeploy under review.** The founder approved PP1.8-S02 (migration `0008_p1_8_content` and the content rules; about 225 production lines; no public text). **Render:** the automatic deploy of `fa607d1` (P1.7) is Live (health `db: ok`, `redis: ok` on `fa607d1` at 01:17 UTC); the founder's manual redeploy of the same commit failed after 18 min 57 s. Claude's assessment without Render log access: the timing matches Render's 15-minute start-up limit plus the build; a migration lock is unlikely (no pending migrations; a migration failure exits within seconds); most likely the manual deploy overlapped the automatic one (`autoDeployTrigger: checksPass` now works since CI on `main` passes), and two API copies on the free plan ran out of memory or Redis connections. **Pending:** the founder checks the failed deploy's log for the listed lines and the two deploys' start times. **Proposed, not yet confirmed:** stop manual deploys after merges (D-271 obsolete); Claude watches CI on `main` and checks that the automatic deploy is Live. No Render setting changed. | Founder approval; open question | P1.8 S02; D-271 | — |
| D-345 | 2026-11-12 | P1.8 | **Posts API split.** The plan's posts API slice (~470) re-estimated at about 750 lines. Split: **S03** = image upload, create, read, edit (earlier version kept, "Edited"), delete, links, mentions with the caps and the downgraded counts, events (~470); **S04** = moderators reading earlier versions (audited), freezing versions as evidence, the daily cleanup jobs (unattached images, expired versions) and mention notifications (~280). The plan's later slices shift by one. | Founder answer | P1.8 S03, S04; D-254 | One slice of ~750 |
| D-346 | 2026-11-12 | P1.8 | **S03 committed as one despite the size.** PP1.8-S03 (the posts API: image upload, create, read, edit with every version kept, delete, links, mentions with caps, events) came out at about 715 production lines against an estimate of ~470 and the 500 limit. The founder chose "Commit as one, note the overrun". Lesson: estimate repository and service code more generously (formatting spreads them). **Pending approval:** the new message `POST_NOT_FOUND` "We couldn’t find this post." (D-192). | Founder answer | P1.8 S03; D-254 | Two commits; trimming first |
| D-347 | 2026-11-12 | P1.7 | **Deploy reported successful.** The founder: "the deploy is successful and continue". Claude's check: health `db: ok`, `redis: ok` on `fa607d1`. The cause of the earlier failed manual redeploy (D-344) stays unconfirmed: the log lines were not checked; the proposal to stop manual deploys after merges stays open. | Founder report | P1.7; D-344 | — |
| D-348 | 2026-11-12 | P1.8 | **S04 approved ("aac").** The founder approved PP1.8-S04 (moderators read earlier versions, each read audited; freezing the latest version as evidence; daily cleanup of unused images after 24 h and of versions older than 90 days except frozen ones; mention notifications with a post link resolver). About 280 production lines; no public text. Still open: approval of "We couldn’t find this post." (D-346), stopping manual deploys after merges (D-344), deleting merged P1.6/P1.7 branches. | Founder approval | P1.8 S04; D-345 | — |
| D-349 | 2026-11-12 | P1.8 | **Project updates split.** The plan's updates slice (~300) re-estimated at about 550 lines (repository and formatting counted more generously after S03). Split: **S05** = post, read the log, edit and delete updates, with images, mentions, the author's current role and versions (~380); **S06** = owners and admins removing others' updates (audited, author notified, the "also report" option disabled until P1.11) and the update link resolver (~170). | Founder answer | P1.8 S05, S06; D-254, D-346 | One slice of ~550 |
| D-350 | 2026-11-12 | P1.8 | **S05 approved ("aac"), committed as one despite the size.** The founder approved PP1.8-S05 (project updates: post, log, edit, delete; images, mentions, current role, versions; migration 0009 for update mentions) and the S03 bug fix (text-only edits no longer erase links and images). About 590 net production lines against an estimate of ~380 (second overrun; future API estimates get about half again). **Texts approved** (both were listed in the report answered with "aac"): "We couldn’t find this update." and "We couldn’t find this post." (D-346). | Public text approved (D-192) | P1.8 S05; D-346, D-349 | Trim first |
| D-351 | 2026-11-12 | P1.8 | **S06 approved ("aac").** The founder approved PP1.8-S06 (owners and admins remove others' updates: removed by the team, audited as `content.update.remove`, the author told; mentions in updates notify; the update link resolver) and its text `content.removed_by_owner` "{{actor}} removed your update from {{target}}.". About 75 net production lines. | Public text approved (D-192) | P1.8 S06; D-349 | — |
| D-352 | 2026-11-12 | P1.8 | **Comments and likes split.** The plan's comments and likes slice (~480) re-estimated at about 750 lines (estimates now about half again higher, D-350). Split: **S07** = comments: list with one reply level, write, reply, edit, delete (placeholder), owners' removal (audited, author told), blocked and teammate handling, comment and reply notifications (~480); **S08** = likes and unlikes with counters, the likers list (rate-limited, block-aware) and like notifications (~280). The plan's later slices shift by one. | Founder answer | P1.8 S07, S08; D-254 | Three slices |
| D-353 | 2026-11-12 | P1.8 | **S07 committed as one; smaller API slices; teammates' updates folded.** PP1.8-S07 (comments: list with one reply level, write, reply, edit, delete with placeholders, owners' removal audited and notified, blocks and folded teammates, comment, reply and mention notifications) came out at about 705 lines against ~480. The founder chose "Commit as one; split future API slices smaller": API slices now aim at about 300 by Claude's estimate so they land under 500. **Teammates:** a teammate who blocks (or is blocked by) an update's author sees that update folded behind "Show update" on their own project, like comments, instead of hidden; others still never see it (built with S08). **Pending approval** (D-192): `content.comment_removed` "{{actor}} removed your comment on {{target}}." and "We couldn’t find this comment.". | Founder answers | P1.8 S07, S08; D-254, D-350 | Split S07; keep updates hidden |
| D-354 | 2026-11-12 | P1.8 | **S08 approved ("aac"); S07 texts approved.** The founder approved PP1.8-S08 (likes and unlikes on posts, updates and comments with correct counters, the likers list with the new `likersList` limit, like notifications grouped and withdrawn, teammates' updates folded across a block per D-353; about 270 production lines; no new public text) and the two S07 texts listed in the report: `content.comment_removed` "{{actor}} removed your comment on {{target}}." and "We couldn’t find this comment.". The likers list rows carry name and photo only (connection/follow status left for the UI slice if wanted). | Public text approved (D-192) | P1.8 S07, S08; D-352, D-353 | — |
| D-355 | 2026-11-12 | P1.8 | **Feed slice split in four.** The plan's feed slice re-estimated at about 1,100 lines. Split (each about 300 by estimate, D-353): **S09** home feed (posts by followed people and updates from followed or own projects, newest first, keyset, cached ID lists cleared on follows, connections, blocks, team and visibility changes) ~350; **S10** profile activity and mention suggestions ~280; **S11** empty-feed picks (members and projects sharing your sectors, "Active on AyoungVest" fallback, opportunities port) ~250; **S12** featured projects for admins (pin and unpin audited, owner told, owner opt-out) ~250. The plan's later slices shift by three. | Founder answer | P1.8 S09–S12; D-254, D-353 | Three slices |
| D-356 | 2026-11-12 | P1.8 | **No feed cache for now.** The plan's cached follow lists (`feed:ids:<userId>`, cleared on relationship events) are not built: follows, unfollows and removed connections publish no events, so the cache would lag without about 80 more lines in the network module. The feed builds its lists on each request (3 small indexed queries): always current. Revisit if the feed is slow (P1.14 measures PERF-02); a cache then needs the network events. | Founder answer | P1.8 S09; PERF-02, P1.14 | Cache with network events; 60-second cache |
| D-357 | 2026-11-12 | P1.8 | **S09 approved ("aac").** The founder approved PP1.8-S09 (the home feed: own and followed people's posts, updates from followed or own projects when fully visible, newest first with stable keyset paging, read-time blocks with teammates' updates folded; built fresh on each request per D-356). About 235 production lines; no public text. | Founder approval | P1.8 S09; D-355, D-356 | — |
| D-358 | 2026-11-12 | P1.8 | **S10 approved ("aac"); mention-search limit 300 an hour.** The founder approved PP1.8-S10 (profile activity: posts, updates on fully visible projects and comments on visible targets, newest first, members only, never across a block; @mention suggestions: connections first, prefix in any case and script, never yourself or blocked people, at most 8) and the new `mentionSearch` rate limit of 300 requests an hour per member. About 325 production lines; no public text. | Founder approval | P1.8 S10; D-355; SEC-05 | — |
| D-359 | 2026-11-13 | P1.8 | **S11 approved ("aa", then "aac"); picks built fresh.** The founder approved PP1.8-S11 (empty-feed picks: hidden at 5 follows; up to 5 members and 5 projects sharing a sector or interest, filled with "Active on AyoungVest" ones; never yourself, your own projects, followed ones or anyone in a block; opportunities empty until P1.10) and the change from the plan: picks are built fresh each time instead of cached for 5 minutes. About 200 production lines; no public text. | Founder approval | P1.8 S11; D-355; D-356; NET-06 | — |
| D-360 | 2026-11-13 | P1.8 | **S12 approved ("aac"); featured-project texts approved.** The founder approved PP1.8-S12 (admins pin up to 10 published Public summary projects not opted out, reviewed after 30 days, audited; the owner is notified once by "The AyoungVest team"; owners opt out (unpins) and back in, audited; featured projects first in the picks as their own list) and its texts: notification `project.featured` "The AyoungVest team featured {{target}} for new members."; errors `NOT_FEATURABLE` "Only published projects shown at Public summary level, whose team hasn’t opted out, can be featured." and `FEATURED_FULL` "You can feature up to {{cap}} projects. Unpin one first." Changes from the plan accepted: a separate `featured` list, opt back in, a rare race may reach 11 pins. About 325 production lines. | Founder approval | P1.8 S12; D-355; PRJ-14 | — |
| D-361 | 2026-11-13 | Repo | **Merged P1.6 and P1.7 branches deleted on GitHub.** The founder approved deleting branches fully merged into main, never main or an open branch. The PRs were squash-merged, so each stack was checked by content: the tips of `slice/pp1.6-s15` and `slice/pp1.7-s11` equal the merged heads of #69 and #70, their files are identical to `d98d03a` and `fa607d1`, and every other P1.6/P1.7 branch is inside its stack. 15 branches deleted; local copies and backup bundles remain. | Founder decision | D-344 thread; #69; #70 | — |
| D-362 | 2026-11-13 | Ops | **No manual deploys after merges (replaces D-271).** After each merge Claude watches CI on main, confirms the automatic Render deploy goes Live (`autoDeployTrigger: checksPass`) and checks that the health page shows the new commit. If a deploy fails, Claude explains why in plain language before doing anything. Render settings are changed only with the founder's approval. | Founder decision | D-271; D-344 | — |
| D-363 | 2026-11-13 | P1.8 | **Composer and post card split in two (plan S06).** The plan put the slice at about 470 lines, close to the 500 limit, and earlier slices ran over their estimates. Split into **S13** (composer: category, counter, images, links, @mentions, guidelines link, verify-email prompt; ~260 lines) and **S14** (post card with mentions, link cards and domain warnings, image grid, "Edited" label, plus the edit and delete dialogs; ~230 lines). The founder approves each slice's on-screen text before it merges. Also on 2026-11-13: the Render database recommendation and costs were added to `docs/decisions/hosting-plans.md` §9 (due Monday 2026-11-16). | Founder decision | P1.8 plan S06; D-353 | — |
| D-364 | 2026-11-13 | P1.8 | **S13 approved ("aac"): composer text and size.** The founder approved PP1.8-S13 (the post composer: text with a counter and @mentions, category, up to 4 images, up to 5 links showing their domain, Code of Conduct link, verify-email prompt) and all 28 strings in `packages/shared/locales/en/feed.json` as proposed, and committing it as one slice at about 590 production lines (estimate ~260; over the 500 limit, the composer's form markup). Future web slices are estimated with markup counted in full. | Founder approval | P1.8 S13; D-363; D-216 | — |
| D-365 | 2026-11-13 | P1.8 | **S14 approved ("aac"): post card text.** The founder approved PP1.8-S14 (post card with mention links, link cards with look-alike warnings, image grid, "Edited"; the author's Edit and Delete dialogs; no disabled Report item until P1.11) and its 11 strings under `post` in `feed.json`: "Edited", "Post options", "Image {{number}} of {{total}}", "This address uses letters from another alphabet: {{ascii}}", "(opens in a new tab)", "Edit post", "Post updated", "Delete this post?", "It will disappear from feeds and your profile. This can’t be undone.", "Delete post", "Post deleted". About 410 production lines. The founder will decide the Render database on 2026-11-17 (recommendation in `hosting-plans.md` §9). | Founder approval | P1.8 S14; D-363; D-197 | — |
| D-366 | 2026-11-13 | P1.8 | **Comments and likes UI split in two; no report checkbox yet (plan S07).** Re-estimated at about 650 lines with markup counted in full, so split into **S15** (comments: thread, replies, comment box with mentions, edit, delete, removal by the post author or project team, placeholders, folded comments; ~470) and **S16** (likes: Like button with count, likers list with Connect/Follow; ~180). The remove-comment dialog leaves out the "Also report to moderators" checkbox until P1.11 reporting (no dead controls, D-197). | Founder decision | P1.8 plan S07; D-364 | — |
| D-367 | 2026-11-13 | P1.8 | **S15 approved ("aac"): comments text and size.** The founder approved PP1.8-S15 (comment thread, replies with "View N more replies", in-place editing, delete and removal confirmations, placeholders, folded comments from blocked members, comment box with mentions) and its 22 new `comments.*` strings in `feed.json` as proposed, and committing it as one slice at about 590 lines added (about 560 net; estimate ~470; over the 500 limit). | Founder approval | P1.8 S15; D-366 | — |
| D-368 | 2026-11-13 | P1.8 | **S16 approved ("aac"): likes text.** The founder approved PP1.8-S16 (Like button under posts and comments with an immediate change that goes back on failure; likers list with Connect and Follow where they apply; the likers API now carries `following` and `connected` per row, as A-5 planned) and its 3 strings: "{{formatted}} like", "{{formatted}} likes", "People who liked this". About 230 production lines. | Founder approval | P1.8 S16; D-366; A-5 | — |
| D-369 | 2026-11-13 | P1.8 | **Feed page slice split in two (plan S08).** Re-estimated at about 620 lines with markup counted in full, so split into **S17** (home feed at /home with infinite scroll, skeletons, post and update cards with likes and comments, refresh on return; the post page /posts/:id with the visitor sign-in prompt; ~330) and **S18** (empty-feed picks, the featured criteria page /about/featured, the admin "Featured projects" section; ~330). | Founder decision | P1.8 plan S08; D-353 | — |
| D-370 | 2026-11-13 | P1.8 | **S17 approved ("aac"): home feed and post page text.** The founder approved PP1.8-S17 (/home with the composer and the feed, update cards, comments on demand; /posts/:id with the visitor sign-in prompt; the post time links to its page; controls at least 24px) and its 10 strings: "{{formatted}} comment(s)", "Project update", "Former team member", "An update on {{project}} from a member you blocked", "Show update", "Posts and updates", "Post by {{name}}", "Sign in to see this post", "Posts are shared with AyoungVest members. Sign in to read this one." About 370 production lines. | Founder approval | P1.8 S17; D-369 | — |
| D-371 | 2026-11-13 | P1.8 | **Owner opt-out switch as S19.** The featured opt-out exists only in the API (S12) and the criteria page tells teams they can opt out, so the owner's "Keep out of featured picks" switch in the project editor, with the flag in the project data, is built as **S19** (~90 lines) right after S18 and before the P1.8 PR. Both ship in the same PR, so the page's statement is true at release. | Founder decision | P1.8 S12, S18; PRJ-14 | — |
| D-372 | 2026-11-13 | P1.8 | **S18 approved ("aac"): picks, criteria page and admin featured text.** The founder approved PP1.8-S18 (empty-feed picks on /home; /about/featured; admin "Featured projects" at /admin/featured; no links to search pages that don't exist yet) and its 25 strings as proposed, including the criteria page: "How we choose featured projects"; "New members see a few featured projects to help them get started. The AyoungVest team chooses them by hand."; "We look for project pages that are complete and clear, and for a mix of sectors and stages. Only projects shown at Public summary level can be featured, and a project’s owner can keep it out of featured picks at any time."; "We review each featured project every 30 days and change the selection regularly."; "Being featured is not an endorsement, verification or investment recommendation by AyoungVest." The criteria page is added to the counsel review list (PRJ-14 wording). About 360 production lines; also fixed the S17 `feed.spec.ts` follow check. | Founder approval | P1.8 S18; D-369; D-371; PRJ-14 | — |
| D-373 | 2026-11-13 | P1.8 | **S19 approved ("aac"): owner opt-out switch text.** The founder approved PP1.8-S19 (the owner's "Keep out of featured picks" switch in the project editor; `featureOptOut` in the editors' project data) and its 3 strings: "Keep out of featured picks"; "The AyoungVest team sometimes features projects shown at Public summary level for new members. Turn this on to keep this project out; if it is featured now, it is removed at once."; "How we choose featured projects". Also fixed `join-project.spec.ts` (accept the offer for its own project). Known local issue: Docker Desktop's forwarding of Mailpit port 1025 hangs, so `email.test.ts` fails on this machine until Docker Desktop restarts (CI unaffected). About 65 production lines. | Founder approval | P1.8 S19; D-371; PRJ-14 | — |
| D-374 | 2026-11-13 | P1.8 | **Progress log and Activity tab split in two (plan S09).** Re-estimated at about 485 lines with markup counted in full, so split into **S20** (the project progress log: updates newest first, the update box for owners, admins and editors, edit and delete for authors, removal by owners and admins with the author told, likes and comments; ~340) and **S21** (the profile Activity tab: posts, updates and "commented on …" items newest first; ~150). | Founder decision | P1.8 plan S09; D-364 | — |
| D-375 | 2026-11-16 | P1.8 | **S20 approved ("aac"): progress log text and size.** The founder approved PP1.8-S20 (the project progress log with the update box, the update menu following the team rules, read-only archived logs; image handling shared with the composer) and its 15 `updates.*` strings in `projects.json` as proposed, and committing it as one slice at about 620 lines added (about 510 net; about 100 moved from the composer; estimate ~340; over the 500 limit). The feed E2E now waits for the "Update deleted" message before the accessibility scan. | Founder approval | P1.8 S20; D-374 | — |
| D-376 | 2026-11-16 | P1.8 | **S21 approved ("aac"): Activity tab text; P1.8 complete in code.** The founder approved PP1.8-S21 (the profile Activity tab: posts, updates and comments newest first, approved empty messages, a sign-in line for visitors) and its 3 strings: "Commented on a post", "Commented on a project update", "Sign in to see this member’s activity." About 130 production lines. P1.8 is complete in code (21 slices, stacked up to `slice/pp1.8-s21`); next the P1.8 PR (ask before merging). | Founder approval | P1.8 S21; D-374 | — |
| D-377 | 2026-11-16 | P1.9 | **P1.9 (people and project search) started; A-1–A-5 confirmed.** P1.8 is open as PR #73 (rebased onto main, CI pending). The founder confirmed A-1 (bios not searchable), A-2 (suspended members excluded at query time until P1.11), A-3 ("most followed" refreshed every 5 minutes), A-4 (email-invite attempts logged with a hashed email, 90 days, admins only) and A-5 (people results 20 a page, capped at 500). P1.9 stacks on `slice/pp1.8-s21` and is replayed onto main after #73 merges. Sizing as in P1.8: split above 500; API slices aim at ~300 by estimate (D-353); web slices estimated with markup in full (D-364); re-estimate at each slice start and ask before splitting. | Founder decision | P1.9 slices §10; D-339 | — |
| D-378 | 2026-11-16 | P1.9 | **P1.9-S01 split in two.** Re-estimated at about 650 lines (API slices ran about half again over in P1.8), so: **S01** the index (migration with `pg_trgm` and `search_documents`, Ethiopic-safe normalization, per-audience document builders, upsert/delete, reindex command; ~300) and **S02** sync and safety (event handlers and index jobs, the 5-minute follower-count refresh, tiered search rate limits, the abuse log with hashed IPs, admin list and 90-day purge; ~330). The later plan slices shift by one: people search S03, project search S04, web people search S05, web Marketplace S06. | Founder decision | P1.9 S01; D-377 | — |
| D-379 | 2026-11-16 | P1.8 | **PR #73 e2e fixes approved ("aac").** CI on PR #73 passed every job but e2e: (1) `admin/shell.spec.ts` still expected only Users and Audit log in the admin menu (Featured projects arrived in S18 and that spec wasn't run then); (2) the e2e seed's comment and like notifications pointed at made-up post ids, which P1.8's post link resolver no longer shows. Fixed in `53378ab` on `slice/pp1.8-s21` (test files only): the spec expects Featured projects; the seed creates two real posts of the recipient and the notifications spec opens the post and goes back. Both specs pass locally (12); CI rerunning. | Founder approval | PR #73; D-372; D-354 | — |
| D-380 | 2026-11-16 | P1.9 | **S01 approved ("aac"): the search index.** The founder approved PP1.9-S01: migration `0010_p1_9_search` (`pg_trgm`, `search_documents` with per-audience text, tsvector and trigram GIN indexes; no drift), `normalizeSearchText` in the shared package, the per-audience document builders (visitors match summary fields of public items only; members add problem, solution and target users; bios, evidence and team names never; Invited only, Private, drafts, deleted, hidden, suspended and unverified never), the PostgreSQL store with its MySQL note, and `npm run search:reindex` (resumable, repeatable). Change from the plan: skill keys keep `normalizeSkillName` (search normalization would strip "C++"). About 380 hand-written production lines (estimate ~300). No public text. | Founder approval | P1.9 S01; D-378; A-1 | — |
| D-381 | 2026-11-16 | P1.9 | **S02 approved ("aac"): sync, rate limits, abuse log.** The founder approved PP1.9-S02 (outbox handlers re-index profiles and projects, the new `EmailVerified` event, the 5-minute sort-key refresh, the tiered policies `searchMember` 60/min and 600/h, `searchNewAccount` 20/min and 200/h for accounts under 7 days, `searchVisitor` 20/min and 200/h per IP, 429 `SEARCH_RATE_LIMITED`, the abuse log per account or hashed IP per hour with migration 0011, `GET /admin/search-abuse`, the 90-day purge) and its 3 strings: "You’re searching very quickly. Please wait a moment and try again." and the versions with {{count}} second(s). Changes from the plan accepted: direct re-indexing in outbox handlers; the IP hash uses the rate-limit secret (no new hosted secret). PR #73 is green; merging awaits the founder's separate approval. About 360 production lines. | Founder approval | P1.9 S02; D-378; D-e; D-i | — |
| D-382 | 2026-11-16 | P1.9 | **People search and email invites split in three (plan S02).** Re-estimated at about 620 lines, so: **S03** `GET /search/people` with keyword (full text + trigram, Ethiopic) and every filter, blocks and self excluded, 20 a page capped at 500 (~300); **S04** ordering without a keyword (matched filters, shared sectors, mutual connections, recent activity, daily-stable shuffle), the Connected label and snippets (~160); **S05** the blind email invite with the constant reply, hashed log and 20/day limit, and removal of P1.7's temporary lookup (~160). Later plan slices shift again: project search S06, web people search S07, web Marketplace S08. | Founder decision | P1.9 plan S02; D-378 | — |
| D-383 | 2026-11-16 | P1.9 | **S03 approved ("aac"): people search with keyword and filters.** The founder approved PP1.9-S03: `GET /search/people` for members (visitors 401) behind the tiered limit, keyword as word prefixes plus trigram, every filter (skills, sectors, interests, roles, can help with, looking for, languages with a minimum level, country, city), blocks in both directions and self excluded, eligibility checked at query time, 20 a page and "500+" above 500, cards without email or bio. Also the shared rate-limiter fix: counter names include the rule window (`rl:<policy>:<keyBy>:<windowSec>:`) so two rules with the same key keep separate counters. About 315 production lines; no public text. PR #73 merge still awaits the founder. | Founder approval | P1.9 S03; D-382; A-5 | — |
| D-384 | 2026-11-16 | P1.9 | **S04 approved ("aac"): people ordering and the Connected label; no people snippets.** The founder approved PP1.9-S04: without a keyword, more matched filter values, then shared sectors and interests, then mutual connections, then the day last active, then a daily shuffle among equal scores (md5 of searcher, person and UTC day); with a keyword, best match first; `connected` on each result, connections never left out. Approved change from the plan: no snippets in people results (the card already shows the searched text); snippets stay for project search (S06). About 95 production lines; no public text. | Founder approval | P1.9 S04; D-g; D-382 | — |
| D-385 | 2026-11-16 | P1.9 | **S05 approved ("aac"): blind email invite; the temporary lookup stays until S07.** The founder approved PP1.9-S05: `POST /projects/:id/invitations/by-email` always answers 202 `sent_if_eligible`; the inviter's rights and the project state are checked before any lookup; only an eligible verified member gets the normal invitation; 20 a day per inviter (`emailInvite`); every attempt logged with a hashed email (migration 0012), purged after 90 days (A-4). Approved sequencing change: P1.7's temporary invite lookup is removed in S07 together with the web invite dialog change. About 145 production lines; no new public text. | Founder approval | P1.9 S05; D-d; A-4; D-382 | — |
| D-386 | 2026-11-17 | Ops | **Database moves from Render to Supabase (free plan for now).** A Supabase free project in Frankfurt (eu-central-1). **The database becomes reachable from the internet**, protected by a strong generated password and SSL (Enforce SSL, CA verified). The Data API is turned off (or `public` removed from it) before any data goes in. Fresh build from Prisma migrations plus re-seed (test data only), with one export of the Render database kept. API on the shared pooler in transaction mode (6543, `pgbouncer=true`); migrations on the shared pooler in session mode (5432) as `MIGRATION_DATABASE_URL`; no direct IPv6 host. `app_user` created and R-1 closed. Secrets generated, never in chat, files, Git or screenshots. `render.yaml` stops creating the Render database. Nightly backup under our control. The Render database stays until Supabase is verified; the founder deletes it. The free tier pauses after 7 days of inactivity; Pro (about $25/month) is needed before the pilot. Plan: `docs/runbooks/supabase-move.md`; target 2026-11-21; replaces D-220 point 1. (P1.9 work D-377 to D-385 is on the P1.9 branches and joins main with P1.9.) | Founder decision | D-178; D-189; D-220; D-251; D-267 (R-1); AVL-02 | — |
| D-387 | 2026-11-17 | Ops | **Supabase plan approved; answers.** (1) **No e2e accounts on the live database** (their password is in the repo). A local helper creates a verified account with a password the founder types privately (admin for the founder; the two colleagues later the same way); e2e accounts stay local. (2) **PR order:** merge #73 first if ready by 2026-11-18, else the move first (2026-11-24 is fixed). #73 was green and was squash-merged on 2026-11-17 as `481d02a`. (3) **Backups:** encrypted GitHub Actions files kept 30 days; the encryption key goes in the founder's password manager; one restore tested before 2026-11-21. Remind the founder to remove their IP from the Render database's access list the same day as the export. Change to the plan: no integration suite against Supabase (it empties tables); a read-only smoke check instead. | Founder decision | D-386; D-379 | — |
| D-388 | 2026-11-17 | Ops | **Local PostgreSQL on port 5433.** A Windows PostgreSQL 17 service now runs on 5432 on the development PC; the founder chose not to stop it. Docker's local database moves to host port 5433 (`docker-compose.yml` default, `.env.example`, the local `apps/api/.env` files, `docs/runbooks/local-dev.md`); CI keeps 5432 inside its own containers. Checked: db:roles, migrations, the integration suite (439) and an e2e spec (14) pass on 5433. The ops PR for the Supabase move (D-386, D-387) is opened for CI; merging waits for the founder. | Founder decision | D-386; local-dev runbook | — |
| D-389 | 2026-11-17 | Ops | **Supabase password exposed on screen; secrets helper without the clipboard.** Running `db:remote -- url` twice, pastes ended up as PowerShell commands and the Supabase database password was shown on the founder's screen (not in chat). Likely cause: each hidden prompt opened its own reader, so a paste's extra line break answered the next prompt empty, the helper stopped, and the next paste went to PowerShell. **Response (founder):** reset the Supabase database password. **Change (founder's request):** the `url` task is replaced by `npm.cmd run db:remote -- secrets`: hidden prompts for the session pooler string and the password, a test login, then the backup passphrase twice; it saves `BACKUP_DATABASE_URL` and `BACKUP_PASSPHRASE` with `gh secret set` (values through stdin); nothing printed, nothing on the clipboard. One raw-mode reader for the whole run: extra line breaks ignored, the rest of a multi-line paste dropped, a URL refused at the password prompt and a password refused at the URL prompt (messages never repeat the input), three tries instead of stopping at the first mistake. Claude does not run it and never asks for the password. | Founder decision | D-386, D-387; Security incidents in handoff | — |
| D-390 | 2026-11-18 | Ops | **No export of the Render database; merge and cut-over on 2026-11-19.** The founder asked to skip the safekeeping export (D-386 item 3): the Render database holds test data only and Supabase is built fresh from migrations, so nothing is copied; Claude agreed (an export would also mean opening the Render database to the internet for a day). The rollback stays available as long as the Render database exists (until the founder deletes it, by 2026-11-24). The IP reminder (D-387) falls away. GitHub secrets `BACKUP_DATABASE_URL` and `BACKUP_PASSPHRASE` saved by the founder with `db:remote -- secrets` (GitHub lists them updated 2026-11-18 08:10Z). The founder approved merging PR #74 and the cut-over on 2026-11-19; the merge waits until then so the first nightly backup runs against a migrated database. | Founder decision | D-386, D-387, D-389 | — |
| D-391 | 2026-11-18 | Ops | **Render values through the clipboard, one at a time, then cleared.** The founder keeps the clipboard for Render (no Render CLI or API key on the PC). `db:remote -- roles` now runs the smoke check with the new `app_user` login, then hands over `DATABASE_URL` (`app_user`, transaction pooler) and `MIGRATION_DATABASE_URL` (owner, session pooler) one at a time; after pasting, the founder types `done` (Claude's change to the founder's "press Enter": a bare Enter by mistake would clear the clipboard before pasting, so it is ignored; anything pasted at that prompt is ignored and never shown); the clipboard is then cleared, also on Ctrl+C or an error. On Windows the value is marked so clipboard history and cloud sync don't keep it. Also fixed: the helper's child programs (db-roles, smoke, migrate) get Supabase's CA, so SSL verification works. Cut-over order: migrate, seed, account --admin, roles, then Render deploy; one step at a time, Claude waits for each result. | Founder decision | D-389, D-390 | — |
| D-392 | 2026-11-18 | P1.9 | **S06 approved ("aac"): project search and the Marketplace API.** The founder approved PP1.9-S06: `GET /search/projects` for members and visitors. Visitors: Public summary projects, matched on summary fields only, summary fields only in results (no owner, team, follower count, contacts or snippet). Members: Public summary and Members projects, also matched on problem, solution and target users, never a project whose owner is in a block with them; results add owner name, follower count and a snippet from hidden text. Archived only with Include archived. Filters and sorts as planned (relevance capped at 500). Cards keep hidden text separate from the summary. About 346 code lines (estimate ~330); no public text. Numbering: D-386 to D-391 are on the ops branch (`chore/supabase-db`, PR #74). | Founder approval | P1.9 S06; PRJ-09; PRJ-06 | — |
| D-393 | 2026-11-18 | P1.9 | **Plan S04 (web people search and invite search) split in three.** Re-estimated at about 640–770 lines with markup in full (the plan said ~440 without the temporary-lookup removal moved here by D-385; recent web slices ran about a third over). The founder chose three slices: **S07** people search page (keyword, results, cards, paging, states, rate-limit notice, "Find people" tab, ~385); **S08** filter panel (pickers, language minimum, "Open to co-found", active filter chips, the UC-02 e2e spec, ~280); **S09** invite dialog (real search, blind email invite, removal of P1.7's temporary lookup, ~130 added and ~120 removed). Plan S05 (web Marketplace and admin abuse list) becomes S10. | Founder decision | P1.9; D-385; D-363 | — |
| D-394 | 2026-11-18 | P1.9 | **People search cards link to the profile; no Connect or Follow buttons on the cards.** The search API says only whether someone is connected, not the full connection status the Connect button needs. The founder chose cards with photo, name, headline, place, languages, matched skills and the "Connected" label; the name opens the profile, where Connect and Follow already work (the UC-02 flow: search, open a profile, connect). No API change. | Founder decision | P1.9 S07; NET-09; UC-02 | — |
| D-395 | 2026-11-18 | P1.9 | **S07 approved ("aac"), with its text: the web people search page.** The founder approved PP1.9-S07 and its new strings: "Search people", "Name, skill, role or place", "{{count}} person" / "{{count}} people", "More than 500 people", "Matching skills: {{skills}}", "Pages", "Previous", "Next", "Page {{page}} of {{pages}}". Network › Find people (`?tab=find`): keyword after 300 ms, keyword and page in the URL, cards per D-394, the approved empty state and "Find people" action (D-216), the search rate-limit wording with the wait time, a tab row that scrolls on phones. Changes from the plan: no separate rate-limit notice, no `/search/people` address, the sort menu moves to S10. About 281 lines (estimate ~385). | Founder approval | P1.9 S07; NET-09; D-393; D-394 | — |
| D-396 | 2026-11-18 | P1.9 | **S08 approved ("aac"), with its text: people search filters.** The founder approved PP1.9-S08 and its new strings: "Filters", "Filters ({{count}})", "Choose what the people you find should have in common." (screen readers), "Show results", "Open to co-found", "Minimum level", "Any level", "At least {{level}}", "Remove filter: {{label}}" (screen readers). "Open to co-found" uses a new API option `openToCofound=true` (either tag, FD-5c); the filter panel with the existing pickers, the minimum level only after a language, chips, Clear filters keeping the keyword. The UC-02 e2e spec passes; the e2e seed adds two accounts for it and indexes seeded profiles. 7 e2e tests fail locally on main's code too (admin tests run together, PWA install in a private window); CI is the reference for them. About 417 lines (estimate ~280). | Founder approval | P1.9 S08; NET-09; UC-02; FD-5c; D-393 | — |
| D-397 | 2026-11-18 | P1.9 | **S09 approved ("aac"), with its text: the invite dialog uses people search; the temporary lookup is gone.** The founder approved PP1.9-S09 and its strings: "Search members by name, or use their full email address.", "No members found with that name.", "Inviting {{email}}.", "Invitation sent if this address belongs to an eligible AyoungVest member."; "Already on the team" and "Already invited" removed (the API still refuses duplicates). A name searches all members (NET-09); a full email goes to the blind email invite (S05, D-d), which always answers the same way. P1.7's `/projects/:id/invite-lookup`, its rate limit, service method, repository query and tests are removed (D-321, D-385). Integration 462 of 463 (a Redis timing test passes alone); one e2e test unrelated to the dialog fails only in full local runs. About 144 lines added, 197 removed. | Founder approval | P1.9 S09; NET-09; PRJ-12; D-321; D-385; D-393 | — |
| D-398 | 2026-11-18 | P1.9 | **Plan S05 split in two (founder chose the recommended option).** Re-estimated at about 650 lines with markup counted in full, over the 500 limit. Built as S10 (Marketplace at `/projects`: keyword, project filters, sorts, Include archived, visitor and archived card variants, UC-03 discovery e2e; ~500) and S11 (admin search-abuse list; ~170). The P1.9 PR follows S11. | Founder answer | P1.9 S05; PRJ-09; PRJ-06; D-393 | — |
| D-399 | 2026-11-20 | Ops | **The helper asks only for the password.** Two migrate attempts failed on 2026-11-20 (28P01 password authentication failed; then XX000 "Invalid format for user or db_name", the pasted pooler string reaching Supabase with the wrong user). At the founder's request the Session pooler string is no longer pasted: the project ref and pooler host are not secret, so `db-url.mjs` builds the URLs (`aws-1-eu-central-1.pooler.supabase.com`, owner `postgres.<ref>` on 5432, app `app_user.<ref>` on 6543, database `postgres`). Each task (secrets, migrate, roles, seed, account, smoke) shows host, user and database, goes on only after "yes", then asks for the password alone. All commands run from `D:\ayoung_wt\p12\apps\api` (Claude had given the repository root by mistake). The founder waits before retrying, to avoid a Supabase block. | Founder request | D-386, D-389, D-391 | — |
| D-400 | 2026-11-20 | Ops | **SSL modes said explicitly, per reader.** Steps 2 (migrate, 10 migrations 0000–0009, same as main) and 3 (seed) done on Supabase. pg warned that sslmode=require is treated as verify-full now but will be weaker in pg v9; the founder asked for verify-full explicitly. Done for every URL Node's pg reads (the helper's login check, seed, account, db-roles, and Render's DATABASE_URL), with our Supabase CA through NODE_EXTRA_CA_CERTS. **Not** for Prisma's migration engine (Render's MIGRATION_DATABASE_URL, migrate): its binary knows only disable/prefer/require and logs "Unsupported SSL mode, defaulting to prefer" (weaker); it also accepts invalid certificates by default. Nor for pg_dump in the backup (BACKUP_DATABASE_URL unchanged): it has no CA file in the workflow. Both stay require; making them check the certificate (Prisma sslaccept=strict with the CA file; the backup with PGSSLROOTCERT and the secret updated) is a follow-up to test first, for founder approval. | Founder request; engine check | D-386, D-399 | Follow-up: Prisma and pg_dump certificate checks |
| D-401 | 2026-11-20 | Ops | **owner-url: the owner URL alone, again.** Step 4 done (admin account, founder confirmed). Step 5: roles created app_user, the smoke check ran and DATABASE_URL is saved in Render; the second value (owner URL) came out empty when pasted, so MIGRATION_DATABASE_URL (new in Render) was not saved. Added `npm.cmd run db:remote -- owner-url`: owner login as before, then only the owner URL (sslmode=require, D-400) on the clipboard for MIGRATION_DATABASE_URL; app_user untouched. Clipboard copies are now checked by length (never read back) with three tries and retries while another program holds the clipboard; typing "again" copies once more. The failure did not reproduce on a dummy value. Ctrl+C on the waiting helper is safe (it clears the clipboard; nothing is undone). | Founder request | D-390, D-391, D-399, D-400 | — |
| D-402 | 2026-11-20 | Ops | **Step 6 done; sign-in checked through the API.** The founder saved MIGRATION_DATABASE_URL (owner-url), confirmed NODE_EXTRA_CA_CERTS = /opt/render/project/src/apps/api/certs/supabase-ca.crt, and deployed by hand (dep-dc004bnlk1mc73c1ks90, 1411b8e): migrations up to date, applied none, service live. Claude checked /api/v1/health: db ok, redis ok, 1411b8e. appEnv "preview" is expected (D-189: until the R2, Resend and Sentry accounts exist; switch to production before go-live). No web app is hosted yet (deploy.md §8), so "you sign in" (runbook §8 step 5) is done with `npm.cmd run db:remote -- signin`: signs in to the live API with the founder's account, reads session, profile, following, followers and the admin user list, signs out; prints status codes, name and roles only. | Founder report; Claude check | D-189, D-386, D-401 | — |
| D-403 | 2026-11-20 | Ops | **Sign-in refused: account-check and account-password.** The signin check got 401 INVALID_CREDENTIALS twice for the founder's admin account; the founder stopped. Checked in code: password hashing is Argon2id with a per-hash salt and no server-side pepper or secret, so the local .env cannot have changed the hash; the account was created verified (emailVerifiedAt set), status active, with the member and admin roles; an unverified or suspended account gets a different answer. INVALID_CREDENTIALS means no account with that email in the database the API reads, or a password that doesn't match. Added `account-check` (read-only: exists, status, email confirmed, roles, has a password) and `account-password` (a new password for an existing account, sign-up length rules, ends its sessions), both with the owner login; account passwords equal to the database password are now refused at the prompt. Integration tests (admin.cli, 7 pass) prove the old password is refused and the new one signs in. Lockout (ACC-04): 5 failures in 15 minutes lock the email for 15 minutes; 2 failures don't lock. | Founder report; code check | D-387, D-402 | — |
| D-404 | 2026-11-20 | Ops | **db-check: which database the live API reads, without revealing a value.** Sign-in still 401 (three tries; the founder stopped). Failed sign-ins leave no database rows (the counter is in Redis), so they can't tell the databases apart. Added `npm.cmd run db:remote -- db-check` (owner login, read-only): open connections by login (pg_stat_activity), users-table reads (pg_stat_user_tables), accounts and sessions; a second snapshot after Claude uses the live API (health and sign-in attempts with a made-up address, which don't touch the founder's lockout). app_user connections and rising counters mean the API reads Supabase. Before PR #74, render.yaml linked DATABASE_URL to the Render database (fromDatabase). The signin helper and the account command read the password the same way (trimmed, no other change) and the helper sends JSON like the web app. | Founder request | D-402, D-403 | — |
| D-405 | 2026-11-20 | Ops | **The live API does not read Supabase yet.** db-check at 08:54:19Z and 08:57:55Z: no app_user connections (only Supabase's own services), users table 1 index lookup both times, 1 account, 0 sessions, although Claude sent 3 health checks and 3 sign-ins with a made-up address at 08:56Z (all answered; sign-ins 401). So the live DATABASE_URL still points elsewhere, most likely the Render database through the old link (render.yaml had fromDatabase before PR #74); this explains the 401s (the founder's account exists only in Supabase). The app keeps running on the Render database until this is fixed: **the Render database must not be deleted.** Next: the founder looks (without revealing values) at where the service's DATABASE_URL comes from; no Render change without the founder. | Claude check (db-check) | D-386, D-402, D-404 | Find the live DATABASE_URL source |
| D-406 | 2026-11-20 | Ops | **Redo the Render values with a fresh roles run.** The founder found no environment-update event before the 11:17 manual deploy, DATABASE_URL once, no environment groups or secret files: the earlier DATABASE_URL save most likely never landed, and MIGRATION_DATABASE_URL may not have either (migrations would then have run on the Render database, also up to date). app_user is used by nothing yet, so the founder agreed to reset its password: run `roles` again (new app_user password, grants, smoke check), save both values in Render one at a time, then deploy, then db-check must show app_user connections. If the deployed app can't reach Supabase, roll back with the Render database's internal URL (runbook §8 step 6). | Founder report and agreement | D-391, D-401, D-405 | — |
| D-407 | 2026-11-20 | Ops | **roles waits for the pooler instead of stopping.** The second roles run updated app_user (2 protected tables) but the smoke check through the transaction pooler got 28P01 for app_user, so nothing was copied; that password is gone. Likely (not confirmed) Supavisor still had the previous app_user password (it authenticates through its auth_query and keeps the result); on the first run the role was new. roles now keeps the new password in memory and retries the smoke check every 60 s, 5 times, then on "wait" 5 more, or stops on "quit"; the values are handed over only after the check passes. One more roles run (one more password change) is needed. | Founder report and request | D-391, D-406 | — |
| D-408 | 2026-11-20 | Ops | **DATABASE_URL is still the Blueprint's database link.** After the third roles run the founder checked the start of each value: MIGRATION_DATABASE_URL is the Supabase owner (saved); DATABASE_URL still starts with the old Render credential, so the dashboard save did not stick, twice. The service is Blueprint-managed and the link (fromDatabase ayoungvest-db) predates PR #74; a Blueprint Manual Sync fixed a similar issue on 2026-11-07. Plan: Manual Sync first, checking the preview (allowed: ayoungvest-api env var changes only, DATABASE_URL leaving the database link; not allowed: anything on ayoungvest-db or ayoungvest-redis, new resources, or regenerated SESSION_SECRET, RATE_LIMIT_PEPPER or IP_HASH_SALT), then roles once more, save, check the start of DATABASE_URL, deploy, db-check. Claude could not confirm how Render treats a fromDatabase variable that becomes sync: false; the preview decides. | Founder report | D-386, D-406, D-407 | — |
| D-409 | 2026-11-20 | Ops | **DATABASE_URL saved; no Blueprint sync needed.** Fourth roles run: smoke ok after one 60 s wait (the pooler delay is real, D-407). The cause of the lost saves: editing a hidden (dots) value in Render didn't take the paste; revealing it first (eye) did. The founder cleared, pasted, saved only, reloaded: DATABASE_URL now starts with postgresql://app_user.tlchybqnkmvesftadhhx; MIGRATION_DATABASE_URL unchanged (postgres.tlchybqnkmvesftadhhx). No Manual Sync was run. Next: deploy, then db-check. | Founder report | D-406, D-407, D-408 | — |
| D-410 | 2026-11-20 | Ops | **The live API is on Supabase.** Deploy Live (founder). Claude: health 10:01:56Z db ok, redis ok, 1411b8e. db-check 10:04:35Z and 10:05:38Z: an app_user connection through Supavisor (never seen before this deploy); the users-table counters did not move after Claude's 3 health checks and 3 sign-ins with a made-up address (101 scans, 1 index lookup both times), so they are not a usable signal (statistics may lag); the connection plus DATABASE_URL = app_user.<ref> plus health db ok are. Final proof: the founder's sign-in, as that account exists only in Supabase. | Founder report; Claude check | D-404, D-409 | — |
| D-411 | 2026-11-20 | Ops | **Step 7 done: the founder signs in on Supabase.** signin: sign in 200; session 200 (Robera; roles member, admin; active); /me/profile, /me/following, /me/followers and /admin/users 200; sign out 204. The account exists only in Supabase, so the live API reads Supabase. Next: one manual backup workflow run (both jobs green), after the founder's go. | Founder report | D-402, D-410 | — |
| D-412 | 2026-11-20 | Ops | **First backup run: backup green, restore check red.** Run 44717096034 (workflow_dispatch on main, the founder's go): job backup succeeded (artifact ayoungvest-2026-11-20T1011Z.dump.gpg, 21,414 bytes, kept to 2026-12-20); job restore-check failed. Cause: Supabase's PostgreSQL adds a column option standard PostgreSQL 17.11 doesn't know (`ALTER TABLE ONLY … ALTER COLUMN … SET (pg_attver=…)`, 47 errors); pg_restore runs each table's CREATE TABLE and these lines as one command, so the tables were never created and later steps failed ("relation does not exist"); also "schema public already exists", so this check could not have passed as written. Fix (uncommitted, chore/supabase-db): restore through SQL without the pg_attver lines and with CREATE SCHEMA IF NOT EXISTS public, into psql with ON_ERROR_STOP. Tested locally: a dump of the local database with 50 such lines added restored into a fresh 17.11 (50 tables, 13 migrations). The backup itself is unaffected; a restore into Supabase would accept the option. | Claude check | D-386, D-389, AVL-02 | Merge the fix, run the workflow again |
| D-413 | 2026-11-20 | Ops | **Supabase cut-over complete.** (Ops decisions D-399–D-412 are on main via PR #75.) PR #75 merged as `2413ffc` with the founder's yes; CI on main green. Backup run 44722111974 on `2413ffc`: backup and restore-check green, restored 47 tables and 10 migrations. Render did not auto-deploy `2413ffc`: the failing Dependabot check on that commit (the `effect` advisory with no patched version) most likely blocks checksPass; harmless now (scripts, workflow and docs only), but it will block later deploys, so the founder decides about the alert. Open: DEP0190 (spawn with shell and arguments) in its own PR; Prisma and pg_dump certificate checks (D-400); the founder deletes the Render database by 2026-11-24. | Claude check; founder approval | D-386–D-412 | Dependabot alert; DEP0190 PR |
| D-414 | 2026-11-20 | Ops | **Web hosting: Cloudflare Pages Free (D-2, D-156, D-200 settled).** The founder chose Cloudflare Pages Free as proposed (docs/hosting/web-hosting-comparison.md, prices re-read 2026-11-20): production only, automatic preview deployments off (D-189); per-PR previews later via GitHub Actions. **Order:** finish S10 (tests, notes), then the hosting ops slice (Pages Function /api proxy with the secret visitor-IP header per D-196, link-preview tags, APP_ORIGIN, monorepo build settings). The founder creates the Cloudflare account when Claude is ready for step 1. **No domain yet:** the pages.dev address for now; **before the pilot buy a domain (e.g. ayoungvest.com through Cloudflare), asking the founder before any cost.** **Accounts:** colleagues get accounts through `db:remote -- account`, made together so each types their own password; pilot users wait for counsel's sign-up wording, Resend and R2. Setup checklist: docs/runbooks/email-and-storage-setup.md (both need the domain: Resend sends only from a verified domain you own; R2 must be subscribed before API tokens, and r2.dev is for development only). | Founder decision | D-2, D-156, D-189, D-196, D-200, D-215 | Domain purchase (ask first) |
| D-415 | 2026-11-20 | P1.9 | **S10 approved ("aac"), with its text, as one slice over the limit.** The founder approved PP1.9-S10 (the Marketplace at /projects) and its strings: "Search projects" (screen readers), "Name, summary, sector or place", "{{count}} project" / "{{count}} projects", "More than 500 projects", "Include archived", "Sort by", "Best match", "Newest", "Most active", "Most followed", "Choose what the projects you find should have in common." (screen readers), "Sign up to connect with this team". One "Show more" list for every sort (instead of numbered pages for relevance); archived cards also hide support needed. Find people shares the filter panel and chips. About 640 production lines added and 47 removed (estimate ~500), kept as one slice by the founder's choice. Next per D-414: the hosting ops slice, then S11 (admin search-abuse list), then the P1.9 PR. | Founder approval | P1.9 S10; PRJ-09; PRJ-06; UC-03; D-b; D-c; D-398 | — |
| D-416 | 2026-11-20 | Ops | **Web hosting slice (Cloudflare Pages, D-414), re-estimated at ~350 production lines (about 170 moved from the Vercel middleware): no split.** Branch `chore/cloudflare-pages` from main (independent of P1.9). Pages Functions at the repository root (`functions/`, the project root directory): `/api/*` relay, `/u/:id` and `/projects/:id` link-preview pages; the logic in `apps/web/edge/edge.ts` with unit tests; `_routes.json` limits Functions to those paths. The relay sends `X-AV-Proxy-Secret` and `X-AV-Client-IP` (from CF-Connecting-IP); the API trusts that IP only when the secret matches `WEB_PROXY_SECRETS` (constant-time, comma-separated for rotation, at least 32 characters, never in PR previews) and removes both headers before logging (D-196 fix; direct requests still use TRUST_PROXY). Vercel removed (middleware, vercel.json, @vercel/functions and its Dependabot pin). Pages context types written locally instead of a new dependency. Build: root directory = repository root, `npm run build -w @ayoungvest/shared && npm run build -w @ayoungvest/web`, output `apps/web/dist`, Node from .nvmrc; to verify on the first build. APP_ORIGIN in render.yaml is a Blueprint value, so it gets the real pages.dev address in Git once the project exists. | Claude estimate | D-189, D-196, D-200, D-414 | First deploy checks |
| D-417 | 2026-11-20 | Ops | **The web app is live on Cloudflare Pages.** (D-416 is on main via PR #76.) The founder created the Cloudflare account (two-factor on, Free), the Pages project `ayoungvest` connected to GitHub (only ictrobera/ayoungvest), with root directory empty, build `npm run build -w @ayoungvest/shared && npm run build -w @ayoungvest/web`, output `apps/web/dist`, variables API_ORIGIN and WEB_PROXY_SECRET (encrypted; the first secret was replaced after a screenshot showed it), preview branches None; WEB_PROXY_SECRETS saved in Render. PR #76 merged as `c215f54` (founder yes); Render deployed it automatically, and the Blueprint set APP_ORIGIN to https://ayoungvest.pages.dev (a pages.dev Origin passes the CSRF check). Claude: health through https://ayoungvest.pages.dev/api/v1/health ok (c215f54, no-store); unknown profile page noindex; /projects/new opens the app. Founder: sign-in on pages.dev ok (200 at 13:32:47Z); the API log shows clientIp 102.218.50.0 (shortened, the visitor's network) with xffCount 3, so the relay's IP header is trusted (D-196 fixed for web traffic; direct requests still use TRUST_PROXY=1). The failing Dependabot check was on this commit too, so it did not block the deploy; why `2413ffc` wasn't deployed is unknown. | Founder report; Claude check | D-196, D-414, D-416 | Dependabot effect alert |
| D-418 | 2026-11-20 | Ops | **`effect` overridden to 3.22.2 (Dependabot alert #14).** `effect` <= 3.22.0 has a high-severity ReDoS in Schema.TemplateLiteral (GHSA-7589-6fvf-x4pw, fixed in 3.22.1). It comes only through Prisma's CLI config (`@prisma/config` 7.10.1 pins exactly 3.20.0, as every Prisma 7 release does; Prisma 8 is a release candidate) and as an optional peer of `@hookform/resolvers`, so Dependabot's security update failed on every run. The founder chose a root `overrides` entry `effect: 3.22.2` (published 2026-09-09; same 3.x line); only `effect` changes in the lockfile. Checked: prisma generate, migrate status and the integration suite (migrations on the test database). **Remove the override** when Prisma ships a stable release whose `@prisma/config` depends on a fixed `effect` (expected with Prisma 8), as part of that Prisma upgrade. minimatch/glob: the runtime copy comes only through @sentry/node → @sentry/bundler-plugins → glob 13 → minimatch 10, not used by our code; options given (wait for a Sentry release past the 7-day rule that brings glob 14, recommended; a scoped override; or dismiss). | Founder decision | D-201, D-206 | Remove with the Prisma 8 upgrade |
| D-419 | 2026-11-20 | P1.9 | **S11 approved ("aac"), with its text: the admin Search abuse page. P1.9 complete in code.** The founder approved PP1.9-S11 and its strings: "Search abuse" (navigation and title); the intro "Accounts and visitors who reached a search limit, newest first, one row per hour. Visitors appear only as a short code from their hashed IP address. Actions on these come later."; "Visitor {{code}}"; "Visitor limit", "New account limit", "Member limit"; "{{count}} time" / "{{count}} times"; "Hour from {{time}}"; "Last: {{time}}"; "No one has reached a search limit". Read-only (actions with P1.11); the e2e seed writes one visitor row instead of exhausting a shared limit. About 170 production lines. Next: the P1.9 PR, replaying the P1.9 branches onto main without force-pushing; ask before merging. | Founder approval | P1.9 S11; D-e; D-i; D-398 | — |
| D-420 | 2026-11-20 | P1.9 | **P1.9 merged and live.** On the founder's instruction, a backup ran first (run 44799139450: backup and restore-check green, 47 tables, 10 migrations), then PR #81 was merged (`17b33e0`). CI on main green (all jobs); Render deployed it automatically; health showed `17b33e0` with db and Redis ok. Live check through pages.dev: project search 200 (empty; it reads the 0010 search table), people search and Search abuse 401 to visitors, the Pages build contains the Marketplace. The founder still had to confirm migrations 0010–0012 in Render's deploy log (Claude can't read Render's logs). | Founder instruction; Claude's checks | PR #81; D-419; D-362 | — |
| D-421 | 2026-11-22 | Ops | **API outage on Render's free plan: stay free, keep the API awake, previews off, clearer errors.** From 2026-11-20 evening every request got a 429 that wasn't ours: the direct onrender.com address answered with a Cloudflare challenge page (`cf-mitigated: challenge`), and through the relay Render answered "Too Many Requests" with `x-render-routing: hibernate-rate-limited`, even on `/health/live`, which our API never limits. Cause unconfirmed; not the free hours: the founder checked Billing → Included Usage on 2026-11-22, 23.75 of 750 free instance hours used this month. A support ticket asks Render. The founder decided: stay on the free plan for now (someone else may pay for Starter later); (1) a free Cloudflare Worker with a Cron Trigger calls `/health/live` every 10 minutes (`ops/keepalive/`, the founder sets it up in the dashboard), and PR previews are off in `render.yaml`, since each preview is another free web service using the same hours; (2) a Render support ticket draft, for the founder to send if the block doesn't lift; (3) the relay answers a JSON 503 `SERVICE_UNAVAILABLE` (Retry-After 30) when the host answers instead of the API (a non-JSON 429 or 5xx) or the API can't be reached, with new text "AyoungVest is starting up or briefly unavailable. Please try again in a minute." (approved by the founder with "aac", D-192), and the rate limiter gives the attempt back when a request ends in a 5xx (wrong passwords still count); ask before merging; (4) the Starter switch (`plan: starter`) prepared on its own branch, not merged. | Founder decision | D-414; D-416; D-189; D-362 | when someone pays for Starter: merge the Starter branch, delete the keep-alive Worker, decide on previews |
| D-422 | 2026-11-22 | P1.10 | **P1.10 (Opportunity Hub) started; A-1–A-9 confirmed; S01 split in two.** After PR #82 (merged `405a6da` on the founder's instruction once CI was green; the support ticket was sent by the founder, PR #83 stays a draft), the founder confirmed all nine assumptions as proposed: A-1 the geography codes (`global`, ten regions, ISO countries); A-2 "Include unverified" as a key in the preferences JSON; A-3 one source per domain (a platform is the source); A-4 archived listings are "not found" to the public, closed ones stay with a banner; A-5 saving needs sign-in only; A-6 imported "verified" rows need a check method and note, otherwise unverified; A-7 the sitemap in the public storage, served at `/sitemap-opportunities.xml` (from the API through the Pages relay until R2 exists); A-8 a saved listing that is no longer public shows "No longer available"; A-9 no automatic republish when a source becomes permitted again. S01 (estimated ~470, about 700 by the API overrun rule) split into S01a (vocabularies, contracts, migration, seed templates) and S01b (domain rules). The founder asked for a simple seed template and instructions to share the 150 listings with two colleagues: `docs/runbooks/opportunity-seed-guide.md` with the two CSV templates (no `date_only` column: a date without a time is the end of that day). The founder checks GitHub Actions minutes (Claude's estimate ~900 of 2,000 from the run count) and deletes the Render database by 2026-11-24. | Founder decision | P1.10 slices §10; D-421; PM0.4-S10 | — |
| D-423 | 2026-11-22 | P1.10 | **S01a approved ("aac"), with its labels; S01b built.** The founder approved PP1.10-S01a (`582d602`, pushed on `slice/pp1.10-s01a`) and its English labels: types Grant, Competition, Accelerator, Incubator, Training, Tender, Research call, Fellowship, Event, Program; regions Global, Africa, East Africa, West Africa, North Africa, Southern Africa, Central Africa, Europe, Asia, Americas, Middle East; check methods Official source page, Contacted the organization, Submitted by a partner, Other. After the merge of #82, CI on main passed (all jobs); the new relay is live (JSON 503 `SERVICE_UNAVAILABLE`, upstream still 429 from Render). S01b (domain rules, ~280 lines) built on `slice/pp1.10-s01b`: deadlines as UTC instants with `Intl` only, a skipped wall time lands after the gap, "Closes in X hours" carries a `today` flag for "Closes today" (the plan lists both); duplicate URLs compare as https without www., default port, fragment, trailing slash and tracking params; the module index and registration move to S02 (no routes yet). | Founder approval | D-422; D-192; P1.10 S01 | — |
| D-424 | 2026-11-22 | P1.10 / Ops | **S01b approved ("aac"); keep-alive deployed; S02 split; S02a built.** The founder approved S01b (`c615836`). The API answered again at 06:51 UTC (health ok on `405a6da`: Render deployed #82 by itself); it slept again by 07:14, when the founder's manual Worker test got 429 `hibernate-rate-limited`; Claude's direct check at 07:15 got 200. The founder deployed the keep-alive Worker (code from `ops/keepalive/worker.js`, cron every 10 minutes, logs on) and won't trigger it by hand; Claude logs `/health/live` hourly (status and `x-render-routing`) while the session runs and reports on Friday 2026-11-27 with the founder's Worker log; if Render keeps blocking, Starter (#83), for which the founder is looking for a payer. S02 re-estimated at ~650 (430 × 1.5): split into S02a (create and edit with duplicate warnings and reasons, verification reset on key edits, audited unconfirmed toggles, mark checked, the curation list and one listing) and S02b (publish, close, archive, hide, unhide, events). Audit actions have three parts (`opportunity.listing.create`, `.update`, `.mark_checked`, `opportunity.verification.reset`, `opportunity.field.unconfirmed` / `.confirmed`): the audit service requires them. New error texts for curators (approved by the founder with "aac", D-192): OPPORTUNITY_NOT_FOUND "We couldn’t find this listing.", SOURCE_NOT_FOUND "We couldn’t find this source.", DUPLICATE_SOURCE_URL "Another open or draft listing already uses this source link. Check it, or give a reason to save anyway." S02a kept as one slice at ~620 code lines by the founder's choice ("aac"; like D-346, D-367). | Founder approval and decision | D-421; D-423; P1.10 S02 | Friday 2026-11-27: keep-alive report |
| D-425 | 2026-11-22 | P1.10 | **S02a approved ("aac"); S02b built.** The founder approved S02a (`be20d30`) as one slice of ~620 code lines and its three error texts. S02b (~220 code lines) on `slice/pp1.10-s02b`: `POST /curation/opportunities/:id/publish` (drafts only; the publish rules plus `DEADLINE_PASSED`; 422 `OPPORTUNITY_NOT_PUBLISHABLE` with every problem), `/close` (open only, sets `closedAt`), `/archive` (any state but archived), `/hide` and `/unhide` (a reason of 5–300 characters, audited as the entry's reason; clearing the hidden fields on unhide); a change from the wrong state is 409 `OPPORTUNITY_STATE_CONFLICT`. Events `OpportunityPublished`, `OpportunityClosed`, `OpportunityArchived`, `OpportunityHiddenChanged` (handlers come with S04's indexing; until then the outbox logs "no handler"). New texts (approved by the founder with "aac", D-192): OPPORTUNITY_NOT_PUBLISHABLE "This listing can’t be published yet. Fix the problems listed and try again.", OPPORTUNITY_STATE_CONFLICT "This listing has changed in the meantime. Reload it and try again." | Founder approval | D-424; P1.10 S02 | — |
| D-426 | 2026-11-22 | P1.10 | **S02b approved ("aac"); S03 split; S03a built.** The founder approved S02b (`bcdb9a3`) and its two texts. S03 re-estimated at ~570 (380 × 1.5): split into S03a (the sources register) and S03b (verification: verify, unverify, `REQUIRE_SECOND_CURATOR`, admin verifications list and spot checks). S03a (~340 code lines) on `slice/pp1.10-s03`: `GET /curation/sources?q=` (name or domain), `GET /curation/sources/:id`, `POST` (also inline from the listing form), `PATCH` (every field); domains lowercase, without scheme, path or www., one source per domain (409 `SOURCE_DOMAIN_TAKEN` with the taken domains); audited `opportunity.source.create` / `.update` (changed field names). Changing a source to not permitted, in the same transaction: its open listings → draft (each audited `opportunity.listing.unpublish`, reason `source_not_permitted`, event `OpportunityUnpublished`), then `OpportunitySourceNotPermitted` notifies every other curator (new type `opportunity.source_not_permitted`, target `opportunity_source` shown to curators and admins only, linking to `/curation/sources/:id`). Switching back republishes nothing (A-9). New texts (approved by the founder with "aac", D-192): SOURCE_DOMAIN_TAKEN "A domain you entered already belongs to another source. A domain can belong to one source only."; notification "{{actor}} marked the source {{target}} as not permitted. Its open listings went back to drafts." | Founder approval | D-425; P1.10 S03; A-3; A-9 | — |
| D-427 | 2026-11-22 | P1.10 | **S03a approved ("aac"); S03b built.** The founder approved S03a (`c6c0e57`) and its two texts. S03b (~400 code lines) on `slice/pp1.10-s03b`: `POST /curation/opportunities/:id/verify` `{ method, note (5–500) }` (curators and admins; each verification kept in `opportunity_verifications`; the listing gets `verified`, `verifiedAt` = the latest verification, and verifying also sets `lastCheckedAt`); `POST …/unverify` `{ reason }` (verified listings only, else 409); config `REQUIRE_SECOND_CURATOR` (default false; when true the creator and the last editor get 403 `SECOND_CURATOR_REQUIRED`); admins only: `GET /admin/opportunity-verifications?curatorId=&cursor=` (newest first, with the curator's name) and `POST /admin/opportunity-verifications/:id/spot-check` `{ result: pass|fail, note? }` (a later check replaces the earlier one). Audited as `opportunity.verification.verify` / `.unverify` / `.spot_check`; event `OpportunityVerificationChanged`. New texts (approved by the founder with "aac", D-192): SECOND_CURATOR_REQUIRED "Another curator must verify this listing, because you created or last edited it."; VERIFICATION_NOT_FOUND "We couldn’t find this verification." The session restarted twice (scratchpad lost); the hourly API log moved to `D:/ayoung_wt/api-uptime.log` and has a gap 08:48–12:18 UTC. | Founder approval | D-426; P1.10 S03 | — |
| D-428 | 2026-11-22 | P1.10 | **S03b approved ("aac"); S04 split ("aac"); S04a built.** The founder approved S03b (`8b8bca6`, integration 518/518) and its two texts, then the S04 split (~675 by the overrun rule): S04a public search, listing page and indexing; S04b saved listings, the include-unverified preference, picks and the 15-minute close job. S04a (~420 code lines) on `slice/pp1.10-s04`: `GET /opportunities` (public, P1.9 search limits; `q`, `types`, `sectors`, `stages`, `geographies` (exact codes), `deadlineWithinDays` (confirmed deadlines only), `status=open|closed|all` (open decided by the clock), `verifiedOnly`, `tz`, `page`; 20 a page, 500 cap); order: relevance, verified first, normal before under review, soonest confirmed deadline, newest; `GET /opportunities/:id` (open and closed; drafts, hidden and archived → 404, A-4) with field views, the deadline label in the viewer's zone (Addis Ababa default) and `fullTextPermitted`. Search documents for open and closed, unhidden listings (`entity_type = opportunity`, built by the opportunities module with the search module's store and English labels), rewritten on every listing event; edits now publish `OpportunityUpdated`. Fix from S03a: the job worker now wires the opportunity notification (it worked only in-process), with a once-only guard. No new texts. | Founder approval | D-427; P1.10 S04; A-4 | — |
| D-429 | 2026-11-22 | P1.10 | **S04a approved ("aac"); S04b built.** The founder approved S04a (`472d81e`, integration 527/527). S04b (~295 code lines) on `slice/pp1.10-s04b`: `PUT/DELETE /me/saved-opportunities/:id` (sign-in only, A-5; only open or closed listings can be saved; saving twice is harmless), `GET /me/saved-opportunities?tz=` (newest first; cards with the deadline label; a listing no longer public reads `available: false`, A-8; private to its owner); `GET/PUT /me/preferences/opportunities` `{ includeUnverified }` (a key in `user_preferences.settings`, default off, A-2); the P1.8 picks port is now the Hub's: up to 3 open, unhidden, normal-review listings tagged with the member's sectors or interests, verified only unless the member chose otherwise, soonest confirmed deadline first (rolling and unconfirmed after). P1.8 builds picks fresh on every request, so the plan's "invalidate the picks cache" isn't needed. Job `opportunities.close-expired` every 15 minutes (UTC): open, non-rolling listings past their deadline → closed with `closedAt`, audited as the system (`reason: deadline_passed`), `OpportunityClosed` for the index; the last editor is kept. No new texts. **The P1.10 API is complete except S05 (import, previews, sitemap).** | Founder approval | D-428; P1.10 S04; A-2; A-5; A-8 | — |
| D-430 | 2026-11-22 | P1.10 | **S04b approved ("aac"); S05 decisions.** The founder approved S04b (`7f37208`, integration 534/534). S05 re-estimated at ~495 (330 × 1.5): one slice. The founder approved (1) **`csv-parse` 7.0.3** (published 2026-09-25, MIT, no dependencies), pinned exactly as a devDependency of `@ayoungvest/api`, for the import command only (it runs on a PC, not in the live API); (2) **the opportunities sitemap from the API** until R2 exists: built on request and cached an hour, served at `/sitemap-opportunities.xml` through a Pages Function, moving to R2 later without changing the address (A-7). | Founder decision | D-429; P1.10 S05; A-7 | when R2 exists: move the sitemap to the public bucket |
| D-431 | 2026-11-22 | P1.10 | **S05 split; S05a built (the seed import).** Looked at closely, S05 is the import (~280) plus previews and the sitemap (~250): split into S05a and S05b. S05a (~317 code lines) on `slice/pp1.10-s05`: `npm run opportunities:import -- --file <listings.csv> [--sources <sources.csv>] --curator <email> [--commit]` (csv-parse 7.0.3, D-430). The dry run (default) checks every row with the curation rules and prints `error|warning <file> row <n>: …` (header = row 1), saving nothing; `--commit` registers new sources (same name → reused), then creates, publishes and (with method and note) verifies each valid row as the curator, keeping the row's `last_checked_at` (noon UTC that day). Rows fail for: missing or invalid fields, an unregistered source, a URL outside the source's domains, a source that doesn't permit use, a link already used by an open or draft listing or an earlier row, a deadline already past; `verified` without method and note → imported unverified with a warning (A-6). Dates may be `YYYY-MM-DD HH:MM` as in the guide. The curation factories now take only the core services (`CoreDeps`), so the command builds them without HTTP or Redis. The lock file also re-marks 8 existing packages (ajv and helpers) as `devOptional` (npm bookkeeping, same versions). | Claude (size rule) | D-430; P1.10 S05; A-5; A-6 | — |
| D-432 | 2026-11-22 | P1.10 | **S05a approved ("aac"); S05b built (previews and the sitemap).** The founder approved S05a (`4c42433`, integration 537/537). S05b (~300 code lines) on `slice/pp1.10-s05b`: API `GET /opportunities/:id/meta` (`indexable` = open, verified, not under review; `preview_only` = open, unverified; `none` = closed, past the deadline, under review, hidden, draft, unknown) with title, organization, type, deadline text, verification label, a 200-character snippet and the default image; `GET /sitemaps/opportunities.xml` (indexable listings only, `public, max-age=3600`). Web edge: `/opportunities/:id` Pages Function with tags and a canonical link (indexable → indexed; preview only → tags + `noindex`; none → generic + `noindex`); `/sitemap-opportunities.xml` relays the API (D-430); `_routes.json` adds both. Preview texts: "Verified by curators on <date>", "Not yet verified — check the official source before applying." and "Deadline unconfirmed" (approved in D-422); new: "Rolling deadline", "Deadline: 31 Jan 2027 (end of day, GMT+3)" and "Deadline: 15 Dec 2026, 17:00 GMT+3" (approved by the founder with "aac", D-192). The runtime names East African zones "GMT+3", not "EAT" as in D-422's example: the founder kept "GMT+3" (correct everywhere, no extra code). The Pages Function file `functions/sitemap-opportunities.xml.ts` is to be checked on the first Pages deploy (a dotted file name). | Founder approval | D-422; D-430; D-431; A-7 | — |
| D-433 | 2026-11-22 | P1.10 | **S05b approved ("aac"); the P1.10 API goes to main as its own PR.** The founder approved S05b (`e239e09`) with its preview texts and "GMT+3". The P1.10 API (S01a–S05b, ten commits on `slice/pp1.10-s05b`, which contains main `405a6da`) is opened as one PR; ask before merging; migration 0013 reaches Supabase on the deploy, so run the backup workflow first (as before P1.9, D-420). The web slices S06–S09 follow in a second PR. | Founder decision | D-432; D-420; D-362 | — |
| D-434 | 2026-11-22 | P1.10 | **Web slices started; S06 split; S06a built (the Hub list).** The founder chose to start the web pages while PR #84 (the API; CI 11/11 green) waits for the merge yes. S06 re-estimated at ~650 (the P1.9 Marketplace came out at ~640): S06a the page, search, filters, URL state, states and plain cards; S06b the card labels (deadline in the source's zone and local, verification label, unconfirmed tags, last checked, under review, closed) and the include-unverified toggle. S06a (~440 lines with texts) on `slice/pp1.10-s06` (stacked on the API branch): `/opportunities` replaces "Coming soon"; keyword (300 ms), filters panel (type, sector, stage, region, country) with chips, "Verified only", "Include closed" (approved label), "Closes within" 7/30/90 days, in the URL; the browser's time zone goes to the API for the deadline labels; empty states from the approved copy ("No open opportunities right now", the shared no-results). New texts (need approval): "Search opportunities", "Search by title, organization or topic", "Show opportunities of these types, sectors, stages and places.", "{{count}} opportunity/opportunities", "More than 500 opportunities", the legends "Type", "Sector", "Stage", "Region", "Country", "Verified only", "Closes within", "Any time", "{{count}} day/days", the chip "Closes within {{count}} day/days", and "Closes in {{count}} hour/hours" (the D-422 "Closes in X hours") — all approved by the founder with "aac" (D-192). The founder also said yes to merging PR #84, after a backup run. The browse E2E (UC-04) comes with S07, once listings open. | Founder decision | D-433; D-422; D-363 | — |
| D-435 | 2026-11-22 | P1.10 | **S06a approved ("aac"); the P1.10 API merged.** The founder approved S06a (`a4a8f00`) with its texts and said yes to merging PR #84. Backup run 45051154454 first: backup and restore-check green, 50 tables, 13 migrations. Then PR #84 merged at its tested head `7f70d76` (merge `de5f629`); CI on main run 45051369546 green (all jobs). Render deployed it automatically at 18:02 UTC: health ok on `de5f629` (db, Redis). Live through pages.dev: `GET /opportunities` 200 (empty; it reads the new tables, so 0013 is applied), the sitemap 200 XML with `public, max-age=3600` at `/sitemap-opportunities.xml` (the dotted Pages Function routes), a preview of an unknown listing → the app with generic tags and `noindex`, curation and saved 401 to visitors. The Hub page itself comes with the web PR. | Founder approval | D-433; D-420; D-362 | — |
| D-436 | 2026-11-22 | P1.10 | **S06b built (the card labels and "Include unverified").** On `slice/pp1.10-s06b` (~250 lines): `ListingLabels.tsx` — verification label (shield-check, "Verified by curators on <date>" / "Not yet verified — check the official source before applying."), the deadline in the source's zone ("Deadline: <date> (end of day, <zone>)" or "Deadline: <date>, <time> <zone>"; the date in the chosen calendar) with the time left, and "Your time: <date>, <time>" when the reader's zone differs; `FieldValue` ("Not stated by source", "Unconfirmed — check the source"); "Last checked: <date>"; "Closed" and "Under review" badges; cards add "Who can apply". `IncludeUnverifiedToggle` on the Hub for members (off by default; saving refreshes the feed's picks). Texts from D-422/D-432 reused; new (approved by the founder with "aac", D-192): "Your time: {{date}}, {{time}}", "Who can apply", "Include unverified opportunities in my suggestions" and its hint "Search always shows both. This only adds unverified opportunities to the suggestions on your home feed." 16 component tests. | Founder approval | D-422; D-432; D-434 | — |
| D-437 | 2026-11-22 | P1.10 | **S06b approved ("aac"); S07 split; S07a built (the listing page and Save).** The founder approved S06b (`957d584`) with its four texts. S07 re-estimated at ~450 before its two new E2E specs: S07a the listing page, the Save button and the UC-04 browse-and-save E2E; S07b the Saved page, the Preferences toggle and the empty-feed E2E (P1.8 commitment). S07a (~250 lines) on `slice/pp1.10-s07`: `/opportunities/:id` — every field as stated, unconfirmed or not stated; "View source" and "Apply on their site" (open only; new tab, `noopener noreferrer nofollow ugc` as in P1.8); "Read the full details on the official source" unless full text is permitted (D-422); a closed notice; anything not public → the generic not-found (A-4). `SaveButton`: Save / Saved with the approved labels (accessible name "Remove from saved"), optimistic, for signed-in members (A-5); visitors get Save as a sign-in link coming back. The e2e seed publishes two listings (verified "E2E Seed Grant", unverified "E2E Water Fellowship") through the curation services; `opportunity-save.spec.ts` (visitor and member; saving on desktop only, as both viewports share the member account): 5/5 locally; with the layout, routing and gallery E2E 44/44. New texts (approved by the founder with "aac", D-192): "About", "Eligibility", "Benefits", "Requirements", "Sectors and stages", "Published", "This opportunity is closed" and "It no longer takes applications. Its details and the link to its source stay here." | Founder approval | D-436; D-422; A-4; A-5 | — |
| D-438 | 2026-11-22 | P1.10 | **S07a approved ("aac"); S07b built (Saved, Preferences, empty-feed picks).** The founder approved S07a (`a8b2d6f`) with its texts. S07b (~150 lines) on `slice/pp1.10-s07b`: `/opportunities/saved` (members only, behind sign-in; soonest confirmed deadline first, then rolling and unconfirmed, then closed, then "No longer available" ones with "Remove from saved", A-8; the approved empty state with "Explore opportunities"); a "Saved opportunities" link on the Hub for members; "Include unverified" also in Preferences; the empty feed shows up to 3 opportunity picks under the approved "Opportunities" heading (P1.8's port, now live). E2E: seed account `picks` (sector agritech, this spec only) and a third listing "E2E Farm Training" (agritech, unverified); `empty-feed-opportunities.spec.ts` (desktop): verified pick only, then "Include unverified" in Preferences adds the training. New text "Saved opportunities" (page title and link) approved by the founder with "aac" (D-192). The picks section keeps its approved title "Find people and projects" though it now lists opportunities too (the founder gave no new wording). Local E2E: the two new specs and preferences pass; feed.spec failed once when run with them and passed 5/5 alone (timing on this PC); a full-suite run follows. | Founder approval | D-437; D-422; A-8; P1.8 S18 | — |
| D-439 | 2026-11-23 | P1.10 | **S07b approved ("aac"); S08 split; S08a built (the curation list).** The founder approved S07b (`d26730d`). The full local browser suite on S07b (2 workers, 207 tests) had 14 failures, nearly all admin specs on desktop plus the PWA installability check; rerun alone on desktop the admin, layout, routing and PWA specs passed 30 of 31 (the one failure wasn't identified before the session restarted). Taken as timing and local-Chrome noise for now; the web PR's CI (the Playwright image) runs the full suite and decides. The end-of-day backup for 2026-11-22 was missed; written on 2026-11-23 (`ayoungvest-2026-11-22.bundle`, 14.4 MB, verified; every P1.10 branch pushed). S08 re-estimated at ~800 (the biggest form so far): S08a the console section and the curation list, S08b the listing form (fields, unconfirmed toggles, deadline entry, source picker, duplicate warning with reason), S08c the action bar (publish with its problems, mark checked, close, archive, hide and unhide), inline source registration and the E2E. S08a (~300 lines) on `slice/pp1.10-s08`: the "Opportunities" console section is on for curators and admins (route guard `CURATION_ROLES`; a curator's `/admin` now opens it); `/admin/opportunities` lists listings newest change first with search, state, verification and the toggles "Not checked for 30 days", "Hidden", "Under review", in the URL; rows open `/admin/opportunities/:id` (S08b; the web slices ship together, so no dead link reaches main). New texts (approved by the founder with "aac", D-192): the intro "Every listing, newest change first. Open one to edit it, check it against its source or publish it.", "New listing", "Search by title or organization", "State", "Verification", "Any", the states "Draft", "Open", "Closed", "Archived", "Verified", "Not verified", "Not checked for 30 days", "Hidden", and the empty state "No listings here" / "Listings you or other curators add appear here. Change the filters, or add a new listing." | Founder approval | D-438; D-253 A-8; P1.2-S03 | — |
| D-440 | 2026-11-23 | P1.10 | **S08a approved ("aac"); S08b built (the listing form).** The founder approved S08a (`4528049`; its admin-shell and routing E2E 14/14 on desktop). S08b on `slice/pp1.10-s08b`: `/admin/opportunities/new` and `/admin/opportunities/:id` (`CurationEditPage`, `ListingForm`, `listing-form.ts`): every OPP-01 field; the source from the register (S08c adds registering one inline), with a warning when its terms don't permit listing; regions and countries; sectors and stages; the deadline as the source states it (date, optional time, the source's zone from a short list, default Africa/Addis_Ababa) or rolling; the summary counter (1,500, or 10,000 when the source permits full text); "Unconfirmed" next to each field that may be unclear; guidance text (summaries, not copies). Checked with the API's schema before sending; server problems land on their fields; a duplicate source link lists the matches and needs a reason (5+ characters) to save anyway. 762 production lines (717 code, 45 texts; tests 174), over 500: **kept as one slice by the founder (recorded exception)**; the founder asked that future slices plan forms with realistic sizes so the 500-line rule stays meaningful. The 41 texts approved by the founder (D-192), four with the founder's wording: "Link to this opportunity on the source’s website", "Date published by the source", "A rolling opportunity has no deadline. Remove the date or untick “Rolling”." and "This is too short. Please add a little more." (typographic apostrophe and quotes, as elsewhere). 11 tests (`listing-form.test.ts`, `curation-edit.test.tsx`). | Founder approval | D-439; D-422; D-346 | — |
| D-441 | 2026-11-23 | P1.10 | **S08b committed; S08c built (actions, inline sources, the curator E2E).** S08b committed alone (`ade7eb0`) after the founder's decision (D-440). S08c (~395 production lines: 307 code in two components, 36 wiring, 51 texts) on `slice/pp1.10-s08c`: `LifecycleActions` on the edit page — Publish (drafts; every reason listed when it can't publish), Mark as checked, Close (open), Archive (not archived), Hide / Show again with a required reason (5+ characters, audited); `InlineSourceDialog` from the form — name, domains, terms link, the date the terms were read, what they allow, a note; names domains already registered; the new source is chosen once its option exists (a real bug found by the E2E: choosing it before the list reloaded left the select empty). `e2e/admin/curation.spec.ts` (desktop; the listing is archived at the end so other specs keep the seed): 3/3 locally with the member check. New texts (all 39 approved by the founder with "aac", D-192): the action labels, dialog titles and texts, "Reason (at least 5 characters)", "This listing can’t be published yet:", four confirmations, seven publish problems, and the source dialog's labels, choices and messages (`opportunities.json` `actions`, `sources`). | Founder decision | D-440; D-422; C-6 | — |
| D-442 | 2026-11-23 | P1.10 | **S08c approved ("aac"); S09 split up front; S09a built (the Sources page).** The founder approved S08c (`a986042`) and its 39 texts. S09 estimated at realistic sizes first (D-440 guidance, ~780): S09a the Sources page (~350), S09b verify and unverify on the edit page (~200), S09c the admin Verifications page with spot checks (~250). S09a (~215 production lines) on `slice/pp1.10-s09`: `/admin/opportunities/sources` (curators and admins; new console section "Sources") lists every source with its domains, what its terms allow, when they were read and how many listings use it; add and edit through one `SourceDialog` (the S08c dialog, renamed and extended to edit); marking a permitted source "not permitted" shows a warning with the listing count and needs a second click ("Mark as not permitted"). New texts (need approval): "Sources" (nav and title), the intro, "Edit source", "Save source", "Edit {{name}}", "Terms read on {{date}}", "{{count}} listing(s)", the empty state, the not-permitted warning (one and many) and "Mark as not permitted" — all approved by the founder with "aac" (D-192), the one-listing warning in Claude's suggested wording ("If it’s open, it goes back to draft…"). | Founder approval | D-441; D-440; A-9 | — |
| D-443 | 2026-11-23 | P1.10 | **S09a approved ("aac"); S09b built (verify and unverify).** The founder approved S09a (`3e83fb9`) and its texts. S09b (~180 production lines) on `slice/pp1.10-s09b`: `VerificationActions` on the listing's edit page — the current label ("Verified by curators on <date>" or "Not verified yet."), "Verify" / "Verify again" with how it was checked (the approved check methods) and a note (5–500), the second-curator message from the API (approved text), and "Remove verification" with a reason. The curator E2E now also verifies the listing; S08b's duplicate-warning test waits up to 4 s (it timed out once under load). New texts (approved by the founder with "aac", D-192): "Not verified yet.", "Verify", "Verify again", "Remove verification", "Verify this listing", its explanation, "How you checked it", "What you checked (at least 5 characters)", "Remove the verification", its explanation, "Listing verified.", "Verification removed." | Founder approval | D-442; D-422 | — |
| D-444 | 2026-11-23 | P1.10 | **S09b approved ("aac"); S09c built (Verifications and spot checks). P1.10 complete in code.** The founder approved S09b (`8ad92d4`). S09c (~240 production lines) on `slice/pp1.10-s09c`: `/admin/opportunities/verifications` (admins only; console section "Verifications"): every verification newest first with the listing (opening its editor), who, when, how and the note, any spot check; filter by curator; "Spot-check" → "Checks out" / "Doesn’t check out" with an optional note (a later check replaces an earlier one; audited). The curator E2E now ends with a spot check on the new listing before archiving it. New texts (approved by the founder with "aac", D-192): "Verifications", the intro, "Curator", "Everyone", "Former curator", "{{name}} on {{date}}: {{method}}", "Spot-check", the dialog title and text, "Note (optional)", "Checks out", "Doesn’t check out", "Spot check recorded.", "Spot check passed/failed on {{date}}", the empty state. **Next: the web PR (S06a–S09c), CI with the full browser suite, the founder's merge yes.** | Founder approval | D-443; D-422 | — |
| D-445 | 2026-11-25 | P1.10 | **S09c approved ("aac"); the P1.10 web merged and live. P1.10 complete.** The founder approved S09c (`ab0bee9`). PR #85 (S06a–S09c): the first CI run failed two admin browser tests whose expectations P1.10 made outdated (a new curator's `/admin` now opens Opportunities; the seed's Hub audit entries pushed the bootstrap entry off the first page, now found with the role-change filter), fixed in `d2fb5bf`; the rerun passed all 11 checks, including the full browser suite in the Playwright image, so the other local failures of 2026-11-22 (D-439) were local noise. The founder said yes; merged at `d2fb5bf` (merge `02ee639`). CI on main run 45540879321 green (all jobs). Render deployed automatically (health `02ee639` at 03:48 UTC); Cloudflare Pages built the merge (check run success); live: `/opportunities` 200 with the Hub page in the build, `GET /api/v1/opportunities` 200, `/sitemap-opportunities.xml` 200. End-of-day backups for 2026-11-23 and 24 were missed while the session was down; bundle written 2026-11-25 (`ayoungvest-2026-11-25.bundle`, verified). The Hub shows "No open opportunities right now" until the seed listings are imported (founder and colleagues, guide in `docs/runbooks/opportunity-seed-guide.md`). | Founder approval | D-444; D-439; D-362 | — |
| D-446 | 2026-11-25 | P1.11 | **P1.11 started; S01 split; texts moved; A-1..A-11 confirmed.** Re-estimate at phase start: S01 is ~800 production lines, not ~470 (7 tables: ~150 schema + ~170 generated migration; vocab and schemas ~150; config ~40; domain ~250; P1.10-S01a with fewer tables was 627). The founder confirmed ("confirmed all"): (1) **split** like P1.10 — **S01a** vocab, schemas, config, migration (~520); **S01b** domain rules and their tests (~280); (2) the **report reason labels move to S07** (first shown in the Report dialog, approved there in context), so S01a/S01b have no on-screen texts; (3) **assumptions A-1 to A-11 confirmed** as written in the P1.11 slice document §10. No new dependencies for S01. Actions minutes check asked of the founder. | Founder approval | D-445; D-440; D-192 | — |
| D-447 | 2026-11-25 | P1.11 | **S01a design choices (founder answers).** (1) Warning history shows **five reason groups** — spam and scams (spam, scam_fraud), abuse (harassment, impersonation), rights (ip_concern), misinformation (false_information), other — and every report **stores its exact reason**; (B) moderator actions also store the **exact reason code** next to the group and the written reason. (2) IP blocks keyed by **IP hash + scope** (scope `search` only for now, A-1). (3) The opportunity rules become **settings with safe bounds**: `OPP_UNDER_REVIEW_REPORTERS` 3 (2–10) and `OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS` 7 (1–30); (A) every change is audit-logged by a **check at API start**: the values are compared with the last recorded ones and a difference writes an audit entry (old, new, actor system) — it records that a change happened, not who changed it in Render. (4) `AUTO_HIDE_THRESHOLDS` empty by default (off for every type); opportunities keep their fixed P1.10 rules outside it. (5) The **"hidden by" column** on posts, comments, projects and updates (A-7) goes in **this slice's migration** (one migration for P1.11). (6) Reporters, actors and appellants are **plain account IDs** (as P1.10); **P1.12 note:** how account deletion and the retention period treat personal data in reports and appeals (reporter IDs, report details, appeal messages) — added to the P1.12 slice document; the retention period for reports and appeals **added to the counsel review list** (P1.12 §1 item 3). | Founder approval | D-446; D-435 | — |
| D-448 | 2026-11-25 | P1.11 | **S01a approved ("aac"), kept as one slice.** Size: 777 production lines added (about 516 hand-written, 202 generated migration, 59 re-aligned schema columns; the startup settings audit, D-447 A, ~80) against ~520 estimated; the founder kept it as one slice. Confirmed: text lengths (moderator reason 5–1,000; decision reason 5–1,000; suggestion override 5–300; appeal message 10–2,000; report details ≤ 1,000), `IP_BLOCK_DEFAULT_HOURS` 24, warning window 1–120 months, suggestion threshold 1–100, exact reason code required on every action except dismiss, a suspension needs an end date (maximum to ask in S05), "hidden by" values `moderation` / `account_restriction`. **Changed:** `AUTO_HIDE_THRESHOLDS` counts are **3–1,000**, so a single report can never hide someone's content. Commit once the full integration suite is green. | Founder approval | D-447 | — |
| D-449 | 2026-11-25 | P1.11 | **S01b rules (founder answers).** (1) An urgent case's review target counts from the **first scam-or-fraud report**, not from when the case opened. (2) On opportunity (curation) cases curators may **dismiss, hide and restore** — never account actions. (3) **Moderators do not work the curation queue** (curators and admins only). (4) The suspension suggestion counts **warnings only**, and **overturned warnings don't count**; the case view still shows every action. (5) Appeal reviewer: never the person who acted; a moderator's action → any other moderator or an admin; an admin's action → **another admin only**; nobody eligible → the same person decides, flagged "self-review" — **every self-review decision must be marked in the case and recorded in the audit log**. (6) Appeals stay possible within the 30 days **after a suspension has ended** (to clear the record). (7) People with several roles count as their **highest role** (admin > moderator > curator > member). Build S01b on its own branch. | Founder approval | D-448; D-e; D-f; D-g | — |
| D-450 | 2026-11-25 | Roadmap | **AI features section requested (docs only; nothing built).** The founder asked for a roadmap section on five AI features after the MVP — opportunity matching, people matching, writing help, smart search, moderation assist — each with what it does, the data it needs, privacy risks, rough monthly cost at pilot size, and size in slices. Answers: (1a) write it **now as a docs-only change, after S01b's questions are settled**; (2a) named **"AI features (after the MVP)"** with its own numbering **AI-1 to AI-5**, each noting the planned phase it would join ("P2" is already the closed-pilot release P2.1–P2.12; AI is planned in P3.10–P3.16); (3a) opportunity matching, people matching and smart search are **AI upgrades of P2.7, P3.8 and P3.11**, cross-referenced, not duplicates; (4d) costs at **100, 500 and 1,000** active users side by side; (5a) priced with **the provider and models chosen in P3.10 at current published prices** (checked when writing; nothing bought). | Founder | D-449 | — |
| D-451 | 2026-11-25 | P1.11 | **S01b choices confirmed (asked again before approval, as the founder asked: all questions before building).** (1a) nobody can report their own item; (2a) the daily report limit counts the **last 24 hours, rolling**; (3a) **admins on curation cases** have the same three actions as curators (dismiss, hide, restore); (4a) overturning a **removal** makes the content **visible** again; (5a) only **the person the action affected** (content owner or account holder) can appeal; (6a) a **self-review** is shown in the case view from the appeal's `selfReview` mark and recorded in the audit log — **no cases-table column** (S06 audits it, S08 shows it). S01b already implemented these; no code change. S01b: 324 production lines (estimate ~280), 28 rule tests. | Founder | D-449; D-450 | — |
| D-452 | 2026-11-25 | Roadmap | **AI features section: details settled, AI-6 added (docs only; nothing built).** Answers: (1) a new **§8A "AI features (after the MVP)"** in this plan after R4; (2) embeddings priced as a **range across two common providers**, D-9 stays open; (3) usage per active user written as **stated assumptions** the founder can adjust; (4) **moderation assist suggests only** (case summary, suggested reason, similar past cases) and never acts; (5) **writing help** for profile, project descriptions and posts, **English only**; (6) every AI feature behind the **P3.10 AI consent** with **its own admin switch** plus the global kill switch; (7) costs in **US dollars**; (8) delivered on **its own docs branch from main as its own PR**, ask before merging. **Added by the founder:** **AI-6 Founder Journey Mentor**, linked to the P3 Mentor phases, in four steps — (1) no AI: journey stages Idea → Validate → Team → MVP → Launch → Grow → Raise with checklists and progress on the project page; (2) AI helper for single tasks; (3) mentor chat grounded in the user's profile and project, our opportunities and people, and a curated Ethiopia knowledge base; (4) agents (e.g. watching for matching grants) — each with data, privacy rules (consent, what the AI may see), cost at 100/500/1,000 users, size in slices and the phase it joins; plus a note that investor documents (pitch deck, cap table) could come through a partnership (e.g. CapKit) instead of being built. Open questions on AI-6 asked before writing. | Founder | D-450 | — |
| D-453 | 2026-11-25 | Roadmap | **AI-6 details (founder answers).** (1) The journey (Idea → Validate → Team → MVP → Launch → Grow → Raise) is a **separate progress track with checklists**; the project stage (PRJ-03) stays as the team describes it, and each journey stage notes which project stages usually fit. (2) Step 1 (no AI) joins **R2 as a new phase**; the AI steps build on it in R3. (3) **Curators write and maintain** the checklists and the Ethiopia knowledge base in the admin console, from sources whose terms permit use; **the founder approves the texts** before they go live (D-192). (4) Agents **notify and draft only**: never submit applications, send messages or contact anyone for the founder; anything more needs the founder's confirmation (P3.14 approvals). | Founder | D-452 | — |
| D-454 | 2026-11-25 | Roadmap | **AI section pricing basis.** Embeddings range priced with **Voyage AI and OpenAI** (D-9 stays open), noting for each **how well it supports Amharic and Afaan Oromoo**; prices looked up on the providers' **public pricing pages** (no account, nothing bought), each with the date checked. | Founder | D-452 | — |
| D-455 | 2026-11-25 | P1.11 | **S02 start (founder answers).** Re-estimate ~650 lines (nine adapters, owner views in five modules, migration, hold query), not ~380: **split into S02a** (ports, the nine target adapters, the hold query; ~400) **and S02b** (owner views, the new moderation columns, index/cache events; ~250). **Profiles get a moderation status and "hidden by" column**, so moderators can hide or remove a profile without suspending the account. **Hidden or removed notes** (connection-request notes, join-request messages, decline notes): the **writer** sees the note with the notice (or the "Removed" placeholder) and an appeal link; the **recipient** sees the request **without the note**; the request itself is unchanged. **Profile snapshot** for moderators: display name, headline, bio and profile photo, frozen at the time of the report. | Founder | D-451; D-447 | — |
| D-456 | 2026-11-25 | P1.11 | **S02 details (founder answers).** The new moderation columns (profiles, connection-request notes, join-request messages, decline notes) go **into migration 0014** (one migration for P1.11; 0014 has never been applied outside the local test database). For a **removed** item the API **omits the body** and sends only the notice; the owner sees the content again only in the appeal's read-only snapshot (S06). The owner's notice carries **state, reason code and action ID**; the web app builds the appeal link once the appeal page exists (S10), so no dead links. **Notes can be reported only by their recipient**: a connection-request note by the person it was sent to, a join-request message by the project's admins, a decline note by the person who asked to join. | Founder | D-455 | — |
| D-457 | 2026-11-25 | P1.11 | **S02a details (founder answers).** (1) Only items the reporter **can open now** through the normal pages can be reported (each module's existing view rules decide: no drafts, deleted items, archived or hidden listings, or private projects they aren't on). (2) The moderator's **snapshot** of a post, comment, update, project or opportunity holds its **text, links and images** at the time of the report; the images are **kept while the case is open**, even if the owner deletes the item. (3) An **open case holds**, for the reported item: the project purge (P1.6), its frozen versions, and the 30-day purge of content the owner deleted, with its images; account deletion is left to P1.12. (4) After a case closes, frozen evidence is **kept until the P1.12 retention rules** (with counsel's review, already on the counsel list). | Founder | D-456 | — |
| D-458 | 2026-11-25 | P1.11 | **Keeping a reported item's images (founder answer).** Finding: deleted posts, updates and comments are only marked deleted today (their images stay; the 30-day purge, `REMOVED_CONTENT_HOLD_DAYS`, is not built yet — P1.12 builds it and **must call the hold query**, noted in the P1.12 plan); but project images and profile photos are deleted from storage at once when removed or replaced. Decision: when a report freezes the snapshot (**S03**), its images are **copied into a private evidence folder** only moderators can read, for every item type, without changing how teams or people manage their images; the copies are deleted under the P1.12 rules. S02a's snapshot returns the image references to copy. | Founder | D-457 | — |
| D-459 | 2026-11-25 | P1.11 | **S02a approved ("aac", `b667dd1`, 490 lines); S02b owner views (founder answers).** (1) **Projects:** hidden → the **whole team** still sees and edits the project with "Hidden by moderators" and the reason, the owner gets the appeal link; removed → the team sees **only the "Removed by moderators" placeholder**, the owner gets the appeal link. (2) While a post, update or comment is **hidden**, its owner may **edit** it (it stays hidden until a moderator restores it; the change is kept as a version for the case) or **delete** it; **removed** items can't be edited, only appealed. (3) Owners see their hidden or removed items **on the item's page and in their own lists** (their activity, the project's update log, the comment thread), each with the notice; others see nothing there. (4) **Hiding a profile** hides only the profile page, its preview and its search card; the person's posts and comments stay unless moderated separately (hiding everything is what a suspension does, S05). | Founder | D-455 to D-458 | — |
| D-460 | 2026-11-25 | P1.11 | **Hidden or removed comments with replies (founder answer).** Other readers see a **"Removed by moderators" placeholder** where the comment was, with its replies below it, like P1.8's other placeholders (a new comment state); a comment without replies simply disappears for them. Its author sees it with the notice (D-459). | Founder | D-459 | — |
| D-461 | 2026-11-25 | P1.11 | **S02b split and two owner-view rules (founder answers).** Re-estimate ~550 lines (owner views across six item kinds, the columns, search/preview updates), not ~250: **S02b** = the new moderation columns (profiles, connection-request notes, join-request messages, decline notes; in 0014) and the owner views for **posts, updates and comments** (~300); **S02c** = owner views for **projects, profiles and notes**, plus the **search and preview updates** (~250). A **hidden project update** is seen in the update log by **its author and the project's owner and admins**, with the notice (the author gets the appeal link); other teammates and readers don't see it. **Notes:** the writer sees the notice **where the note is shown today** (outgoing connection requests); for join-request messages and decline notes **only in the moderation notification** with the reason and appeal link (S04); no new pages. | Founder | D-455; D-459 | — |
| D-462 | 2026-11-25 | P1.11 | **Own home feed (founder answer).** A hidden or removed post does **not** appear in its owner's home feed; the feed shows only live posts to everyone. The owner sees it on its page and in their activity list (D-459). | Founder | D-459 | — |
| D-463 | 2026-11-25 | P1.11 | **Deleting removed content (founder answer).** An owner **may delete** their own post, update or comment after moderators removed it (people can always delete their own content); deleting only marks it deleted, and the case's frozen copy and images stay as evidence, so moderation and appeals are unaffected. Editing a removed item stays refused (D-459). | Founder | D-459 | — |
| D-464 | 2026-11-25 | P1.11 | **S02b approved ("aac"), with its one on-screen text.** Founder choice during the build: the thread's placeholder for a moderated comment with replies gets **new text now**; approved wording: **"This comment was removed by moderators."** (`feed:comments.removedByModerators`). The moderation columns went into 0014 (test database reset with the founder's explicit consent, prompted by Prisma). Also fixed: the comment thread showed a hidden comment to everyone as visible. Size: 369 production lines (27 re-aligned schema columns), estimate ~300. Checks: 7 owner-view tests; full API integration green; web unit 462/463 in the parallel run (the curation editor test, under load; passes alone). | Founder approval | D-459 to D-463; D-192 | — |
| D-465 | 2026-11-25 | P1.11 | **S02c start (founder answers).** A **removed project**: every project page and action answers "not found" for everyone, **the team included**, except the "Removed by moderators" placeholder and **the owner's right to delete** the project (as D-463); open join requests and invitations stay but **can't be answered** until it is restored. **Own profile:** while **hidden** the person may edit it (it stays hidden until a moderator restores it); while **removed** they see only the notice and can appeal, not edit; account settings stay usable either way. | Founder | D-459; D-463 | — |
| D-466 | 2026-11-25 | P1.11 | **Removed placeholders keep the name (founder answer).** The placeholder of a removed **project** shows its **title** to the team, and a removed **profile** shows the person **their own display name**, with "Removed by moderators", the reason and the appeal link — nothing else; the owner can then type the title to delete the project (P1.6 confirmation unchanged). | Founder | D-456; D-465 | — |
| D-467 | 2026-11-25 | P1.11 | **Refused edits of removed items (founder answer).** A new error **`REMOVED_BY_MODERATORS`** (409) with the text **"Moderators removed this, so it can't be changed. You can appeal the decision."**, used when someone edits their removed profile, and also for removed posts, updates and comments (which answered "not found" since S02b). The wording is approved with S02c's "aac". | Founder | D-459; D-465; D-192 | — |
| D-468 | 2026-11-25 | P1.11 | **S02c approved ("aac"), with its one on-screen text; S02 complete.** Approved wording: **"Moderators removed this, so it can’t be changed. You can appeal the decision."** (`errors:REMOVED_BY_MODERATORS`). Delivered: hidden project → team sees and edits with the notice, others "not found"; removed project → the team gets only title and notice (`RemovedProjectDto`), every other page and action closed, the owner may delete or restore; hidden profile → owner sees and edits with the notice, others "not found", out of search and previews; removed profile → owner sees only the name and notice, profile writes answer `REMOVED_BY_MODERATORS`; connection-note writers see the notice on outgoing requests, recipients don't see a hidden note; hidden join-request messages and decline notes are no longer shown; status changes publish ProjectUpdated / ProfileUpdated. Size: 390 production lines (estimate ~250). Checks: 6 new tests; full API integration 572/572; unit fixtures updated for the new field; web curation-list test failed once under parallel load, passes alone. | Founder approval | D-465 to D-467; D-192 | — |
| D-469 | 2026-11-25 | P1.11 | **S03 start (founder answers).** Re-estimate ~650 lines, not ~460: **split** — **S03a** POST /reports with the limits, opening or joining cases, urgency, the evidence freeze (with the image copies, D-458) and P1.8's "also report" (~350); **S03b** the opportunity report rules, the dormant auto-hide path, report-abuse tracking, My reports and the reporter notices (~300). **My reports at 90 days:** the entry leaves the reporter's list, but the report stays with its case as evidence under the P1.12 retention rules. **Report abuse:** **3** reports rejected as abusive **within 90 days** add one "report abuse" entry for admins (both settings); nothing is restricted automatically. **Freeze:** when the case opens, and again on a later report only if the item was edited since (each reported version kept; images copied once per distinct version). | Founder | D-458; D-i; A-4 | — |
| D-470 | 2026-11-25 | P1.11 | **Reporter eligibility and burst limit (founder answers).** For the opportunity instant hide (P1.10 rule): **"verified" = email verified** (the only verification in R1; P3.6 badges can tighten it); **"not restricted" = account active** (not suspended or banned), **no search restriction**, and **no open report-abuse entry**. Reporting also gets a **burst limit of 5 requests a minute** per account and per IP (existing rate limiter), besides the 10-a-day limit. | Founder | D-469 | — |
| D-471 | 2026-11-25 | P1.11 | **Evidence for every target type (founder answer).** A new **case snapshots** table (added to the not-yet-deployed migration 0014) stores each reported version of any item — title, text, links and the evidence-image copies — for every target type; posts, updates and comments also keep their P1.8 frozen version. Moderators always see exactly what was reported. | Founder | D-458; D-469 | — |
| D-472 | 2026-11-25 | P1.11 | **S03a approved ("aac"), with its four on-screen texts.** Approved error texts: `ALREADY_REPORTED` "You’ve already reported this. Thank you — we’ll review it."; `REPORT_DAILY_LIMIT` "You’ve sent the most reports allowed in 24 hours. Please try again later."; `CANNOT_REPORT_OWN` "You can’t report your own content."; `NOT_REPORTABLE` "This can’t be reported yet." Delivered: `POST /reports` (confirmed email; 1 per person and item, 10 in 24 hours, 5 a minute per account and IP — the earlier reserved `report` policy of 20 an hour replaced); joining or opening the case in its queue (routing, urgency from the first scam report); `case_snapshots` (added to 0014; test database reset with the founder's consent) with evidence-image copies after commit (`Storage.copy`, existing S3 package), a new snapshot only when the item changed; the P1.8 freeze through the content targets; `ReportCreated` event. P1.8's "also report" needs no API binding (S07 calls POST /reports). Size: 479 production lines (40 schema + generated migration), estimate ~350. Checks: 6 new tests; full API integration 578/578; unit shared 106, API 516, web 463. | Founder approval | D-469 to D-471; D-192 | — |
| D-473 | 2026-11-25 | P1.11 | **S03b choices (founder answers).** (1) The opportunity **"Under review"** badge clears **when its case closes with no violation** (curators dismiss); if they hide, it stays hidden as decided; a later case counts from zero. (2) **No extra curator notification** for the badge or an automatic scam hide: the case is already at the top of the curation queue, and every automatic step is audited. (3) The dormant **auto-hide** for other types, once switched on, records a **"hide" moderation action by the system** (audited), so the owner gets the usual notice and can appeal; the case stays open for a moderator to confirm or restore. (4) **My reports** shows, per entry: the item type, the date, the reason chosen, "Open" or "Reviewed", and a link to the item while they can still see it — never the outcome beyond the generic notice, nor who else reported. Design: S03b defines a `CaseResolved` event (published by S04) whose handlers send the reporter notices, clear the badge and track report abuse. | Founder | D-469; D-470 | — |
| D-474 | 2026-11-25 | P1.11 | **S03b approved and committed (founder "aac").** Kept as **one slice at 512 lines**, a recorded exception to the 500-line rule (12 over; estimate was ~300). Approved texts: the reporter notices "Thanks — we reviewed your report and took action." and "Thanks — we reviewed your report and found no violation." Full integration suite green (586/586). | Founder | D-473 | — |
| D-475 | 2026-11-25 | P1.11 | **S04 start (founder answers).** Re-estimate ~650 lines, not ~430: **split** — **S04a** case list, case detail, the actions (dismiss, hide, remove, restore, warn), report statuses, publishing `CaseResolved`, and closing curation cases from P1.10 curator actions (~380); **S04b** owner notices, the essential email, appeal links (single-use, 30 days) and the `moderation_case` resolver (~270). **Curator actions on a reported listing:** keep the P1.10 audit **and** record a moderation action on the case by that curator (hide / close / archive → "action taken"; mark checked or unhide → "no violation"), so the case history is complete. **Dismissals:** all reports "no violation" by default; the moderator can mark **individual reports** as abusive. **Restore:** reports close as "no violation" (reporters get that notice); the owner is told the item was restored (S04b). | Founder | D-469; D-473 | — |
| D-476 | 2026-11-26 | P1.11 | **S04a action choices (founder answers).** (1) **Hide or remove can also warn the owner in one step** (an optional "also warn" choice): one case resolution, two recorded actions, both audited and both appealable. (2) The **reason for not following a suspension suggestion** is stored **on the moderation action and in its audit entry**, visible in the case history to moderators and admins. | Founder | D-475; D-449 | — |
| D-477 | 2026-11-26 | P1.11 | **Listing actions in the case history (founder answer).** The P1.10 curator steps that close a reported listing's case get their **own codes** in the append-only action list: `close_listing`, `archive_listing`, `mark_checked`; hide and unhide reuse `hide_content` / `restore_content`. They are recorded only through the P1.10 actions, never through the case-action endpoint. No migration (codes are text). | Founder | D-475 | — |
| D-478 | 2026-11-26 | P1.11 | **S04a split again (founder answer).** Built, S04a came to 874 production lines (estimate ~380). Split: **S04a** = the actions (dismiss, hide, remove, restore, warn; also-warn, abusive reports, the suggestion check) and the P1.10 curator steps closing cases, trimmed under 500; **S04b** = the queue list and the case view (~300); the owner notices, essential email, appeal links and the `moderation_case` resolver move to **S04c**. | Founder | D-475 | — |
| D-479 | 2026-11-26 | P1.11 | **S04a approved and committed (founder "aac").** 496 production lines (after the D-478 split); no new on-screen texts. Full integration suite green (593/593). Next: S04b (queue list and case view), questions first. | Founder | D-475 to D-478 | — |
| D-480 | 2026-11-26 | P1.11 | **S04b choices (founder answers).** (1) **Evidence images** in the case view get **signed links valid 5 minutes**, for the staff who may open that queue; **each case-view opening is audited**. (2) The queue list shows **open cases by default**, with a **`status=resolved` filter** listing closed ones newest first, under the same role limits. (3) The case shows the owner's **display name, highest role, account status** and account ID. | Founder | D-458; D-478 | — |
| D-481 | 2026-11-26 | P1.11 | **S04b approved and committed (founder "aac").** 446 production lines; no new on-screen texts. Full integration suite 596/597, the one failure a rate-limit timeout under load that passed twice alone. Next: S04c (owner notices, essential email, appeal links, `moderation_case` resolver), questions first. | Founder | D-480 | — |
| D-482 | 2026-11-26 | P1.11 | **S04c choices (founder answers).** (1) Owner notices and emails show the **reason category only** in plain words, with a link to the rules; the moderator's written reason stays internal. (2) Appeal links for content actions and warnings are **normal sign-in links** to the appeal page; single-use 30-day tokens stay for suspended or banned accounts (S05, D-e). (3) A **restore** tells the owner **in-app only**. (4) The **automatic hide** (D-473) gets the **same notice and email** as a moderator's hide, worded "hidden while moderators review", with an appeal link. | Founder | D-473; D-475; D-e | — |
| D-483 | 2026-11-26 | P1.11 | **S04c approved and committed (founder "aac").** 170 production lines plus 42 lines of texts. Approved texts: the in-app notices "Moderators hid some of your content. Open it to see why and how to appeal.", "Some of your content is hidden while moderators review reports about it.", "Moderators reviewed your content and made it visible again."; the reason groups in emails (spam or scams; harassment or impersonation; intellectual property concerns; false information; another Code of Conduct concern); the four emails (hidden, hidden while we review, removed, warning) with the shared lines "You can read the Code of Conduct at {{rulesUrl}}." and "If you think this was a mistake, you can appeal within {{appealDays}} days." and the button "Review and appeal" (wording in `packages/shared/locales/en/email.json`, `moderation`). Full integration suite 600/600. **S04 complete.** Next: S05 (account restrictions, IP blocks, search restriction), questions first. | Founder | D-482 | — |
| D-484 | 2026-11-26 | P1.11 | **S05 start (founder answers).** Re-estimate ~900 lines, not ~480: **split in three** — **S05a** suspend/ban/unsuspend core (status, sessions revoked, content hidden and restored, events, the expiry job, the sign-in reason and appeal link, direct user actions); **S05b** ban extras (project transfer, withdrawn requests and invitations, affected owners notified) and the single-admin CLI; **S05c** IP blocks and search restriction. **Suspension or ban → an essential email** with the reason group, the end date for a suspension, and a **single-use 30-day appeal link that works signed out** (D-e). **Suspension end** (automatic or unsuspend) → **in-app notice only**. **Suspensions last at most 365 days** (a setting); longer means a ban, and extending an active suspension follows the same limit. | Founder | D-475; D-e | — |
| D-485 | 2026-11-26 | P1.11 | **S05a choices (founder answers).** (1) A suspension hides the person's **profile, posts, comments and the project updates they wrote** (a ban also their owned projects without other members), all marked hidden by the account restriction and restored when it ends; projects with other members stay, the person showing as "A member" (A-8). (2) The **sign-in appeal link**: only after the **correct password**, a **fresh single-use 30-day token** replacing any unused older one (at most one a minute); a wrong password shows no link. | Founder | D-484; A-7; A-8 | — |
| D-486 | 2026-11-26 | P1.11 | **S05a approved and committed (founder "aac"), kept as one slice at 593 lines** (a recorded exception; it includes the fix below). Approved texts: the in-app notice "Your suspension has ended. Your profile and content are visible again."; the suspension email (subject "Your AyoungVest account is suspended"; "Moderators suspended your account until {{until}} because of {{reason}}. Until then you can't sign in, and others can't see your profile or content."), the ban email (subject "Your AyoungVest account is banned"; "Moderators banned your account because of {{reason}}. You can no longer sign in, and others can't see your profile or content."), their shared lines ("You can read the Code of Conduct at {{rulesUrl}}."; "If you think this was a mistake, you can appeal within {{appealDays}} days with the button below. The link works once, for {{linkDays}} days.") and the button "Appeal this decision". **Fix found while building:** the separate worker never registered the moderation targets, so S03b's case follow-ups (badge, abuse check) would fail there; the API and the worker now both call one `registerModerationHooks`. New setting `SUSPENSION_MAX_DAYS` (365). Full integration suite 605/605. Next: S05b (ban extras, single-admin CLI), questions first. | Founder | D-484; D-485 | — |
| D-487 | 2026-11-26 | P1.11 | **S05b choices (founder answers).** (1) The **team notice** goes only on a **ban**, to the other owners and admins of the person's shared projects: "A member of {{target}} can no longer take part in AyoungVest." (wording for approval), plus the ownership news if it moved to them; no reason, no name beyond "A member" (A-8). Suspensions tell the team nothing. (2) **Withdrawals only on a ban:** pending connection requests, project invitations and join requests are withdrawn, silently for the other side; a suspension keeps them. (3) The **single-admin command** needs `--operator "<name and reason for access>"` and `--reason`, kept in the audit entry (actor `system`), and refuses to run against anyone who is not the only admin. | Founder | D-484; A-8 | — |
| D-488 | 2026-11-26 | P1.11 | **S05b approved and committed (founder "aac").** 170 production lines. Approved texts: "A member of {{target}} can no longer take part in AyoungVest." and "A member of {{target}} can no longer take part in AyoungVest, so you’re now its owner." Command: `npm run moderation:act -w @ayoungvest/api -- --target <userId> --action <…> --reason "<…>" --reason-code <code> [--until <ISO>] --operator "<…>"` (builds the full container, so it needs the server's Redis too). Full integration suite 608/608. Next: S05c (IP blocks, search restriction), questions first. | Founder | D-487 | — |
| D-489 | 2026-11-26 | P1.11 | **S05c choices (founder answers).** (1) **Admins only** set and lift IP blocks and account search restrictions, every change audited. (2) **IP block 1 hour to 30 days** (default `IP_BLOCK_DEFAULT_HOURS`, 24) and **account search restriction up to 90 days**, both settings; longer abuse means a suspension. (3) Blocked or restricted searchers get **403 SEARCH_RESTRICTED** with a **generic message and no end time** (same for both; wording for approval). (4) **No notice** to the person. | Founder | D-447; A-1 | — |
| D-490 | 2026-11-26 | P1.11 | **S05c approved and committed (founder "aac", option 1).** 316 production lines. Approved text: SEARCH_RESTRICTED "Search isn’t available to you right now. Please try again later." New settings `IP_BLOCK_MAX_HOURS` (720) and `SEARCH_RESTRICTION_MAX_DAYS` (90). Full integration suite 610/610. **S05 complete.** Next: S06 (appeals API), questions first. | Founder | D-489 | — |
| D-491 | 2026-11-27 | P1.11 | **S06 start (founder answers).** Re-estimate ~650 lines, not ~330: **split** — **S06a** the appeal context (read-only snapshot), making an appeal signed in or by token, one per action, the 30-day window; **S06b** the reviewers' list, deciding, reversing effects, self-review, decision notices and email. **Appeals are their own list** (the `appeals` table with its status and 7-day review target), apart from report cases, not a moderation case. **Self-review only by an admin**, only when no other moderator or admin may review; a moderator's appeal always waits for someone else. The **decision** (upheld or overturned) is told **in-app and by essential email**. | Founder | D-e; A-9 | — |
| D-492 | 2026-11-27 | P1.11 | **S06a approved and committed (founder "aac").** 368 production lines. Approved texts: NOT_APPEALABLE "This decision can’t be appealed."; ALREADY_APPEALED "You’ve already appealed this decision. We’ll let you know the outcome."; APPEAL_WINDOW_CLOSED "The time to appeal this decision has ended." Approved the new `appeal` rate-limit policy: 10 an hour per IP (the token path has no account). Full integration suite 613/613. Next: S06b (review, decide, reverse, notices), questions first. | Founder | D-491 | — |
| D-493 | 2026-11-27 | P1.11 | **S06b choices (founder answers).** (1) The appellant sees the **outcome only** (upheld or overturned) with the reason group of the original action; the reviewer's written reason stays internal (like D-482). (2) An **overturned ban** whose shared projects passed to another admin adds the line "Projects that passed to another team admin stay with them; you can ask them to offer ownership back." (wording for approval; only when that happened; A-10). (3) The reviewers' list shows **open appeals the viewer may decide, overdue first, then by review target**; `status=decided` lists decided ones newest first; admins also get `GET /admin/appeals/self-reviews`. | Founder | D-491; A-10 | — |
| D-494 | 2026-11-27 | P1.11 | **S06b approved and committed (founder "aac").** 467 production lines. Approved texts: in-app "We reviewed your appeal and kept the decision." and "We reviewed your appeal and reversed the decision."; the upheld email (subject "We reviewed your appeal"; "We reviewed your appeal about {{reason}} and kept the decision."; "You can read the Code of Conduct at {{rulesUrl}}."); the overturned email (subject "Your appeal was accepted"; "We reviewed your appeal about {{reason}} and reversed the decision.") and its projects line ("Projects that passed to another team admin stay with them; you can ask them to offer ownership back."). The S01b review rule now allows self-review by an admin only (D-491). Full integration suite 616/616. **P1.11 API complete (S01a–S06b).** Next: the web slices (S07 onward), questions first. | Founder | D-493 | — |
| D-495 | 2026-11-27 | P1.11 | **S07 start (founder answers).** Re-estimate ~750 lines, not ~380: **split** — **S07a** the Report dialog, the menu item, My reports, and reporting posts, comments, updates, projects, profiles and opportunities; **S07b** the private notes (connection-request notes, join-request messages, decline notes), the P1.8 "also report" checkbox and the P1.7 block-dialog link. **"Report" sits in each item's ⋯ (More) menu** with the `flag` icon, never as a visible button, and is hidden on your own items. **Reasons show a label and a one-line hint** (drafts for approval). | Founder | D-446 | — |
| D-496 | 2026-11-27 | P1.11 | **S07a approved and committed (founder: "run checks, then aac").** 359 production lines (web). Checks before the commit: full integration suite 616/616; the new end-to-end spec `apps/web/e2e/report.spec.ts` (B posts, A reports it as a scam from the ⋯ menu, My reports lists it as Open with the link) passed on desktop and mobile Chrome; the dialog screenshot looked right at phone width. The Chrome extension was not connected, so the browser check ran through Playwright. Approved texts: everything in `packages/shared/locales/en/moderation.json` as of this commit (dialog titles, intro, prompts, the seven reasons with hints, item types, My reports) and `common.report` ("Report", "Send report", from docs/product/action-labels.md). API fix: the profile link is `/u/<id>`. Next: S07b (private notes, "also report", block link), questions first. | Founder | D-495 | — |
| D-497 | 2026-11-27 | P1.11 | **S07b choices (founder answers).** (1) The P1.8 remove dialogs' **"Also report"**: ticking it shows the seven reasons (with hints) inside the dialog, one required; the removal happens, then the report is sent; a report error never undoes the removal. (2) The P1.7 **block dialog** gets an **"Also report {{name}}"** checkbox with the reason list; on "Block" the report is sent first, then the block (after blocking, the profile can no longer be reported). | Founder | D-495 | — |
| D-498 | 2026-11-27 | P1.11 | **S07b approved and committed (founder "aac").** 187 production lines. **Order changed from D-497 (approved):** "Also report" sends the report **first**, because a removed comment or update, or a blocked profile, can no longer be reported; for removals a report error never stops the removal (shown as a message); for blocking, a report error stops the block. The join status now carries the declined request's id during the cooldown when there is a note. Approved texts: "Also report this comment", "Also report this update", "Also report {{name}}", "The report is private: nobody is told who sent it." Full integration suite 616/616. **S07 complete.** Next: S08 (web moderation queue and case detail), questions first. | Founder | D-497 | — |
| D-499 | 2026-11-27 | P1.11 | **S08 start (founder answers).** Re-estimate ~1,000 lines (forms in full, D-440), not ~470: **split in three** — **S08a** the queue page (tabs per role, urgent first, review-target countdown, overdue, the closed filter) and the curators' Reports tab; **S08b** the case page (snapshots with evidence images, the revisions link, reports, the owner's history); **S08c** the action form. **Placement as planned:** a "Moderation" section for moderators and admins (tabs Moderation, and Admin for admins); curators get a "Reports" tab in the P1.10 Opportunities section. **One action form on the case page:** choose the action, then its fields appear; one confirm button naming the action. | Founder | D-440; D-480 | — |
| D-500 | 2026-11-27 | P1.11 | **S08a approved and committed (founder "aac").** 309 production lines (web). Admin console → Moderation (`/admin/moderation`) with the Admin tab for admins and Open/Closed; Opportunities → Reports (`/admin/opportunities/reports`) for curators and admins. E2E `moderation-queue.spec.ts` passed on desktop and phone; its accessibility check caught tabs pointing at missing panels (fixed). Approved texts: `admin.json` `moderation.*` and `curation.tabs`, `curation.reportsTitle`, `curation.reportsIntro` as of this commit. Next: S08b (the case page), questions first. | Founder | D-499 | — |
| D-501 | 2026-11-27 | P1.11 | **S08b choices (founder answers).** (1) **One case page** `/admin/moderation/cases/:id` for moderators, admins and curators (curators only their curation cases; the server checks); rows in both queues link to it, "Back" returns to the queue. (2) **Evidence images as thumbnails** under each snapshot, opening full size in a new tab (links last 5 minutes, D-480). (3) **Earlier versions in a dialog** ("View earlier versions": each version with date and text, newest first; opening it is audited by the P1.8 API). | Founder | D-499; D-480 | — |
| D-502 | 2026-11-27 | P1.11 | **S08b approved and committed (founder "aac").** 304 production lines (web). The case page `/admin/moderation/cases/:id` (all staff roles; the server decides): reported versions with evidence thumbnails, the earlier-versions dialog (audited P1.8 API), reports with reporter links, actions on the case, the owner's recent history and counting warnings. E2E `moderation-queue.spec.ts` extended (opens the case and the earlier versions), passed on desktop and phone. Approved texts: `admin.json` `moderation.case.*` (title "Case: {{item}}") and `moderation.json` `groups` and `actions` as of this commit. Next: S08c (the action form), questions first. | Founder | D-501 | — |
| D-503 | 2026-11-28 | P1.11 | **S08c choices (founder answers).** (1) **Suspension end:** presets 1, 3, 7, 30 or 90 days, plus "Other date" with a date field (ends at the same time of day); never past the 365-day setting. (2) **Reason code preselected** with the reason most reporters chose; the moderator can change it. (3) **After acting:** a "Done" message and back to the open queue (the case is then under Closed). | Founder | D-499; D-484 | — |
| D-504 | 2026-11-28 | P1.11 | **S08c approved and committed (founder "aac").** 302 production lines (web). The action form on open cases, placed last on the case page (after the evidence and history; read first, then decide): per-action fields, the reason preselected with the most reported one, suspension presets or a date, "also warn", abusive reports on a dismissal, the suggestion banner with the required reason; "Done" and back to the queue. E2E extended (hide → Closed), passed on desktop and phone. Approved texts: `admin.json` `moderation.form.*` and `moderation.case.editListing` as of this commit. **S08 complete.** Next: S09 (appeals console, admin user extras, search-abuse actions), questions first. | Founder | D-503 | — |
| D-505 | 2026-11-28 | P1.11 | **S09 start (founder answers).** Re-estimate ~900 lines (it also needs a small API for a user's moderation history and the reports against them), not ~400: **split in three** — **S09a** the appeals list, the decide dialog and the admins' self-review list; **S09b** on the admin user page, the moderation history, the reports against them and direct actions (warn, suspend, ban, unsuspend), with the small API; **S09c** on the search-abuse page, IP blocks and account search restrictions (set, list, lift). **Appeals live as a tab in the Moderation section** ("Cases", "Appeals", and "Self-reviews" for admins). **The decide view** shows the appeal message, the original action with its reason category, the moderator's reason for the record, when it is due, and a link to the case; then Uphold or Overturn with a written reason. | Founder | D-491; D-493 | — |
| D-506 | 2026-11-28 | P1.11 | **S09a approved and committed (founder "aac").** 430 production lines. Moderation tabs (Cases, Appeals, Self-reviews for admins), the appeals list and the decide dialog (decision appealed, the record's reason, the appeal, due, case link; Uphold or Overturn with a reason); the appeals API also returns the record's reason and the case id. Approved texts: `admin.json` `moderation.tabs`, `moderation.appeals`, `moderation.selfReviews` as of this commit. Next: S09b (admin user page extras), questions first. | Founder | D-505 | — |
| D-507 | 2026-11-28 | P1.11 | **S09b choices (founder answers).** (1) **One "Moderation" panel** on the admin user page: account state (suspended until, banned, search restricted), every action on the person newest first (reversed ones marked), and the cases about their items (open and closed, linking to each case). (2) **Direct actions hierarchy-aware:** Warn, Suspend, Ban, and Lift suspension (when suspended) in one dialog like the case form, shown only when the viewer may act on the person (moderators on members and curators; admins also on moderators; never on yourself). (3) **Search restriction on both pages:** on the user page (admins only: restrict or lift) and on the search-abuse page in S09c. | Founder | D-505; D-489 | — |
| D-508 | 2026-11-28 | P1.11 | **S09b approved and committed (founder "aac"), kept as one slice at 639 lines added / 54 removed** (a recorded exception; it includes the shared suspension picker refactor). The Moderation panel on the admin user page (state badges, actions, reports about their items), hierarchy-aware direct actions (warn, suspend, ban, lift; the override reason when the server asks), the search restriction for admins, and the API `GET /moderation/users/:id` (moderators and admins). Full integration suite 617/617. Approved texts: `admin.json` `moderation.user.*` as of this commit. Next: S09c (search-abuse actions), questions first. | Founder | D-507 | — |
| D-509 | 2026-11-28 | P1.11 | **S09c choices (founder answers).** (1) **IP blocks from the search-abuse page:** 1 hour, 24 hours (preselected, the default setting), 7 days or 30 days, with a reason; account rows get "Restrict search" (1, 7, 30, 90 days) as on the user page. (2) **An "In force" list on top:** current IP blocks and account search restrictions, each with its end, reason and "Lift" (with a reason); the intro's "Actions on these come later" is replaced; report-abuse entries (S03b) get their own label in the rows. | Founder | D-489; D-505 | — |
| D-510 | 2026-11-28 | P1.11 | **S09c approved and committed (founder "aac").** 279 production lines. Search-abuse page: "In force" (IP blocks and search restrictions with Lift and a reason; accounts by name, the blocks list now carries display names), Block IP on visitor rows (1 h, 24 h preselected, 7 d, 30 d), Restrict search on account rows, the "Report abuse" label, the new intro. Approved texts: `admin.json` `searchAbuse.*` as of this commit. **S09 complete.** Next: S10 (member-facing restriction and appeal pages, owner notices), questions first. | Founder | D-509 | — |
| D-511 | 2026-11-28 | P1.11 | **S10 start (founder answers).** Re-estimate ~600 lines, not ~380: **split** — **S10a** the restricted-account page and the appeal page (signed in and by the emailed link); **S10b** the owner notices on posts, comments, updates and projects, with their "Appeal" links. **A suspended or banned person who signs in with the right password gets their own page**: suspended until … or banned, the reason in plain words, the Code of Conduct link and "Appeal this decision" (the fresh link from the sign-in answer, or a note to use the emailed one when a link was made less than a minute ago). **After an appeal is sent**: a confirmation with the timing ("within 7 days", told by email when signed out; in notifications and by email when signed in); the form goes away. | Founder | D-485; D-491 | — |
| D-512 | 2026-11-28 | P1.11 | **S10a approved and committed (founder "aac").** 302 production lines (web). The restricted-account page after sign-in (`/account-restricted`) and the appeal page (`/appeals/:actionId` signed in, `/appeal?token=` from the email): decision, reason, deadline, the reviewed version read-only, the message, the confirmation with timing, plain refusals; a used or expired link has its own text. E2E: the member appeals from the notice (desktop and phone). Approved texts: `auth.json` `restricted.*` and `moderation.json` `appeal.*` as of this commit. Next: S10b (owner notices), questions first. | Founder | D-511 | — |
| D-513 | 2026-11-28 | P1.11 | **S10b choices (founder answers).** (1) **A short banner at the top of the owner's own item** — "Hidden by moderators — only you can see this" or "Removed by moderators", the reason and "Appeal" (wording for approval) — on **posts, updates, comments, projects** (hidden: the team sees it; removed: a page with just the title and the notice; the web project page gains the removed view it lacked) **and the owner's own profile**. (2) **"Appeal" is always shown**; the appeal page says when it is too late, already appealed or reversed. | Founder | D-459; D-465; D-511 | — |
| D-514 | 2026-11-28 | P1.11 | **S10b approved and committed (founder "aac"). P1.11 complete in code** (S01a–S10b on stacked branches up to `slice/pp1.11-s10b`). 57 production lines: the owner's notice on posts, updates, comments, projects and the own profile, and the removed-project view the web lacked. E2E extended (the member sees the notice on the hidden post, then appeals), desktop and phone. Approved texts: `moderation.json` `notice.*`. Next: the P1.11 pull request (combined onto main), ask before opening and merging. | Founder | D-513 | — |
| D-515 | 2026-11-28 | P1.11 | **P1.11 merged; deploy waits for the Actions reset (founder answer).** Docs PR #86 merged (`075ab37`, founder yes). P1.11 combined onto main as `slice/pp1.11-pr` and opened as **PR #88**; CI first failed on `e2e/admin/shell.spec.ts` (the admin nav without Moderation, missed in S08a), fixed in `348297b`; then all checks green; **merged (`0e5f77a`, founder yes)**. **CI on main did not run:** GitHub Actions is at 2,000/2,000 included minutes with a $0 budget (blocked until the reset on **2026-12-01**). So **Render did not deploy** (the live API stays on `075ab37`, P1.10), while **Cloudflare Pages already serves the P1.11 web** (it builds main by itself): until the API deploys, the new Report action, admin moderation pages and appeal links answer with errors (no data at risk). main's tree equals the PR head that passed every check. **Founder: wait for the reset; meanwhile work without GitHub** (local commits; branch pushes for backups start no workflow; no PRs or merges). **On 2026-12-01:** rerun CI on main, confirm the automatic Render deploy (migration 0014 in the release step) and /health, then this closeout docs PR. | Founder | D-514; D-362 | 2026-12-01 |
| D-516 | 2026-11-28 | P1.12 | **P1.12 start (founder answers).** Built locally while Actions is blocked (D-515), on `slice/pp1.12-*` branches from `docs/p111-closeout`. **A-1 to A-7 confirmed as written** (export downloads in the audit log and a small table; IP acknowledgements kept pseudonymized; one stable pseudonymous ID per deleted person, keyed with a server secret; the email kept only inside the purge job until the final email; exports allowed during the grace period; typing "DELETE" plus the password check; "Show me in people search" and "Show me in suggestions", both on). **Reports and appeals of a person who deletes their account (D-447):** open cases keep their reports and appeals as evidence under the pseudonymous ID (D-e); for closed ones the free text (report details, appeal message) is erased and the IDs pseudonymized, the outcome kept; revisit when counsel answers item 3. | Founder | D-a–D-j; D-447 | — |
| D-517 | 2026-11-28 | P1.12 | **S01 choices (founder answers).** (1) The **coverage test** passes in S01 with a temporary **`PENDING_S02` list** of the models S02 will cover (it still fails for any new unmapped table); S02 empties the list and the test then also requires it to be empty. (2) **`PSEUDONYM_SECRET`** (A-3; 32+ random characters) is **required in production** like the other secrets (a fixed test value in development and tests); it goes into the P1.12 deploy notes for the founder to add in Render. | Founder | D-516 | — |
| D-518 | 2026-11-28 | Ops | **Daily encrypted Supabase backup from this PC while Actions is unavailable (founder answers, D-515).** Until CI runs again on 2026-12-01 the nightly `db-backup` workflow cannot run; instead the founder runs `node scripts/remote-db.mjs backup` (from `apps/api`) once a day in this session: it asks for the owner password and the `BACKUP_PASSPHRASE` (twice) with hidden input and **stores nothing**. Same dump and encryption as the workflow (pg_dump 17.11 custom format, public schema, no owners or grants; gpg AES-256), all through pipes (no unencrypted copy on disk); checked by decrypting it again and listing it with `pg_restore`. Stored in **`Documents/ayoungvest-backups/supabase/`**, one file per run; files older than 30 days there are deleted. The restore runbook applies unchanged. | Founder | D-386; D-515 | — |
| D-519 | 2026-11-28 | Ops | **CI minutes PR (founder answers; merge only after 2026-12-01, ask first).** November: 2,031 CI minutes from 63 PR runs and 28 pushes to main (~22 billed min a run; e2e 555, integration 411; nine small jobs billed a full minute each). (1) **Push to main: light if already tested**: when main's tree equals the tree the merged PR last passed CI with, only the fast checks run; otherwise the full run. (2) **One `checks` job** for install, lint, typecheck, depcruise, unit, build, size, vite-env and gitleaks, after a small `changes` job; integration and e2e stay separate and parallel. (3) **Triggers match what each tests**: e2e on web, API or shared changes; integration on API or shared changes; docs-only skips both. Concurrency (cancel outdated runs) and the npm cache stay. **Follow-up answers:** lower it further (aim under 60%): a push to main already tested in its PR runs only the changes job (no checks at all); docs-only changes run only gitleaks, lint and prettier (docs/i18n counts as code: a unit test reads it); web-only docs no longer start browser tests. The nightly restore check stays nightly. | Founder | D-515 | — |
| D-520 | 2026-11-28 | P1.12 | **S01 approved (aac).** Privacy model (migration 0015), settings, ports and registry, retention rules, pseudonymous ID and the coverage guard; ~424 lines; all checks green locally (525 unit, 617 integration). Committed and pushed on `slice/pp1.12-s01`; no PR until CI runs again (D-515). The backup task (D-518) goes on its own branch `ops/local-backup` from main, PR after 2026-12-01 (ask before merging). | Founder | D-516–D-519 | — |
| D-521 | 2026-11-28 | Ops | **CI-minutes change approved (aac).** Committed on `ops/ci-minutes` (D-519 with the follow-up cuts); PR opened after 2026-12-01, ask before merging. Estimate at November's pace: CI ~1,010–1,130 of 2,031 minutes; all workflows ~1,235–1,355 a month (62–68%), ~1,035–1,155 if repeat PR pushes halve. From now on the full suite, e2e included, runs locally before every push. | Founder | D-519 | — |
| D-522 | 2026-11-28 | P1.12 | **S02 split in four (founder answer).** Re-estimated ~850–950 lines (55 tables, erase + export each). **S02a** identity, profiles, notifications, network, search (~250); **S02b** projects and teams: solo deletion, shared transfer, update selection, revisions, IP acks (~250); **S02c** content: posts, comments, likes, mentions, counters, "Comment deleted" / "Former member" (~230); **S02d** opportunities, moderation pseudonymization, privacy tables, wiring, `PENDING_S02` emptied (~200). Each with contract tests and its own approval. | Founder | D-516 | — |
| D-523 | 2026-11-28 | P1.12 | **S02a choices (founder answers).** (1) **Other people's notifications** the purged person caused: the person is removed from grouped notices and the group recounts; a notice caused only by them is deleted. (2) **Search-abuse records** (D-489): the account ID is replaced with the person's pseudonymous ID; the rows still expire as today. | Founder | D-522; D-489 | — |
| D-524 | 2026-11-29 | P1.12 | **S02a approved (aac).** Identity, profiles, network, notifications and search erasers and exporters, `modules/privacy-hooks.ts`, shared `displayNames`; 499 production lines (estimate ~250: exporters run longer when formatted); 525 unit and 621 integration tests green. S02b–d are re-estimated at their start. | Founder | D-522, D-523 | — |
| D-525 | 2026-11-29 | P1.12 | **S02b choices (founder answers).** (1) A purged person's **shared draft without another admin** goes to the **longest-serving member** (any permission), team told as with any transfer; published ones without an admin stay archived (P1.7). (2) **Orphaned comments and likes**: purging a project also deletes the comments (with replies) and likes on its updates, in the account purge and the nightly project purge (found in S02b; existed since P1.8). (3) **S02b split**: S02b1 the projects and teams erasers (~280), S02b2 their exporters (~200). (4) **Transfer notice**: only the new owner is told; the notice and its texts come in S03 (S02b1 emits `ProjectOwnerAccountDeleted`). | Founder | D-522; P1.7 | — |
| D-526 | 2026-11-29 | P1.12 | **S02b1 approved (aac).** Projects and teams eraser (solo deletion or open-case hold, shared transfer in the purge transaction, draft to the longest-serving member, archive, teams left silently, kept records pseudonymized, chosen updates removed), `removeUpdates` / `removeProjectUpdates` (also in the nightly project purge); ~297 lines; 525 unit and 627 integration tests green. | Founder | D-525 | — |
| D-527 | 2026-11-29 | P1.12 | **S02b2 export scope (founder answer).** Projects the person **owns**: every section, links, tags, skills, the team by display name, and the project files; projects owned by **someone else**: title, their role and dates only. Always: memberships, join requests (with their own message and the decline note shown to them), invitations, ownership offers, their edits (section and date), IP acknowledgements, and their own updates with images. | Founder | D-526; D-g | — |
| D-528 | 2026-11-29 | P1.12 | **S02b2 approved (aac).** Projects and teams exporter (`projects/privacy-export.ts`) per D-527; ~186 lines; 525 unit and 628 integration tests green. | Founder | D-527 | — |
| D-529 | 2026-11-29 | P1.12 | **S02c choices (founder answers).** (1) **Mentions** of the purged person in others' posts, comments, updates and their edit history are **rewritten** to a neutral marker shown as "@Former member" (the name leaves the database). (2) **Comments**: one with others' replies becomes the existing placeholder (text erased, "This comment was deleted."); the person's other comments, posts (with the threads under them), likes and edit history are deleted, counters adjusted, versions frozen for open cases kept. (3) **Split**: S02c1 content eraser, exporter and mention rewrite (~300); S02c2 "Former member" in API answers and the web, with the texts "Former member" and "@Former member" for approval (~80). | Founder | D-522; D-d | — |
| D-530 | 2026-11-29 | P1.12 | **S02c1 approved (aac).** Content eraser (posts with their threads, comments or placeholders, likes, counters, unfrozen history), the mention rewrite to `FORMER_MEMBER_TOKEN` (shared `forgetMention`), `removeThreads` for posts and updates, and the content exporter; ~255 lines; 109 shared, 525 unit and 633 integration tests green. | Founder | D-529 | — |
| D-531 | 2026-11-29 | P1.12 | **S02c2 approved (aac), with its texts.** `former` on content authors and project owners in API answers; web `PersonLink` / `personName` (posts, updates, comments, post page, project summary and search cards); the former-member mention shown without a link. Texts approved (English): `common:person.formerMember` "Former member", `common:person.formerMemberMention` "@Former member". ~91 lines; 109 shared, 485 web, 525 unit, 634 integration and 32 browser tests green. | Founder | D-529; D-192 | — |
| D-532 | 2026-11-29 | P1.12 | **S02d choices (founder answers).** (1) **Data-subject requests** stay as the legal record with their text, under the pseudonymous ID. (2) **The deletion record** (`account_deletions`) is kept as is with the emptied account's ID (on the kept list with its reason); the cancel link is cleared. (3) **Split**: S02d1 opportunities and moderation (~220); S02d2 privacy tables, wiring in the API and worker, the pending list emptied and required to stay empty (~110). | Founder | D-516; D-524 | — |
| D-533 | 2026-11-29 | P1.12 | **S02d1 approved (aac).** Opportunities eraser and exporter (saved items deleted, curator fields pseudonymized) and moderation eraser and exporter (D-516: open-case evidence kept, closed-case words erased, every ID pseudonymized, restrictions on the account and its appeal links removed); ~213 lines; 525 unit and 638 integration tests green. | Founder | D-532 | — |
| D-534 | 2026-11-29 | P1.12 | **S02d2 approved (aac); S02 complete.** Privacy tables eraser and exporter (exports and files deleted, processing restriction removed, requests pseudonymized, deletion record kept with the cancel link cleared), `registerPrivacyHooks` in the API and the worker, `PENDING_S02` removed (`AccountDeletion` on the kept list), one eraser per model, and the whole-database check (the account ID remains only in users, consents and account_deletions); ~100 lines; 525 unit and 642 integration tests green. Local test DB: migration 0015 applied with `db:deploy:test` + `db:roles:test`. | Founder | D-532 | — |
| D-535 | 2026-11-29 | P1.12 | **S03 choices (founder answers).** (1) **Split in three**: S03a preview, request (re-auth) and email confirmation (account hidden at once, sessions ended, consent withdrawal, purge scheduled; confirm and scheduled emails, ~320); S03b cancel by link and at sign-in after the correct password, restore, cancelled email (~200); S03c reminder and purge jobs (resumable), final email, the new owner's notice (~280); texts approved per part. (2) **Hiding** reuses the moderation account hooks with a new reason **account_deletion** (migration), so cancelling restores only what the deletion hid. (3) **Purge and reminder** run as a **sweep every 15 minutes**. | Founder | D-534; D-485 | — |
| D-536 | 2026-11-29 | P1.12 | **S03a approved (aac), with its texts.** `GET /me/account/deletion-preview`, `POST /me/account/delete-request` (recent auth; newest request replaces an unconfirmed one; own shared-project updates only), `POST /account/delete-confirm` (signed out; `deletionLink` limit; CSRF allow-listed): status `pending_deletion`, sessions ended, content hidden as `account_deletion` (migration 0016; hooks restore by reason), pending requests withdrawn and solo projects hidden as for a ban, data-hosting consent withdrawn, purge scheduled, cancel-link hash stored; audited. Texts approved (English): `email:accountDeletion.confirm.*`, `email:accountDeletion.scheduled.*`, errors `DELETION_LINK_INVALID`, `DELETION_NOT_REQUESTED`. ~638 lines (estimate ~320). 109 shared, 485 web, 525 unit, 648 integration tests green. | Founder | D-535; D-192 | — |
| D-537 | 2026-11-29 | P1.12 | **S03b choices (founder answers).** (1) **Cancel links: the newest wins.** Each fresh cancel token (the sign-in answer after the correct password, the reminder email in S03c) replaces the stored hash; older links then answer "link isn't valid" with the hint to sign in. (2) **After the purge** a cancel link answers **400** like any unknown link (the purge cleared its hash, D-532), not 410. | Founder | D-536; D-532 | — |
| D-538 | 2026-11-29 | P1.12 | **S03b approved (aac), with its texts.** `POST /account/delete-cancel` (email link or sign-in token; signed out; `deletionLink` limit; CSRF allow-listed): active again, only what the deletion hid restored, fresh data-hosting consent, link cleared, audited, cancelled email. Sign-in for `pending_deletion`: generic 401 on a wrong password; after the correct one 403 `ACCOUNT_DELETION_SCHEDULED` with `purgeAfter` and a fresh `cancelToken` (newest wins), no session. Texts approved (English): `email:accountDeletion.cancelled.*`, errors `CANCEL_LINK_INVALID`, `ACCOUNT_DELETION_SCHEDULED`. ~184 lines; 109 shared, 485 web, 525 unit, 650 integration tests green. | Founder | D-537; D-192 | — |
| D-539 | 2026-11-29 | P1.12 | **S03c approved (aac), with its texts; S03 complete.** Sweep `privacy.account-deletions` every 15 minutes: one reminder `DELETION_REMINDER_HOURS` before the purge with a fresh cancel link (newest wins); the purge runs each eraser in order, one transaction per module, recording finished modules (migration 0017 `purged_modules`) so a failed purge resumes; marked purged, link cleared, audited as the system; final email to the address read before the identity step (A-4); `project.ownership_inherited` for the new owner (D-525). Texts approved (English): `email:accountDeletion.reminder.*`, `email:accountDeletion.final.*`, `notifications:types.project.ownership_inherited`. ~325 lines; 109 shared, 485 web, 525 unit, 653 integration tests green. | Founder | D-535; D-537; D-192 | — |
| D-540 | 2026-11-29 | P1.12 | **S04 choices (founder answers).** (1) ZIP library **fflate 0.8.3** (published 2026-05-16, MIT, no dependencies, own types), pinned exactly in the API, instead of archiver. (2) **Split**: S04a requests (one active, 24-hour cooldown), list, the export job with data.json, CSV and README, ready email, download (session + short-lived link), audit (~380); S04b the media files streamed into the ZIP (storage read and streamed upload), failure notice and retry, expired exports deleted (~220). | Founder | D-516 | — |
| D-541 | 2026-11-29 | P1.12 | **S04a approved (aac), with its texts.** `POST /me/data-exports` (recent auth; one active → 409 `EXPORT_ACTIVE`; one a day → 429 `EXPORT_COOLDOWN`; logged as an access DSR, audited), job `privacy.export` (ZIP via a temporary file with fflate: data.json with every section, csv/ tables with formula guard, README), stored as `exports/<id>.zip` for `EXPORT_LINK_TTL_DAYS`, ready email; `GET /me/data-exports` (expired shown as expired), `GET /me/data-exports/:id/download` (owner only, 302 to a 5-minute signed link, logged and audited). Texts approved (English): `email:dataExport.ready.*`, errors `EXPORT_ACTIVE`, `EXPORT_COOLDOWN`, `EXPORT_NOT_FOUND`, the README. ~497 lines; all checks green. A failed build stays failed until S04b adds the notice and retry. | Founder | D-540; D-192 | — |
| D-542 | 2026-11-29 | P1.12 | **S04b choices (founder answers).** (1) An export that fails for good (after the job's automatic retries) is marked failed and the person gets an **email** with a button to the export page to try again (texts for approval). (2) **A failed export doesn't count against the one-a-day limit**: they can ask again at once. | Founder | D-541 | — |
| D-543 | 2026-11-30 | P1.12 | **S04b approved (aac), with its texts; S04 complete.** Media streamed into the export ZIP under files/ (profile photo with its extension, post and update images, owned projects' files; missing files left out; safe names), the ZIP uploaded as a stream (storage `putFile`, `getStream`), 3 attempts before `failed` with the "couldn't prepare" email and no wait to ask again (D-542), nightly `privacy.expire-exports` (03:20 UTC) deletes expired files. Texts approved (English): `email:dataExport.failed.*`, the README files/ line. ~272 lines; all checks green (4 timeouts under full-run load passed on rerun). | Founder | D-542; D-192 | — |
| D-544 | 2026-11-30 | P1.12 | **S05 split in four (founder answer).** Re-estimated ~850–950 lines. **S05a** data-subject requests: submit and list, admin queue with 30-day due dates and decisions, received and decision emails (~280); **S05b** processing restriction (admin) and the two self-service toggles honored by search, picks and suggestions, restriction email (~260); **S05c** nightly retention for the rules not yet covered (used sign-in tokens, dispatched outbox events, deleted posts/updates/comments after 30 days unless held, closed listings after 3 years), audited counts (~220); **S05d** monthly 3-year review count and admin listing (~120). | Founder | D-543 | — |
| D-545 | 2026-11-30 | P1.12 | **S05a choices (founder answers).** (1) Data-subject requests are limited to **5 a day per account** (the usual too-many-requests answer above it). (2) The admin's **resolution is shown to the person** in the decision email and in their list of requests. | Founder | D-544 | — |
| D-546 | 2026-11-30 | P1.12 | **S05a approved (aac), with its texts.** `POST/GET /me/data-requests` (restrict, object, correct, other; 10–2,000 characters; 5 a day; due in `DSR_DUE_DAYS`; received email; audited), `GET /admin/data-requests` (admin; oldest due first, status and overdue filters, requester name and email, paging) and `PATCH /admin/data-requests/:id` (in progress, or completed/rejected with a required resolution; audited; decision email with the resolution; a decided request stays closed). Texts approved (English): `email:dataRequest.*`, errors `DATA_REQUEST_NOT_FOUND`, `DATA_REQUEST_CLOSED`; counsel to check the "data protection authority" line. ~489 lines. Also: the web test `curation-edit.test.tsx` gets a 15-second limit (it timed out under full-run load twice), own commit. | Founder | D-545; D-192 | — |
| D-547 | 2026-11-30 | P1.12 | **S05b choice (founder answer).** Applying or lifting a **processing restriction** needs the admin's password re-entered within 10 minutes, like role changes; audited with the reason. | Founder | D-546; SEC-03 | — |
| D-548 | 2026-11-30 | P1.12 | **S05b approved (aac), with its texts.** `GET/PATCH /me/privacy` ("Show me in people search", "Show me in suggestions", both on by default, merged into user_preferences.settings; plus whether processing is restricted); `PUT/DELETE /admin/users/:id/processing-restriction` (admin, recent auth, reason; audited; applied/lifted emails); search leaves out restricted or opted-out profiles (`hiddenFromSearch`), empty-feed picks leave out restricted or opted-out members (looked up by ID: a NOT on the JSON path would drop anyone without the key); `processingRestrictions().restrictedIds()` for P1.13 metrics. Texts approved (English): `email:processingRestriction.*`, error `RESTRICTION_NOT_FOUND`. ~369 lines; all checks green. | Founder | D-547; D-192 | — |
| D-549 | 2026-11-30 | P1.12 | **S05c choices (founder answers).** (1) A comment deleted or removed more than 30 days ago that still has other people's replies **stays as the empty placeholder** (text erased) so the replies stay; comments without replies, and deleted or removed posts and updates with everything on them, are removed for good (open moderation cases hold them). (2) **Expired and failed export rows and their download log are deleted 7 days after they ended**; the audit log keeps the downloads. | Founder | D-548; D-543 | — |
| D-550 | 2026-11-30 | P1.12 | **S05c approved (aac).** Nightly `privacy.retention` (03:40 UTC), bounded batches, each module removing its own rows: sign-in links after 30 days; sent outbox events 30 days after sending; deleted or removed posts, updates and comments after 30 days (open cases hold; a comment with others' replies stays as an empty placeholder); expired or failed export rows and downloads 7 days after they ended; closed listings 3 years after closing (tags, saved rows, checks and search document follow). Audited as the system with the counts. ~288 lines; all checks green. | Founder | D-549 | — |
| D-551 | 2026-11-30 | P1.12 | **S05d approved (aac); S05 and the P1.12 API complete.** Monthly `privacy.retention-review` (1st of the month, 04:00 UTC) counts moderation records and audit events older than `RETENTION_REVIEW_DAYS`, stores the run, audits it, deletes nothing; `GET /admin/retention-review` (admin) lists the last 24 runs and the oldest records held. ~213 lines; all checks green. Next: S06 (web deletion screens), S07 (web export, requests and privacy settings). | Founder | D-550 | — |
| D-552 | 2026-11-30 | P1.12 | **S06 choices (founder answers).** (1) **Split**: S06a the "Delete account" page in Settings (preview, solo and shared projects, the updates picker with "Delete all my project updates", the hosting-consent explanation, typed DELETE + password, then "check your email", ~420); S06b the confirm and cancel pages, the sign-in prompt with "Cancel deletion", and the browser test (~260 + test). (2) The **"download your data first" link is added in S07** when the export page exists (no link to a missing page now). (3) **Browser test scope**: request → confirm from the email → hidden from others → sign-in prompt → cancel → restored; the purge stays covered by the API tests (S03c). | Founder | D-551; D-192 | — |
| D-553 | 2026-11-30 | P1.12 | **S06a approved (aac), with its texts.** Settings → Delete account (`/settings/delete-account`): the live preview (grace period, what is deleted, solo projects, shared projects with the new owner or archive, updates picker with "Delete all my project updates", what stays, under-review note, hosting-consent withdrawal with the Privacy Notice link), typed DELETE then the password ("Confirm it's you"), then "Check your email". Texts approved (English): `privacy:deleteAccount.*`, `common:settings.deleteSection/deleteDescription`; counsel to check the "kept" and "consent" lines. ~343 lines; all checks and the settings browser tests green. | Founder | D-552; D-192 | — |
| D-554 | 2026-11-30 | P1.12 | **S06b choice (founder answer).** The confirmation link's page **waits for a click** ("Delete my account") so an email link scanner opening it can't delete the account; the cancel link's page also uses a "Cancel deletion" button. | Founder | D-553 | — |
| D-555 | 2026-11-30 | P1.12 | **S06b approved (aac), with its texts; S06 complete.** `/account/delete-confirm` and `/account/delete-cancel` (wait for a click; token removed from the address bar; errors with a way on), `/account-deletion-scheduled` after a correct sign-in (date and "Cancel deletion" with the sign-in token), and the browser test `delete-account.spec.ts` (fresh sign-up → request → confirm from Mailpit → hidden from another member → sign-in prompt → cancel → signed in). Texts approved (English): `privacy:deletionLink.*`, `privacy:deletionScheduled.*`. ~290 lines. Also: `curation-edit.test.tsx` waits 5 seconds for its form (it still failed under full-run load), own commit, as D-546. | Founder | D-554; D-192; D-546 | — |
| D-556 | 2026-11-30 | P1.12 | **S07 choices (founder answers).** (1) **Split**: S07a for members (Settings → Privacy with the two switches, consents with dates and "Withdraw hosting consent"; a small `GET /me/consents`; Data export with ask, status, download and wait/retry, plus the link on the deletion page; Data requests form and list; browser test of export, request and the search switch, ~500); S07b for admins (Data requests queue with the decide dialog, processing restriction on the user page, Retention review page; browser test, ~420). (2) **"Withdraw hosting consent"** explains that withdrawing means deleting the account (recorded when the deletion is confirmed) and opens the Delete account page. | Founder | D-555 | — |
| D-557 | 2026-11-30 | P1.12 | **S07a approved (aac), with its texts.** Settings → Privacy (`/settings/privacy`: the two switches saved at once, restricted note, consents with version and dates via new `GET /me/consents`, "Withdraw your consent to data hosting" → Delete account), Download your data (`/settings/data-export`: ask with the password, refresh every 5 seconds while preparing, download until expiry, earlier copies), Data requests (`/settings/data-requests`: form and list with due date and answer), "Download your data first" on Delete account; browser test `privacy.spec.ts` and the shared `support/fresh-account.ts`. Texts approved (English): `privacy:settings.*`, `privacy:export.*`, `privacy:requests.*`, `privacy:deleteAccount.export*`, three settings rows. ~616 lines; all checks green. | Founder | D-556; D-192 | — |
| D-558 | 2026-11-30 | P1.12 | **S07b approved (aac), with its texts; P1.12 complete in code.** Admin → Data requests (queue oldest due first, status and overdue filters, the answer dialog), Admin → Retention review (period, oldest records, monthly counts), the Processing restriction panel on the admin user page (new `GET /admin/users/:id/processing-restriction`; restrict with a reason or lift, password again), two admin nav entries (lists updated in the shell browser test, the sections test and the router test); browser test `admin/privacy.spec.ts`. Texts approved (English): `admin:nav.dataRequests/retentionReview`, `admin:privacy.*`. ~518 lines; all checks green. Next: the P1.12 close-out (combined PR branch and deploy notes, incl. `PSEUDONYM_SECRET` in Render), opened after CI is back (2026-12-01), ask before merging. | Founder | D-556; D-192 | — |
| D-559 | 2026-11-30 | P1.13 | **P1.13 start (founder answers).** Built locally on top of P1.12 (`slice/pp1.13-*` from `slice/pp1.12-pr`) while CI waits for the reset. **A-1 to A-8 confirmed as written** (banner dismissals table in S01; sign-ups count all accounts with verified alongside; provisional activation for open cohorts; true totals with "<5" only in breakdown cells; buckets in app code from UTC; scam/fraud always urgent; read-only runtime limits listed in code; day granularity up to 120 days). **S01 split**: S01a migration, config, the activity-day change and activation events (~300); S01b metric definitions, reporting-time helpers and `docs/metrics.md` (~200). | Founder | P1.13 plan | — |
| D-560 | 2026-11-30 | P1.13 | **S01a approved (aac).** Migration 0018 (`platform_settings`, `metrics_daily`, `user_activation_events`, `banner_dismissals`; `first_seen_at` and `reporting_tz` on activity days), `REPORTING_TZ` (validated) and `ACTIVATION_WINDOW_DAYS`, activity days in the reporting zone, activation handlers (first occurrence per member and action; new `OpportunitySaved` event), admin privacy eraser and exporter (the P1.12 module lists now include it). ~246 lines; all checks green. | Founder | D-559 | — |
| D-561 | 2026-11-30 | P1.13 | **S01b approved (aac).** Metric definitions (14 metrics: who sees each, allowed breakdowns, `SUPPRESS_BELOW=5`), the activation rule and provisional cohorts, calendar helpers (Monday weeks, ranges, weeks after 120 days), `docs/metrics.md`. ~187 lines, domain only. | Founder | D-559 | — |
| D-562 | 2026-11-30 | P1.13 | **S02 split in three** (re-estimated ~750–850 lines): **S02a** module count ports, materializer, `metrics.daily` job (02:30 EAT) and backfill (~400); **S02b** `GET /admin/metrics` with week buckets, live values for today, "<5" and the audited CSV export (~250); **S02c** moderator metrics and the overdue-request signal on the admin home (~150). | Founder | P1.13 plan | — |
| D-563 | 2026-12-01 | P1.12 | **PR #95 CI fixes (founder choice).** gitleaks flagged the invented `PSEUDONYM_SECRET` in the fake live env of `preview.test.ts` (a test fixture, not a credential): accepted by fingerprint in `.gitleaksignore` (commit f2a7a8f, line 38 only, as D-195) and the line marked `gitleaks:allow`. E2E: the admin-privacy spec confirms the password only when the server asks (403), like the roles spec, and lifts a restriction left by a failed attempt; the privacy spec polls people search until the index has caught up. | Founder | D-195 | — |
| D-564 | 2026-12-01 | P1.12 | **PR #95 second CI run:** the P1.11 moderation-queue e2e expected "Review due in …"; an urgent case is due exactly 24 hours after opening, so a page rendered right away reads "Review due tomorrow" (`Intl.RelativeTimeFormat`, rounding). The spec now accepts both. Test only; no product change. | Claude | D-563 | — |
| D-565 | 2026-12-01 | Ops | **P1.12 did not auto-deploy; glob alerts dismissed (founder choice).** Dependabot's security update for `glob` (alerts #19, #20, medium) cannot succeed (fix 14.0.6; `@sentry/node` needs ^13, `workbox-build` ^11), so it failed on every push to main and Render's "deploy after CI checks pass" skipped `bcd64df` and `21832e7`. Both alerts dismissed as not used: glob runs only at build time on the project's own patterns (no user input, no AbortSignal). Revisit when the parents allow glob 14. | Founder | D-362 | — |
| D-566 | 2026-12-01 | Ops | **Start-up settings check survives a slow database (founder choice).** The moderation settings audit at start-up failed once with P2028 (a transaction waited over Prisma's 2 s for its first, cold Supabase connection; the API started, no entry was missing). It now waits up to 10 s for a connection and retries up to 3 times, 15 s apart, on connection errors only (warning per retry, error if all fail). `TransactionRunner.run` takes optional wait and timeout limits. | Founder | D-447 | — |
| D-567 | 2026-12-01 | P1.12 | **P1.11 and P1.12 live.** After the Actions reset: CI re-run on main green; PRs #92, #93, #94, #95 (P1.12) and #97 merged with founder approval each; Render auto-deployed `4dab069` (health ok) once the failing Dependabot check was gone (D-565). Nightly backup green again (dispatched by hand; the schedule was skipped), so the manual backups (D-518) end. | Founder | D-515, D-516 | — |
| D-568 | 2026-12-01 | P1.13 | **S02a: sector breakdown of members (founder choice).** Profiles hold several unordered sector tags, none primary. A member counts once under **each** of their sectors in the sign-up and activated-user sector breakdowns, so sector cells can add up to more than the total (the page says so); members without a sector count under "Not set". Projects use their one primary sector. No schema change. | Founder | D-559 | — |
| D-569 | 2026-12-01 | P1.13 | **S02a approved (aac).** Metric sources registered by 7 modules (each reads only its own tables; `modules/metrics-hooks.ts`), the materializer (14 metrics per reporting day, zero rows, restricted and deleted members left out, each sector, 14-day activation window, WAU/MAU), `metrics.daily` (02:30 EAT, the two previous days), `npm run metrics:backfill` (up to 400 days), `dayStartUtc`. ~480 code lines (609 raw). One flaky run of the P1.12 purge-resume test (passes alone and on re-run; watch in CI). | Founder | D-562 | — |
| D-570 | 2026-12-01 | P1.13 | **S02b choices (founder answers).** (1) At week granularity WAU and MAU show the value of the week's last day (Sunday, or today for the current week); the other metrics add up over the week. (2) CSV export: one row per value (period, metric, breakdown, value, partial, provisional), with a first comment line stating the time zone. | Founder | D-562 | — |
| D-571 | 2026-12-02 | P1.13 | **S02b approved (aac).** `GET /admin/metrics` (admins): stored days plus live today (partial) and any day not yet stored; Monday weeks, WAU/MAU at the week's last day; >120 days → weeks, >400 → 422; "<5" in breakdown cells; provisional activation; time zone and offset label. `GET /admin/metrics/export.csv` (one row per value, zone comment line), audited as `metrics.csv.exported` (audit actions need three parts). Shared contracts `admin-metrics.ts`. ~328 raw lines. | Founder | D-570 | — |
| D-572 | 2026-12-02 | P1.13 | **S02c choices (Sabona, second developer, slice confirmed by the founder; the recommended options).** (1) `GET /moderation/metrics` counts only the viewer's queues: moderators the moderation queue, admins every queue; computed live from the moderation tables with the S02b series rules, because `metrics_daily` mixes the queues and P1.11 hides admin-queue cases from moderators (D-480). (2) The admin-home signal is `overdueDataRequests` on `GET /admin/system/status`, not a new endpoint. (3) Median time to resolution is shown with its case count, not suppressed below 5. (4) Curators get 403 (moderators and admins only). (5) S02c is recorded in a slice-notes section of the P1.13 slice doc and here. (6) Checks run on Node 26: Node 24 is not installed on this machine. Claude's choices, for review: actions without a case count only for admins (they belong to no queue); S02a's module-root moderation source now reads through the new `PrismaModerationStats` (no direct Prisma reads in that file). | Sabona | D-562 | — |
| D-573 | 2026-12-02 | P1.13 | **S02c approved (aac), branch pushed as a backup (no PR; Sabona's choice).** `GET /moderation/metrics` (moderators their queue, admins every queue; live series with the S02b rules; median time to resolution with its case count; overdue urgent cases now), `overdueDataRequests` on `GET /admin/system/status`, the module-root moderation source reading through `PrismaModerationStats`. ~290 lines added, 41 removed. Claude's two choices in D-572 accepted with the approval. The P1.13 PR follows when the phase is complete. | Sabona | D-572 | — |
| D-574 | 2026-12-02 | P1.13 | **S03 choices (Sabona; the recommended options).** (1) S03 split in two: **S03a** typed settings (registry, cached service, audited admin routes, urgent reasons used by the report rule, ~300) and **S03b** announcement banner and runtime limits (~300–350). (2) A change to `moderation.urgentReasons` applies to new reports only; open cases keep their urgency and review target. (3) Changes need the 10-minute password re-entry, as role changes. (4) `opportunities.recheckDays` and `support.scamGuidanceUrl` are built now as planned (stored and validated; read from P2.4/P2.7). (5) The runtime limits API returns codes, values, units and the source phase only; their descriptions are written in S05's English file. (6) New error messages come with each slice for approval. The handover of all later work to Sabona is recorded once the founder confirms it. | Sabona | D-562, D-559 | — |
| D-575 | 2026-12-02 | P1.13 | **S03a approved (aac), with its text; pushed and opened as a PR (Sabona's choice).** `GET /admin/settings`, `PUT /admin/settings/:key` (admin, 10-minute re-authentication, audited before/after), four typed keys, the urgent reasons used by the report rule, 30 s Redis cache. `SETTING_READ_ONLY`: "This setting can’t be changed here. It’s shown for reference only." ~316 lines added. The PR targets `slice/pp1.13-s02c` (only S03a's changes; merging it deploys nothing) and runs CI once per push. | Sabona | D-574 | — |
| D-576 | 2026-12-02 | P1.13 | **S03b choices (Sabona; the recommended options).** (1) `GET /banner?lang=en\|am\|om` (default `en`, other values 422); a missing translation falls back to English and the response names the language shown. (2) The server assigns the banner ID: a new one when the text, level or link changes, the same one when only the times or audience change (an `id` sent by the admin is ignored). (3) Only the banner shown to that member can be dismissed (otherwise 404 `BANNER_NOT_FOUND`); dismissing again → 204; the member's rows for earlier banners are deleted then (at most one row each, no cleanup job). (4) Dismissals are in the member's data export. (5) Runtime limits: the config values changed by deploy (retention, expiries, caps, grace periods, windows, switches, auto-hide thresholds per type) and the running rate-limit rules; codes are the env names and `rateLimit.<policy>`, with a `group` code; constants in the code are not listed. (6) A banner whose end time has passed → 422 `ENDS_IN_PAST`. Claude's choices, for review: banner text on one line without control characters; no rate limit on `GET /banner`; `Cache-Control: private, no-store` on it. | Sabona | D-574 | — |
| D-577 | 2026-12-02 | P1.13 | **S03b approved (aac), with its texts.** `site.announcementBanner` through the settings service (server-assigned ID, kept for time or audience edits; end already passed → 422), `GET /banner?lang=` (window, audience, English fallback, `private, no-store`), `POST /me/banner-dismissals/:bannerId` (204; warning 409 `BANNER_NOT_DISMISSIBLE`; not shown 404 `BANNER_NOT_FOUND`; one row per member; in the data export), `GET /admin/runtime-limits` (51 config values, auto-hide thresholds, rate-limit rules as running). Texts: `BANNER_NOT_FOUND` "This announcement has ended or been replaced. Refresh the page to see the latest.", `BANNER_NOT_DISMISSIBLE` "This announcement can’t be dismissed. It stays up until it ends." Claude's choices in D-576 accepted with the approval. ~445 lines added. | Sabona | D-576 | — |
| D-578 | 2026-12-02 | P1.13 | **S04 choices (Sabona; the recommended options).** (1) Split: **S04a** the admin Metrics page; **S04b** breakdowns, the moderators' metrics, the overdue data-requests warning and the browser test. (2) A tile per metric and one chart for the selected tile (in the URL), not 14 charts. (3) Default the last 30 days by day; presets 7, 30, 90 days and 12 months, custom dates up to 400 days. (4) The overdue warning on every admin page for admins while requests are overdue, linking to Data requests (S04b). (5) Moderators' metrics as a Metrics tab in Moderation (S04b). (6) Breakdowns as tables of range totals, largest first, with "<5" and "Not set"; per-day values in the CSV (S04b). Claude's choices, for review: presets use the browser's date (the API stops at its today); the zone named by the browser ("East Africa Time"); the line in the primary color (contrast at least 3:1 on the card in light and dark). | Sabona | D-562 | — |
| D-579 | 2026-12-02 | P1.13 | **PRs for the P1.13 stack (Sabona's request).** `slice/pp1.13-s03b` pushed; stacked PRs opened, each against the slice before it: #100 S01a (against `main`), #101 S01b, #102 S02a (its list also shows the `docs/p112-closeout` merge, already on `main`; S02a is f32539d), #103 S02b, #104 S02c, #105 S03b (#99 S03a was already open). None to be merged without asking; P1.13 still reaches `main` as one PR (D-573). Slice branches of earlier phases have no PRs of their own but are on `main` through their phase PRs, so none were opened for them. | Sabona | D-573, D-575 | — |
| D-580 | 2026-12-02 | P1.13 | **S04a approved (aac), with its texts.** Admin → Metrics (`/admin/metrics`, admins): presets and custom dates up to 400 days, day or week (weeks over 120 days, said so), a tile per metric with its range total (WAU and MAU on the last day), the selected metric's SVG line chart (one series, the changing part dashed, crosshair on hover and arrow keys, table view), the zone line and the CSV link; Metrics shown in the admin nav. Texts approved (English): `admin:metrics.*` as listed in the slice notes. Claude's choices in D-578 accepted. While building S04b the tooltip's date was seen wrapping at the right edge; kept on one line in this commit. ~675 lines. | Sabona | D-578 | — |
| D-581 | 2026-12-02 | P1.13 | **S04b approved (aac), with its texts; S04 complete.** Breakdowns on Admin → Metrics (sector, country, action or type as the metric allows; tables of range totals, largest first, "<5", "Not set" last; the CSV follows the breakdown shown), Moderation → Metrics for moderators and admins (`/admin/moderation/metrics`: their queues, actions by type, median time to resolution with its case count, overdue urgent cases now), the overdue data-requests notice on every admin page for admins (link to Data requests with `?overdue=1`), the browser test `admin/metrics.spec.ts` (19 passed, mobile and desktop, axe clean; the overdue count stubbed there, counted in `admin.system.test.ts`). Texts approved (English): `admin:metrics.breakdown.*`, `values.*`, `moderation.*`, `overdueRequests*`, `admin:moderation.tabs.metrics`. ~500 lines added, 90 removed (70 moved into the shared board). Next: S05. | Sabona | D-578 | — |
| D-582 | 2026-12-02 | P1.13 | **S04 PRs and S05 choices (Sabona; the recommended options).** S04a and S04b pushed; stacked PRs #106 (S04a, against `slice/pp1.13-s03b`) and #107 (S04b, against `slice/pp1.13-s04a`); ask before merging. S05: (1) split in two: **S05a** the admin Settings page (one form per key, the banner editor with preview, the password check on save, the field-error texts); **S05b** the banner in the public and app layouts with dismissals, the Runtime limits page, the team-cap override and the browser test. (2) Banner times entered in the reporting time zone with UTC shown; `GET /admin/settings` returns `{ settings, reportingTz }` (nothing read it before). (3) One Settings nav entry with three tabs: Platform settings, Runtime limits, Team caps. (4) A small admin-only `GET /admin/projects/:id/team-cap` (title, override or default, team size); the project found by its URL or ID. (5) Descriptions for every runtime limit code (~75) in `admin.json`, listed for approval with S05b; unknown codes show the code. (6) "Setting saved" toast and the new value on the page; before and after stay in the audit log. | Sabona | D-574, D-576 | — |
| D-583 | 2026-12-03 | P1.13 | **S05a approved, with its texts (Sabona asked to commit, push and open the PR; taken as the aac).** Admin → Settings (`/admin/settings`, admins): one card per key with Save, the password check and "Setting saved."; the banner editor (texts per language with counts, level, https link, start and end in the reporting zone with UTC shown, audience, preview, remove; problems next to their fields); urgent reasons with scam or fraud locked; scam link; recheck days; legal versions linking to their documents (stored types mapped to page slugs). `GET /admin/settings` returns `{ settings, reportingTz }`. Texts approved (English): `admin:settings.*`, `common:banner.*`. ~810 lines. Pushed; PR against `slice/pp1.13-s04b`. | Sabona | D-582 | — |
| D-584 | 2026-12-03 | P1.13 | **S05b choices (Sabona; the recommended options).** (1) S05b stays one slice (re-estimated ~850–950 lines, ~150 of them strings). (2) The banner shows in the public and app layouts only (pages on `AdaptiveLayout` included), under the header, scrolling with the page; not in the admin console. (3) Every dismissal is also kept in the browser; signed in, a banner already dismissed in this browser is sent to the server quietly instead of shown. (4) Dismissing hides the banner at once; if the call fails it comes back with the error as a toast; 404 (replaced) loads the new banner. (5) Team caps keep P1.7's `PUT` as is (reason required, audited; no password check). (6) A cap below the team's current size is allowed, with a note (nobody removed; nobody new joins until there's room). (7) `admin/settings.spec.ts` runs in its own Playwright project after the phone and desktop projects (desktop width, one phone-width banner check), restoring what it changes. (8) Runtime limits: two columns (Limit with description, code and "Added in", Value), one row per rate-limit policy with a line per rule, the API's order within each group. (9) Team caps keep the project in the URL (`?project=`), accept any `…/projects/<id>` link or a bare ID, and use the existing project-status labels. (10) The unused `message` and `ai` rate limits say "Not in use until …". | Sabona | D-582 | — |
| D-585 | 2026-12-03 | P1.13 | **S05b approved (aac), with its texts; P1.13 complete in code.** The banner in the public and app layouts (info dismissible in the browser and on the server, a browser dismissal sent quietly after sign-in, warnings stay, text in its own language), Settings tabs (Platform settings, Runtime limits, Team caps), the Runtime limits page (82 descriptions), Team caps with `GET /admin/projects/:id/team-cap` (admins; `[SEC-01]` tested), the browser test `admin/settings.spec.ts` in its own `platform-wide` Playwright project. Texts approved (English): `admin:settings.tabs.*`, `admin:limits.*`, `admin:teamCaps.*`. Claude's choices accepted. ~840 lines added. Found, not changed: integration runs leave rows in the shared test database that can break the e2e roles spec (a leftover admin); one flaky `layouts.spec` test. Pushed; PR #109 against `slice/pp1.13-s05a`. From now on Sabona wants finished work committed, pushed and opened as a PR without asking; merges still need his approval. Next: the P1.13 phase PR to `main`. | Sabona | D-584 | — |
| D-586 | 2026-12-03 | P1.13 | **The browser-test seed empties the test database first (Sabona asked for the fix; Claude's approach).** Integration tests share the test database and leave their last file's rows; the e2e seed replaced only the `e2e-*` accounts, so a leftover admin let `roles.spec` remove the e2e admin's role and 14 admin specs failed locally (CI uses a fresh database). `test/e2e-seed.ts` now runs the integration helper `truncateAll` (as the owner, `MIGRATION_DATABASE_URL_TEST`, set locally and in CI) before seeding, and also clears the cached settings (`cache:settings:v1:*`). Checked with a leftover admin planted: full browser suite green (195 passed, 41 skipped). Test code only; on `slice/pp1.13-s05b` (PR #109). | Sabona | D-585 | — |
| D-587 | 2026-12-03 | P1.13 | **P1.13 phase PR prepared (Sabona's request).** `slice/pp1.13-pr`: one combined commit on `main` with the same tree as `slice/pp1.13-s05b` (as `slice/pp1.12-pr`, D-559); the description and deploy notes are in its commit message and PR #110. The stacked PRs #99–#109 stay open for review; ask before merging any. Deploy notes: migration 0018 applies on deploy; `REPORTING_TZ` and `ACTIVATION_WINDOW_DAYS` have defaults; new worker job `metrics.daily` (02:30 in the reporting zone); `npm run metrics:backfill` is optional (the metrics read computes days not yet stored). Found while writing them and corrected in `docs/metrics.md`: production has pre-P1.13 activity rows by UTC day, and activation events start at the deploy (no backfill), so "Activated members" is low for sign-ups in the 14 days before it. | Sabona | D-573, D-586 | — |
| D-588 | 2026-12-03 | P1.13 / Ops | **P1.13 merged; the deploy was skipped again by Dependabot (Sabona's choices).** PR #110 merged as `454bf78` with Sabona's approval; CI on `main` green and Cloudflare Pages deployed the web, but Dependabot's security update for `minimatch` (alert #22, medium, `escape()` contract; fix 11.0.8) failed on that push: eslint, typescript-eslint, glob and ts-morph need `^10`. Render's "deploy after checks pass" skipped the commit, as in D-565; the API stayed on `17bdfac`. Alert #22 dismissed as not used (lint, type and build tools only, on our own patterns; our code never imports minimatch); revisit when the parents allow 11. GitHub doesn't rerun Dependabot runs, so the founder deploys `454bf78` by hand in Render and checks the logs (migration `0018_p1_13_admin` applied, `metrics.daily` in the job list) and Admin → Metrics and Admin → Settings. Sabona's choice: those checks are the founder's (Render and production admin access). Close-out: ADM-01 and ADM-02 marked ☑ in §11 with the real tests; "Actual LOC" filled in for S01–S04. | Sabona | D-565, D-587 | — |
| D-589 | 2026-12-03 | P1.14 | **P1.14 start (Sabona's answers; the recommended options).** The 2026-10-18 slice plan is revised against what is built (`PHASE_P1.14_SLICES.md` §0: Cloudflare Pages, Supabase, no staging, placeholder storage and email in production, legal documents at version 0). (1) A new first slice **S00**: production services (R2, Resend with SPF/DKIM/DMARC, Sentry, the domain, `APP_ENV=production`) from checklists written here, set up by the founder, verified here, plus the Dependabot fixes (S00a). (2) Load tests run locally now (reduced scale, no cost); paid staging only before Gate B; ZAP baseline against the local stack. (3) Dependabot: merge the fixable security updates (react-router, cross-spawn) and add ignore rules for glob 14 and minimatch 11 with revisit notes; ask before anything else if a security run still fails. (4) Code slices first (S00–S08); readiness slices R1–R7 get their briefs and templates early so the founder can recruit and brief the lawyer in parallel; Gate B (staging load campaign, external pen test, authenticated ZAP, D-1) later. Open: Q-1 to Q-6 (§0.4). | Sabona | D-588, P1.14 plan | — |
| D-590 | 2026-12-03 | P1.14 | **P1.14 open questions answered (Sabona; the recommended options).** (Q-1) HSTS stays at 1 year with `includeSubDomains` (T9 updated; replaces A-1's 180 days). (Q-2) The web CSP runs report-only in production for one week during the invite-only period, then is enforced once the last 3 days have no unexplained violations. (Q-3) Lighthouse, ZAP and Firefox/WebKit workflows run weekly and by hand, never on every PR (D-519). (Q-4) Plausible Cloud (EU) after the domain exists, price checked and approved by the founder; the usability moderator times sessions until then. (Q-5) Usability sessions on production before Gate A, own phones, with consent; accounts deleted afterwards unless kept; needs legal v1 and working email first. (Q-6) Dependabot group PR #91 gets its own PR after S00a. Next: S00a. | Sabona | D-589 | — |
| D-591 | 2026-12-03 | P1.14 | **PP1.14-S00a answers (Sabona; the recommended options).** (Q-1) react-router 8.5.3, the latest patch (fixes alerts #15–#18; #112 would take it there anyway), not 8.5.1. (Q-2) cross-spawn 7.1.2 in the lockfile only, no override (eslint asks `^7.0.6`). (Q-3) `.github/dependabot.yml` ignore rules with `versions` (`glob >=14`, `minimatch >=11`), since `update-types` rules don't filter security updates; the revisit note names workbox-build 7.4.1 (glob `^11`), the last parent holding them back: eslint 10.15+, typescript-eslint 8.74, `@sentry/node` 11.12+ and shadcn 4.24 already allow them. (Q-4) Minimatch alert #6 (runtime through `@sentry/node` → `@sentry/bundler-plugins` → glob 13) stays open until #112 lands, then what remains is checked and dismissed with the reason. (Q-5) The dev-only alerts terser #23, hono #9–#13 and `@hono/node-server` #7/#8 fixed in S00a by lockfile updates (PR #111 superseded). (Q-6) The superseded Dependabot PRs (#89, #90, #96, #111) are left for Dependabot to close once S00a reaches `main`; any still open then, ask Sabona. | Sabona | D-565, D-588, D-589 | — |
| D-592 | 2026-12-03 | P1.14 | **PP1.14-S00b answers (Sabona; the recommended options).** (Q-1) The D-172 Sentry check uses an admin-only `POST /admin/system/test-error` (audited `system.test_error.sent`, 1 a minute, the admin's ID only) and a "Send a test error" button, placed on Admin → Audit log next to "Verify chain" (there is no admin home card; the texts need Sabona's approval). (Q-2) Two steps: S00b makes the storage, email and Sentry values `sync: false`; the founder enters them; the smoke check passes in `preview`; then a one-line PR sets `APP_ENV: production` (and the domain as `APP_ORIGIN`). (Q-3) Production also requires `SENTRY_DSN` and refuses `MAIL_PROVIDER=smtp`; `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` are required only for smtp (they were required even with Resend, and their placeholders would have stopped production). (Q-4) DMARC `p=none` with reports to Cloudflare's DMARC Management (cost checked on the day), `p=quarantine` after two clean weeks. (Q-5) Sentry free plan, EU data region, one API project; limits checked on the day. (Q-6) Web error reporting gets its own slice after S02. (Q-7) Legal documents v1 stay with R6 (Gate A). Also: `docs/runbooks/production-services.md` replaces `email-and-storage-setup.md`; `tools/ops/smoke-production.mjs` (read-only); D-239 review: the S3 client sends checksums only when required (R2 supports the SDK's default CRC32 only in part); Render keeps `sync: false` values and unlisted variables, so the founder deletes the SMTP placeholders by hand. | Sabona | D-172, D-189, D-239, D-589 | — |
| D-593 | 2026-12-03 | P1.14 | **PP1.14-S04 answers (Sabona; the recommended options; the texts approved).** (Q-1) The profiles and projects sitemaps and a sitemap index are built by the API on request (a new `seo` module reading the profiles, projects and privacy modules through their indexes) and relayed by Pages Functions at `/sitemap.xml`, `/sitemap-profiles.xml`, `/sitemap-projects.xml`, cached an hour, at most 5,000 URLs each, like the opportunities sitemap (D-430). (Q-2) Processing-restricted accounts are left out of the profiles sitemap; their projects stay. (Q-3) `/robots.txt` is a Pages Function: the sitemap line uses the request's origin; it disallows the admin console, settings, the API and signed-in or link-only pages (guidance only). (Q-4) Once the domain exists, `pages.dev` redirects to it with a Cloudflare Bulk Redirect set by the founder (`production-services.md` §1.4). (Q-5) The LEG-03 notice closes the public footer (now always shown), the signed-in layout, and appears in the project editor. (Q-6) No StartupET link until the founder supplies the official address (Q-29); then one constant (`STARTUPET_URL`, https only). (Q-7) Texts approved: "AyoungVest doesn’t grant startup designation. Designation comes only from the official StartupET platform." and "Publishing a project on AyoungVest doesn’t make it a designated startup. To apply for designation, use the official StartupET platform." Claude's choices: archived projects aren't listed (they stay indexable when linked); each text's second sentence becomes the link. Copy review: no current string implies designation. | Sabona | D-430, D-589, Q-29 | — |
| D-594 | 2026-12-03 | P1.14 | **PP1.14-S01 answers (Sabona; Q-1 to Q-4 the recommended options, Q-5 option b).** (Q-1) Access is checked by behaviour: an integration test walks the Express router and sends one real request per `/api/v1` route for each of six actors (visitor, unverified member, member, curator, moderator, admin), with random path IDs and empty bodies; denied actors must get 401/403 with a gate code, allowed ones must not. It fails on any route without a line in `test/authz/matrix.ts` and on any line whose route is gone. (Q-2) Gate only: random IDs answer 404, so ownership (IDOR) stays in the feature tests (the `[SEC-01]` blocks); the matrix's `selfOnly`/`ownerOnly` flags give R1 its list of routes to check by hand. (Q-3) `createRateLimit` marks each handler with its policy name (the search tier middleware marks itself with its three tiers); a test compares every route's policies with an expected table, checks every policy is attached somewhere (`message` and `ai` exempt until R2/R3), and gets one 429 per policy with that policy's limit set to 1. (Q-4) Both run in the integration suite on every PR (seconds; not a new workflow, so D-519 doesn't apply). (Q-5) **Option b, not the recommended one:** a route found weaker than its matrix line is fixed as found, inside S01; each fix is still listed in the slice notes and the PR body, and a fix that needs new user-visible text waits for that text's approval. **Found and fixed:** `POST /moderation/users/:id/actions` let curators past its gate (the domain rule refused them only after the body check and the account lookup, so a curator could tell whether an account exists); the gate is now moderators and admins, with a `[SEC-01]` test. No other route was weaker than intended. | Sabona | D-286, D-519, D-562, D-589 | — |
| D-595 | 2026-12-03 | P1.14 | **PP1.14-S02 answers (Sabona; the recommended options).** (Q-1) One module, `apps/web/edge/security-headers.ts`, defines the web's security headers. The Vite build writes `dist/_headers` from it, `functions/_middleware.ts` adds the same headers to Function responses other than `/api/*` (Cloudflare doesn't apply `_headers` to them, e.g. the link-preview pages), and `vite preview` sends them enforced, so every browser test runs under the policy. (Q-2) The report-only → enforce switch is a constant in that module, starting at report-only; enforcing is its own one-line PR after the week of D-590 Q-2, recorded as a D-number. (Q-3) `img-src` hard-codes `https://*.eu.r2.cloudflarestorage.com` (signed links; the account ID stays out of git); `https://files.<domain>` is added in the domain PR; the browser tests add `http://localhost:9000`. (Q-4) `POST /api/v1/csp-reports`, public: `application/csp-report` and `application/reports+json` up to 16 KB, a per-IP limit (new policy `cspReport`, 30 a minute), 204; one warn log line per violation (directive, blocked origin, page path, script file and line; no IP, cookie or query string); not sent to Sentry. (Q-5) Also `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, usb, browsing-topics off), `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, HSTS 1 year with `includeSubDomains` (D-590 Q-1). (Q-6) The build-secret canary (SEC-02) runs in the existing CI build step: a canary in a non-`VITE_` variable, and `tools/ci/check-build-secrets.mjs` fails if it or any secret-looking variable's value appears in `apps/web/dist`. (Q-7) `tools/ci/check-csp-hash.mjs` after the build fails unless the built `index.html`'s inline scripts hash exactly to the module's hashes. **Text approved:** the `cspReport` runtime-limits row: "Reports browsers send when the site’s security policy blocks something." **Found while building (Claude's changes, in the notes):** the policy uses `report-uri` only, because Chrome ignores it when `report-to` is set and Chromium never delivered `report-to` reports in the browser tests; the web runs Zod in `jitless` mode, because Zod 4's `new Function` probe reported a violation on every page that parsed data. | Sabona | D-519, D-590, D-592 | — |
| D-596 | 2026-12-03 | P1.14 | **PP1.14-S03 answers (Sabona; the recommended options).** (Q-1) The document guard unpacks every entry of an Office file as a stream, discarding the output, and stops once the total passes the limit (declared sizes can be forged); off the main thread; broken, Zip64 and encrypted entries are refused. (Q-2) Limits 50 MB unpacked and 1,000 entries; a new code `DOCUMENT_TOO_LARGE_UNPACKED` with the text (approved with the option): "{{name}} can’t be added: it’s over 50 MB once opened. Save a smaller copy and try again." (Q-3) In `preview` and `production`, `DATABASE_URL` must have `sslmode=verify-full` or the API refuses to start; migrations and backups stay `require` (D-400's follow-up stays open); Redis is documented as internal-only (Render has no TLS on its private network). (Q-4) `TRUST_PROXY` is re-verified with the founder after the next deploy: two requests to the live API, one with a made-up `X-Forwarded-For`; the founder sends `clientIp` and `xffCount` from the two log lines; recorded as a D-number. (Q-5) A weekly and by-hand ZAP baseline against the local stack: the web on `vite preview` with the enforced headers and the `/api` relay, not signed in, AJAX spider capped at 3 minutes; the signed-in full scan stays at Gate B. (Q-6) Any medium or high alert not accepted in `.zap/rules.tsv` fails the run and opens or comments on one `security` issue; low and informational alerts only in the report (kept 90 days). | Sabona | D-190, D-400, D-519, D-590 | Q-4 check after the next deploy |
| D-597 | 2026-12-03 | P1.14 | **PP1.14-S06 answers (Sabona; the recommended options).** (Q-1) PORT-01: `tools/ci/check-mysql-schema.mjs` validates a MySQL copy of `schema.prisma` and fails on any error not in an allow-list; each allowed item has a reason and its `*.mysql.md` alternative. Today 5 are allowed: the search index's 4 GIN indexes (`tsvector`) and `AccountDeletion.purgedModules` (`String[]`; a new note: a JSON column on MySQL); no migration now. It runs in the existing CI job (seconds, no database). (Q-2) L10N-01, UI-06: a new `l10n.spec.ts` visits every R1 page in en-XA and fails on horizontal overflow and on headings, buttons and form labels left in plain English (seeded content excluded); Ethiopian dates on profile, project and opportunity pages; desktop only, in the normal browser-test job. (Q-3) A weekly, by-hand workflow runs the critical specs (sign-up/sign-in, onboarding, project publish, opportunity save, feed) on desktop Firefox and WebKit; a failure opens or updates one issue. (Q-4) PRIV-01: a script generates `docs/privacy/data-inventory.md` from the schema (model, field, type, `///` comment, a first guess at personal data); purposes are filled in S07 and kept across regeneration; CI fails when the file is out of date. | Sabona | D-519, D-590, PORT-01 | — |
| D-598 | 2026-12-03 | P1.14 | **PP1.14-S05 answers (Sabona; the recommended options); S05 split into S05a and S05b.** Baseline (Lighthouse 13.6.0, local stack, median of 3, default mobile profile): `/` LCP 0.75 s; signed-in `/home` LCP 5.1 s, CLS up to 0.378; signed-in `/opportunities` LCP 4.6 s. (Q-1) PERF-01's "slow 3G" is Lighthouse's default mobile profile (150 ms, 1.6 Mbps, 4× CPU; formerly named slow 3G): LCP ≤ 3 s and CLS ≤ 0.1, median of 3. (Q-2) A weekly, by-hand Lighthouse workflow on the local stack with `@lhci/cli` 0.16.1 (new dev dependency): `/` as a visitor, `/home` and `/opportunities` as a member; a failure opens or updates one issue. (Q-3) S05b fixes the signed-in pages one at a time, measured (session and feed requests together, space reserved for the banner and picks, fewer vendor chunks); if 3 s isn't reached, report before bigger changes. (Q-4) Public uploads get `Cache-Control: public, max-age=31536000, immutable` (S05a); `/` is prerendered at build time in English and hydrated (S05b). | Sabona | D-519, D-590, PERF-01, PERF-04 | — |
| D-599 | 2026-12-03 | P1.14 | **PP1.14-S05b: the landing prerender reaches `/` through a Pages Function (Sabona; the recommended option).** `index.html` is the shell for every page and the service worker's fallback, so the landing's prerendered HTML can't go into it. The build renders the public layout with the landing (English, a visitor) to `dist/prerender/landing.html`; `functions/index.ts` puts it into the shell at `/` for visitors and serves the plain shell to members (session cookie). Claude's choice, noted: the app doesn't hydrate it (the router's first client render is its loading state) but renders over it once the route, the session and the strings are ready (three seconds at most), so nothing flashes. Also recorded: S05b's measured fixes (session at start: no change; `/home` loader 5.17 → 0.75 s; `/opportunities` loader 4.70 → 0.75 s, CLS 0); the vendor-chunk step wasn't needed. | Sabona | D-416, D-598 | — |
| D-600 | 2026-12-03 | P1.14 | **PP1.14-S07 answers (Sabona; the recommended options): analytics built now, off until the domain exists.** (Q-1) The tracker is `@plausible-analytics/tracker` 0.4.7 from npm, bundled lazily; no third-party script, `script-src` stays `'self'`. (Q-2) Pageviews on public pages (`/`, Marketplace, opportunities, `/u/:id`, `/projects/:id`) with IDs as `:id` and no query strings, for visitors and members; events `signup_completed`, `onboarding_completed`, `project_published` with no IDs; never admin or settings pages; nothing for processing-restricted members (checked once via `GET /me/privacy`). (Q-3) Switched on by `VITE_PLAUSIBLE_DOMAIN` (optional `VITE_PLAUSIBLE_ENDPOINT`) at build time; empty means off; the endpoint joins `connect-src` in the PR that sets the variable for production. | Sabona | D-590, D-595, SI-09, USE-01 | Switch on after the domain and account (D-590 Q-4) |
| D-601 | 2026-12-03 | P1.14 | **PP1.14-S08 answers (Sabona; the recommended options): the local load test.** (Q-1) The plan's full data set (10,000 users, 3,000 projects, 200,000 posts, 500,000 likes, 1,000 opportunities, 50,000 connections), load ramping to 100 virtual users with think time on one machine; p95 < 500 ms overall and search < 2 s reported, not gating. (Q-2) k6 from the official `grafana/k6` Docker image, pinned by digest. (Q-3) A separate local database `ayoungvest_load`, created, migrated, seeded and dropped by scripts; the test and development databases are untouched. (Q-4) 200 seeded load accounts with a local-only password; each virtual user signs in once; the run's API raises every rate limit, and a short separate scenario checks that sign-in still answers 429. | Sabona | D-589, PERF-02, PERF-03, SCAL-01 | Paid staging and the 1,000-user campaign before Gate B |
| D-602 | 2026-12-04 | P1.14 | **PP1.14-S09 answers (Sabona; the recommended options): browser error reporting, built and off until a DSN is set.** (Q-1) The Sentry browser SDK in its own lazy chunk, loaded when the page is idle; a small part of the first load catches errors from the start and keeps up to 10 until then. (Q-2) The API's scrubbing rules (D-172): no cookies, headers, bodies or query strings; emails and IP addresses replaced; the member's ID only; pages and API calls as paths with IDs as `:id`; breadcrumbs only for navigations and our own API calls; no Replay, Feedback, tracing or web vitals; only errors from our own scripts. (Q-3) Every error, no sampling, at most 10 per page load, duplicates dropped; not API errors with a status (the API reports its own 5xx) or offline noise; a failed API call's request ID as the `request_id` tag. (Q-4) `ERROR_REPORTING_SOURCES` in `security-headers.ts`, empty now; the ingest origin joins `connect-src` in its own PR; the build fails if `VITE_SENTRY_DSN` is set and its origin isn't listed. (Q-5) On when `VITE_SENTRY_DSN` is set at build time; `VITE_APP_ENV` (default `preview`); the release is the commit SHA (`CF_PAGES_COMMIT_SHA`); a second Sentry project for the web on the same account, EU region. (Q-6) No source maps uploaded for now (needs a CI token; with the production work). (Q-7) The admin "Send a test error" button also sends a browser test error when web reporting is on; text approved: "Test errors sent from the server and from this browser. They should appear in Sentry within a minute." **Claude's choices while building:** `@sentry/browser` **11.9.0**, the API's `@sentry/node` version, instead of 11.19.0 (with 11.19.0 npm nested a second `@sentry/core` under each Sentry package, since the API holds core 11.9.0 at the root); a trimmed `BrowserClient` instead of `init` (no session tracking, no global handlers, 28 kB instead of 34 kB gzip); no `tracesSampleRate` (even 0 turns span recording on); a build without a DSN doesn't contain the SDK at all, so nothing is precached either. | Sabona | D-172, D-592, D-595, D-600, SI-09, MNT-02 | Create the Sentry web project and add its origin, then set the variable (production work) |
| D-603 | 2026-12-04 | P1.14 | **CI fixes for the stacked PRs (Claude, found while building S09).** CI's browser job failed on #119–#125: there the signed storage links point at `http://rustfs:9000`, which the preview's `img-src` didn't allow (the upload test's violations then used up the `cspReport` limit, so the report test got 429); the preview now allows both storage hosts (on S02). Gitleaks failed #119 on the invented Resend key in `check-build-secrets.test.mjs`: fingerprinted in `.gitleaksignore` (D-167 table) and replaced (on S02). The raw-SQL check failed #125 on the load seed's `$executeRaw`: the seed now writes each post with its like count, and `load:drop` runs from `apps/api` (on S08). Each fix was merged up the stack. | Claude | D-165, D-167, D-519, D-595, D-601 | — |
| D-604 | 2026-12-04 | P1.14 | **R1 internal security review (Claude; Sabona: fix each finding in its own slice).** `/security-review` over the P1.14 changes and a hand review of the checklist (ownership and IDOR on the 35 `ownerOnly` and 17 `selfOnly` routes, uploads, sessions and CSRF, the admin and moderation hierarchy, open redirects): no high or medium findings. Three low ones, each fixed in its own slice and PR: F1 the API's Sentry scrubber caught compressed IPv6 addresses only in part; F2 `safeNextPath` allowed control characters and backslashes (not exploitable through React Router); F3 the data-export link's `Content-Disposition` wasn't a valid header. Write-up: `docs/security/r1-review.md`. | Sabona | D-172, D-594, R1 | ZAP, CSP enforcement and `TRUST_PROXY` after production; pen test at Gate B |
| D-605 | 2026-12-05 | P1.14 | **PP1.14-S10: people search performance (Claude; Sabona asked for it after S08).** S08's 271 ms came mostly from the load data (every profile named `Load User N`, so the typo match took in all 10,000); the seed now uses common Ethiopian names (`load/names.mjs`) and k6 searches for them: people search p95 77 ms at 25 users. A broad word still ranked every match by trigram similarity ("Ethiopia": 91 ms in the database): word matches now rank first by `ts_rank` and similarity is computed only for typo matches (27 ms; names unchanged, 72 ms p95 at 25 users). Visible effect: word matches always come before typo matches. S08's proposal (no fix slice; capacity at the staging campaign) accepted by Sabona. | Sabona | D-601, PERF-03, NET-09 | — |
| D-606 | 2026-12-05 | P1.14 | **R2 privacy docs (Claude; Sabona's start answers; counsel reviews).** (1) **Purposes live in the generator's source**, `tools/ci/data-purposes.mjs`: each table's purpose and retention ("Kept"), each personal column's purpose, and `notPersonal` for columns the name guess flags wrongly; the inventory is rendered from it and never edited by hand (the Purpose column kept in the `.md` is gone). `--check` also fails on a table without a purpose, an unsettled flagged column, an empty purpose or a stale key. "Personal" = identifies a person or holds what they wrote or chose; other columns of a row that points at a person are covered by the table's purpose: 164 of 586 columns. (2) `docs/security/encryption.md` for the providers in use (Cloudflare Pages and Functions, Render API and Key Value, Supabase, R2, GitHub for backups, Sentry, Resend, Plausible): provider quotes read 2026-12-05 and TLS **measured** per host (1.0 and 1.1 refused, except on R2's shared endpoint and plausible.io, which still accept them; our clients use 1.2+ only). Open: O-1 Redis on Render's private network is plain `redis://` (Sabona decides), O-2 Sentry's at-rest encryption isn't stated. Minimum TLS 1.2 added to the domain checklist (Cloudflare's default is 1.0). (3) `docs/runbooks/breach-response.md` from the Proclamation's text (Gazette No. 35, 24 July 2024): Art. 43 the Authority within 72 hours, Art. 44 the people affected within 72 hours unless an exception applies, Art. 43(6) the record; drill plan for one session with Robera. (4) `docs/privacy/notice-check.md`: the notice v1 isn't written, so the commitments (SRS, P1.12 plan, counsel brief, analytics) were checked against the code: 20 rows; fixed: expired sessions never deleted (R2-F1, own slice) and four brief errors (update note); counsel items C-1 to C-8, including **Art. 22(1) data storage in Ethiopia** (C-7). | Purposes reviewable in one place and checked by CI; claims backed by sources and measurements | Sabona | PRIV-01, PRIV-03, SEC-06, LEG-01; D-597, D-596 | Purposes typed into the generated `.md` |
| D-607 | 2026-12-05 | P1.14 | **R2-F1: expired sessions are deleted nightly (Claude).** Found by the R2 notice check (row 11): an expired session was deleted only when its cookie came back, so a session never used again kept its IP hash and user agent indefinitely. The nightly retention run gets a rule `expiredSessions` with no extra days (deleted once past `expires_at`, the 30-day inactivity limit, SEC-03); its count is audited with the others (`sessions`). | Retention matches SEC-03 and the inventory; no new job | Sabona | SEC-03, PRIV-01; D-549, D-606 | A separate job; keeping expired rows for N more days |
| D-608 | 2026-12-05 | P1.14 | **R4 accessibility, the checks run here (Claude).** Kept as a browser spec, `e2e/accessibility.spec.ts` (desktop Chromium, on every PR): UC-01 and UC-04 done with the keyboard only (`e2e/support/keyboard.ts`: Tab to a control by its name, record whether each stop shows its focus), the visible focus and the skip link on 16 main pages, no sideways scrolling at 320 px, 200% zoom (640 px) and 200% text. Results in `docs/a11y/r1.md`: both use cases complete, no blocker; majors A-1 (focus lost after navigation) and A-2 (lost on each onboarding step; 14 to 43 Tabs to the next field) and minor A-3 (Filters dialog) get their own fix slices; minors A-4, A-5 logged. NVDA, TalkBack, Android and iPhone listed as "needs a tester". Arrow keys in the test are held 50 ms: Radix checks a radio only while the key is down. | Repeatable evidence instead of a one-off run | Sabona | ACC-A-01, UC-01, UC-04 | A manual run only; a separate weekly workflow |
| D-609 | 2026-12-05 | P1.14 | **R4-F1: focus after navigation (Claude; A-1).** `FocusOnNavigate` at the router root: after a path change, when the element that last had focus has gone (removed, or hidden: React hides the old page with `display: none` while a lazy page loads, traced in the browser) and nothing else has focus, focus moves to `<main id="main" tabIndex={-1}>` without scrolling. A loss is looked for during 2 s; once found, focus is restored as soon as `<main>` shows (it is hidden once during that load), for up to 10 s. The router navigates in a transition, so the old page and its focused link can stay a few frames after the path changed: focus still on that element counts as not moved yet. It checks every 50 ms with a timer, not animation frames, which browsers pause in a page that isn't visible (the likeliest reason CI's runs never moved focus, though no local run reproduced it; the browser test now reports the focused element, the page's visibility and the last focus events when it fails). CI then showed the page visible and focus on `<body>`: the watch's state (the path seen, the last focused element, its timer) now lives at module level, so a remount of the root during a slow navigation can't reset or cancel it. Focus never taken (a fresh load, a guard's redirect) or let go on purpose (blur) is left alone, as is focus anywhere else (a page's own, the person's). **Corrected twice after CI:** the first version also moved focus that was merely on `<body>` (a redirect right after load put focus on `<main>`, so the skip link stopped being the first stop); the second stopped watching when the old link was still focused during the transition (CI's trace: the heading appeared after 831 ms, focus never moved); the third and fourth still failed on CI, so the watch moved from animation frames to a timer, then its state out of the component. Query-string changes (filters, onboarding steps) are left to their pages (R4-F2, F3). | Screen readers hear the new page and keyboard users don't restart from the top, with no change per page | Sabona | ACC-A-01 (WCAG 2.4.3); D-608 | Focusing the `<h1>` of each page (one change per page); an announcer region only (focus still lost) |
| D-610 | 2026-12-05 | P1.14 | **R4-F2: onboarding steps take focus on their heading (Claude; A-2).** The wizard's buttons are disabled while a step saves, so focus fell to `<body>` and each step's first field took 14 to 43 Tab presses. When the step changes, focus moves to the step's `<h2 tabIndex={-1}>`; the "Step N of 8" line stays a polite live region. The first step is left alone (the page load, and R4-F1, place focus there). | The heading names the step for screen readers and the next Tab reaches its first field | Sabona | ACC-A-01 (WCAG 2.4.3); D-608 | Keeping the buttons enabled while saving (double submits); focusing the first field (skips the step's title) |
| D-611 | 2026-12-05 | P1.14 | **R4-F3: the filter sheet returns focus to its button (Claude; A-3).** Each change in the sheet re-renders the page under it, so the button Radix remembered could be a new element and focus fell to `<body>` on close. `FilterSheet` now takes `returnFocusTo` (the button's `useId` id) and focuses it on close; used by the Hub, the Marketplace and Find people. | One shared component, all three search pages | Sabona | ACC-A-01 (WCAG 2.4.3); D-608 | A Radix `SheetTrigger` (the button lives outside the sheet's component on each page) |
| D-612 | 2026-12-06 | P1.14 | **R4-F1: the focus listener is added when the module loads (Claude).** `FocusOnNavigate` remembers the last focused element through a `focusin` listener that must outlive a remount of the root (D-609). Added inside the component's effect, it raised `@eslint-react/web-api-no-leaked-event-listener` (one warning above `main`'s 10); it is now added once at module load, for the life of the page, skipped when there is no `document` (the prerender runs in Node). | The warning gone without hiding it, and the listener can't be removed by a remount | Sabona | D-609 | An `eslint-disable` comment (hides the rule for the next listener there); removing it in the effect's cleanup (a remount would lose the focus seen just before it, CI's failure) |
| D-613 | 2026-12-06 | P1.14 | **R2 to R4-F3 merged (Sabona).** #132–#137 merged into `main` bottom up, ending at `8a07cba`; CI passed, Cloudflare Pages deployed, the API's health shows `8a07cba` (db and redis ok). | — | Sabona | D-606 to D-612 | — |
| D-614 | 2026-12-06 | P1.14 | **S11: search filters keep both updates (Claude).** `useSearchState`'s `update` builds each URL from the params it last wrote, kept in a ref keyed to the render's params object; a render with new params changes that object, so the URL is the base again. `setSearchParams` gets the finished params, not a function: in react-router 8.5.3 the function receives the last render's params (`lib.js` 757), so two updates before a re-render overwrote each other (CI once lost `openToCofound=true`). Also removed R4's leftover `DBG` logging from `accessibility.spec.ts`. | Find people, Projects and Opportunities keep every filter change; no ref is written during render | Sabona | PP1.9-S07; D-608 | Syncing a ref in an effect (stale between the write and the effect); `window.location` (the browser tests use the real URL, but `MemoryRouter` doesn't); a react-router patch |
| D-615 | 2026-12-06 | P1.14 | **R3 availability (Sabona: the recommended options; Claude: the build).** Backups twice a day (GitHub started the 02:00 run 8 to 11 hours late; 7 of 15 gaps were over 24 hours) and a heartbeat alert after 24 hours without a good restore check (`BACKUP_HEARTBEAT_URL`); alerts by email to Robera and Sabona; the timed drill on a scratch Supabase project with `remote-db restore --ref` (refuses our project and non-empty ones) and `roles --drill`; one SQL filter (`restore-sql.mjs`) for the nightly check and the drill; `docs/runbooks/restore.md`; a quarterly reminder issue; Sentry rules `New error` and `Error spike` (> 10 in an hour). The database only: R2 files an accepted gap for Gate A. **Open:** the uptime service (UptimeRobot's and Better Stack's free plans are personal use only, and UptimeRobot's has no heartbeats) and Sentry's one-user free plan. | RPO < 24 h held or alerted; a drill that runs the nightly check's code | Sabona | AVL-01, AVL-02, MNT-02; D-386; D-412; D-519 | Better Stack free; GitHub Actions monitors (late, over the minutes); a nightly R2 file copy |
| D-616 | 2026-12-06 | P1.14 | **Final hosting: Yegara shared hosting with MySQL (Sabona).** Everything (API and worker, database, web, files, Redis) moves to Yegara later; until then the free services (Render, Supabase, Cloudflare Pages and R2) stay. The reason is cost and local billing, not data residency (Yegara's servers are reportedly outside Ethiopia, so C-7 stays open). Work from now on stays host-neutral where it can (URL monitors, heartbeat URLs, cron, PORT-01); Render- and Supabase-specific tooling is marked interim. **For the move (its own phase):** shared hosting usually has no Redis, Docker or long-running processes, while the API uses Redis (BullMQ queues, rate limits) and runs its workers in-process (D-178); Robera to confirm what the Yegara plan offers (Node.js version, MySQL version, Redis, cron, SSH, backups). | One target to align with; no lock-in to the free stand-ins | Sabona | PORT-01; ADR 0001; D-178; D-386; C-7 | — |
| D-617 | 2026-12-06 | P1.14 | **R3: our own monitor; Sentry email forwarded (Sabona: the recommended options).** The free plans of UptimeRobot and Better Stack are for personal use only, so `ops/monitor/worker.js` (a free Cloudflare Worker, every 5 minutes) checks the API's health, the web and the relay (an alert after 2 failures in a row, a message when back), receives the backup heartbeat (`/heartbeat/backup?key=`, KV) and alerts after 24 hours without one, and says it is running each Monday; alerts go to a Telegram group with Robera and Sabona. It replaces the keep-alive (D-421) and checks addresses only, so it carries over to Yegara (D-616). Sentry (free plan, one user): one mailbox forwards its emails to the other person. | Free, commercial use allowed, host-neutral | Sabona | D-615; D-616; D-421 | UptimeRobot Solo (~$7/month); Better Stack paid; Sentry Team plan |
| D-618 | 2026-12-06 | P1.14 | **No Redis and no always-on worker (Sabona: Yegara's shared plan offers neither; Claude: the design).** Yegara's guides: Premium (cPanel) runs Node.js "for lightweight apps" without always-on workers, Redis, WebSockets or remote databases; 20 database connections, 100 processes, 30 concurrent requests, 2 GB; cron in cPanel. So background work moves into the database: `jobs` and `job_schedules`, run by a short tick (after a request that queued work, on a timer while the host keeps the process up, or a cPanel cron every 5 minutes), with the outbox dispatcher inside it; rate limits, the attempt counter, daily flags, the email-sent marker and the cache move to tables (a per-process memory cache would serve stale blocks and settings when several processes run). Slices H1 (jobs) and H2 (the rest of Redis, then Redis removed). The rest of the move (MySQL, files on disk, the web on LiteSpeed, deploy and backups) is sized later. | Runs on Yegara Premium and still on Render | Sabona | D-616; D-178; D-180; PORT-01 | Keep Redis on an outside service (none free and near; Yegara has no remote access either way); a memory cache and memory rate limits (wrong with several processes, lost on restart) |
| D-619 | 2026-12-06 | P1.14 | **H1 choices (Claude).** One `runTick` serves every host: the API ticks right after a job is queued (its row is written outside the caller's transaction), after a response that published an outbox event (it exists only once the transaction commits), and every minute with `JOB_TICK=timer`; `npm run tick` from cron with `JOB_TICK=cron` (Yegara; it sets a placeholder `PORT`, which a cron job lacks). Claims are conditional updates (affected-rows count), so concurrent ticks are safe on PostgreSQL and MySQL without `SKIP LOCKED`; a lease of 10 minutes frees a job whose tick died. Repeating jobs have one row each (pattern in the code); missed runs collapse into one. Completed jobs are kept a day (emails deleted at once), failed ones 30 days (emails 24 hours), then deleted by the tick. `Job.scope` keeps integration test files apart. | Works on shared cPanel hosting and on Render with the same code | Sabona | D-618; D-180; D-184 | A global tick lock (claims already keep jobs single); a short timer instead of the response hook for events (could run before the commit and miss them) |
| D-620 | 2026-12-06 | P1.14 | **Yegara: versions aren't a constraint; MySQL is the database (Sabona).** The Node.js version can be switched as needed in cPanel's Setup Node.js App (we stay on Node 24); the database on Yegara is MySQL, whatever version Yegara runs (its PostgreSQL 13 allows no extensions, and search needs `pg_trgm`). Premium (cPanel) is the plan (Standard has no Node.js). | No open hosting questions for H1/H2; the MySQL move goes ahead as planned (PORT-01) | Sabona | D-616; D-618; PORT-01 | PostgreSQL 13 on Yegara (no extensions) |
| D-621 | 2026-12-06 | P1.14 | **H2 choices (Claude).** One `counters` table for every short-lived count and flag (rate limits `rl:`/`rlc:`, `login_fail:`/`login_lock:`, `activity:` flags, the email-sent marker) and one `cache_entries` table; expired rows count as absent and an hourly `counters.purge` job deletes them. A hit is a conditional increment that returns its row inside a transaction (exact under concurrency on PostgreSQL and MySQL; the version without it handed two concurrent hits the same count, caught by a test). Real time, not the app clock, as Redis expiries were. The cache stays shared in the database because blocks, settings and counts are invalidated on change (a per-process memory cache would serve stale values when several processes run). The express-rate-limit fallback wrapper (in-memory for the sensitive auth policies when the store fails) is unchanged. Health reports `db` only. | Redis gone; works on shared cPanel hosting | Sabona | D-618; D-169; D-187; PP1.3-S07 | Memory stores (wrong with several processes, lost on restart); raw SQL `UPDATE … RETURNING` (not portable) |
| D-622 | 2026-12-06 | P1.14 | **S11, R3, H1, H2 merged without CI (Sabona).** GitHub Actions stopped starting jobs at about 10:12 UTC ("recent account payments have failed or your spending limit needs to be increased"), so CI, the scheduled backups and the Render deploy trigger (`checksPass`) are all blocked. Sabona chose to merge on local checks (Claude: the fast checks on R3 and H1, the full set on H2's tip, the only state deployed: fast checks, test:int 760, browser 207 passed / 1 flaky on retry, gitleaks over R3..H2). #138–#141 merged bottom up, `main` at `86ae8bb`; Cloudflare Pages deployed it; the API waits for a manual Render deploy. | Stack on `main` without a green CI run; first CI run on `main` after billing is fixed | Sabona | D-619; D-621 | Waiting for billing |
| D-623 | 2026-12-10 | P1.14 | **State after the merge without CI, and no `[skip ci]` on merges to `main` (Claude).** Checked 2026-12-10: Actions still starts no job (every run since 2026-12-06 fails with the billing message, including the scheduled `db-backup`, so no backup has run since). The API is live on `8355eb7` (H1), not `8a07cba` or `86ae8bb`: Render's `checksPass` treats a commit with no checks as passed, so it deployed the `[skip ci]` merge of #140 and then held `86ae8bb`, whose CI run failed on billing. Health: `db` ok, `redis` ok (H1 still uses Redis; H2 removes it); migration `0019` ran (the release start applies migrations and stops on a failure); jobs tick in the API (`JOB_TICK` defaults to `timer`; the leftover `WORKER_MODE` is ignored). The smoke check passes for API health, the web relay and the web headers (no domain, files or mail domain yet). From now on, stack merges to `main` don't use `[skip ci]`: each would be deployed untested. | H1 live in production without its tests having run in CI; H2 waits for a manual deploy | Sabona | D-622; D-189 | `[skip ci]` on the lower merges (deploys them unchecked) |
| D-624 | 2026-12-10 | P1.14 | **R4-F4: the focus watch checks for the document on each tick (Claude).** `FocusOnNavigate`'s timer is module state that outlives unmounts by design (D-609); a tick after a test's jsdom was torn down threw "document is not defined". Each tick now returns when `document` is gone, so the watch ends itself in any environment, and a unit test covers it. | No stray errors after web unit runs; no change in browsers | Sabona | D-609; D-612 | Clearing the timer in a global test `afterEach` (hides it only in tests that use that setup) |
| D-625 | 2026-12-10 | P1.14 | **R7: the Gate A readiness brief (Claude).** `docs/launch/r1-gate.md` lists the ten S12 Gate A items and the six workstream pass lines required for Gate A, each with its status, evidence and owner, checked on 2026-12-10. None is met: 10 partly, 6 open. Four blockers come first: Actions billing, the API deploy of `86ae8bb`, production services (S00b) and the `TRUST_PROXY` check. Two gaps the plan didn't list: the slices merged after R1 (S10 to H2) haven't had a security review, and §11 has 2 of 54 R1 rows marked. Follow-ups in a proposed order, counsel started now as the longest wait; no gap fixed in this slice. Gate B kept as four lines. | Robera signs when every row is met or excepted (usability and performance only) | Sabona | D-589; D-604; D-622; D-623 | Opening the brief only when the gate is near (the gaps would surface late) |
| D-626 | 2026-12-10 | P1.14 | **Dependabot alerts #24 (glob) and #6 (minimatch) dismissed as not used (Sabona).** #24 (GHSA-c6wh-w8c3-cv3g, glob ≤ 14.0.5: an absolute `ignore` pattern bypassed when the root path has braces) and #6 (GHSA-g3hv-75wg-m249, minimatch 7 to 11.0.0: denial of service through pattern expansion), both medium. Neither is imported by our code; they come in through build, lint and test tools only (workbox-build, Sentry's bundler plugins, Lighthouse CI's rimraf; eslint, typescript-eslint, ts-morph, jake), which run on our own patterns and paths. The patched majors conflict with those parents (glob 11 and 13; minimatch 10). The reason is in each dismissal. | No open Dependabot alert; revisit when the parents allow glob 14 and minimatch 11 | Sabona | D-565; D-588; D-625 | Keeping them open (no fix possible; they would hide new alerts) |
| D-627 | 2026-12-10 | P1.14 | **R1b: security review of the slices merged after R1 (Sabona).** `/security-review` over `dd1898b...86ae8bb` (S10, R2-F1, R4-F1 to F3, S11, R3, H1, H2) found no high or medium; the hand review with R1's checklist found one medium and two low: R1b-F1 the restore filter corrupted multi-byte letters split between stream chunks (fixed with a `StringDecoder`); R1b-F2 the public meta routes wrote a cache row for any random UUID (only indexable answers cached); R1b-F3 a job whose process died ran again after each lease without limit (marked failed after its last attempt). Accepted: a job past its 10-minute lease may run twice (none that long; emails keep their sent marker); the heartbeat key in the query string (it can only silence the backup alert); the lockout failing open (unchanged, D-187). Each fix in its own stacked slice. Written in `docs/security/r1-review.md` (R1b). | A2 and W1 wait only for the three fixes to merge | Sabona | D-604; D-615; D-618; D-625 | A rate limit on the meta routes (the web edge and scrapers call them; not caching misses is enough); renewing job leases (no long jobs yet) |
| D-628 | 2026-12-10 | P1.14 | **A1: the §11 R1 rows checked (Claude).** Each of the 54 R1 rows in §11.1 was checked against the SRS text and the tests on `main`'s tree plus the R1b fixes (requirement IDs in test names, then the assertions). 46 ☑ with the real test files after the mark (many planned "Verified by" names were never used; those cells are left as written). 8 ☐ whose behaviour needs a production service that isn't there yet (S00b): the emails in ACC-01, ACC-02, ACC-05 and PRF-08 (Resend), the stored files in PRF-07, PRJ-04 and NET-05's images (R2), and PRF-09 (both); the code and its tests are done. NET-14 and TRS-08 are ☑ with their legal texts still v0 (that is A3). ☑ means green in the local runs (D-622, D-624, D-627), not CI. | A1 shows 46 of 54; the 8 close with S00b and the smoke check, the whole item with a green CI run on `main` | Sabona | D-622; D-625; D-627 | Marking the 8 ☑ now (a requirement that can't happen in production isn't met); ◐ (kept for rows being built) |
| D-629 | 2026-12-10 | P1.14 | **SEC-07: the written patch SLA (Sabona).** In `docs/runbooks/security-patches.md`. The clock starts when the alert appears (Dependabot alert, the `security` issue, or the Monday audit by hand) and stops when the fix is live in production. Critical: 7 days, no exception. High: 30 days, or an exception under D-154. Medium and low: the next monthly Dependabot run, or dismissed with a reason (as D-626). Sabona reads the alerts, runs the Monday audit by hand while Actions is blocked, and opens the fix PR (within 3 days for a critical); Robera merges and checks the deploy is live; if Sabona is away, Robera opens a `security` issue and the clock keeps running. | W6's SLA part is met; T10's "workflow active" waits for Actions billing | Sabona | D-154; D-177; D-626 | Sabona merging alone; Robera assigning each alert |
| D-630 | 2026-12-10 | P1.14 | **MNT-01: the check, and previews as a known gap (Claude; previews Sabona).** Written in `docs/launch/mnt-01-check.md`. Met: TypeScript (`strict`; the 41 build and ops `.mjs` scripts stay JavaScript, linted and tested by `test:tools`, not type-checked: they are tools and never ship in the product), linting and formatting, tests, PRs (every `main` commit since 2026-10-21; not enforceable on GitHub's free plan for a private repository). Documented components: 7 of the 36 exported components and hooks under D-209's scope had `//` file headers instead of doc comments; moved to `/** */` (comments only). No `docs/frontend/components.md`: the dev gallery is the index, and a list would drift. Not met: preview deployments (off by D-414 and D-421); Sabona chose to record it as a known gap for Robera to accept at sign-off, with CI's browser tests on a built app as the stand-in, instead of paying for previews now. | W6's MNT-01 part done, previews pending Robera's sign-off | Sabona | D-209; D-414; D-421; D-622 | A script or lint rule for the doc comments (D-209 chose none; 7 gaps in about six weeks, revisit if it recurs); a paid Render plan or a ~$6/month preview database now |
| D-631 | 2026-12-10 | P1.14 | **A7 and A9 by hand, and two fixes to the weekly workflows (Claude).** Actions is blocked by billing, so `zap-baseline.yml` and `lighthouse.yml` ran by hand on the development machine with the workflows' steps, stack, versions and settings (`docs/launch/security-automation.md`, `performance.md`). ZAP's image came from Docker Hub, which serves the same digest, because `ghcr.io` timed out. ZAP: no high on the local build, the live web or the live API; three mediums (`style-src 'unsafe-inline'` for Robera to accept; CSP report-only, closing with A6; `Access-Control-Allow-Origin: *` from Cloudflare Pages, fixed in A7-F1, D-632). Lighthouse: LCP 0.76 s and CLS 0 (medians) on all three pages. Fixed: `lighthouse.yml` never checked `/` (the second `lhci collect` cleared the first; now `--additive`); the ZAP gate accepts an alert reference (`10055-6`) as well as a plugin id, so accepting `style-src` no longer accepts every CSP alert, and the workflow strips those lines from ZAP's copy (ZAP fails on them). | A7 and A9 passed by hand; counted as met only with Sabona's OK | Sabona | D-595; D-596; D-598; D-622 | A separate accepted-alerts file instead of filtering `rules.tsv`; `--additive` on both collects |
| D-632 | 2026-12-10 | P1.14 | **A7-F1: no `Access-Control-Allow-Origin: *` on the web (Claude).** Cloudflare Pages sends it on static files and on Function responses served from them; ZAP's live baseline reported it as a medium (`10098`, D-631). Nothing cross-origin needs to read the web's files, and the `/api` relay keeps the API's CORS (only the web's origin). `DETACHED_HEADERS` in `apps/web/edge/security-headers.ts`: `_headers` detaches it (`! Access-Control-Allow-Origin`) and the Functions middleware deletes it. The smoke check's web header lines fail while it's sent, so they fail on the live web until this is deployed. | Web only; checked on the live web by the smoke check after the deploy | Sabona | D-595; D-631 | Keeping it, as the files are public anyway |
| D-633 | 2026-12-11 | P1.14 | **A7 and A9 met on the hand runs (Claude).** Sabona counts the 2026-12-10 hand runs (D-631) for Gate A: ZAP found no high on the local build, the live web or the live API, and Lighthouse met PERF-01 on all three pages. Both used the workflows' steps, versions and settings; only the machine and Node 26 differed. Actions is still refused on billing (rechecked 2026-12-11: the scheduled `db-backup` at 07:02 UTC). The first weekly runs after billing confirm them; if either fails, the item goes back to partly. Robera still accepts the `style-src` medium (W1). | Gate A: 2 of 16 met | Sabona | D-631; D-632 | Waiting for the weekly runs |
| D-634 | 2026-12-11 | P1.14 | **The open Dependabot PRs (Sabona; Claude for the test).** #79 (jsdom 30.1.3 → 31.0.1) broke one test only: jsdom 31 writes `calc(-50% + -10px)` as `calc(-50% - 10px)`, as browsers do; the app is unchanged. `PhotoSection.test.tsx` now reads the crop offsets as numbers and checks the exact clamp (−12.8 px at zoom 1.1) instead of the void `not.toContain('-1000px')`; it passes on jsdom 30 and 31 (web tests 650/650 with #79 merged onto `main`). The fix is its own slice, so #79 stays Dependabot's. #78 (`@hookform/resolvers` 7) passed locally (typecheck, 650/650) but merges only after CI is back. #130 (the minor-and-patch group) conflicted and held three packages H2 removed (D-621): asked to recreate it, Dependabot closed it as replaced by #143 (the same group, opened 2026-12-06, mergeable with `main`, none of the three). #143 needs full CI (prettier, eslint, typescript-eslint). | #79 merges after this slice; #78 and #143 after CI | Sabona | D-565; D-621; D-623 | The fix on the Dependabot branch (it stops rebasing); merging #78 on local checks only; closing #130 for the monthly run |
| D-635 | 2026-12-12 | P1.14 | **The other open Dependabot PRs, tested without touching them (Sabona; Claude for the test).** Each merged onto `origin/main` in a scratch worktree, then `npm ci` and the CI fast job (Node 26). **#111** (terser 5.51.4), **#96** (cross-spawn 7.1.2) and **#89** (react-router 8.5.1) are already on `main` from S00a (D-591): #111 and #96 merge to `main`'s exact tree; #89 conflicts (it would take react-router back from 8.5.3 to 8.5.1). #143 doesn't cover #89; `main` does. **#143** (32 minor and patch updates): no conflict with `main` or the stack; lint (0 errors), format:check (prettier 3.10.1, no changes), typecheck, depcruise, MySQL schema, data inventory, test:tools 134, build with `AV_BUILD_CANARY` and its three checks, size 191.47 of 250 kB (205.76 on `main`) pass; web tests 649/650 once, the failure the R4-F2 focus check in `OnboardingWizard.test.tsx`. That test is flaky on `main` too (1 of 30 runs under load; 0 of 20 idle on both): it reads `document.activeElement` once, as soon as the heading shows, before the effect that focuses it can run. **#143 needs a fix:** `@playwright/test` 1.65.1 needs Chromium build 1255, and the CI `e2e` and `browsers.yml` containers are pinned to v1.64.1 (build 1248), so the browser jobs would fail. Proposed, each its own slice stacked on #156 and waiting for Sabona: (1) the Playwright container at v1.65.1-noble (`sha256:1507cbfc…5579`, built 2026-11-13) with `@playwright/test` 1.65.1, so #143's rebase drops that line; (2) the wizard test waits for the focus (`await waitFor`, as in `nav.test.tsx`). #143 and #79 both change `apps/web/package.json` and the lockfile: whichever merges second needs a Dependabot rebase. The unhandled `document is not defined` seen on `main`'s run is R4-F4, fixed in #144. | #111, #96, #89 to close (Sabona's yes); #143 after slices (1) and (2) and CI | Sabona | D-591; D-624; D-634 | Merging #143 as it is (red browser jobs); the image change on the Dependabot branch (it stops rebasing); ignoring `@playwright/test` in the group (the image would fall behind) |
| D-636 | 2026-12-12 | P1.14 | **The wizard focus test waits for the focus (Sabona; Claude for the fix).** D-635's slice (2). `OnboardingWizard.test.tsx` read `document.activeElement` once, as soon as the step 2 heading showed; the effect that focuses it runs after that render, so under load the check could come first (1 of 30 runs on `main`). It now waits for the focus with `await waitFor`, as `nav.test.tsx` and `lazy-controls.test.tsx` do. 0 of 60 runs failed under load; with the `focus()` call removed it still fails. Test only. Sabona closed #111, #96 and #89 (already on `main`, D-635) with a note each. The fix slices stack on the tip (#157), not on #156, to keep one line of PRs. | Then the Playwright 1.65.1 slice | Sabona | D-610; D-635 | A fixed delay before the check (slower, still racy) |
| D-637 | 2026-12-12 | P1.14 | **Playwright 1.65.1 and its CI image (Sabona; Claude for the change).** D-635's slice (1). `@playwright/test` 1.64.1 → 1.65.1 (lockfile: `playwright`, `playwright-core` only) and the CI `e2e` and `browsers.yml` containers from v1.64.1-noble to v1.65.1-noble (`sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`, built 2026-11-13; 7-day rule met), so the package and the image's browsers (Chromium build 1255) move together. #143 holds the same 1.65.1, so its rebase drops that line and its browser jobs can pass. Checked with the browser suite on Playwright's own Chromium 1255, not the installed Chrome. Firefox and WebKit (`browsers.yml`, weekly) aren't run locally; the first weekly run after billing checks them. | #143 after this slice and CI | Sabona | D-202; D-635 | Ignoring `@playwright/test` in the Dependabot group (the image would fall behind); the image change on #143's branch (it stops rebasing) |
| D-638 | 2026-12-12 | P1.14 | **Gate A count corrected (Sabona; Claude found it).** Counted row by row, `r1-gate.md` has 2 met (A7, A9), 9 partly (A1, A2, A5, A8, A10, W1–W4) and 5 open (A3, A4, A6, W5, W6). D-625 summed the rows as 10 partly and 6 open (they were 11 and 5), and D-633 carried that on as 8 and 6. No row changes; only the summary line. Found while writing the progress page for Robera. | The brief's summary line | Sabona | D-625; D-633 | — |
| D-639 | 2026-12-12 | P1.14 | **The usability kit for USE-01 (Sabona; Claude drafted it).** `docs/launch/usability.md`: recruitment, consent text, moderator script, help rule, timing sheet and results, one file (no separate `docs/research/r1-usability.md`). Business answers (Sabona, 2026-12-12): no incentive; Sabona moderates, Robera takes notes and times; in person on the participant's own phone; consent and spoken script in English, Amharic and Afaan Oromo (Robera arranges the translations, each checked by a second speaker; English is the reference). Consent text and script approved by Sabona. Technical choices: participants 18 or older (minimum age with counsel), never an AyoungVest account, not team or close to it, invite 7 for 5; names only on Robera's list, numbers in the repo; help = anything showing the way (pointing, naming, explaining, touching, confirming), given after two requests, 3 minutes stuck on one screen or wanting to give up, and the session then fails but continues; faults outside the website pause the timer; the timer runs from the task card read to "Project published." at Members only or Public, the email wait included, an email over 5 minutes logged as a blocker; stop at 20 minutes; the onboarding wizard finished counts as the profile (its steps are optional); cross-check with `users.created_at`, `email_verified_at`, `projects.published_at` (Plausible if on); retest after a fail: all 3 new participants must pass; the participant deletes the account in Settings unless keeping it, Robera checks the next day. No sessions until legal v1, production email and `APP_ENV=production` (D-590 Q-5). | Sabona | D-590, D-600, USE-01, T16 | Sessions after A3 and S00b; results into the same file |
| D-640 | 2026-12-12 | P1.14 | **Usability pre-check (Sabona; Claude walked it).** The USE-01 task walked as a new member on the test build (360 × 740, touch, 150 ms and 1.6 Mbit/s, CPU × 4): scripted path 19 s, email 0.8 s. Found: (P-1, blocker for the sessions) no way in: the landing's "Start building" and the header's Sign in and Sign up are hidden (`hidden until P1.1`) and production builds keep `/sign-up` "Coming soon" until counsel's data-hosting wording (D-229, D-245); a sign-up switch slice after legal v1 becomes a prerequisite of the sessions and of A3's follow-up; (P-2, major) no scroll reset on navigation, so with Chrome's scroll anchoring the project editor opens at its bottom after "Save draft", 3,900 px below "Publish project" → UX-F1; (P-3, major) the floating "+" covers Continue on onboarding step 1 and the "Main sector" list → UX-F2; (P-4, major, likely) on a phone the only way to post a project from Home, Marketplace or the profile is the unlabelled "+" → UX-F3; (P-5, minor) the IP box appears only after choosing Members or Public, the dialog's button below the fold: watch in the sessions. | Sabona | D-639, D-609, USE-01 | Fixes UX-F1 to F3 (D-641 to D-643); the sign-up switch after legal v1 |
| D-641 | 2026-12-12 | P1.14 | **UX-F1: a new page starts at the top (Sabona; Claude for the fix).** Pre-check P-2 (D-640). `ScrollOnNavigate` in the root route scrolls to the top when the path changes on a push or replace; a change to the query only (search filters, tabs, admin views), back and forward, and the first load are left alone. Not React Router's `<ScrollRestoration />`, which also resets on query-only navigations (`setSearchParams` with `replace`), so filtered lists would jump to the top. Module state as in `FocusOnNavigate` (D-609), so a root remount doesn't skip it. Walked again: the editor opens at the top after "Save draft" ("Publish project" at y = 186, was −3,892). | Sabona | D-640, D-609, USE-01 | — |
| D-642 | 2026-12-12 | P1.14 | **UX-F2: no floating "+" where it covers the task (Sabona; Claude for the fix).** Pre-check P-3 (D-640). The mobile "Post a project" button is left out on `/onboarding`, `/projects/new` and `/projects/:id/edit`; the desktop side nav keeps its button. Four unit tests (three fail without it). | Sabona | D-640, USE-01, UI-01 | — |
| D-643 | 2026-12-13 | P1.14 | **UX-F3: a labelled "Post a project" on your own empty profile (Sabona; Claude for the fix).** Pre-check P-4 (D-640). On your own profile, an empty Projects section shows a "Post a project" button-link to `/projects/new` under "Projects you create or join appear here.", reusing `common:nav.postProject` (no new text); other members' profiles keep the plain "No projects to show yet.". Home and Marketplace keep only the floating "+" on a phone: the sessions show whether that is enough. One unit test (fails without it). | Sabona | D-640, D-642, USE-01, PRF-03 | Watch P-4 on Home and Marketplace in the sessions |
| D-644 | 2026-12-13 | Ops | **CI on merges to `main` only; nothing paid for Actions (Sabona).** The "billing" refusals since 2026-12-06 are the private repo's free 2,000 minutes running out (2,040 billed job minutes from 1 to 6 December, almost all CI on PR pushes; November 2,131) with the $0 limit; nothing is paid and Robera's step 1 is no longer "fix billing" (the target is Yegara shared hosting only, D-616). Of three options (stay private within the free minutes; make the repo public for unlimited minutes; drop Actions) Sabona chose the first. (1) `ci.yml` runs on pushes to `main` and by hand, not on pull requests; PRs are checked locally with the same steps before they are opened (as since D-622), and the PR template says so. (2) The `changes` job compares with the last commit on `main` whose CI passed (not the previous push), so a run cancelled by a quick second merge leaves nothing untested; none found runs everything. D-519's "already tested in the PR" step goes (no PR runs to compare with). (3) Dependabot: `open-pull-requests-limit: 0` stops the version-update PRs; security updates still open; routine upgrades are done by hand in a slice. (4) The weekly scans, the backups and the restore reminder are unchanged. Estimate: about 1,000 of the 2,000 minutes a month (about 22 a full CI run, D-519, on about 30 merges; the weekly runs; the backups, about 240). Jobs start again when the minutes reset. | CI on every PR push used the month's free minutes in six days, and paying is ruled out | §13.4; `ci.yml`, `dependabot.yml`, `r1-gate.md` | D-519 (1), D-160 Dependabot action |
| D-645 | 2026-12-13 | Yegara | **The move to Yegara as its own phase, sized (Sabona asked; Claude sized it).** `docs/slices/Y/PHASE_Y_SLICES.md`: Y1 files on disk, Y2 MySQL schema and migrations (a new MySQL baseline, the 22 PostgreSQL migrations can't be replayed), Y3 search and the other raw SQL on MySQL, Y4 email through cPanel SMTP (under 150 an hour), Y5 the web on LiteSpeed (`.htaccess`, the API on the same domain, Pages Functions moved into the API), Y6 deploy, cron and backups, Y7 restore runbook and cut-over; about 2,300 lines. Counted: 1 storage adapter; 3 Prisma spots; in the migrations `pg_trgm`, 4 GIN/trigram indexes, 2 `tsvector` columns, 1 `TEXT[]`, 15 `JSONB` columns, 48 enum lines, the role `DO` block and 22 grants; 6 `*.pg.ts` files with 25 raw queries; 6 `mode: 'insensitive'`; 5 scripts on `pg`; the backup workflow. Each slice keeps Render working until Y7. Open for Sabona: Q-1 pilot on Yegara (move first, recommended) or on the free stand-ins; Q-2 MySQL 8 or MariaDB (the `ngram` parser); Q-3 the domain; Q-4 our own backup copy. Nothing past Y1 until Q-1 is answered. | One plan for the move, with each PostgreSQL-only spot counted | Sabona | D-616; D-618; D-620; PORT-01 | Size it slice by slice as each starts (no total to decide Q-1 on) |
| D-646 | 2026-12-13 | Yegara | **Y1: files on disk (Claude).** `DiskStorage` behind the `Storage` port, chosen by `STORAGE_DRIVER` (`s3` default, `disk`); with `disk`, `STORAGE_DIR` (absolute, outside the web root) and `STORAGE_URL_SECRET` (32+ characters when hosted) are required and `S3_*` are not; a preview always gets placeholder S3. Files under `public/` and `private/`, the content type in `.meta/`, writes renamed into place from `.tmp/`. The API serves them at `/api/v1/files/public/…` and `/api/v1/files/private/…?exp&dl&sig` (HMAC-SHA256 of bucket, key, expiry and download name; wrong or expired 403, missing 404, as S3), in a `files` module registered before identity: no session, no database connection, no rate limit per file. Headers: the stored type, a year immutable for public files and `private, no-store` for private ones, the API's CSP and `nosniff`, `Cross-Origin-Resource-Policy: cross-origin` (the web is on another origin until Y5). Signed links use real time, as S3's do. Shared key, TTL and cache rules moved to `storage.common.ts`. Tests: unit, one contract run on RustFS and on disk, the whole API on disk (avatar with its limits, the data export). | The Yegara account has no object storage; the callers don't change | Sabona | D-645; D-598; D-604; PERF-04 | LiteSpeed serving the public folder directly (a second path to keep in sync; can come in Y5 if the 30-request limit needs it); a rate limit per file (a database write per image) |
| D-647 | 2026-12-13 | Yegara | **The move's open questions answered (Sabona).** Q-1: **move first; the R1 pilot runs on Yegara**, so Y2 to Y7 come before S00b's R2 and Resend, which aren't set up; Gate A's evidence is taken on Yegara. Q-2: the account runs **MySQL 8**, so search uses the `ngram` full-text parser as planned. Q-3: a domain we already have serves the site and the API (its name needed before Y5). Q-4: our own off-server copy of the backup is **downloaded by Robera once a week** (Y6: one link and a reminder; JetBackup's daily copies stay the first restore source). | The plan for the move can go ahead slice by slice | Sabona | D-645; D-616; D-620 | Pilot on the free stand-ins, then copy live data; MariaDB's trigram table; a Google Drive upload from cron |
| D-648 | 2026-12-13 | Yegara | **PostgreSQL and MySQL side by side until Y7 (Sabona; Claude recommended a full switch).** Prisma allows one provider per schema, so MySQL gets a second schema (`prisma/mysql/schema.prisma`), its own migrations (`prisma/mysql/migrations`) and its own generated client (`src/generated/prisma-mysql`); a `mysql://` `DATABASE_URL` picks them (`prisma.config.ts`, `createPrismaClient`, `db:drift`). PostgreSQL stays the default for development, `test:int`, the browser suite and Render, so `main` stays deployable and no slice breaks mid-stack; Y7 removes the PostgreSQL side. | Render keeps taking deploys while the move is built; each slice passes on its own | Sabona | D-645; D-647 | A full switch in Y2 (Render frozen on `8355eb7` until the cut-over) |
| D-649 | 2026-12-13 | Yegara | **The MySQL schema is generated (Claude).** `tools/ci/check-mysql-schema.mjs --write` builds it from `schema.prisma`: provider `mysql`; `Unsupported("tsvector")` fields dropped; each `mysql-allow.json` item now has its MySQL line (the GIN indexes dropped, the trigram ones `@@fulltext`, `purgedModules` `Json`); `mysql-lines.json` holds the valid-but-different lines (`emailNormalized` `VARCHAR(254)`, `sourceUrlNormalized` `VARCHAR(2048)` with a 700-character index prefix: MySQL index keys hold 3,072 bytes); strings that are indexed or have a default become `VARCHAR(191)`, all others `TEXT`; Json defaults become expressions. The check (fast job, `test:tools`) fails when the committed file is out of date or doesn't validate. | One source of truth for the models; MySQL's 191/3,072-byte index limits handled in one place | Claude | D-597; D-648 | Hand-kept second schema; `@db.Text` on 150 fields of the PostgreSQL schema |
| D-650 | 2026-12-13 | Yegara | **One MySQL baseline migration (Claude).** `prisma/mysql/migrations/0000_baseline` from `prisma migrate diff --from-empty`, edited: collation `utf8mb4_0900_ai_ci` (Prisma writes `utf8mb4_unicode_ci`), the 9 JSON defaults Prisma leaves out (`(json_array())`, `(json_object())`), `WITH PARSER ngram` on the two full-text indexes, the audit genesis row and triggers (D-651). `db:drift` reports no difference. Audit of case-sensitive values: every token and key in a unique column is a lowercase hex hash or a UUID, so the case-insensitive collation can't confuse two of them; no `utf8mb4_bin` column needed. | The 21 PostgreSQL migrations can't be replayed on MySQL | Claude | D-645 | Translating the 21 migrations one by one |
| D-651 | 2026-12-13 | Yegara | **Audit rows on MySQL: triggers, database-wide grants (Claude).** cPanel grants privileges per database and MySQL can't take one table out of a database-wide grant, so four triggers refuse UPDATE and DELETE on `audit_events` and INSERT and DELETE on `audit_chain_head` for every user; `app_user` gets SELECT, INSERT, UPDATE, DELETE on the database (no DROP, so no TRUNCATE). `db:roles` does the same locally and in CI (`db-roles-mysql.mjs`). An owner without SUPER can create triggers only when the binary log is off or `log_bin_trust_function_creators` is on: local and CI MySQL run with `--skip-log-bin`, and Robera checks Yegara's two settings before Y6 (`production-services.md` §4b). If Yegara allows neither, Y6 moves the triggers out of the migration and the hash chain check stays the protection. | The same guard locally, in CI and on Yegara, inside what cPanel can grant | Claude | D-251; D-648 | Table-level grants (cPanel can't set them); no database-level guard |
| D-652 | 2026-12-13 | Yegara | **Case-insensitive filters through one helper (Claude).** `insensitive()` in `shared/infrastructure/prisma.ts` gives `{ mode: 'insensitive' }` on PostgreSQL and nothing on MySQL (Prisma refuses `mode` there; `_ci` already ignores case), used at the 6 spots. Tests with mixed-case queries for each run on both databases. | Both databases match names in any case | Claude | D-648 | Removing `mode` (PostgreSQL would turn case-sensitive) |
| D-653 | 2026-12-13 | Yegara | **`mysql://` database URLs (Claude).** `DATABASE_URL` and `DATABASE_URL_TEST` accept `mysql://`; in hosted environments a MySQL URL must point at `localhost`, `127.0.0.1` or `::1` (Yegara has no remote access and no TLS on localhost), never echoed; PostgreSQL keeps `sslmode=verify-full`; preview placeholders stay PostgreSQL. The pool comes from the URL (`connection_limit` read for Y6); `allowPublicKeyRetrieval` only for a local host (MySQL 8's default login without TLS). | Yegara's MySQL is local only | Claude | D-596; D-648 | TLS to localhost |
| D-654 | 2026-12-13 | Yegara | **MySQL tests (Claude).** `test:int:mysql` (`with-mysql.mjs` points the test URLs at `MYSQL_*_URL_TEST`) runs the integration suite on MySQL without the files in `test/mysql-pending.json`, which need the raw SQL Y3 brings; Y3 empties the list. CI's `integration` job is a matrix (`postgresql`, `mysql`), on merges to `main` and by hand only (D-644); the browser suite stays on PostgreSQL until Y3. MySQL `mysql:8.0.46` everywhere, the lowest line Yegara may run (the version is checked before Y6). PostgreSQL-only tools stay until Y6/Y7: `load-db.mjs`, `db-activity.mjs`, `remote-db.mjs`, `db-backup.yml`. | Every slice tested on both databases where it can be | Claude | D-644; D-648 | A second copy of the integration job |
| D-655 | 2026-12-13 | Yegara | **What the first MySQL run found (Claude).** (1) Every MySQL connection runs `READ COMMITTED` (`initSql`, a session setting shared hosting allows), PostgreSQL's default: the caps and locks lock a row with a no-op update and then read, and MySQL's `REPEATABLE READ` read an older snapshot, so concurrent requests all passed a cap (profile entries, connection requests, the last admin, grouped likes). (2) `jsonPath(...)` gives a JSON filter's path as keys on PostgreSQL and `$.a` on MySQL (3 spots). (3) MySQL's foreign-key error 1216 reaches Prisma unmapped (P2039), so the daily-activity write checks the driver code too. Dates round-trip in UTC (checked on a UTC+3 machine). | The code's concurrency rules hold on both databases | Claude | D-618; D-648; D-654 | `SERIALIZABLE` on MySQL (locking reads, more deadlocks) |
| D-656 | 2026-12-13 | Yegara | **The raw SQL on MySQL, and how search matches there (Claude).** The six `*.pg.ts` files have `*.mysql.ts` forms; each module picks one with `databaseOf(prisma)`, which `createPrismaClient` sets from `providerOf`. `check-raw-sql` allows raw SQL in `infrastructure/*.pg.ts` and `*.mysql.ts`; each `*.pg.ts` needs its `*.mysql.ts` or a `*.mysql.md` note. Keyword matching on MySQL (`keyword.mysql.ts`): the stored text is normalized, split at joiners (`- . ' ’`) and padded with spaces; a word match needs every query word at the start of a word (binary `LOCATE`, so exact and accent-sensitive like `simple`); a typo match needs 60% of the query's `pg_trgm`-padded trigrams (`pg_trgm`'s threshold); `MATCH … AGAINST` in boolean mode on the `ngram` index ranks word matches, as `ts_rank` does. `MATCH` doesn't decide matches: `ngram` finds substrings, never indexes one-letter words, splits at hyphens, and can't narrow a query that also takes typos. Differences that remain: the trigrams of a typo match may lie anywhere in the text (PostgreSQL wants one stretch), so long project texts get a few more typo matches; apostrophes split words (`brien` finds `o'brien`); the order among word matches comes from a different score. Time at 10,000 profiles on the local MySQL: 105–140 ms for a page plus 45 ms for the count (PostgreSQL 27 ms; budget 2 s at p95). | Members find the same people, projects and listings on both databases, in nearly the same order | Claude | D-605; D-648; PORT-01 | Search slower than 0.5 s on Yegara, or members report odd typo matches |
| D-657 | 2026-12-13 | Yegara | **Search text and the full-text indexes on MySQL (Claude).** MySQL migration `0001_search_text`: `public_text` and `member_text` become `TEXT` (Y2 made them `VARCHAR(191)`, too short for a project's member text); the default written as MySQL reports it (`(_utf8mb4\'\')`), so `db:drift` is clean. The two `ngram` indexes are rebuilt with `innodb_ft_enable_stopword = OFF` for the migration's session: MySQL fixes the stopword list when it builds an index, and with the default list every two-letter token that is an English stopword (`an`, `be`, `is`, …) is left out, so `abe` found nothing and `Tigist Alemu` matched `Tigst Alemu` as a word. Any later rebuild of these indexes needs the same setting. `ngram_token_size` (2 by default) now only affects ranking. | Long project texts are indexed; names with stopword pairs are found | Claude | D-650; D-656 | A migration that rebuilds `search_documents` |
| D-658 | 2026-12-13 | Yegara | **Finished purge steps without `push` (Claude).** `markModuleDone` reads the list, appends the module and writes it back, on both databases (MySQL's JSON column has no `push`), inside the module's transaction. Two overlapping runs could lose an entry; that only reruns an eraser, which a resumed purge does anyway. | None | Claude | D-597; D-648 | — |
| D-659 | 2026-12-13 | Yegara | **The smoke check on MySQL (Claude).** `db-smoke.mysql.ts`: the login from `CURRENT_USER()`; instead of SSL, a connection from the same machine (`USER()`'s host is `localhost` or a loopback address, as on Yegara, D-653); audit protection tried on a scratch row inserted, changed and deleted inside a transaction that is always rolled back (the triggers protect for every login, and `app_user` can't read `information_schema.TRIGGERS`). Docker shows the bridge address, so the local check is unit-tested. | None | Claude | D-386; D-651; D-653 | — |
| D-660 | 2026-12-13 | Yegara | **The browser suite on MySQL: locally, not in CI (Claude).** Run once on MySQL (the test URLs pointed at `MYSQL_*_URL_TEST`): 208 passed, as on PostgreSQL. Not added to CI: it would add about 5 minutes to every merge to `main` inside the free 2,000 minutes (D-644), and the browser tests reach the database only through the API, whose MySQL paths the integration matrix already runs. Run it on MySQL locally again in Y5, Y6 and before the cut-over (Y7). | None | Claude | D-644; D-654 | The Actions minutes run short, or Y7 makes MySQL the only database (then CI's browser job moves to MySQL) |
| D-661 | 2026-12-13 | Yegara | **Production accepts SMTP with TLS and a login (Claude; revisits D-592's refusal, which stays as written).** `MAIL_SMTP_TLS`: `implicit` (465), `starttls` (587; refused if the server doesn't offer it) or `off` (Mailpit); unset means implicit on 465 and none elsewhere. In production `MAIL_PROVIDER=smtp` needs TLS (`MAIL_SMTP_TLS — missing/invalid (expected implicit or starttls in production)`) and both `MAIL_SMTP_USER` and `MAIL_SMTP_PASS`; Resend stays accepted. The certificate is always checked (`rejectUnauthorized`, TLS 1.2 or newer; no setting turns it off). Timeouts 10 s to connect and greet, 30 s idle, so a silent server can't hold a tick. Defaults for Yegara, no question needed: the host and port from cPanel's Connect Devices (usually `mail.<domain>`, 465), the mailbox and sender `no-reply@<domain>` (`production-services.md` §4c). | The Yegara account's mail server replaces Resend; nothing is sent in the clear or without the login | Claude | D-592; D-645; D-647 | Refusing SMTP in production (no email on Yegara); a setting to skip the certificate check |
| D-662 | 2026-12-13 | Yegara | **At most 120 emails in any 60 minutes, counted in the database (Claude).** `MAIL_HOURLY_LIMIT` (unset: 120 in hosted environments, 10,000 locally and in tests, whose suites send hundreds an hour; at most 150 in production). `MailSendLimit` keeps `limit` slots as `counters` rows (`mail:slot:<n>`), each taken for an hour by one conditional statement (an expired row moved on, or a new row with a unique key), so processes and restarts share one count on PostgreSQL and MySQL. A sliding hour, not the clock hour, so two half-hours can't add up past Yegara's 150. A slot is taken just before the send and counts even if the send fails. Without a free slot the `email.send` job throws `JobDeferredError`: the tick gives the job back untouched (no attempt counted, `run_at` unchanged) and runs no more jobs of that name and priority, while other jobs still run. | Yegara's 150 an hour is never reached, and waiting emails go out in the next window | Claude | D-618; D-645 | A clock-hour counter (up to 240 in a sliding hour); a lock table |
| D-663 | 2026-12-13 | Yegara | **Account-security emails first (Claude).** There are no digests or newsletters; the bursts are deletion reminders, moderation emails, exports. Templates marked `security`: verify email, sign-up with an existing address, password reset, password changed, deletion confirm, scheduled, cancelled and final. `jobs.priority` (new column, both databases; 0 first): security emails and all non-email jobs 0, other emails 1, set at enqueue from the template registry; the tick orders by priority, then oldest first. A sixth of the limit (20 of 120) is kept for security emails, so a reset asked for late in a busy hour still goes out. The reserve is approximate when two processes take the last free slots together; the limit itself is exact. | A member waiting for a code or a reset link never waits behind a burst | Claude | D-184; D-662 | One queue in arrival order (a reset could wait up to an hour) |
| D-664 | 2026-12-13 | Yegara | **SMTP failures: retried as the outbox retries, a refusal not forever (Claude).** Email jobs get 10 attempts with the wait doubling from 2 s (about 17 minutes in all), as the outbox's events; a 4xx, a timeout or a lost connection is retried; a 5xx fails at once (kept 24 h), except cPanel's own "max emails per hour" refusal, which clears within the hour and is retried; a failed login, a certificate that doesn't match or a server without STARTTLS is a configuration error, reported once an hour as before. The server's reply is never logged (it may hold the address). | Brief outages lose no email; a refused address doesn't loop | Claude | D-184; D-185; D-662 | Retrying every failure until it passes |
| D-665 | 2026-12-13 | Yegara | **The test email (Claude; its text approved by Sabona on 2026-12-14).** `npm run mail:test -- --to <address>` on the server sends one email through the configured provider, refuses a member's address (by the normalized address) or a malformed one, takes a slot of the hourly limit, and prints `sent (smtp, TLS, signed in); 1 of 120 emails this hour.`: never the host, the login, the password or the address. Text: subject "AyoungVest test email", body "This is a test email from the AyoungVest server. It shows that outgoing email works. You don’t need to do anything." The public SPF and DKIM (`default._domainkey`) records are checked by `smoke-production.mjs` with `--spf-name` and `--dkim-name`. | The smoke check covers email on Yegara without exposing a secret | Claude | D-592; D-661 | A test endpoint in the API (one more thing to protect) |
| D-666 | 2026-12-14 | Yegara | **The web on LiteSpeed, the API on the same domain (Claude).** The Vite build writes `dist/.htaccess` (`apps/web/edge/htaccess.ts`) and `dist/web-headers.json` from `security-headers.ts`, next to Pages' `_headers`; `public_html` gets the whole `dist`. Rules: `/api/*` untouched (Setup Node.js App's application URL `/api`); `robots.txt`, the four sitemaps and `/u`, `/projects`, `/opportunities` with a UUID rewritten into the API; `/` without the `av_sid` cookie served as `landing.html` (the shell with the prerendered landing, written by `prerender-landing.ts`; members get `index.html`), both `no-cache` with `Vary: Cookie`; `/assets/*` a year immutable, a missing one a 404; every other path without a file `index.html`; `_headers`, `_routes.json`, `web-headers.json`, `prerender/` a 404. The web's headers are sent on everything outside `/api` (`SetEnvIf Request_URI ^/api` sets `AV_API`, so a rewritten request keeps the API's headers); the API's `web` module renders the preview pages from `WEB_DIST_DIR/index.html` with the web's headers from `web-headers.json` (the API's own CSP would block the app). Since Passenger may hand the app the address the browser asked for, the API also maps the original paths (`siteAliases`, from `site-paths.ts`, only with `WEB_DIST_DIR`). `check-htaccess.mjs` (CI build job) fails when the built file's headers, the JSON or the rewrites into the API differ from their sources; `check-csp-hash` also checks `landing.html`. Tested on Apache httpd 2.4.66 in Docker (`tools/ops/htaccess-test.mjs`, 36 checks, both address forms). Not testable off Yegara: LiteSpeed's reading of `SetEnvIf`, `Header … env=` and `R=404`, and what Passenger passes; the smoke check covers them after the first deploy. | The site and the API on one Yegara account and domain, with the headers and previews Pages gives today | Claude | D-416; D-593; D-595; D-599; D-645 | A Node server for the static files (30 requests at once would be spent on files); LiteSpeed's `Header` inside `<If>` (unclear support) |
| D-667 | 2026-12-14 | Yegara | **The proxy on Yegara: `TRUST_PROXY=1`, no relay secret (Claude).** On Yegara the browser reaches the API through LiteSpeed only (no Pages relay), and LiteSpeed (or Passenger behind it) adds the visitor's address to `X-Forwarded-For` once, so `TRUST_PROXY=1` and `WEB_PROXY_SECRETS` stays empty. The relay (`functions/api`, `edge.ts`), `WEB_PROXY_SECRETS` and the Pages Functions stay for Cloudflare Pages and Render until Y7 removes them (D-648). The `TRUST_PROXY` check of `deploy.md` §6 is run on Yegara after the first deploy, reading the API's log there (`production-services.md` §4d); if both requests don't show the same `clientIp`, stop and ask before changing it. | The rate limits and the audit log see the visitor, not the server | Claude | D-190; D-196; D-416; D-596 | Trusting every hop (a caller could choose its own address) |
| D-668 | 2026-12-14 | Yegara | **The web CSP allows images and connections from the site only (Claude).** `STORAGE_IMG_SOURCES` is empty: on Yegara the API serves every file under the site's own `/api/v1/files/` (Y1), photos and signed links alike, and R2 was never set up (D-647), so `img-src 'self' data: blob:` and `connect-src 'self'` (plus Sentry's origin once the web reports errors, D-602). The browser tests keep RustFS as an extra source. The smoke check's files row accepts `'self'` when the files are on the site's origin. Disk files keep `Cross-Origin-Resource-Policy: cross-origin` until Y7, while Pages is on another origin. | A narrower policy; no files domain to add before enforcing it (A6) | Claude | D-595; D-646; D-647 | Keeping R2's host for a fallback that doesn't exist |
| D-669 | 2026-12-14 | Yegara | **The MySQL audit triggers after the migrations, behind `MYSQL_AUDIT_TRIGGERS` (Claude).** §4b's answer (`log_bin`, `log_bin_trust_function_creators`) is still missing, and an owner without SUPER can't create triggers while the binary log is on; in the baseline migration that would stop every release. So the four triggers of D-651 leave the baseline and `scripts/db-audit-triggers.mjs` creates the missing ones as the owner after `prisma migrate deploy` (the release; `db:roles` locally and in CI). `MYSQL_AUDIT_TRIGGERS=on` (default) creates them and a refusal stops the release with the fix in its message; `off` skips them, and the audit log's hash chain check (D-251) is the guard. `db:smoke` reports which. | Both of D-651's paths built; one setting picks, no code change once §4b is answered | Claude | D-251; D-651 | Triggers in the migration (a refused migration blocks every release); a stored procedure (same privilege) |
| D-670 | 2026-12-14 | Yegara | **The release: built here, one Terminal command there (Claude).** `tools/release/release.mjs` builds one commit in a clean worktree (`npm ci`, shared, API, web, the `.htaccess` and CSP checks) and packs `release-<sha>/` (`app/`: the API's `dist`, the three server scripts, the Prisma schemas and migrations, a runtime `package.json` and lockfile, `vendor/shared`, `app.cjs`; `web/`; `deploy/`; `RELEASE`) as a `.tar.gz` with its `.sha256`; `--ftp-host` uploads both over FTPS (TLS required, certificate checked; the password asked without echo), else cPanel's File Manager. On the server (cPanel → Terminal, no SSH) `deploy/activate.sh`: `npm install` only when the lockfile changed (inside Setup Node.js App's environment); migrations as the owner (`start-release.mjs --migrate-only`), then the triggers; the code swapped (`dist.prev` kept), the seed (compiled, `dist/scripts/db-seed.js`); the site copied assets first, old hashed assets kept 30 days; `tmp/restart.txt`, then `/api/v1/health` must report the new commit within 2 minutes. The three newest releases stay; a rollback runs an older one's `activate.sh` with `AV_SKIP_MIGRATIONS=1`. Passenger starts `app.cjs` (CommonJS, loads `.env` and the commit as `APP_VERSION`, imports the ESM API). **Connections** (Yegara: 20 for the account): `DATABASE_POOL_SIZE` 3 per hosted process, 2 for a cron tick, so 4 API processes (12), 2 overlapping ticks (4), the release (1 to 2) and phpMyAdmin stay under 20. **Cron:** `deploy/cron-tick.sh` every `CRON_TICK_MINUTES` (5; same number as the cron line if Yegara allows less often), the tick runs for a minute less than that (at least 50 s), log in `~/logs/ayoungvest-tick.log` (5 MB, one old file kept). On the server: `npm run db:smoke`, `db:activity` (MySQL form: connections per login and the limits), `mail:test`, `admin:create`, `outbox:status`. | Yegara's limits never meet a build; a failed step leaves the previous release running; one command, printed by the release | Claude | D-618; D-647; D-653 | Building on Yegara (process and memory limits); git on the server (no SSH, no deploy key); uploading `node_modules` (2,000+ files over FTP) |
| D-671 | 2026-12-14 | Yegara | **Only tested package versions reach the server; the release rehearsed locally (Claude).** The runtime lockfile is resolved by npm from the repo's lockfile with the root `overrides`; any package at a version the repo's lockfile doesn't have stops the release (`untestedVersions`). `tools/release/rehearse.mjs` runs a real archive in a home folder laid out as cPanel's, against a new database in the local MySQL: the first activation, triggers, the site in `public_html` with cPanel's `api/` folder kept, `app.cjs` (health on MySQL, the commit as version), the site pages, the cron tick, `db:smoke` and `db:activity`, a second activation (nothing to install or migrate) and a rollback run: 11 checks. Through Docker, MySQL sees the client as the bridge gateway, so `db:smoke` stops at its locality test there (after the login test); on Yegara the client is `localhost`. Not shown off Yegara: Passenger and LiteSpeed themselves, Setup Node.js App's environment, the FTPS upload, Yegara's limits. | The server runs what the tests ran; a release is tried end to end before Robera runs it | Claude | D-660; D-670 | Trusting `npm install` on the server to pick the same versions |
| D-672 | 2026-12-14 | Yegara | **Backups encrypted to a public key (Claude).** Each backup file gets a new AES-256-GCM key, encrypted with the backup public key (RSA-4096, OAEP with SHA-256): `"AVB1"`, the encrypted key, the IV, the ciphertext, the tag (`scripts/backup-crypt.mjs`, Node's crypto, nothing to install). The server's `.env` holds only the public key (`BACKUP_PUBLIC_KEY`, one line); the private key is made on Robera's computer by `node scripts/backup-keys.mjs new`, protected by its own passphrase, and kept with the passphrase in Bitwarden, never on the server. `backup-keys.mjs open` decrypts one file and writes it only when the tag checks out (a changed or cut-short file is refused). | A break-in on the server, or a copy of the backups folder, reveals no member data; the downloaded copies can sit on a laptop safely | Claude | D-386; D-647 | A passphrase in `.env` (the server would hold the key to its own backups); `gpg` (not sure to be on the server, and its keyring per user); no encryption (JetBackup already keeps plain copies, but ours leave the server) |
| D-673 | 2026-12-14 | Yegara | **The nightly backup on Yegara (Claude).** cPanel cron at 03:15 runs `deploy/backup.sh` → `scripts/backup.mjs`: `mysqldump --single-transaction --quick --triggers --no-tablespaces --hex-blob` as the owner (the password in an option file only this user can read, deleted after; `--set-gtid-purged=OFF` when the client knows it) through gzip into `<name>.db.sql.gz.avb`, and `public/`, `private/`, `.meta/` of `STORAGE_DIR` as `<name>.files.tar.gz.avb`, in `~/ayoungvest-backups` (outside `public_html`, mode 700). Written as `.part`, renamed when complete; nothing unencrypted touches the disk; a dump without mysqldump's closing line fails. Kept `BACKUP_KEEP_DAYS` (30) by the date in the name. Then the monitor's heartbeat with the name and size (the 24-hour alert of D-615 carries over); one line a night in `~/logs/ayoungvest-backup.log`. **Our copy off the server (Q-4):** the monitor's Monday message names the newest backup and its size and links to cPanel (`BACKUP_DOWNLOAD_URL`), from where Robera downloads both files; JetBackup stays the first restore source. **The monitor on Yegara:** `CHECK_URLS=api=https://<domain>/api/v1/health,web=https://<domain>/` (no relay). `db-backup.yml` stays for Supabase until Y7. | The 24-hour RPO on Yegara without GitHub Actions; one cron line; a reminder in the channel both already read | Claude | D-615; D-617; D-647; D-672 | A database restore check on the server (the private key would have to be there: the drill is Y7's); an email reminder (one more message text, a mail slot); Google Drive from cron (D-647) |
| D-674 | 2026-12-14 | Yegara | **Restoring our backup on Yegara (Claude).** The two files are opened on Robera's computer (`backup-keys.mjs open`; the private key never goes to the server) and uploaded into `~/ayoungvest-restore`; `npm run restore` (`scripts/backup-restore.mjs`) imports into the database of `MIGRATION_DATABASE_URL` only when it has no tables (a new cPanel database, so the damaged one stays for inspection), through the `mysql` client with the password in an option file; it leaves the dump's triggers out (they name the old owner and need the binary log's permission) and makes them as a release does, applies migrations newer than the backup, unpacks the files with the folders already there moved aside (never deleted), and prints each step's time and the backup's age. JetBackup is tried first (`restore.md` A2); a drill uses `.env.drill` so production is never touched (A5). | One command after cPanel's own steps; a restore can't overwrite live data | Claude | D-615; D-651; D-669; D-672 | Restoring in place (a mistake destroys the only copy); opening the backup on the server (the private key would have to be there); phpMyAdmin's import (size limit, no timing) |
| D-675 | 2026-12-14 | Yegara | **The restore drill rehearsed locally at load-test size (Claude).** `tools/release/restore-drill.mjs` builds a MySQL database with the load-test data (10,000 accounts, 200,000 posts, 500,000 likes) and 500 files, runs the real backup, opens it, restores into a new database and folder, compares every table (`CHECKSUM TABLE`) and file (SHA-256), and starts the API on the result. 2026-12-14: backup 10 s (30 MB and 100 MB encrypted), restore 44.5 s, API healthy 1.6 s later: 0.9 minutes against the 8-hour RTO; all tables and files identical. The timed drill on Yegara (`restore.md` A5) is Robera's, each quarter. | AVL-02's figures shown for the scripts before Yegara exists; the drill on Yegara only adds network and people | Claude | D-601; D-615; D-674 | Waiting for Yegara to time anything; a drill on near-empty data (says nothing about time) |
| D-676 | 2026-12-14 | Yegara | **Where the data is held, and what a restore undoes (Claude).** The data inventory gets a generated section "Where the data is held": the stand-ins until the cut-over, then one Yegara server (location to confirm, C-7), our encrypted backups 30 days on it, Robera's encrypted copies **five weeks** (was three months in Y6b's draft: copies outlive deletions no longer than needed), JetBackup's. `encryption.md` adds Yegara: HTTPS through AutoSSL, MySQL on `localhost`, the live disk taken as not encrypted (O-3, Robera asks Yegara), our backups encrypted (D-672). A restore brings back accounts deleted after the backup: `restore.md` A4 lists them from cPanel's Track Delivery (the deletion email's subject) and Sabona decides what to do. | The privacy and security documents say what is true on Yegara, including the backups' copies | Claude | D-606; D-647; D-672 | Claiming at-rest encryption we can't show; keeping downloaded copies longer than the server's |
| D-677 | 2026-12-17 | Yegara | **The API and the site in one cPanel Web App (Sabona chose; Claude built).** Yegara's cPanel offers Web Apps (each app in its own container behind a reverse proxy) besides Setup Node.js App. To keep one domain (the session cookie first-party, CSP `connect-src 'self'`), one container serves both: with `WEB_SERVE_FILES` the API serves `WEB_DIST_DIR` by the `.htaccess` rules (landing page for visitors at `/`, the app for members and every other path, a 404 for missing hashed files and the build's private files, the web's security headers). `start-webapp.mjs` is the start command: the database URL, migrations, (MySQL) audit triggers, reference data, then the API. The container can't be trusted to reach npm (the first deploy failed on `EAI_AGAIN registry.npmjs.org` and timed out), so the release builds locally and also writes `ayoungvest-webapp-<sha>.tar.gz` (runtime packages only, the site in `web/`), uploaded and staged as a zip. | One domain without LiteSpeed's `.htaccess`; a deploy that doesn't depend on the container's network for 1,800 packages | Claude | D-666; D-669; D-670 | Two Web Apps on two subdomains (cross-site cookies, CSP broken); building in the container (the npm registry unreachable, the time limit) |
| D-678 | 2026-12-17 | Yegara | **PostgreSQL on Yegara, search without pg_trgm (Sabona chose).** Yegara's "MySQL" is **MariaDB 10.11**: the MySQL schema fails there (`utf8mb4_0900_ai_ci`, and the search's `ngram` FULLTEXT parser, both MySQL 8 only), and Y2 to Y7 were rehearsed on MySQL 8 only. Yegara also offers **PostgreSQL 13.23**, the original and most tested path, but without the contrib package, so `pg_trgm` can't be installed (the account can't add it; only the host can). So: (1) migration 0010 no longer creates pg_trgm or its two trigram indexes, and 0022 drops those indexes where they exist; (2) typo matching counts pg_trgm's padded trigrams with `strpos` (keyword.pg.ts), the method the MySQL form already used (D-656), at the same 0.6 threshold; word matching stays on the core tsvector; (3) the PostgreSQL index stores its text through normalizeSearchText (the Hub's wasn't), so the count compares bytes, with no collation; (4) hosted PostgreSQL on this machine (a Unix socket or localhost) needs no TLS, a remote one still needs `verify-full`. All 23 migrations, the drift check and the search and Hub suites pass on PostgreSQL 13 with pg_trgm removed. Still to do: backups and the restore drill on `pg_dump` (Y6b, Y7 were `mysqldump`). **Revisit:** search over a sequential scan; measure at 10,000 documents before the pilot grows past it, and ask Yegara for `postgresql-contrib` if it's slow. | Run where the host actually is, on the most tested database, with search that works without an extension the host doesn't ship | Sabona (database); Claude (search) | D-616; D-648; D-653; D-656; D-605 | Adapting the MySQL path to MariaDB (a new search design without ngram, re-rehearsal); waiting for the host to install pg_trgm |
| D-679 | 2026-12-17 | Yegara | **The API without a container: our own Node.js 24 behind LiteSpeed (Sabona chose; Claude built).** The Web App (D-677) kept going down: `WebApp::diagnose` said `wedged`, `three_way: port` (healthy inside, the server stopped reaching the container's port), 9 times in 2 hours. Yegara has no Node.js at all (no Setup Node.js App, no `ea-nodejs`), but its LiteSpeed runs Node apps (`lsnode`) from `.htaccess` `Passenger*` lines. So: Node.js 24 from nodejs.org in `~/node24` (`deploy/install-node.sh`, checked against the published SHA-256; `.tar.gz`, the server has no `xz`), a shim at `~/nodevenv/ayoungvest-api/24/bin/activate` so `activate.sh`, `cron-tick.sh` and `backup.sh` work unchanged, `deploy/api.htaccess` in the site's `api/` folder, the 5-minute cron tick. Live with release `48b63b6`: health `db: ok`, the site, search, the tick. Deleting the Web App also deleted its subdomain; it was created again. Access is SSH with a key (no Terminal page in this cPanel). **Ours to keep up to date:** Node.js security releases (`install-node.sh`, runbook §4h). | A site that stays up on the host we have, with the Y6a release path | Sabona (go); Claude | D-669; D-670; D-677; D-678 | Staying on the Web App with a restart watchdog; waiting for Yegara to install Node.js or fix Web Apps |
| D-680 | 2026-12-18 | Landing | **Sign in in the visitor header before sign-up opens (Sabona chose; Claude built).** The landing had no way into the app: Sign in, Sign up and "Start building" were all held back for the sign-up switch (D-229, D-245, D-640). Sign in is now shown, so the team and admins can sign in on the live site; Sign up, "Start building", `/sign-up` in production builds and the legal footer links still wait for legal v1 (A3), and the landing keeps "AyoungVest is getting ready to open." The header leaves out a link to the page already open (no Sign in on `/sign-in`). Below 640 px the header links are icons with their label for screen readers, and the language select's phone minimum is 112 px (was 128), so "AyoungVest" fits in full at 360 px. | A way in for existing accounts without opening sign-up | Sabona (go); Claude | D-197; D-217; D-229; D-245; D-640 | The full sign-up switch now (before counsel); more landing sections (need approved text, D-207); leaving it as it was |
| D-681 | 2026-12-21 | Yegara | **Backups and the restore on PostgreSQL (Claude).** Production on Yegara is PostgreSQL 13.23 (D-678) and had no backup of its own (`backup.mjs` was `mysqldump` only; the GitHub `db-backup` hasn't run since 2026-12-06). (1) `backup.mjs` and `backup-restore.mjs` pick the clients from `MIGRATION_DATABASE_URL` as the app picks its adapters: `pg_dump`/`psql` for `postgresql://`, `mysqldump`/`mysql` for `mysql://`. (2) **The dump:** `pg_dump --format=plain --schema=public --no-owner --no-privileges --no-comments`: plain SQL so the completeness rule carries over (no `-- PostgreSQL database dump complete` in the last 256 bytes = failed; pg_dump 13.23 writes its `\unrestrict` line after it); no owners or grants, because cPanel names every login and a restore goes into a new database; no comments, because `COMMENT ON SCHEMA public` needs the schema's owner (`postgres`); restore-sql.mjs turns the schema's `CREATE` into `IF NOT EXISTS`. The encryption, `.part`, 30 days and heartbeat are unchanged. (3) **The password** is in a password file (PGPASSFILE, `*:*:*:<login>:<password>`, `:` and `\` escaped, mode 600) in a private temporary folder deleted when the client exits, never an argument; `PGPASSWORD` is removed from the child's environment; `sslmode`/`sslrootcert` from the URL become `PGSSLMODE`/`PGSSLROOTCERT` (`pg-client.mjs`). (4) **The restore:** `psql -v ON_ERROR_STOP=1 --single-transaction` (any error undoes the whole import), then the newer migrations, then, when `DATABASE_URL` uses a login other than the owner, the app login's grants (`db-grants-pg.mjs`, now shared with `db:roles`); Yegara has one login, so none. (5) **No fallback needed:** Yegara's `pg_dump`, `pg_restore` and `psql` are 13.23, the server's version (checked over SSH 2026-12-21). (6) **Rehearsed** on PostgreSQL 13.23 in Docker with pg_trgm's files deleted (`docker-postgres.mjs`): the drill at load-test size (backup 9.1 s, 34 MB and 100 MB encrypted; restore 17.5 s; API healthy 1.7 s later: 0.4 minutes; all 78 tables and 1,000 files identical, the grants back) and the release rehearsal, which now also restores its backup with `.env.drill` (restore.md A5). (7) **On Yegara, 2026-12-21:** the scripts copied into `~/ayoungvest-api` (the API stays on `8083a86`), a key pair made on Sabona's computer (to Bitwarden), the 03:15 cron line, one backup by hand (0.1 MB and 0.2 MB encrypted, 1 s), opened with `backup-keys.mjs`, restored into a scratch database (78 tables, every row count equal but `jobs`, which the tick had added to since; 16 files identical), then deleted. The import took 50 s for a 58 KB dump: 473 statements at about 76 ms each on the shared server (load ~40), a fixed cost of the schema. | The live site gets a nightly, encrypted, restorable backup on the database it actually runs, with the Y6b/Y7 rules kept | Claude | D-672; D-673; D-674; D-675; D-678; D-679 | `pg_dump --format=custom` and `pg_restore` (no closing line to check, the archive's table of contents is at the start, so a cut-short file isn't caught until restore); keeping owners and grants (the restore fails on cPanel's login names); a client of another version (not needed: the server's own is 13.23); the password in `PGPASSWORD` (visible in the process environment) |
| D-682 | 2026-12-22 | Privacy | **Accounts a restore brings back are deleted again, quietly (Sabona chose; Claude built). Y6b's Monday reminder text approved.** A restore undoes account deletions made after the backup (restore.md A4, D-676). Sabona chose option A of three (A: delete again at once with no email; B: the same with an email saying so; C: keep them and ask each member). `npm run privacy:redelete -- --email … --operator "…" [--dry-run]` (`src/scripts/privacy-redelete.ts`, `AccountPurgeService.redeleteAfterRestore`): finds the restored account by its normalized email (none if already purged), makes its deletion due now (the restored request or schedule if the backup had one, else a new record with no shared updates chosen), audits `account.deletion.restore_redo` as the system with the operator's note, and runs the normal purge without the final email (`purge(…, { quiet: true })`). restore.md: the tick is paused from before the restore until A4 is done, so the 15-minute sweep can't send a reminder or final email for a deletion the backup held; other members' usual notices (a shared project passed on) may go out again, since the restore undid those changes too. Tested on PostgreSQL and MySQL. **Also approved (2026-12-22):** the monitor's Monday line `Weekly copy (Robera): download both files of <name> (<size> MB) from ayoungvest-backups: <link>` as written; the backup alert's text is still waiting. | The member's deletion stands after a restore, with nothing sent to someone who asked to be forgotten | Sabona (policy); Claude (tool) | D-535; D-537; D-676; D-681 | B (one more message text, and an email to an address the member asked us to forget); C (holds data the member asked us to remove) |
| D-683 | 2026-12-22 | Yegara | **Y10: production settings on Yegara, and the email flows run once on the live site (Sabona chose the Sentry handling; Claude the rest).** The live site ran `APP_ENV=staging` with an SMTP host it couldn't reach and no Sentry. (1) **Email:** the mailbox `no-reply@youngvest.net` made over SSH with cPanel's `uapi`, its password generated on the server straight into `.env` (never shown or sent through the cPanel MCP). Host **`zombie.hostns.io:465`**, implicit TLS: `mail.youngvest.net` resolves to Cloudflare's proxy (no SMTP), and `localhost` fails the certificate check. Email Deliverability: SPF, DKIM and reverse DNS already valid; DMARC `p=none` published without a report address. `mail:test` to a `+` alias of Sabona's Gmail (the admin's own address is a member's, refused): Gmail shows SPF, DKIM and DMARC **PASS**, in the inbox. (2) **Sentry (Sabona, 2026-12-22: "switch now, Sentry later"):** production accepts `SENTRY_DSN=off`, read as unset, and logs `error tracking is off` at every start; a missing value is still refused, so the choice is explicit. When the DSN exists it replaces that one line (`production-services.md` §5). (3) **The log:** LiteSpeed's lsnode keeps only stderr, so the API's request log (stdout) was lost on Yegara: no `csp violation` lines (A6), no errors, no proxy check. `LOG_FILE` (absolute path) makes the API write its JSON lines to a file, 600, in a 700 folder, each line one append, moved to `.1` at `LOG_FILE_MAX_MB` (10) with one older file kept, as the tick's log; other processes follow the move within 10 s. Only the API writes it (the tick and commands keep stdout). (4) **`TRUST_PROXY` measured (D-196, D-190):** behind LiteSpeed a plain request logs `xffCount 1` and the visitor's address; a forged `X-Forwarded-For: 203.0.113.99` logs `xffCount 3` and the same visitor address, never the forged one: `TRUST_PROXY=1` is right, unchanged. (5) **Sign-up closed at the API:** the web's production build hid `/sign-up` (D-229), but `POST /auth/sign-up` was open, and with email working it would create accounts and send verification emails before legal v1 (A3). `SIGN_UP_OPEN=false` makes it a 404 before the rate limit and validation (no new error text); sign-in is unaffected. (6) **The production rules on Yegara** (D-592, D-661): https origins, PostgreSQL on localhost (D-678), the five secrets already 48 random characters (kept: a new `SESSION_SECRET` signs everyone out, a new `PSEUDONYM_SECRET` changes deleted members' pseudonyms), SMTP with TLS and the login. Switched by `.env` after the release (`f0dea25`, this stack), never before: the older code refuses `SENTRY_DSN=off` and lsnode restarts on demand. (7) **The smoke check** gains `--mail-dns cpanel` (SPF on the domain, DKIM at `default._domainkey`) and `--sign-up closed`; all 12 pass on the live site. (8) **Run once on the live site** through the API, as the web calls it: password reset (`tester5`, the same password set back), data export (`tester4`: built, stored on disk, emailed, downloaded, a valid 54 KB ZIP of 10 entries) and the deletion of a throwaway account through the email confirmation (purge due 2026-12-29 16:47 UTC); §11 rows ACC-05, PRF-07, NET-05, PRF-09 ☑ (50 of 54); A5 met; A8 waits for the purge. Test mailboxes `tester4@`, `tester5@` and `y10-delete@youngvest.net` made for it (passwords only in `~/.config/ayoungvest/live-test-mailboxes.txt`). (9) **Measured:** the site and the mail port refuse TLS 1.0 and 1.1, accept 1.2 and 1.3. **Found, not changed:** the server's firewall cut this laptop off the web ports for about 5 minutes after a request with python-requests' default User-Agent (SSH and IMAP kept working); a member's browser isn't affected by that rule as far as we can tell, but it isn't ours to see (Yegara's). Prisma logs the counters' expected "no live window" (P2025) as `prisma error` lines. The server's `.env` is in no backup, so its secrets (`PSEUDONYM_SECRET` above all) need a copy in Bitwarden. | Email, logs, the right visitor IP and production's checks on the host the pilot runs on, with sign-up held closed until legal v1 | Sabona (Sentry); Claude | D-196; D-229; D-592; D-646; D-661; D-678; D-679; D-680 | Waiting for Sentry before switching (Sabona chose to switch now); dropping the Sentry rule from production (no record of the choice); stderr for the log (lsnode's `stderr.log` grows without a limit and mixes in lsnode's own lines); daily log files (a second clock-based rule to keep, for no gain at pilot size); new secrets (signs the testers out, changes pseudonyms); a new error code for closed sign-up (new text to approve, and the web never shows it) |
| D-684 | 2026-12-23 | Yegara | **Y11: `main` live on Yegara, the stand-ins and MySQL gone, Gate A rechecked (Sabona chose: forget every stand-in, remove MySQL; Claude the rest).** (1) **Release from `main`:** #183 (Y9) and #184 (Y10, retargeted to `main`) merged by Sabona's request; release `72e35f3` built with `release.mjs`, uploaded with scp, activated (`.env` unchanged: `main` already reads Y10's settings). The first activation stopped at the migration step with no Prisma error (`failed: [], applied: []`); by hand the migrations were up to date and a second activation passed (10 s), so `start-release.mjs` now logs the exit status, signal or spawn error of a failed run and retries once when Prisma reported no error (`migrate deploy` is safe to repeat). Health reports `72e35f3…`; the smoke check passes 12 of 12; the nightly backup ran by hand on `main`'s scripts (2 s). A1's "API live on a commit from `main`" is met. (2) **Stand-ins (Sabona, 2026-12-23: "forget all supabase render or anything except yegara"):** removed the Pages Functions and `/api` relay (`WEB_PROXY_SECRETS`), the `_headers` file and the prerendered fragment only Pages used, `render.yaml` and Render's preview mode (`IS_PULL_REQUEST`, `APP_ENV=preview`, `RENDER_GIT_COMMIT`), the Supabase tools (`remote-db.mjs`, `db-url.mjs`, its CA certificate), the Resend mailer (`MAIL_PROVIDER` gone: SMTP only), the S3/R2 adapter and RustFS (`STORAGE_DRIVER` gone: disk only, locally too; a relative `STORAGE_DIR` is allowed outside hosted environments), the GitHub `db-backup` workflow (it still backed up the Supabase stand-in twice a day; its last artifacts expire by 2027-01-22), and their docs (`supabase-move.md`; `deploy.md`, `production-services.md`, `restore.md`, `local-dev.md`, `breach-response.md`, `encryption.md` rewritten for Yegara; the counsel brief and `notice-check.md` got dated updates, C-4 and C-5 lapse). The server's `STORAGE_DRIVER` and `MAIL_PROVIDER` lines are ignored from the next release. The monitor stays (it must run outside Yegara); its defaults now point at Yegara. (3) **MySQL (Sabona chose "remove", 2026-12-23):** Yegara runs PostgreSQL (D-678) and its MariaDB can't run the MySQL schema anyway. Removed the second Prisma schema and client, the six `*.mysql.ts` forms, `insensitive()`/`jsonPath()`, the MariaDB driver, `db-audit-triggers.mjs`, `MYSQL_AUDIT_TRIGGERS`, the MySQL paths of the backup, restore, roles, drift, drill and rehearsal, Docker's MySQL, CI's MySQL job (it failed on `main`: `db:roles` ran before the tables) and the schema check. PORT-01 stays as guardrails: ports, raw SQL only in `*.pg.ts`, each with a `*.mysql.md` note pointing at `git show 72e35f3:<path>.mysql.ts`. (4) **Claude's technical choices:** the pg pool takes `DATABASE_POOL_SIZE` only when set (the hosted 3 and the tick's 2 of D-670 only ever reached MySQL; PostgreSQL has run with pg's 10 since Y8, unchanged); the authorization inventory gets a `signedLink` flag (private files answer 403 without a valid link, to everyone); the browser tests' API uses the web origin as `API_ORIGIN`, so file links go through the same origin as on Yegara, and the profile-photo test runs in CI again; the smoke check accepts a 7-character commit and uses cPanel's mail records by default. (5) **Gate A rechecked** against `main` and the live site: the Actions minutes reset (D-644); CI on `main` (`72e35f3`): checks, integration (PostgreSQL) and browser tests green, the MySQL job red (removed here); ZAP and Lighthouse by hand from Actions on `main`: no high alert (the known `style-src` medium waits for Robera), LCP 0.76 s and CLS 0 on all three pages. A2 and W1 stay partly: R1b's three fixes are merged, but Y1 to Y11 (the files route and signed links, the release and backup scripts, the log file, SMTP) have had no security review (R1c). Still 3 of 16 met. Checks: fast job, `test:int` on PostgreSQL (114 files, 790 tests), `rehearse.mjs` (12 of 12), the touched browser specs. `slice/pp1.14-y11-main-on-yegara`. |
| D-685 | 2026-12-23 | Yegara | **Y12: the vite fix live (release `9004a1c` from `main`), the server tidied, the profile-photo crop fixed (Sabona merged #188, #176, #179, #185, #186; Claude the rest).** (1) **Release:** `9004a1c` (Y11 plus vite 8.4.4, semver, hono, postcss-selector-parser) built with `release.mjs`, uploaded with scp, activated in 18 s: packages reinstalled (no AWS SDK, no MariaDB driver; `mysql2` stays, the Prisma CLI's own dependency). Then `.env` backed up to `.env.before-y11`, the ignored `STORAGE_DRIVER` and `MAIL_PROVIDER` lines deleted, `.env` checked and the API restarted; `_headers`, `_routes.json` and `prerender/` deleted from `~/ayoungvest`. Health reports `9004a1c…`, the smoke check passes 12 of 12 (the first run, during the restart, failed the two health checks and passed when repeated), one backup by hand at 16:40 UTC. Dependabot alerts #25 and #26 (vite, critical, SEC-07) are fixed in production within the deadline (2026-12-24). (2) **CI on `main` red after the merges:** the browser test `a photo is cropped, uploaded and removed`, skipped in CI until Y11 (it needed RustFS) and switched on by D-684 without a CI run, timed out twice: Save stayed disabled because the photo never loaded in the crop dialog. Cause: CI sets `NODE_ENV=test`, so the preview build is React's development build, where StrictMode runs each effect's clean-up once at mount; `CropDialog` made the photo's blob URL once (in state) and revoked it in an effect's clean-up, so the URL was dead before the image loaded. Reproduced locally with `NODE_ENV=test` (old code 2 of 2 failed). **Claude's choice:** the URL is made and revoked by a React 19 callback ref with a clean-up, so it lives exactly as long as the `<img>` (an effect can't do it: the image sits in the dialog's portal and isn't attached when the effect runs; setting state in an effect breaks `react-hooks/set-state-in-effect`). With `NODE_ENV=test` the spec passes, the photo test 4 of 4. The spec's `getByLabel('Name')` is now exact (on a retry of the serial group it also matched `Link name`). Production was never affected (no StrictMode double run there), so no release is needed for it. (3) **Not changed:** the feed test's axe scan can catch a toast mid-animation (`color-contrast` on `Update posted`); it passed on retry and doesn't fail CI. #187 (`mysql2` and `prisma`, Dependabot alert #29, high) isn't superseded by Y11 as first said: the Prisma CLI depends on `mysql2`. Alert #28 (`semver` 7.8.5 < 7.8.6) is not fixed by #179 (6.3.2). Checks: fast job, `test:int` on PostgreSQL (114 files, 790 tests), `profile-edit.spec.ts` in production and CI modes. `slice/pp1.14-y12-release-ci`. |
| D-686 | 2026-12-23 | Dependencies | **`mysql2` and `semver` patched by npm overrides, not by #187 (Claude's choice).** Dependabot alert #29 (high, `mysql2` ≤ 3.24.6) sits in the Prisma CLI's own dependency (`prisma` 7.10.1 pins `mysql2` 3.24.4; we never use it with PostgreSQL, but the CLI is installed on the server to migrate). #187 fixes it by lifting `prisma` to 8.0.1: published 2026-12-22 (under the 7-day rule, plan §1.2) and a major version ahead of `@prisma/client` and `@prisma/adapter-pg` 7.10.1. Instead the root `package.json` overrides `mysql2` to 3.26.1 (2026-12-03, the version #187 would bring) and `semver@^7.0.0` to 7.8.6 (2026-11-02; alert #28, medium; #179 only moved the 6.x copies). Prisma stays on 7.10.1; a Prisma 8 move is its own slice once 8.x is older than 7 days, with the client and adapter together. Checks: `npm ci`, `prisma generate` and `migrate deploy`, `test:int` (114 files, 790 tests), `rehearse.mjs` 12 of 12. #187 can be closed. `slice/deps-mysql2-semver`. |
| D-687 | 2026-12-23 | Yegara | **PRJ-04 on the live site; D-251 tested on Yegara; JetBackup not readable from here (Claude).** (1) **PRJ-04:** as `tester1` over the API (honest User-Agent), a draft project, one PNG uploaded: stored as WebP (1200×800, 1.8 kB), the signed link answers 200 with `private, no-store`, a wrong signature 403; then the image and the draft deleted (the draft is soft-deleted, purged after 2027-01-22). The §11 row is ☑: 51 of 54. (2) **D-251, a second restricted login:** tested on a scratch database (never on production), then the scratch database and the login deleted. cPanel lets the account create more PostgreSQL logins, but its `pg_hba.conf` admits a login only to the databases cPanel granted it (**Grant all privileges** in cPanel → PostgreSQL Databases); SQL grants alone give `no pg_hba.conf entry`. That cPanel grant gives no rights on the tables the migrating login owns: with the owner's `GRANT SELECT, INSERT, UPDATE, DELETE` and `ALTER DEFAULT PRIVILEGES FOR ROLE <owner>` (so later migrations' tables are covered too) the second login reads and writes, but `ALTER`, `DROP` and `TRUNCATE` on the owner's tables and `CREATE ROLE` are refused. It can still create tables of its own in `public` (owned by `postgres`; the owner can't revoke `CREATE` there). So D-251's two logins are possible on Yegara: migrations as `youngvng_api`, the app as a second login with DML only. Switching production over is its own small slice (the grants in `db:roles` for this layout, `DATABASE_URL` vs `MIGRATION_DATABASE_URL` in `.env`, `db:smoke`), not done here. (3) **JetBackup:** 5.4.3.6 is installed and enabled for the account, but the webpros cPanel tools have no JetBackup methods, and its `uapi JetBackup5 wrapper` call from SSH answers `Failed to decode API response`; whether its database backups include PostgreSQL has to be read in cPanel → JetBackup 5 → Databases. |
| D-688 | 2026-12-23 | Security | **R1c: the security review of Y1 to Y11 (Claude, for Sabona; Sabona accepts open mediums).** Range `86ae8bb...9004a1c`. `/security-review` over the whole range (a sub-review, then a false-positive pass): no finding at 0.7 confidence or more. By hand with R1's checklist: the files route and signed links, the web pages, link previews and `.htaccess`, the release, backup, restore and key scripts, the log file, SMTP, sign-up closed, the search SQL, the removals; on the live site, read-only: the document root's private files (LiteSpeed decodes before rewriting; dotfiles and `.ini` 403) and `TRUST_PROXY` (a forged `X-Forwarded-For` is ignored). **No high or medium.** Two low, each fixed in its own PR: **R1c-F1** (#192) `tagPage` used a replacement string, so `$&`, `$'`, `` $` `` in members' text (and `$` before any escaped character) spliced the page's own markup into the tags; now a replacer function. **R1c-F2** (#193) `SIGN_UP_OPEN` defaulted to open; production now requires the line. Noted, not fixed: `siteFiles` checks its private list on the undecoded path (only with `WEB_SERVE_FILES`, unused in production; nothing secret); the API's `.env` holds the owner URL, which matters once D-251's second login is switched over (D-687). A2 met (4 of 16); W1 partly until the ZAP `style-src` medium is accepted or fixed. `docs/r1c-review`. |
| D-689 | 2026-12-23 | Web | **The designation notice leaves the signed-in pages (Sabona chose).** Sabona asked to remove "AyoungVest doesn’t grant startup designation. Designation comes only from the official StartupET platform." from the bottom of the signed-in pages (`AppLayout`). LEG-03 (plan T19: "footer and help text") stays met by the public footer (`PublicLayout`, every page a visitor sees) and the project editor's note (where a member publishes). The unit test and `layouts.spec.ts` now check that signed-in pages don't show it. |
| D-690 | 2026-12-23 | Web | **The designation notice removed everywhere (Sabona chose).** After D-689, Sabona asked to remove "AyoungVest doesn’t grant startup designation…" from every page. Gone: the public footer's notice, the project editor's note, `DesignationNotice` and its test, `STARTUPET_URL` (`links.ts`), and the `common.designation` strings. The public footer renders only when it has legal links (none until the legal review), so visitors see no empty strip. **LEG-03's notice part (plan T19) is dropped by the founder's decision**; LEG-03's SRS text (the legal setup resources link to StartupET, P2.10) stays for later, so Q-29 (the StartupET URL) is no longer needed for R1 (W6). Tests: web unit tests, `layouts.spec.ts`, `projects.spec.ts`. |
| D-691 | 2026-12-24 | CI | **The filter sheet's focus test waits for Radix's timer (Claude).** CI on `main` at `10dac45` (run 51437027751) failed one web unit test, `FilterSheet.test.tsx` (R4-F3): after "Show results" the focus was still on `<body>`. D-690 didn't touch the filter sheet, and the test passed on the two runs before and locally (15 runs alone, 3 full runs). Cause: Radix's `FocusScope` moves the focus back in a `setTimeout` after the sheet unmounts, and the test checked it right after `act`, so on a busy runner the timer could still be pending. With every 0 ms timer slowed to 40 ms the old test fails with CI's exact message and the new one passes. The check now runs in `waitFor` (as `nav.test.tsx` already does for its menu); the component is unchanged, and no other test checks focus after a Radix close without waiting. |
| D-692 | 2026-12-24 | Data, security | **The API runs on its own login, `youngvng_app`, which may only read and write rows (D-251; Claude).** As tested in D-687: cPanel makes the login and lets it connect (Grant all privileges), the owner `youngvng_api` grants it the rows (`db:grants`, `scripts/db-grants.mjs`, the grants of `db-grants-pg.mjs` that `db:roles` and the restore use): audit rows insert-only, no migration history, no `ALTER`/`DROP`/`TRUNCATE`/rule on our tables. The owner's `MIGRATION_DATABASE_URL` moves to `.env.owner` (600), which only the release (`start-release.mjs` hands it to Prisma's process alone; `db-grants.mjs`), the backup and the restore read; `app.cjs` and the tick load `.env` alone (R1c note). Precedence: a value already set (`node --env-file=.env.drill`), then `.env.owner`, then `.env`. **Found on Yegara (scratch databases, 2026-12-24):** (1) cPanel's grant makes a login a member of a role named like the database, which owns the database; pg_hba admits a login only where it holds that role (`postgres` and `template1` refused), so the app login has the database owner's rights on the database itself, not on our tables; (2) **deleting any PostgreSQL database or login of the account hands every table in every database of the account to that database's role** (creating, granting, revoking and new passwords don't), so the app login would own our tables; the owner, holding the role too, may take them back; (3) PostgreSQL 13 lets every login create in `public`, where a function or operator could run with the owner's rights in a migration (CVE-2018-1058). So `db:grants` runs before and after each release's migrations and after each nightly backup, in one transaction: it takes back our tables and enum types (names from `prisma/migrations`; not a table with a rule, trigger or policy, whose action would run as the owner), grants, then checks the catalog and fails while the app login owns anything (12 kinds of object, also through a role) or a table has a rule, trigger or policy: a release stops before its migrations. Owner sessions run with `search_path = pg_catalog` (`db:grants`, `db:roles`, the restore's `psql`), names qualified. The restore stops before its migrations if the backup holds anything the app login owns. `db:smoke` reports the same from the app's side. Rule: after deleting a database or login in cPanel, `npm run db:grants`. **Left:** between such a deletion and the next `db:grants` (at once by hand, that night at the latest) the app login holds our tables, as the one login did; its rights on the database itself; objects of its own in `public`, which the checks name. Tested: `rehearse.mjs` on PostgreSQL 13.23 laid out as cPanel does it (the switch, the handover, a planted function and rule), an integration test planting one object of each kind, and on Yegara scratch databases (rows yes; `ALTER`, `DROP`, `TRUNCATE`, rules, audit `UPDATE`/`DELETE`, the history and `CREATE ROLE` refused; default privileges; backup from `.env.owner`; restore with `.env.drill`; 78 tables taken back after a deletion), deleted afterwards. The production switch follows the release from `main` (`production-services.md` §4h, "The switch"). |
| D-693 | 2026-12-24 | CI, dependencies | **Playwright 1.66.0 with its CI image, so #189 can merge (Claude, as in D-637).** #189 (35 minor and patch updates) checked as in D-635: merged onto `main` (`10dac45`) without conflict; `npm ci`, build, typecheck, lint (0 errors), Prettier, depcruise, unit tests (shared 121, API 604, web 627), test:tools 153 and test:int (114 files, 790 tests) pass; all 269 versions it adds to the lockfile are stable and older than 7 days (the newest, Radix packages, from 2026-12-16), direct dependencies exact. One part can't merge as it is: `@playwright/test` 1.66.0 needs Chromium build 1259, while CI's `e2e` and `browsers.yml` containers are pinned to v1.65.1-noble (build 1255), and Dependabot doesn't update images. So `@playwright/test` 1.65.1 → 1.66.0 (lockfile: `playwright` and `playwright-core` only) and both containers on v1.66.0-noble (`sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe`, built 2026-12-10; 7-day rule met); On top of this stack #189 conflicts in `apps/web/package.json` and the lockfile (the lines next to `@playwright/test` change too); Dependabot rebases a conflicting PR by itself, and the rebase drops that line. Checked with the browser suite on Playwright's own Chromium 1259 and `NODE_ENV=test`, as CI builds the web. The first run had one failure: `layouts.spec.ts` "bottom-tab labels fit at 360 px (active: /projects)" polled until the "Opportunities" label was there, then measured in a second read, which found no label; the page snapshot after the failure shows the tab bar whole, so the layout rendered again between the two reads (most likely something below it suspended: the only Suspense boundary above the layout is the app's root, and translations suspend). The test now measures the very read the poll accepted; one read sees one React commit, so the other labels are in it too. Second run: 207 passed, 51 skipped (phone- or desktop-only), none failed. The test passed 45 of 45 runs on an idle machine before the change and after it. Firefox and WebKit (`browsers.yml`, weekly) aren't run locally. `@lhci/cli` 0.17.0 (Lighthouse 13.6 → 13.8) is left to the Lighthouse workflow. |
| D-694 | 2026-12-24 | Observability | **The counters stop failing on purpose, so the API log's `prisma error` lines are real failures (Claude).** The live API log had 293 `prisma error` lines (level 50) between 2026-12-22 16:28 and 2026-12-24 10:22 UTC, on 13 hours (134 in the busiest): `counter.create` unique violations (228) and `counter.update` "no record was found" (65). `counters.ts` used failing statements as control flow (a window's first hit, a flag that is still live, two first hits at once) and handled them, but `prisma.ts` logs every failed query, and while Sentry is off (D-683) that log is the only record of errors. They never reached Sentry: the API sends it only what `ErrorReporter.captureException` reports, and Sentry 11's pino integration is opt-in and not used (the "D-692 live" handoff entry said otherwise). Now `hit` increments with `updateManyAndReturn` (one `UPDATE … RETURNING`, no transaction: it was there for MySQL, gone since D-684), restarts an expired window with `updateMany` as before, and creates the row with `createMany({ skipDuplicates })` (`INSERT … ON CONFLICT DO NOTHING`), counting again once when another request created it first; `setOnce` creates its flag the same way. Fewer round trips too: a hit in a live window is 1 statement instead of 3, the first hit of a window 3 instead of 5. Same behaviour: the integration tests (50 hits at once count 1 to 50; 10 `setOnce` at once give one true) pass unchanged; a new one fails on the old code (unique violations in the log) and passes now: a new window, 20 hits at once and a live flag log no `prisma error`. The other handled violations (a repeated report, one appeal per action, an email already taken, an activity already recorded, a taken email-send slot) stay: none was in those 42 hours. Revisit if the log shows them. |
| D-695 | 2026-12-24 | CI, security | **The weekly secret scan's one finding accepted by fingerprint, as D-259 and D-563 (Claude).** The weekly Security run has failed every Monday since 2026-11-30 (runs 46483667627, 47890958147, 49430047112, 50819694874). Its `gitleaks-history` job found one leak: `ecb5f08` (PP1.12-S01), on the kept branch `slice/pp1.12-s01` and the P1.12 slice branches above it, first added the invented `PSEUDONYM_SECRET` line in the fake "live env" of `preview.test.ts` (line 38) that D-563 accepted under P1.12's squash commit `f2a7a8f`. Merged branches are kept (`delete_branch_on_merge` off) and `gitleaks git` reads every branch, so the slice commit is scanned too: D-259's case the other way round (there a squash commit repeated accepted PR commits). Not a credential, and the file left `main` with preview mode (D-684). Checked locally with the workflow's checksum-verified gitleaks 8.30.1 and `.gitleaks.toml` over every branch (518 commits): that one finding before, none with its fingerprint in `.gitleaksignore` (reason beside it). `.gitleaks.toml` unchanged, no other exception; both fingerprints listed in the PM0.1-S06 exceptions table (D-167; D-563's was missing). The run's `audit` job failed only on the critical `vite` alerts (#25, #26), fixed by #176 (D-685); the next problem it would have hit is D-696. The workflow opens or comments on issue #53 but never closes it: closing it after a green run is Sabona's call. |
| D-696 | 2026-12-24 | Dependencies | **`parse5` 8.1.1 in the web's test environment, so the weekly audit passes (Claude).** Run locally on `main` (`8d39f8b`), the weekly audit's gate (`check-audit.mjs`) failed on a new high: GHSA-wp8c-jm64-5g84, `parse5` 7.0.0 to 8.1.0 (denial of service through incorrect low-surrogate pairing, published 2026-11-19), from `jsdom` 30.1.3, the web's unit-test environment: dev only, not in the production audit, never on the server. Dependabot auto-dismissed its alert (#31, 2026-12-23) as a development dependency, so no PR came, but the gate counts every high. `jsdom` 30.1.3 asks for `parse5` ^8.0.1, so the fix is a lockfile-only `npm update parse5`: `parse5` 8.0.1 → 8.1.1 (published 2026-11-07) and its only dependency `entities` 8.1.0 → 9.0.0 (2026-10-29; nothing else uses it), both stable and older than 7 days; no override, no `package.json` change, no other lockfile line. After it the gate passes (4 moderate left, which it doesn't fail on: `glob`, `minimatch`, `vite-plugin-pwa`, `workbox-build`), and the web's 627 unit tests pass on `jsdom` with the new `parse5`. |
| D-697 | 2026-12-24 | Tests | **The data-export integration test waits for its emails (Claude).** In a local `test:int` run beside `test:tools` (a loaded machine), `privacy.export.test.ts` "builds a ZIP…" failed once: the "data export is ready" email wasn't in the fake mailer yet. That email goes out in its own job (`enqueueEmail`) after the export turns ready, and the test looked for it right after the download checks without waiting, unlike the same file's failure email and the deletion and DSR tests' `settle`. Now `sentEmail()` waits up to 8 s for an email by its subject, for both emails. Shown with a fake mailer that sends 1 s late: the old test fails with the same error, the new one passes. Type-checking the test (the API's `tsc -b` covers `src` only) also found `test/helpers/disk-storage.ts` still passing `STORAGE_DRIVER`, which Y11 removed from the config (D-684): the key is gone. Test-only; nothing in production changes. |
| D-698 | 2026-12-24 | CI, tests | **The weekly Firefox/WebKit run: Firefox with `HOME=/root`, and the test site over https (Claude).** Issue #182: `browsers.yml` has never passed. Its 2026-12-07 and 12-15 runs never started (GitHub refused them under the $0 spending limit); the first real run, 2026-12-21 (50856833796, `8083a86`), failed 38 of 47 tests for two reasons. (1) Every Firefox test: "Firefox is unable to launch if the $HOME folder isn't owned by the current user". The job runs as root in the Playwright container, but GitHub sets `HOME=/github/home`, owned by the image's `pwuser`; Chromium doesn't mind, so CI's e2e job never showed it. The Playwright step now runs with `HOME=/root`, as Playwright's message asks. (2) Every WebKit test that needs a session: sign-in stayed on `/sign-in?next=%2Fhome`, while the six that need none (a wrong password, the lockout, unverified, an invalid link, the required boxes, a visitor) passed. The session cookie is always `Secure` (plan cookie spec), and WebKit keeps no `Secure` cookie on `http://localhost` (WebKit bugs 231035, 232088), whether the server sets it or the setup's saved session loads it; Chromium and Firefox treat localhost as secure. Both causes were shown in CI's image. So the cookie stays `Secure` and production doesn't change; the weekly run serves the test site on `https://localhost:4173` with a throwaway self-signed certificate made in the job (`openssl`): `vite preview` serves https when `E2E_TLS_KEY` and `E2E_TLS_CERT` are set, `playwright.config.ts` takes its base URL from `E2E_APP_ORIGIN` (which `start-api.mjs` already read for the API's origin) and ignores https errors only then (`@playwright/test` passes that on to the contexts specs make themselves), and the one spec that hardcoded `http://localhost:4173` in an email link uses the base URL. CI's Chromium e2e job and local runs stay on http. Not chosen: dropping `Secure` when the origin is http (production code and the cookie spec), or rewriting the saved session without `Secure` for WebKit (misses the specs that sign in through the page). **Three test problems the two causes had hidden (2026-12-31):** (3) WebKit's "offline: the change is kept on this device" test found nothing to restore, because nothing was lost: WebKit reports the closing tab as hidden, the app then sends its last save, and that save outlives the tab and reaches the server. The test now kills the tab without that event, as a crash would. (4) The accessibility scan sometimes measured a half-faded toast as low contrast; the shared fixture now waits for running fades before every scan (two specs had their own workaround). (5) In one Playwright run WebKit came after Firefox on accounts Firefox had used up (the locked one, the two that finish onboarding); the job now runs one Playwright run per browser, each reseeding the database, with a report each. No app code changed. In CI's image with Node 24, in the job's order on one database: Firefox 23 passed, WebKit 23 passed (1 phone-only test skipped in each), no retry; the tests of (3) and (4) passed 8 times each on WebKit without retries. |
| D-699 | 2026-12-31 | P1.14 | **A8 met: the purge ran on the live site (Claude).** The throwaway account of Y10 (D-683), due 2026-12-29 16:47 UTC: the 48-hour reminder came on 12-27 17:01 UTC and "Your AyoungVest account has been deleted" on 12-29 17:00:24 UTC, at the first 15-minute sweep after the due time. That email is queued just before the purge's last step (the identity eraser), so it alone doesn't prove the end; signing in with the account's right password now answers `INVALID_CREDENTIALS`, where it answered `ACCOUNT_DELETION_SCHEDULED` on 12-22, so the identity step ran, and the erasers before it with it. The database rows weren't read (no SSH, below). PRF-08 ☑: 52 of 54 R1 rows; Gate A 5 of 16. **A6 not checked:** SSH to Yegara is refused since `~/.ssh/authorized_keys` is gone from the server (only `ayoungvest-deploy.pub` is left there), and the API log is too large to read through cPanel's API. Found by reading only; nothing on the server was changed, and putting the key back is Sabona's call. |

#### Revisit triggers (check regularly, e.g. at each phase start)

| Decision | Revisit when | Action |
|---|---|---|
| D-251 two DB roles (R-1); D-692 | cPanel's handling of PostgreSQL changes (a deletion no longer hands the tables to the database's role), or the site leaves shared hosting | drop the take-back from `db:grants`, or give the app a role of its own that inherits nothing (`NOINHERIT`, a host where the owner may create roles) |
| D-155 branch protection deferred | before a second developer or contractor gets write access | upgrade to GitHub Pro/Team; enable protection on `main` via the API (PR required, the 10 CI checks required, no force push or deletion) |
| D-156 web previews deferred | before M0.3's Edge Middleware needs a real Vercel deployment, or before showing previews to testers/partners | verify on the Vercel Pro trial, then subscribe to Pro and connect `apps/web` |
| D-421 free plan with keep-alive | someone pays for Render Starter (about $7/month), or the keep-alive log shows `hibernate-rate-limited` again | merge the Starter branch (`chore/render-starter`), delete the keep-alive Worker, decide on PR previews |
| D-418 `effect` override | a stable Prisma release whose `@prisma/config` no longer pins `effect` <= 3.22.0 (expected Prisma 8) | upgrade Prisma, delete `effect` from root `overrides`, check `npm ls effect` and the Dependabot alert |
| D-158 Dependabot ignores TypeScript majors | typescript-eslint officially supports TypeScript 7 | remove the ignore rule; upgrade TypeScript in its own PR with all checks green |
| D-178 worker in-process / free Key Value | before any real users (the R1 pilot or the P1.14 launch) | move to a paid Render background worker and a persistent Key Value/Redis plan (with `maxmemory-policy noeviction`); estimate and record the monthly cost then |
| D-183 body-parser upgrade | on or after **2026-10-29** | upgrade body-parser/Express to the version fixing GHSA-27r3-jxmh-p828 (body-parser ≥ 2.4.0) under the normal rules; confirm `npm audit` is 0 high/critical; keep `inflate: false` |
| D-187 per-IP rate limits | during the **R1 pilot** | review per-IP limits against the logged 429 counts per policy (shared carrier/university IPs); adjust the config values |
| D-189 free Postgres expiry | 7 days before the recorded expiry date (set when the database is created) | recreate (or upgrade) the free database, re-run migrations, seed synthetic data |
| D-189 durable hosting | before any real users (R1 pilot / P1.14) | present a cost estimate first, then move to a durable database with backups, persistent Redis and a paid worker (D-178) |
| D-189 previews without data | if previews need real checks | present the shared-preview-database option with its cost first |
| D-189 migrations at start | moving to a paid plan with pre-deploy, or running more than one API instance | move migrations to a pre-deploy step / single migration job |
| D-189 external accounts | before P1.1 starts | remind the founder with step-by-step R2, Resend and Sentry setup; founder sets secrets in the Render dashboard |
| D-190 TRUST_PROXY hop count | when the Vercel `/api` rewrite goes live (M0.3), and at P1.14 | recount the hops with one test request (X-Forwarded-For count, shortened IPs only); adjust `TRUST_PROXY` with the founder |
| D-158 Dependabot ignores @types/node majors above 24 | the project moves to a newer Node LTS | remove/raise the ignore rule together with `.nvmrc` and `engines` |
| D-162 Render placeholder config | M0.2-S12 (Render deployment for API, worker and data services) | replace placeholders with real hosted services and secrets (`sync: false`); move the service from `APP_ENV=preview` to staging/production as decided then |
| D-170 log retention | P1.14 release (real users) | verify 30-day (or counsel-approved) retention wherever logs are stored and record where |
| D-160 Actions minutes budget | monthly usage above 60 % of the 2,000 free minutes (check GitHub → Settings → Billing and licensing → Usage at each slice/phase start) | look at what used them and cut CI further; never raise the $0 limit (D-644) |
| PM0.1-S01 ESLint/TypeScript pins | (TypeScript 7 covered by D-158) | — |

---

*End of plan. Implementation starts only after explicit founder approval. Suggested first command: "Implement phase M0.1 of IMPLEMENTATION_PLAN.md".*
