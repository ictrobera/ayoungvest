# ADR 0001 — Architecture: stack, layers and enforced boundaries

- **Status:** accepted
- **Date:** 2026-10-20
- **Sources:** plan §0.3 (FD-3, FD-4), §1.4, §1.5; decisions D-147–D-153; slice PM0.1-S04

## Context

AyoungVest is a new project. The founder chose the stack (FD-3) and a Clean Architecture split (FD-4), and requires the code to stay portable from PostgreSQL to MySQL (PORT-01). Boundaries that are only checked in review erode, so they must be checked automatically in CI.

## Decision

### Stack (FD-3)

- npm-workspaces monorepo: `apps/web` (React + Vite + TypeScript SPA), `apps/api` (Node + Express 5 + TypeScript REST API at `/api/v1`), `packages/shared` (`@ayoungvest/shared`: Zod schemas, constants, vocabularies).
- PostgreSQL via Prisma, kept portable to MySQL; search and vector search behind interfaces. No Supabase now.
- Local services in Docker Compose: PostgreSQL, Redis, S3-compatible storage (RustFS locally, D-150; Cloudflare R2 when hosted) and Mailpit.
- GitHub Actions for CI.

### Layers (FD-4, plan §1.4)

Each API module lives in `apps/api/src/modules/<module>/` with four layers, and a public `index.ts`. The shared kernel `apps/api/src/shared/` uses the same four layers. Dependencies point inward only:

```
http  ──▶  application  ──▶  domain
                ▲
infrastructure ─┘   (implements ports declared in application/; may use Prisma, Redis, SDKs)
```

| Layer | May import | Must not import |
|---|---|---|
| `domain/` | its own `domain/`, `shared/domain/`, `@ayoungvest/shared`, `zod`, `node:crypto` | anything else: `application/`, `infrastructure/`, `http/`, other modules (not even their `index.ts`), any other package or Node built-in |
| `application/` | its own `domain/` and `application/`, `shared/domain/`, `shared/application/`, other modules through their `index.ts`, `@ayoungvest/shared`, `zod`, `node:crypto` | any `infrastructure/` or `http/`, Prisma, Express, SDKs, any other package or Node built-in |
| `infrastructure/` | anything (incl. Prisma, Redis, SDKs) | any `http/` |
| `http/` | its own `application/`, `shared/application/`, `shared/http/`, other modules through their `index.ts`, `@ayoungvest/shared`, Express | any `domain/` (directly), any `infrastructure/`, Prisma |

The composition root (`app.ts`, `main.ts`, `container.ts`) wires the layers together and is not restricted.

**Domain types in `http/`:** when `http/` needs domain types or error classes (for example to map domain errors to HTTP status codes), the module's application layer re-exports them, and `http/` imports them from application only (D-153).

**Allow-list for `domain/` and `application/` (D-153):** only `@ayoungvest/shared`, `zod`, internal paths and `node:crypto`. A new SDK is therefore blocked automatically. Adding a package to the allow-list needs a reason in the slice notes and the decision log.

## Enforcement

`npm run depcruise` runs two checks on every PR (CI from PM0.1-S05):

1. **dependency-cruiser** (`.dependency-cruiser.cjs`) on `apps/api/src`:

   | Rule | Plan reference |
   |---|---|
   | `no-prisma-outside-infrastructure` | §1.4 rule 1 |
   | `domain-imports-only-domain` | §1.4 rule 2 + layer table (D-153) |
   | `domain-application-allowed-imports` | layer table, "SDKs" (D-153 allow-list) |
   | `application-no-infrastructure`, `application-no-http` | layer table (D-153) |
   | `infrastructure-no-http` | layer table |
   | `http-no-infrastructure`, `http-no-domain` | layer table (D-153) |
   | `module-public-api-only` | §1.4 rule 3 |
   | `no-circular`, `not-to-unresolvable` | hygiene |

   Every layer rule applies to `modules/<m>/<layer>/` and `shared/<layer>/`, so module → shared imports must follow the same layer order.

2. **`tools/ci/check-raw-sql.mjs`** for §1.4 rule 4 (PORT-01). dependency-cruiser only sees imports, not method calls, so raw SQL is checked by a small Node script (A-3). `$queryRaw`, `$executeRaw`, `$queryRawUnsafe`, `$executeRawUnsafe`, `Prisma.sql` and `Prisma.raw` are allowed only in `infrastructure/**/*.pg.ts` files, and each `*.pg.ts` file needs a sibling `*.mysql.md` describing the MySQL alternative. `*Unsafe` calls also need a `// raw-sql-unsafe: <reason>` comment on the same or previous line, which the reviewer must approve (SQL-injection risk). Errors name the file and line and say how to fix it.

3. **Prisma client stays in infrastructure (PM0.2-S05, D-176).** Prisma 7 talks to the database through a driver adapter (`@prisma/adapter-pg`), created only in `shared/infrastructure/prisma.ts`. The generated client (`apps/api/src/generated/prisma`, git-ignored, produced by `prisma generate`) may be imported only from `infrastructure/`; rule R1 (`domain-no-infrastructure-deps`) blocks both `@prisma/client` and `src/generated/prisma/` elsewhere. Application code sees only the `TransactionRunner` port and the opaque `Tx` type.

   **MySQL adapter swap (PORT-01).** Moving to MySQL changes only infrastructure and schema files: set `provider = "mysql"` in `schema.prisma`, replace `@prisma/adapter-pg` with `@prisma/adapter-mariadb` (Prisma's MySQL/MariaDB adapter) in `prisma.ts`, create a fresh baseline migration for MySQL (PostgreSQL migration SQL can't be reused), and replace each `*.pg.ts` raw-SQL file using its sibling `*.mysql.md`. Things to check during the swap: `Json` columns (MySQL `JSON` instead of `jsonb`), `DateTime` precision (`DATETIME(3)`), case sensitivity of string comparisons, and the `information_schema` query in the integration-test helper `truncateAll`. Domain, application and HTTP code don't change.

Both checks are self-tested by `npm run test:tools` (`tools/ci/depcruise-selftest.test.mjs`) against fixtures in `tools/depcruise-fixtures/` and `tools/raw-sql-fixtures/`, so a rule that stops firing (for example after a dependency-cruiser upgrade) fails the build.

## Consequences

- Business rules and authorization stay in `domain/` and `application/`, testable without Express, Prisma or network access.
- Swapping infrastructure (PostgreSQL ↔ MySQL, R2 ↔ another S3 store) touches only `infrastructure/`.
- New external packages in inner layers need an explicit, logged decision.
- Web-app (`apps/web`) boundaries are not enforced; the plan defines none.
