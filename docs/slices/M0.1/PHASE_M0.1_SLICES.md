# Phase M0.1 — Monorepo, tooling, Docker, CI: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §4 "M0.1 — Monorepo, tooling, Docker, CI" (tasks T1–T10), with §1.2, §1.3, §1.4, §2.4 and §2.7.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Slice ID format:** `PM0.1-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase M0.1 scope summary

**Objective (from the plan):** an empty but fully wired monorepo. On a fresh clone, `npm install && docker compose up -d && npm run dev` starts:

- a web app that shows a placeholder page, and
- an API that answers `GET /api/v1/health`.

CI runs lint, typecheck, tests, architecture rules and secret scanning on every PR, and every PR gets preview deployments.

**Current codebase:** there is none. `D:\ayoung_vest` contains only `docs/` and is not a git repository. Every path in this document is a **proposed new file** unless it is marked *existing*. No earlier foundational work exists, and M0.1 assumes none.

**Requirements in scope.** Only IDs that exist in the Edited SRS are used, as you decided.

| SRS ID | Text (Edited SRS) | M0.1 part |
|---|---|---|
| MNT-01 | "Code is TypeScript with linting, formatting and documented components; core logic has automated tests; every change goes through a pull request and preview deployment." Verified by CI checks. | Strict TypeScript, lint, format, test runner and CI checks, PR template, PR previews. "Documented components" is excluded (see §10). |
| SEC-02 | "Secrets live only in server environment variables; no service-role or AI key ships in client code." Verified by secret scanning in CI. | gitleaks in CI, a weekly full scan and the `.env` hygiene. |
| SEC-07 | "Dependencies are scanned weekly; critical vulnerabilities are patched within 7 days." Verified by a CI report. | A weekly `npm audit` workflow and Dependabot. The 7-day patch commitment is an operational process (see §10). |
| C-2 | "No secret keys (database service role, AI keys) may appear in client code." | A CI check that fails when a `VITE_*` variable name looks like a secret. |

**Plan-level rules in scope (no SRS ID).** The plan's §1.4 architecture rules (Clean Architecture layer boundaries, rules 1–4) are implemented in M0.1 T7. As you decided, they trace to **MNT-01** and **plan task M0.1 T7**. The plan's own label PORT-01 is not used because the Edited SRS does not define it.

**Phase dependants (not decomposed here):** M0.2 (API foundation) and M0.3 (web foundation) both depend on M0.1. Section 8 lists the contracts they rely on.

**Out of scope for M0.1 (belongs to later phases):**

- Prisma, the schema and migrations (M0.2).
- Env validation, logging, error envelope and the health module with DB/Redis checks (M0.2).
- Vitest config files `apps/api/vitest.config.ts` and `vitest.integration.config.ts` (M0.2).
- Tailwind, shadcn, i18n, router, PWA and Playwright (M0.3).
- The Vercel `/api/*` rewrite (§1.6; needed once the web app calls the API).
- Sentry, Plausible and uptime monitoring (M0.4 / P1.14).

---

## 2. Decomposition principles and LOC methodology

**Principles applied:**

1. **One feature per slice.** Each slice delivers one capability that can be checked on its own, for example "the apps run", "local infrastructure is up" or "architecture rules are enforced".
2. **Group by feature, not by layer.** For example, the boundary rules, the raw-SQL check and their self-test fixtures form one slice because none of them is useful alone.
3. **No artificial padding.** M0.1 is a tooling phase, so its real production code is small (about 1,100 LOC in total). Every slice is **below the 300 LOC target**. Each one is justified in §9 instead of being inflated or merged.
4. **TDD.** Each slice lists the tests to write first. Tooling slices are verified with:
   - self-tests: fixtures that must make a check fail,
   - command-level acceptance checks, and
   - Vitest / `node:test` unit tests where there is executable logic.

**LOC counting methodology:**

- **Counted as production LOC:**
  - executable application code (`.ts`, `.tsx`, `.mjs`) that runs at runtime or in CI as a gate, and
  - runtime or build configuration that is the deliverable of this phase: `package.json`, `tsconfig*.json`, `eslint.config.js`, `.dependency-cruiser.cjs`, `docker-compose.yml`, `.env.example`, GitHub workflow YAML, `.gitleaks.toml`, `render.yaml` and `vercel.json`.
- **Excluded:**
  - tests (`*.test.ts`, `*.test.mjs`), self-test scripts and fixtures under `tools/*-fixtures/`,
  - Markdown docs (ADR, runbook, PR template),
  - comments and blank lines, and
  - lockfiles and generated files (`package-lock.json`, `dist/`).
- **All numbers are estimates.** No code exists yet, so nothing can be measured. Actual LOC is measured at implementation time with `npx cloc --vcs=git --exclude-dir=tools/depcruise-fixtures,tools/gitleaks-fixtures --not-match-f="\.test\." <changed paths>` (or `git diff --numstat` for modified files). It is recorded in the slice's "Actual LOC" field (§6 of each slice).

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PM0.1-S01 | Monorepo workspace and code-quality toolchain | — | ~220 | `npm install`, `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm test` pass at the root. `@ayoungvest/shared` exists. |
| PM0.1-S02 | Runnable API and web skeletons | S01 | ~210 | `npm run dev` serves `GET /api/v1/health → {data:{status:'ok'}}` and a placeholder web page. Both import `@ayoungvest/shared`. |
| PM0.1-S03 | Local infrastructure (Docker Compose) and env template | S01, S02 | ~135 | `docker compose up -d` brings up healthy PostgreSQL (dev and test DBs), Redis, MinIO (2 buckets) and Mailpit. Adds `.env.example` and the local-dev runbook. |
| PM0.1-S04 | Architecture boundary enforcement | S01 | ~150 | `npm run depcruise` enforces the §1.4 layer rules and the raw-SQL rule. Fixtures prove that each rule fires. Adds ADR 0001. |
| PM0.1-S05 | CI pipeline | S02, S03, S04 | ~175 | `.github/workflows/ci.yml` runs install, lint, typecheck, depcruise, unit, integration, e2e and build on every PR and push to `main`. |
| PM0.1-S06 | Secret and dependency security scanning | S05 | ~175 | gitleaks on PRs, the `VITE_*` secret-name check, a weekly `security.yml` (audit and full gitleaks) and Dependabot. |
| PM0.1-S07 | PR workflow and preview deployments (Render + Vercel) | S02, S05 | ~50 | PR template, `render.yaml` (API PR previews) and `apps/web/vercel.json` (web previews). Each PR shows checks and preview URLs. |
| | **Total** | | **~1,115** | |

---

## 4. Detailed slice specifications

### PM0.1-S01 — Monorepo workspace and code-quality toolchain

**1. Identity**
- **Feature:** a git-tracked npm-workspaces monorepo with strict TypeScript, ESLint, Prettier and a test runner, plus the empty shared package `@ayoungvest/shared`.
- **Value:** every later slice and phase builds on one consistent toolchain (MNT-01). The shared package is the future home of the API contracts.

**2. Traceability**
- **SRS:** MNT-01 (TypeScript, linting, formatting, automated tests).
- **Plan tasks:** M0.1 T1, T2 and T3.
- **Inherited acceptance:**
  - T1: "`npm install` succeeds at the root".
  - T2: "`npm run lint` and `npm run typecheck` pass on the skeletons".
  - T3: "API and web both import `@ayoungvest/shared`". The import itself is verified in S02.

**3. Scope**
- **Included:**
  - `git init`, `.gitignore`, `.nvmrc` (Node 24) and `.npmrc` (`save-exact=true`, so versions are pinned per plan §13.1).
  - Root `package.json` with workspaces `apps/*`, `packages/*` and the full script set from the plan. Scripts whose tools arrive later delegate with `--workspaces --if-present`, so they no-op until then.
  - `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and path aliases.
  - ESLint flat config with these rule sets: TypeScript, React (scoped to `apps/web`), import ordering, and `i18next/no-literal-string` scoped to `apps/web/src/**`.
  - Prettier and `.editorconfig`.
  - Vitest as a root dev dependency. No config file: Vitest defaults are used so that M0.2 still owns `vitest.config.ts`.
  - `packages/shared` with `package.json` (dependency: `zod` only), `tsconfig.json` and `src/index.ts`, which exports a placeholder `limits` object.
  - Package `exports` with a `development` condition that points at the TS sources and a `default` condition that points at `dist/`.
- **Excluded:**
  - The apps (S02), Docker (S03), depcruise (S04) and CI (S05).
  - Any real constants, vocabularies or schemas in shared (M0.2, M0.3, P1.x).
- **Behavior after:** a clean clone gets a working `npm install`. `lint`, `typecheck`, `format:check`, `build -w packages/shared` and `test` all exit 0.
- **Edge cases:**
  - `exactOptionalPropertyTypes` must not break the placeholder export.
  - The ESLint config must not lint `dist/`, `coverage/` or `tools/*-fixtures/` (fixtures intentionally violate rules).
  - The shared package must build with `tsc -b` without emitting into `src/`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs to this feature |
|---|---|---|---|
| `.gitignore` | New | Ignore `node_modules`, `dist`, `.env`, `.env.*` (keep `.env.example`), `coverage`, `playwright-report`, `test-results`, android/ios build outputs | Repo hygiene; also blocks real `.env` commits (SEC-02 defence in depth) |
| `.nvmrc`, `.npmrc` | New | Node 24 LTS; exact version pinning | Toolchain reproducibility |
| `.editorconfig`, `.prettierrc`, `.prettierignore` | New | Formatting rules | MNT-01 formatting |
| `package.json` | New | Workspaces, `engines.node >=24`, and the scripts `dev`, `build`, `lint`, `format`, `format:check`, `typecheck`, `test`, `test:int`, `test:tools`, `e2e`, `depcruise`, `db:migrate`, `db:seed`. Dev deps: typescript, eslint plugins, prettier, vitest | Single entry point for every command |
| `tsconfig.base.json` | New | Strict settings shared by all workspaces | MNT-01 TypeScript strictness |
| `eslint.config.js` | New | Flat config; ignores; TS, React, import and `i18next/no-literal-string` rules | MNT-01 linting; C-7 groundwork required by the plan |
| `packages/shared/package.json` | New | `@ayoungvest/shared`, `exports` with `development`/`types`/`default` conditions, `build: tsc -b`, `test: vitest run --passWithNoTests` | Shared package contract |
| `packages/shared/tsconfig.json` | New | Extends the base; `composite`, `outDir: dist` | Builds shared |
| `packages/shared/src/index.ts` | New | `export const limits = {} as const` (placeholder per T3) | Import target for S02 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `.gitignore`, `.nvmrc`, `.npmrc` | New | 25 |
| `.editorconfig`, `.prettierrc`, `.prettierignore` | New | 22 |
| `package.json` | New | 40 |
| `tsconfig.base.json` | New | 25 |
| `eslint.config.js` | New | 70 |
| `packages/shared/package.json` | New | 22 |
| `packages/shared/tsconfig.json` | New | 12 |
| `packages/shared/src/index.ts` | New | 4 |
| **Total** | | **~220** |

**6. Implementation steps**
1. Run `git init -b main` in `D:\ayoung_vest`. Add `.gitignore`, `.nvmrc` and `.npmrc`. `docs/` is committed as it is. *Result:* the repo is initialized.
2. Create the root `package.json`:
   - `"private": true` and `"workspaces": ["apps/*", "packages/*"]`.
   - Scripts:
     - `dev`, `build`, `typecheck`, `test`, `test:int`, `e2e`, `db:migrate` and `db:seed` delegate with `npm run <x> --workspaces --if-present`.
     - `lint`: `eslint .`
     - `format`: `prettier --write .`
     - `format:check`: `prettier --check .`
     - `test:tools`: `node --test tools/` (it has no tests until S04/S06 and must pass while empty; use `node --test --test-reporter=spec "tools/**/*.test.mjs"` and guard the empty case).
     - `depcruise`: a placeholder `echo` that S04 replaces.
   - Run `npm install` to add the dev dependencies.
3. Add `tsconfig.base.json` (`target ES2023`, `module/moduleResolution NodeNext` for libraries, strict flags) as the base for every workspace.
4. Add `eslint.config.js`:
   - ignores (`**/dist`, `**/coverage`, `tools/*-fixtures/**`, `docs/**`),
   - `typescript-eslint` recommended,
   - React and react-hooks rules scoped to `apps/web/**/*.{ts,tsx}`,
   - `eslint-plugin-i18next` `no-literal-string` (mode `jsx-text-only`) scoped to `apps/web/src/**`,
   - import ordering via `eslint-plugin-import-x` [PROPOSED dependency], and
   - `eslint-config-prettier` last.
5. Add `.prettierrc` and `.editorconfig` (2 spaces, LF, single quotes, width 100).
6. Create `packages/shared` (package.json, tsconfig, `src/index.ts`). `exports["."]` = `{ "types": "./src/index.ts", "development": "./src/index.ts", "default": "./dist/index.js" }`.
7. Run `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build -w @ayoungvest/shared` and `npm test`. All must exit 0.

**7. Testing plan**
- **Unit (Vitest):** `packages/shared/src/index.test.ts`. `limits` is exported and frozen (`as const`). This keeps the test pipeline exercised from day one.
- **Toolchain checks:**
  - A temporary `.ts` file with an implicit `any` makes `typecheck` fail.
  - A file with bad formatting makes `format:check` fail.
  - JSX text in a file under `apps/web/src` makes lint fail. Run this after S02 creates the folder; until then, verify the rule's scope by config review.
- **Regression risk:** a misconfigured ESLint `ignores` could make S04/S06 fixtures fail lint. Covered by S04/S06 acceptance.

**8. Acceptance criteria**
- `npm install` on a clean clone exits 0 with Node 24.
- `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm test` all exit 0.
- `npm run build -w @ayoungvest/shared` produces `packages/shared/dist/index.js` and `index.d.ts`.
- Adding `const x = (a) => a` to `packages/shared/src/index.ts` makes `npm run typecheck` fail (strict mode is active).
- `git status` shows no `node_modules`, `dist` or `.env` files.

**9. Dependencies and integration**
- **Prerequisites:** none. *Manual:* Node 24 and Git installed.
- **Provides:** root scripts (the contract used by S02–S07), `tsconfig.base.json`, the ESLint config and `@ayoungvest/shared`.
- **Downstream:** all other slices; M0.2 and M0.3 (they add workspace dependencies only through their own `package.json`).
- **Parallel:** no; this slice is the root.
- **Unresolved:** none blocking.

**10. Definition of done:** global DoD in §7, plus the acceptance criteria above. Actual LOC: **213** (config and source files, excluding tests and docs; implemented 2026-10-20, not yet committed).

**Implementation notes (2026-10-20)**
- **Version rule (founder):** stable releases only; newest version published more than 7 days before install (cutoff 2026-10-13); exact pins via `.npmrc` `save-exact=true`; all mutually compatible on Node 24.
- **Final versions:** typescript 6.0.3 (2026-04-16), eslint 10.12.0 (2026-10-02), @eslint/js 10.0.1 (2026-02-06), typescript-eslint 8.71.2 (2026-10-12), @eslint-react/eslint-plugin 5.26.5 (2026-10-13), eslint-plugin-react-hooks 7.1.1 (2026-04-17), eslint-plugin-i18next 6.1.5 (2026-06-28), eslint-plugin-import-x 4.17.1 (2026-06-28), eslint-config-prettier 10.1.8 (2025-07-18), prettier 3.9.10 (2026-10-10), vitest 5.0.4 (2026-10-12), globals 17.13.0 (2026-10-01), zod 4.6.7 (2026-10-12, in `@ayoungvest/shared`).
- **TypeScript 6.0.3, not 7.0.2:** typescript-eslint 8.71.2 supports TypeScript up to 6.0.x. Revisit when typescript-eslint announces TypeScript 7 support; upgrade in a separate PR with lint, typecheck and tests passing.
- ~~**ESLint 9.39.5, not 10.x:** eslint-plugin-react 7.37.5 doesn't support ESLint 10 yet.~~ **Superseded 2026-10-20 (D-149):** npm marks eslint 9.39.5 as "no longer supported", so the base moved to **ESLint 10.12.0 + @eslint/js 10.0.1**, replacing `eslint-plugin-react` with **`@eslint-react/eslint-plugin` 5.26.5** (`recommended-typescript` config, plus `disable-conflict-eslint-plugin-react-hooks` so it doesn't duplicate `eslint-plugin-react-hooks`, which stays). Verified: a list without `key` fails lint (`@eslint-react/no-missing-key`) and JSX text under `apps/web/src` still fails `i18next/no-literal-string`; all checks re-run green after a clean `npm ci`.
- **`eslint-plugin-import-x`:** confirmed (no longer [PROPOSED]); only `import-x/order` is enabled. Other rules (e.g. `no-cycle`) are enabled by the slices that need them (S04).
- **Path aliases:** none in `tsconfig.base.json` — packages resolve through npm workspaces and package `exports`; app-local aliases (e.g. `@/` in `apps/web`) are defined in each app's own tsconfig and Vite config in their slices (D-147).
- **`limits`:** `Object.freeze({} as const)` so the "frozen" test holds at runtime; when real values arrive, nested objects are deep-frozen and the frozen test covers them.
- **npm audit:** 0 vulnerabilities. npm skipped one install script (`unrs-resolver` postinstall, a dependency of eslint-plugin-import-x) because it isn't in `allowScripts`; lint works without it. **Founder decision 2026-10-20:** leave the `unrs-resolver` (and, from S02, `esbuild`) install scripts skipped.
- **Follow-up:** test files (`*.test.ts`) aren't covered by `typecheck` yet — deferred to M0.2 (listed there).

---

### PM0.1-S02 — Runnable API and web skeletons

**1. Identity**
- **Feature:** two minimal runnable apps.
  - `apps/api`: Express 5, run with `tsx watch` in dev and built with `tsc`. Serves `GET /api/v1/health`.
  - `apps/web`: Vite React TS. Renders a placeholder page.
  - Both import `@ayoungvest/shared`, and `npm run dev` starts both.
- **Value:** proves that the workspace wiring works end to end, gives the CI build and test jobs something real to run, and gives preview deployments (S07) something to deploy.

**2. Traceability**
- **SRS:** MNT-01 (core logic has automated tests; TypeScript).
- **Plan tasks:** M0.1 T3 (import verification), T4 and T5.
- **Inherited acceptance:** "`GET /api/v1/health → { data: { status: 'ok' } }`". The plan objective: "web app showing a placeholder page, and an API returning `GET /api/v1/health`".

**3. Scope**
- **Included:**
  - API package with `src/app.ts`, a `createApp()` factory that returns the Express app (needed so Supertest can test it without opening a port), and `src/main.ts`, which listens on `PORT` (default 3000).
  - The health route, returning the §2.1 envelope `{ data: { status: 'ok' } }`.
  - Web package with Vite config, `index.html`, `src/main.tsx` and `src/App.tsx` (the placeholder).
  - The Vite alias / `development` condition so the web app consumes shared TS sources. The API runs `tsx` with `--conditions=development`.
  - Production builds: `tsc -b` for the API (which needs shared `dist`) and `vite build` for the web app.
- **Excluded:**
  - DB/Redis checks in health, the error envelope, helmet, cors and logging (M0.2).
  - Router, Tailwind, i18n and PWA (M0.3).
  - Any call from the web app to the API.
- **Behavior after:** `npm run dev` starts the API on :3000 and Vite on :5173. `curl localhost:3000/api/v1/health` returns 200 with `{"data":{"status":"ok"}}`. The browser at :5173 shows the placeholder.
- **Edge cases:**
  - An unknown path under `/api/v1` returns Express's default 404. The JSON 404 envelope comes in M0.2; this is noted, not built.
  - `PORT` not set → 3000.
  - The placeholder text must not trip `i18next/no-literal-string`: keep the text in a module-level constant rendered as `{TITLE}`, which `jsx-text-only` mode allows. M0.3 replaces the page with `t()` keys.
  - The prod build must not depend on the `development` condition.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `package.json` | Existing (S01) | `dev` runs both workspaces concurrently (`npm run dev --workspaces --if-present` with `--parallel` via `concurrently` [PROPOSED dev dep], or two named scripts) | One-command dev start |
| `apps/api/package.json` | New | `@ayoungvest/api`; deps: `express@5`, `@ayoungvest/shared`; dev deps: `tsx`, `@types/express`, `supertest`, `@types/supertest`; scripts `dev`, `build`, `start`, `typecheck`, `test` | API workspace |
| `apps/api/tsconfig.json` | New | Extends base; `outDir dist`; references `packages/shared` | API build |
| `apps/api/src/app.ts` | New | `createApp()` mounts `GET /api/v1/health`. M0.2 changes the signature to `createApp(container)` | Testable app factory |
| `apps/api/src/main.ts` | New | Reads `PORT`, calls `createApp().listen`, logs the URL with `console.info` (pino arrives in M0.2) | HTTP bootstrap |
| `apps/web/package.json` | New | `@ayoungvest/web`; deps: react, react-dom, `@ayoungvest/shared`; dev deps: vite, `@vitejs/plugin-react`, types; scripts `dev`, `build`, `preview`, `typecheck`, `test` | Web workspace |
| `apps/web/tsconfig.json`, `tsconfig.node.json` | New | App and Vite-config TS settings | Web typecheck |
| `apps/web/vite.config.ts` | New | React plugin; `resolve.conditions: ['development']` in dev for shared; dev server port 5173 | Web build/dev |
| `apps/web/index.html` | New | Root HTML, `lang="en"`, viewport meta | Entry |
| `apps/web/src/main.tsx` | New | `createRoot(...).render(<App/>)` | Entry |
| `apps/web/src/App.tsx` | New | Placeholder page that also displays a value from `@ayoungvest/shared` (for example `Object.keys(limits).length`) to prove the import | T3 verification |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `package.json` | Modified | 5 |
| `apps/api/package.json` | New | 30 |
| `apps/api/tsconfig.json` | New | 12 |
| `apps/api/src/app.ts` | New | 15 |
| `apps/api/src/main.ts` | New | 12 |
| `apps/web/package.json` | New | 28 |
| `apps/web/tsconfig.json`, `tsconfig.node.json` | New | 35 |
| `apps/web/vite.config.ts` | New | 20 |
| `apps/web/index.html` | New | 14 |
| `apps/web/src/main.tsx` | New | 10 |
| `apps/web/src/App.tsx` | New | 15 |
| Shared import wiring tweaks (`packages/shared/package.json` if needed) | Modified | 4 |
| **Total** | | **~210** |

**6. Implementation steps**
1. Write `apps/api/src/app.test.ts` first (see §7). It fails because `app.ts` does not exist yet.
2. Create `apps/api` (package.json, tsconfig). Implement `createApp()` in `src/app.ts`: `const app = express(); app.get('/api/v1/health', (_req, res) => res.json({ data: { status: 'ok' } })); return app;`. Import `limits` from `@ayoungvest/shared` (at least as a type-checked import) to satisfy T3.
3. Implement `src/main.ts` (port from `process.env.PORT ?? 3000`). Scripts:
   - `dev`: `tsx watch --conditions=development src/main.ts`
   - `build`: `tsc -b`
   - `start`: `node dist/main.js`
4. Run the API test until it passes.
5. Write `apps/web/src/App.test.tsx`, which renders `<App/>` with `react-dom/server` `renderToString` (no extra dependency) and asserts that the output contains the placeholder title.
6. Create `apps/web` with the Vite React TS layout. In `App.tsx`, render a module-level `TITLE` constant and the shared import.
7. Update the root `dev` script so both apps start with one command. The `build` order is `packages/shared` → `apps/api` → `apps/web`, using `npm run build --workspaces` in that order. Workspace order follows the `workspaces` array, so list `packages/*` first.
8. Verify `npm run dev`, `npm run build`, `npm test`, `npm run lint` and `npm run typecheck`.

**7. Testing plan**
- **API unit/integration (Vitest + Supertest),** in `apps/api/src/app.test.ts`:
  - `GET /api/v1/health` → 200, `content-type` JSON, body `{ data: { status: 'ok' } }`.
  - `GET /api/v1/unknown` → 404 (documents current behavior; M0.2 changes it to the envelope).
  - `POST /api/v1/health` → 404 (only GET exists).
- **Web unit (Vitest):** `App` renders the title and the shared-import marker.
- **Build check:** `npm run build` exits 0 and produces `apps/api/dist/main.js` and `apps/web/dist/index.html`.
- **Regression risk:** S05's CI build job depends on the build order; it is covered by the build-check acceptance criterion below.

**8. Acceptance criteria**
- With Docker not running, `npm run dev` starts both apps. Infrastructure is not needed yet.
- `curl -s localhost:3000/api/v1/health` prints `{"data":{"status":"ok"}}` with status 200.
- `http://localhost:5173` shows the placeholder page.
- `npm run build && node apps/api/dist/main.js` serves the same health response from compiled JS (proves that the prod build resolves shared from `dist`).
- `npm test`, `npm run lint` and `npm run typecheck` exit 0.

**9. Dependencies and integration**
- **Prerequisite:** S01 (root scripts, base tsconfig, ESLint, shared package with `exports`).
- **Contracts provided:**
  - `createApp()` in `apps/api/src/app.ts`. M0.2 evolves it to `createApp(container)`.
  - `apps/api` `start` = `node dist/main.js` on `$PORT` (used by S07 Render).
  - `apps/web` `build` → `dist/` (used by S07 Vercel).
- **Downstream:** S03 (runbook flow), S05 (CI build/unit), S07 (previews), M0.2 (replaces `main.ts`, extends `app.ts`) and M0.3 (replaces the web skeleton).
- **Parallel:** can run in parallel with S04.
- **Unresolved:** the plan's M0.1 file table lists only `src/main.ts` for the API. Adding `src/app.ts` now is a small, plan-consistent step forward (M0.2 already defines `app.ts`) that is needed for TDD. See §10, A-2.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~170** (166 in new app files + ~4 in the root `package.json`; excluding tests and docs; implemented 2026-10-20, not yet committed).

**Implementation notes (2026-10-20)**
- **Versions** (same rules as S01: stable, published more than 7 days before install, exact pins, compatible): express 5.3.0 (2026-10-09), @types/express 5.0.6 (2025-12-01), tsx 4.23.15 (2026-09-20), supertest 7.3.1 (2026-10-02), @types/supertest 7.2.1 (2026-07-14), react 19.3.0 (2026-09-09; 19.3.1 is newer than 7 days), react-dom 19.3.0 (2026-09-09), @types/react 19.3.0 (2026-09-09), @types/react-dom 19.3.0 (2026-09-09), vite 8.3.4 (2026-10-08), @vitejs/plugin-react 6.1.2 (2026-10-05), concurrently 10.0.6 (2026-10-08), @types/node 24.19.2 (2026-10-09; the 24.x line to match Node 24, not 26.x). npm audit: 0 vulnerabilities.
- **`concurrently`:** confirmed (no longer [PROPOSED]). Root `dev` = `concurrently --kill-others-on-fail --names api,web "npm:dev:api" "npm:dev:web"`; `dev:api` and `dev:web` kept for running one app alone.
- **Workspace order:** `["packages/*", "apps/*"]` so `npm run build` builds shared → api → web.
- **Shared import proof:** the API uses a runtime import of `limits` in `main.ts` (logged as "shared limits: 0"), so running `node apps/api/dist/main.js` proves the compiled API loads shared from `dist`. The web placeholder shows "Web app skeleton — shared package loaded (limits keys: 0)".
- **Placeholder text:** module-level constants `TITLE` and `STATUS` in `App.tsx` with a `TODO(M0.3)` to move them to translation files; no branding or styling.
- **Dev vs prod resolution:** the API dev script uses `tsx --conditions=development`; Vite adds the `development` condition only for `serve`, so `vite build` uses shared `dist`.
- **API `typecheck` = `tsc -b`** (not `tsc -b --noEmit`): TypeScript doesn't allow `--noEmit` with project references (TS6310). It writes only to the git-ignored `dist/` folders.
- **Web typecheck** = `tsc -p tsconfig.json && tsc -p tsconfig.node.json` (`noEmit`, Bundler resolution with the `development` custom condition); web `build` = `vite build` as the slice specifies.
- **Install scripts:** npm skipped the `esbuild` and `unrs-resolver` postinstall scripts (not in `allowScripts`); tsx, Vite and lint all work without them. **Founder decision 2026-10-20: leave both skipped.**
- **ESLint swap (D-149):** after this slice, ESLint moved to 10.12.0 with `@eslint-react`; lint, typecheck, format, tests (5) and build re-run green.

---

### PM0.1-S03 — Local infrastructure (Docker Compose) and env template

**1. Identity**
- **Feature:** one command, `docker compose up -d`, gives every developer the backing services later phases need:
  - PostgreSQL 17 with `ayoungvest` and `ayoungvest_test`,
  - Redis 7,
  - MinIO with the buckets `av-public` (public-read) and `av-private`,
  - Mailpit.

  It comes with a documented `.env.example` and the local-dev runbook.
- **Value:** reproducible local and CI-like environments. It is a prerequisite for the M0.2 integration tests (storage, outbox, DB).

**2. Traceability**
- **SRS:** SEC-02 / C-2 (`.env.example` keeps secrets out of the repo and documents server-only variables); MNT-01 (documented setup that supports the PR workflow).
- **Plan tasks:** M0.1 T6 and T10 (the runbook part).
- **Inherited acceptance:**
  - T6: "`docker compose up -d` gives healthy services, and the MinIO console shows both buckets".
  - DoD: "A fresh clone + `npm ci` + `docker compose up -d` + `npm run dev` serves both apps".

**3. Scope**
- **Included:**
  - `docker-compose.yml` with healthchecks for `postgres`, `redis`, `minio` and `mailpit`, plus a one-shot `minio-init` service (`minio/mc`) that creates both buckets and sets anonymous download only on `av-public`.
  - A Postgres init SQL file that creates `ayoungvest_test`.
  - Named volumes.
  - `.env.example` listing every variable named by the plan (`DATABASE_URL`, `DATABASE_URL_TEST`, `REDIS_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_PUBLIC`, `S3_BUCKET_PRIVATE`, `S3_FORCE_PATH_STYLE`, `MAIL_PROVIDER`, `MAIL_SMTP_HOST`, `MAIL_SMTP_PORT`, `MAIL_FROM`, `APP_ORIGIN`, `API_ORIGIN`, `PORT`, `SESSION_SECRET`, `SESSION_COOKIE_NAME`, `SENTRY_DSN`) with comments and local placeholder values only.
  - Root scripts `infra:up` / `infra:down`.
  - `docs/runbooks/local-dev.md`.
- **Excluded:**
  - Reading or validating env in code (M0.2 `env.ts`), Prisma and migrations (M0.2).
  - Any app container. The apps run on the host via `npm run dev`.
- **Behavior after:** `docker compose up -d` → `docker compose ps` shows all long-running services `healthy` and `minio-init` exited with code 0. Both buckets are visible in the MinIO console (:9001), and Mailpit's UI is at :8025.
- **Edge cases:**
  - Re-running `up` is idempotent (`mc mb --ignore-existing`).
  - The test DB is created only on first volume init, so the runbook documents `docker compose down -v` to recreate it.
  - Host port conflicts: ports are configurable via env with defaults in compose.
  - `av-private` must reject anonymous GET.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `docker-compose.yml` | New | Services, healthchecks, volumes, `minio-init` with `depends_on: minio: condition: service_healthy` | T6 |
| `docker/postgres/init/01-create-test-db.sql` | New | `CREATE DATABASE ayoungvest_test;` | Plan requires a test DB |
| `.env.example` | New | All variables with comments; no real secrets; `VITE_` section with only `VITE_API_BASE_URL` | Env contract for M0.2 and S06 |
| `package.json` | Existing | `infra:up`, `infra:down`, `infra:reset` scripts | Convenience |
| `docs/runbooks/local-dev.md` | New (docs, 0 LOC) | Prerequisites, clone, `npm ci`, `cp .env.example apps/api/.env`, `docker compose up -d`, `npm run dev`, ports table, reset steps, troubleshooting | T10 runbook |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `docker-compose.yml` | New | 85 |
| `docker/postgres/init/01-create-test-db.sql` | New | 2 |
| `.env.example` | New | 45 |
| `package.json` | Modified | 3 |
| `docs/runbooks/local-dev.md` | New | 0 (docs) |
| **Total** | | **~135** |

**6. Implementation steps**
1. Write `docker-compose.yml`:
   - `postgres:17` with `POSTGRES_DB=ayoungvest`, the init dir mounted to `/docker-entrypoint-initdb.d` and a `pg_isready` healthcheck.
   - `redis:7` with a `redis-cli ping` healthcheck.
   - `minio/minio` running `server /data --console-address :9001`, with a `curl -f http://localhost:9000/minio/health/live` (or `mc ready local`) healthcheck.
   - `minio-init` (`minio/mc`) running `mc alias set`, `mc mb --ignore-existing local/av-public local/av-private` and `mc anonymous set download local/av-public`.
   - `axllent/mailpit` with ports 1025/8025.
   - Pin image tags to an exact minor version.
2. Add the init SQL file.
3. Write `.env.example`. Values point at the compose services (`postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest`, etc.). Mark every secret as `change-me` and add a comment header saying "never commit real values; server-only unless prefixed VITE_ (which must never hold secrets)".
4. Add the `infra:*` root scripts.
5. Write `docs/runbooks/local-dev.md` covering the full fresh-clone flow, which needs S02.
6. Run the acceptance checks below.

**7. Testing plan**
- **Infrastructure smoke checks.** These are manual in this slice; S05 automates the service part in CI.
  - `docker compose up -d --wait` exits 0.
  - `docker compose exec postgres psql -U ayoungvest -lqt` lists both DBs.
  - `docker compose exec redis redis-cli ping` returns `PONG`.
  - Anonymous `curl http://localhost:9000/av-public/` returns 200 or 404-for-key. Anonymous `curl http://localhost:9000/av-private/x` returns 403.
  - Mailpit UI returns 200 on :8025.
  - **Idempotency:** a second `docker compose up -d` leaves `minio-init` exit 0.
- **Validation:** `docker compose config` exits 0. `.env.example` contains no value matching the gitleaks rules (re-checked by S06).
- **Regression risk:** a later change to bucket names must update both `.env.example` and compose. This is documented in the runbook.

**8. Acceptance criteria**
- On a fresh clone: `npm ci && docker compose up -d --wait && npm run dev` serves both apps (plan DoD bullet 1).
- All services report `healthy`, and `minio-init` exited 0.
- Both buckets exist. `av-public` allows anonymous read and `av-private` denies it.
- Both `ayoungvest` and `ayoungvest_test` databases exist.
- Following `docs/runbooks/local-dev.md` word for word on a clean machine reaches a running system.

**9. Dependencies and integration**
- **Prerequisites:** S01 (root `package.json`); S02 (only for the runbook's `npm run dev` step and the full-flow acceptance).
- **Contracts provided:**
  - service hostnames and ports,
  - bucket names `av-public` / `av-private`,
  - DB names, and
  - the `.env.example` variable names consumed by M0.2 `env.ts`, S05 (CI env) and S06 (`VITE_` check).
- **Downstream:** S05 (the integration job mirrors these services), M0.2 T5–T9 and T12.
- **Parallel:** can start in parallel with S02. Only the final runbook check waits for S02.
- **Unresolved:** none blocking. Docker Desktop must be installed on Windows (manual prerequisite).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~141** (`docker-compose.yml` 89, init SQL 2, `.env.example` 47, root `package.json` 3; runbook is docs; implemented 2026-10-20 on branch `slice/pm0.1-s03`; founder verified in the browser and approved 2026-10-20 — 4 services healthy, storage-init exit 0, RustFS console shows both buckets, Mailpit opens, web and health OK; merged into `main`).

**Founder decisions before implementation (2026-10-20)**
- **Local S3 = RustFS, not MinIO (D-150).** MinIO no longer publishes Docker images (`minio/minio`, `minio/mc` and `quay.io/minio/*` were not pullable on 2026-10-20). Compose uses `rustfs/rustfs` 1.0.1 (Apache-2.0) and a one-shot `amazon/aws-cli` 2.37.13 init service that creates `av-public` (anonymous read) and `av-private`. All code stays on the standard S3 API behind the `Storage` port. SeaweedFS is the documented fallback. R2 serves public files through a public bucket domain (hosting slice).
- **Storage contract test (D-150):** upload, download, public vs private access and signed URLs, run against RustFS locally — built with the `Storage` port (M0.2; listed there as a follow-up).
- **Local credentials (D-151):** fixed local-only values so `docker compose up` works without edits — Postgres `ayoungvest`/`ayoungvest`, storage key `ayoungvest-local` / secret `ayoungvest-local-secret` — commented "local Docker only, never use elsewhere"; `SESSION_SECRET` stays `change-me`, `SENTRY_DSN` empty.
- **127.0.0.1 only (D-151):** every container port binds to `127.0.0.1`, not `0.0.0.0`.
- **Refuse local values outside development (D-151):** the API must refuse to start in staging or production if any local value or `change-me` is used, with a clear error — implemented in M0.2 `env.ts` (listed there as a follow-up).
- **Image versions** (same rules as npm: stable, published more than 7 days before, exact tags): postgres 17.11, redis 7.4.11, rustfs/rustfs 1.0.1, amazon/aws-cli 2.37.13, axllent/mailpit v1.31.5.

**Implementation notes (2026-10-20)**
- **Service names:** `rustfs` and `storage-init` replace the planned `minio` and `minio-init` (D-150). RustFS console: <http://localhost:9001/rustfs/console/> (not `/`).
- **Placeholder values chosen from existing docs:** `SESSION_COOKIE_NAME=av_sid` (the P1.1 default); `S3_REGION=us-east-1` for local only (no doc gives a value; R2 uses `auto` per PM0.2-S12); `MAIL_PROVIDER=smtp`.
- **Port overrides:** `POSTGRES_PORT`, `REDIS_PORT`, `S3_PORT`, `S3_CONSOLE_PORT`, `MAIL_SMTP_PORT`, `MAILPIT_UI_PORT`, all bound to `127.0.0.1`.
- **`--wait` and the one-shot init:** `docker compose up -d --wait` returns once the long-running services are healthy; `storage-init` finishes a few seconds later (exit 0, "buckets ready"). The runbook's check step shows how to confirm it.
- **Acceptance results:** all long-running services `healthy`; `storage-init` exited 0 on first and second `up` (idempotent); `psql -lqt` lists `ayoungvest` and `ayoungvest_test`; `redis-cli ping` → `PONG`; anonymous GET of an object in `av-public` → 200, missing key → 404; anonymous GET in `av-private` → 403; Mailpit UI → 200; ports listen on 127.0.0.1 only; with services up, `npm run dev` served `{"data":{"status":"ok"}}` (200) and the web page; lint, typecheck, format, tests and build green. Test objects were removed afterwards.

---

### PM0.1-S04 — Architecture boundary enforcement

**1. Identity**
- **Feature:** `npm run depcruise` enforces the Clean Architecture layer rules of plan §1.4 on `apps/api/src`. It also includes a raw-SQL portability check, and fixtures that prove each rule fires.
- **Value:** the layer boundaries that every later module must follow can be checked automatically in CI, instead of relying on review only.

**2. Traceability**
- **SRS:** MNT-01. Per your decision, only Edited-SRS IDs are used. The rules themselves come from plan §1.4.
- **Plan tasks:** M0.1 T7 and T10 (the ADR part).
- **Inherited acceptance:**
  - T7: "CI fails when `domain/` imports `@prisma/client`" and "a deliberately failing fixture test … proves each rule fires".
  - DoD: "The architecture-rule fixtures fail as expected."

**3. Scope**
- **Included**, as `.dependency-cruiser.cjs` rules (T7 says "with the §1.4 rules", which covers rules 1–4 and the layer table):
  - R1: no `@prisma/client` import outside `**/infrastructure/**` and `src/shared/infrastructure/**`.
  - R2: `domain/` must not import `application/`, `infrastructure/` or `http/`, nor `express`, `@prisma/client`, `ioredis`, `bullmq` or `@aws-sdk/*`.
  - R3: a module may import another module only through that module's `index.ts`.
  - Layer table:
    - `application/` must not import any `infrastructure/`, `express`, `@prisma/client` or SDKs.
    - `http/` must not import `infrastructure/` or `@prisma/client`.
  - Standard hygiene: `no-circular` (warn → error) and `not-to-unresolvable`.
  - R4 (raw SQL): `$queryRaw` / `$executeRaw` are allowed only in `infrastructure/**/*.pg.ts`, and each such file needs a sibling `*.mysql.md`. dependency-cruiser analyses imports, not call sites, so R4 is implemented as `tools/ci/check-raw-sql.mjs`, chained into `npm run depcruise`.
  - A self-test with fixtures for every rule.
  - `docs/adr/0001-architecture.md`.
- **Excluded:**
  - Any real module code (M0.2+).
  - Web-app boundary rules. The plan defines none for `apps/web`; not added, to avoid scope leakage.
- **Behavior after:**
  - `npm run depcruise` exits 0 on the real tree.
  - `npm run test:tools` runs the self-test, which runs the same config against `tools/depcruise-fixtures/` and asserts that each rule reports exactly its fixture violation, and that `check-raw-sql` flags its two fixtures (raw SQL in a non-`.pg.ts` file; a `.pg.ts` file without its `.mysql.md`).
- **Edge cases:**
  - An unresolved `@prisma/client` in fixtures (not installed until M0.2) must still match R1. Match on the module name, and accept `couldNotResolve`.
  - The R3 back-reference rule must allow imports within the same module.
  - `index.ts` imports across modules are allowed.
  - Fixtures are excluded from the real run, from ESLint and from typecheck.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `.dependency-cruiser.cjs` | New | Forbidden rules R1–R3 and the layer table; `options.doNotFollow` node_modules; `exclude` fixtures; TS config path | Core of the feature |
| `tools/ci/check-raw-sql.mjs` | New | Walks `apps/*/src`. Fails when `$queryRaw`/`$executeRaw` appears outside `infrastructure/**/*.pg.ts`, or when a `.pg.ts` file has no sibling `.mysql.md`. Accepts a root argument (used by the self-test). Exits 1 with `file:line` messages | R4 |
| `package.json` | Existing | `depcruise`: `depcruise apps/api/src --config .dependency-cruiser.cjs && node tools/ci/check-raw-sql.mjs apps`; dev dep `dependency-cruiser` | Entry point |
| `apps/api/src/modules/.gitkeep` | New | Keeps the target folder so depcruise has a path. Nothing yet beyond `app.ts`/`main.ts` | Rule target |
| `tools/depcruise-fixtures/**` | New (test fixture, 0 LOC) | One mini tree per rule, e.g. `r1/modules/a/domain/bad.ts` importing `@prisma/client`, `r3/modules/a/application/x.ts` importing `../../b/application/y.ts`, `r4/.../repo.ts` with `$queryRaw` | Proof that the rules fire |
| `tools/ci/depcruise-selftest.test.mjs` | New (test, 0 LOC) | `node:test`. Runs depcruise (JSON output) on each fixture and asserts the rule names; runs `check-raw-sql` on its fixtures and asserts exit 1 | T7 self-test |
| `docs/adr/0001-architecture.md` | New (docs, 0 LOC) | Records the stack (FD-3), the layer model (FD-4), rules 1–4 and how they are enforced, including the R4 script and why it is a script | T10 ADR |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `.dependency-cruiser.cjs` | New | 95 |
| `tools/ci/check-raw-sql.mjs` | New | 50 |
| `package.json` | Modified | 3 |
| `apps/api/src/modules/.gitkeep` | New | 0 |
| **Total** | | **~150** (fixtures, self-test and ADR excluded) |

**6. Implementation steps**
1. Create the fixture trees for each rule, plus a "clean" fixture that must pass.
2. Write `tools/ci/depcruise-selftest.test.mjs`. It asserts violations by rule name: `no-prisma-outside-infrastructure`, `domain-is-pure`, `module-public-api-only`, `application-no-infrastructure`, `http-no-infrastructure`, plus the raw-SQL cases. It fails because no config exists yet.
3. Write `.dependency-cruiser.cjs` and iterate until each fixture produces exactly its expected violation and the clean fixture produces none.
4. Write `tools/ci/check-raw-sql.mjs` (plain Node, no dependencies) and make its self-test cases pass.
5. Wire the `depcruise` script and add fixtures to the ESLint and tsconfig excludes.
6. Run `npm run depcruise` (exit 0 on the real tree) and `npm run test:tools` (all pass).
7. Write `docs/adr/0001-architecture.md`.

**7. Testing plan** (`node:test`, `tools/ci/depcruise-selftest.test.mjs`)
- **Successful behavior:** the clean fixture has 0 violations; the real tree has 0 violations.
- **One test per rule:** R1 (domain and application importing Prisma, each flagged), R2 (domain → application, domain → express), R3 (deep cross-module import flagged; `index.ts` import allowed; same-module import allowed), the application → infrastructure and http → infrastructure layer rules, and the two R4 raw-SQL cases.
- **Boundary:**
  - `src/shared/infrastructure/prisma.ts` importing Prisma is allowed.
  - A file named `x.pg.ts` outside `infrastructure/` is still flagged.
- **Error handling:** `check-raw-sql` with a non-existent root exits non-zero with a clear message.
- **Regression risk:** a future dependency-cruiser upgrade that changes rule semantics. The self-test catches it.

**8. Acceptance criteria**
- `npm run depcruise` exits 0 on the repository.
- Temporarily adding `import '@prisma/client'` to `apps/api/src/modules/demo/domain/x.ts` makes `npm run depcruise` exit non-zero and name rule R1 (T7 verify).
- `npm run test:tools` passes, proving that every rule (R1–R4 and the layer table) fires on its fixture.
- Fixtures are not reported by the real `depcruise`, `lint` or `typecheck` runs.

**9. Dependencies and integration**
- **Prerequisite:** S01 (root scripts, ESLint ignores, `test:tools`). S02 is not needed; the rules can run on an empty `src/modules`.
- **Contracts provided:**
  - the folder convention `apps/api/src/modules/<m>/{domain,application,infrastructure,http}/index.ts`,
  - the `*.pg.ts` + `*.mysql.md` convention, and
  - the rule names cited by later PRs.
- **Downstream:** S05 (the CI `depcruise` job); M0.2 and every API phase.
- **Parallel:** can run in parallel with S02 and S03.
- **Unresolved:** none. The R4 implementation choice (a script instead of a depcruise rule) is recorded in §10, A-3.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~208** (`.dependency-cruiser.cjs` 121, `tools/ci/check-raw-sql.mjs` 85, root `package.json` 2; fixtures, self-test and ADR excluded). Above the ~150 estimate because of the extra rules decided above (allow-list, G2–G5, infrastructure-no-http) and the extended raw-SQL forms. Implemented 2026-10-20 on branch `slice/pm0.1-s04`; founder checked (depcruise clean, test:tools 44/44), accepted the implementation choices (incl. the `raw-sql-unsafe: <reason>` syntax and the rule split) and approved 2026-10-20; merged into `main`.

**Founder decisions before implementation (2026-10-20)**
- **Add `infrastructure-no-http`:** the §1.4 layer table forbids `infrastructure/` → `http/`; this rule is added with its own fixture and self-test case.
- **One-time layer-table check:** every row of the §1.4 layer table is compared with the depcruise rules, and any other missing rule is listed below before implementation continues.
- **A-3 confirmed (raw SQL as a script):** `tools/ci/check-raw-sql.mjs` must catch every raw-SQL form — `$queryRaw`, `$executeRaw`, `$queryRawUnsafe`, `$executeRawUnsafe`, `Prisma.sql` and `Prisma.raw` — allowed only in `infrastructure/**/*.pg.ts` with a sibling `*.mysql.md`. Any `*Unsafe` call fails outright unless it carries a justification comment approved in review (SQL-injection risk). Error messages name the file and line and say how to fix it.

**Layer-table comparison (2026-10-20): plan §1.4 vs the slice's rules**

| §1.4 row | Plan says | Covered by slice rule | Gap |
|---|---|---|---|
| `domain/` must not import | Express, Prisma, Redis, SDKs, other modules' infrastructure, `application` | `domain-is-pure` (express, `@prisma/client`, `ioredis`, `bullmq`, `@aws-sdk/*`; `application`/`infrastructure`/`http`), R3 | **G1:** "SDKs" has no defined list (later phases add e.g. nodemailer, the LLM SDK, firebase-admin). |
| `domain/` may import | only `shared/domain` and `@ayoungvest/shared` | — (slice uses deny-lists) | **G2:** domain importing another module's public `index.ts` (or any other npm package) isn't blocked; the table allows only `shared/domain` + `@ayoungvest/shared`. |
| `application/` must not import | Prisma, Express, SDKs, any `infrastructure` | `application-no-infrastructure` | G1 (SDK list). |
| `application/` may import | own `domain`, `shared/application`, other modules' public API via `index.ts` | R3 | **G3:** application importing `http/` (own or shared) isn't listed as forbidden anywhere. |
| `infrastructure/` must not import | `http` | — | **Added:** `infrastructure-no-http` (founder decision above). |
| `http/` must not import | `infrastructure`, Prisma | `http-no-infrastructure` | — |
| `http/` may import | own `application`, `shared/http`, `@ayoungvest/shared` | — | **G4:** `http/` importing `domain/` directly isn't blocked (the may-list doesn't include domain). |
| Shared kernel `src/shared/{domain,application,infrastructure,http}` | same layer model (§1.5) | not stated in the slice | **G5:** whether the layer rules also apply to `src/shared/<layer>`. |

**Founder decisions on G1–G5 (2026-10-20)**
- **G1 → allow-list (D-153):** `domain/` and `application/` (in modules and in `shared/`) may import only `@ayoungvest/shared`, `zod`, internal paths and, from Node built-ins, only `node:crypto` (e.g. `randomUUID`) — no `fs`, `net`, `http`, `child_process` etc. Any addition to the allow-list needs a reason in the slice notes and the decision log. The self-test includes a fake `some-sdk` package that must be blocked without any rule change.
- **G2 + G4 → enforce:** `domain/` may not import any other module (not even its `index.ts`); `http/` may not import `domain/` directly. If `http/` needs domain types or error classes (e.g. to map errors to HTTP status codes), the module's application layer re-exports them, and `http/` imports only from application — documented in ADR 0001.
- **G3 + G5 → enforce:** add `application-no-http`; every layer rule applies to both `modules/<m>/<layer>/` and `shared/<layer>/`; `modules/<m>/<layer>` may import `shared/<layer>` only in a direction that respects the layer order (e.g. `modules/<m>/domain` may import `shared/domain` but not `shared/infrastructure`), with fixtures.

**Implementation notes (2026-10-20)**
- **Version:** dependency-cruiser 18.6.0 (2026-10-11; 18.7.0 is newer than 7 days). npm audit: 0 vulnerabilities.
- **Rules in `.dependency-cruiser.cjs`:** `no-prisma-outside-infrastructure`, `domain-imports-only-domain` (modules and shared), `domain-application-allowed-imports`, `application-no-infrastructure`, `application-no-http`, `infrastructure-no-http`, `http-no-infrastructure`, `http-no-domain`, `module-public-api-only`, `no-circular`, `not-to-unresolvable` — all `error`. The slice's planned name `domain-is-pure` is split into `domain-imports-only-domain` (internal imports) and `domain-application-allowed-imports` (packages and Node built-ins).
- **Resolution:** no `tsConfig` option (it failed to follow the `extends` path); dependency-cruiser resolves `./x.js` → `x.ts` without it. `@ayoungvest/shared` resolves through its `development` export to `packages/shared/src`. Core modules are reported without the `node:` prefix (e.g. `fs`, `crypto`), so the allow-list matches `crypto`/`node:crypto`.
- **Fixtures excluded from the real run** by scope: `npm run depcruise` cruises only `apps/api/src`; ESLint and Prettier already ignore `tools/*-fixtures/`; typecheck doesn't cover `tools/`.
- **Self-test (`npm run test:tools`, 44 tests):** 29 depcruise fixtures (each asserts its exact set of rules), the real tree has 0 violations, and 12 raw-SQL cases. Fixtures importing packages that aren't installed (`@prisma/client` until M0.2, the fake `some-sdk`) also trigger `not-to-unresolvable`; the self-test ignores that rule except in its own fixture. A domain file importing Prisma triggers both R1 and the allow-list rule (expected set of two).
- **Regression fixture added:** `domain-node-fs-promises` (`node:fs/promises` → `fs/promises`). It caught a real bug during implementation: an unescaped `.` in the allow-list pattern for unresolved relative paths let `fs/promises` through. Verified by mutation: with the loose pattern the fixture fails.
- **`*Unsafe` justification syntax:** a comment containing `raw-sql-unsafe: <reason>` on the same line or the line above (the reviewer approves the reason). `*.pg.ts` files outside `infrastructure/` are always flagged, and every `*.pg.ts` under `infrastructure/` needs its `*.mysql.md`, even without raw SQL.
- **Acceptance:** `npm run depcruise` exits 0 on the repo; adding `import '@prisma/client'` to `apps/api/src/modules/demo/domain/x.ts` makes it exit 3 naming `no-prisma-outside-infrastructure`; a `$queryRaw` in `modules/demo/application/x.ts` makes it exit 1 with `file:line` and a fix hint; lint, typecheck, format, unit tests and build all pass.
- **Change 2026-10-21 (PM0.2-S03, D-174):** `*.test.ts` files are exempt **only from the seven layer rules** (they import `vitest` and other layers); `no-circular`, `not-to-unresolvable`, `no-prisma-outside-infrastructure` and `module-public-api-only` still apply to tests, proven by four new fixtures.
- **ADR:** `docs/adr/0001-architecture.md` records the stack, the layer table as enforced, the application re-export pattern for domain types in `http/`, the allow-list rule and the raw-SQL script.

---

### PM0.1-S05 — CI pipeline

**1. Identity**
- **Feature:** a GitHub Actions workflow that runs the quality gates on every pull request and every push to `main`: install with cache, lint (with format check), typecheck, depcruise, unit (including tools tests), integration (with services), e2e and build.
- **Value:** makes MNT-01 "CI checks" real; every later phase's global DoD (§2.7) depends on these jobs.

**2. Traceability**
- **SRS:** MNT-01 (CI checks; automated tests).
- **Plan task:** M0.1 T8 (the CI part; previews are in S07).
- **Inherited acceptance:**
  - "Jobs: install (cache), lint, typecheck, depcruise, unit, integration (services: postgres, redis, minio), e2e (Playwright, after build), build, gitleaks". The gitleaks job is delivered in S06.
  - "Integration and e2e jobs may be empty-pass until M0.2/M0.3".
  - DoD: "All CI jobs pass on main".

**3. Scope**
- **Included:**
  - `.github/workflows/ci.yml`:
    - triggers `pull_request` and `push: main`,
    - `concurrency` that cancels superseded runs,
    - Node 24 via `actions/setup-node` with npm cache, and
    - an `install` job, followed by the parallel jobs `lint` (`npm run lint && npm run format:check`), `typecheck`, `depcruise`, `unit` (`npm test && npm run test:tools`) and `build` (uploads `apps/web/dist` and `apps/api/dist` as artifacts).
  - An `integration` job:
    - Services `postgres:17` and `redis:7` with health options.
    - MinIO started as a `docker run` step, because GitHub service containers cannot pass the `server /data` command, then bucket creation with `mc`.
    - Env from a CI copy of `.env.example` values.
    - Runs `npm run test:int` (empty-pass until M0.2 via `--if-present` / `--passWithNoTests`).
  - An `e2e` job (`needs: build`) that runs `npm run e2e` (empty-pass until M0.3 adds Playwright).
  - Minimal `permissions: contents: read` (least privilege).
- **Excluded:**
  - gitleaks, the `VITE_` check and audit (S06); previews (S07).
  - Lighthouse and size-limit (M0.3 / P1.14).
  - Branch protection settings. These are manual and recorded in S07.
- **Behavior after:** a PR shows the checks `lint`, `typecheck`, `depcruise`, `unit`, `integration`, `e2e` and `build`, all green on a clean tree. Any failing gate turns the PR red.
- **Edge cases:**
  - Lockfile drift: `npm ci` fails loudly.
  - Fork PRs: no secrets are needed.
  - Empty-pass jobs must print a clear "no integration tests yet (M0.2)" message instead of silently succeeding.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `.github/workflows/ci.yml` | New | All jobs above | Core of the feature |
| `package.json` | Existing | Make `test:int` and `e2e` print the "not yet" message when no workspace defines them | Clear empty-pass behavior |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `.github/workflows/ci.yml` | New | 170 |
| `package.json` | Modified | 5 |
| **Total** | | **~175** |

**6. Implementation steps**
1. Write `ci.yml`. Use a reusable setup block per job: checkout, `setup-node` with `node-version-file: .nvmrc` and `cache: npm`, then `npm ci`. Jobs are lint, typecheck, depcruise, unit and build. The `build` job runs `npm run build` and uploads the artifacts.
2. Add the `integration` job:
   - Services: postgres (`POSTGRES_DB=ayoungvest_test`, `pg_isready` health) and redis (`redis-cli ping` health).
   - A MinIO step: `docker run -d -p 9000:9000 minio/minio server /data`, wait on `/minio/health/live`, then create the buckets with `minio/mc` the same way as compose.
   - Set the env (`DATABASE_URL` → test DB, `REDIS_URL`, `S3_*`), then run `npm run test:int`.
3. Add the `e2e` job (`needs: [build]`, downloads the build artifact, runs `npm run e2e`).
4. Update the root `test:int` and `e2e` scripts so the no-op prints the M0.2/M0.3 notice.
5. Create the GitHub repository (manual, see §9), push `main`, open a test PR and confirm that all checks appear and pass.
6. Negative check: push a commit with a lint error to the test PR. `lint` must fail. Revert it.

**7. Testing plan**
- **Pipeline self-verification** (on a throwaway PR branch, not committed):
  - lint error → `lint` red,
  - type error → `typecheck` red,
  - a failing unit test → `unit` red,
  - a domain → Prisma import → `depcruise` red,
  - a broken `vite.config.ts` → `build` red.
- **Integration job:** postgres, redis and MinIO are reachable. Until M0.2 adds tests, a temporary throwaway `node -e` connectivity step verifies this once; it is not committed.
- **Regression risk:** cache-key changes or Node version drift; `.nvmrc` is the single source.

**8. Acceptance criteria**
- On a PR to `main`, the checks `lint`, `typecheck`, `depcruise`, `unit`, `integration`, `e2e` and `build` appear and pass on a clean tree.
- Each of the five negative checks in §7 turns the matching job red.
- The integration job starts PostgreSQL, Redis and MinIO successfully (job log shows healthy services and created buckets).
- All jobs pass on `main` after merge (plan DoD).

**9. Dependencies and integration**
- **Prerequisites:**
  - S02: build and unit targets exist.
  - S03: service images, ports and bucket names to mirror.
  - S04: `npm run depcruise` and `test:tools` exist.
  - *Manual:* the GitHub repository is created and `main` is pushed (you said it does not exist yet).
- **Contracts provided:** job names, which S07 uses for required status checks and which M0.2/M0.3 fill in (`test:int`, `e2e`).
- **Downstream:** S06 adds jobs to this file. S07 relies on the checks. M0.2 T13 adds `prisma migrate deploy` to `integration`. M0.3 T10 adds Playwright and size-limit.
- **Parallel:** no; it is on the critical path.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~202** (`ci.yml` 178, `tools/ci/run-if-defined.mjs` 22, root `package.json` 2). Committed on `slice/pm0.1-s05` and opened as PR #1; founder checked PR #1 (8/8 checks, no conflicts) and approved 2026-10-20; merged into `main`.

**Founder input before implementation (2026-10-20)**
- **Repository:** private GitHub repository `https://github.com/ictrobera/ayoungvest.git` (created empty by the founder); GitHub CLI installed and logged in as `ictrobera`.
- **Instructions:** add it as remote `origin`; push `main` and the slice branches; set up CI and confirm all CI jobs pass on `main`; **ask the founder before changing any GitHub settings** (branch protection etc.).
- **CI local S3:** the `integration` job mirrors the local compose setup — RustFS + AWS CLI bucket init instead of MinIO + `mc` (D-150).
- **CI verification flow (founder decision):** commit Slice 5 on `slice/pm0.1-s05`, push it and open a PR to `main` so all checks run; run the five negative checks on a separate throwaway branch/PR, deleted afterwards; merge to `main` only after founder approval, then confirm CI passes on `main`.
- **Before pushing:** check the git history and the commits being pushed for secrets and `.env` files, and report what was checked.
- **Actions minutes:** private repositories on GitHub's free plan have limited monthly Actions minutes — keep CI efficient (caching, no unnecessary runs) and report the minutes used by the first runs.

**Implementation notes (2026-10-20)**
- **Remote:** `origin` = `https://github.com/ictrobera/ayoungvest.git`; pushed `main`, `slice/pm0.1-s03`, `slice/pm0.1-s04`, `slice/pm0.1-s05` (git credentials via `gh auth setup-git`). No GitHub settings were changed.
- **Secret check before pushing the slice:** all branches' history — the only env/key-like file ever committed is `.env.example`; no AWS, GitHub, OpenAI/Anthropic-style, Slack, Resend, Google API keys or private-key blocks in any text diff (`.docx` and `package-lock.json` excluded from the pattern scan); `.env.example` holds only local placeholders; `apps/api/.env` is untracked. Note: `main`, `slice/pm0.1-s03` and `slice/pm0.1-s04` had already been pushed when this check was requested; the check covered them too.
- **Actions** pinned to commit SHAs (version rules): actions/checkout v7.0.1 (`3d3c42e…`), actions/setup-node v7.1.0 (`949feb2…`), actions/upload-artifact v7.0.2 (`cf430e0…`), actions/download-artifact v8.0.2 (`9000827…`).
- **CI local S3:** RustFS 1.0.1 via `docker run` + AWS CLI 2.37.13 bucket init (D-150), mirroring compose.
- **Empty-pass notices:** `test:int` / `e2e` call `tools/ci/run-if-defined.mjs`, which runs the script in workspaces that define it or prints "No integration tests yet (added in M0.2)." / "No end-to-end tests yet (added in M0.3)." (a small script instead of an inline `package.json` one-liner, for readability on Windows and Linux).
- **PR #1 (clean tree):** all 8 checks pass — install, lint, typecheck, depcruise, unit, build, integration (Postgres and Redis healthy, "RustFS healthy", buckets `av-public` and `av-private` listed, M0.2 notice) and e2e (M0.3 notice).
- **Negative checks (throwaway draft PR #2, one commit to save minutes):** `lint` failed on `lint-bad.ts`, `typecheck` on TS2322, `unit` on "fails on purpose", `depcruise` on `no-prisma-outside-infrastructure`, `build` on `vite.config.ts`; e2e was skipped (needs build). PR closed and branch deleted.
- **Actions minutes (first two runs):** 16 jobs, ~5.5 minutes of actual run time, **~16 billed minutes** (GitHub rounds each job up to a whole minute, so each run of 8 jobs bills ~8 minutes).

---

### PM0.1-S06 — Secret and dependency security scanning

**1. Identity**
- **Feature:** automated detection of leaked secrets and vulnerable dependencies:
  - gitleaks on every PR and push,
  - a CI gate against secret-looking `VITE_*` variable names,
  - a weekly `security.yml` with `npm audit` and a full-history gitleaks scan, and
  - Dependabot for npm and GitHub Actions.
- **Value:** SEC-02, SEC-07 and C-2 are checked by CI instead of by convention.

**2. Traceability**
- **SRS:** SEC-02 (secret scanning in CI), SEC-07 (weekly scan; CI report), C-2 (no secret keys in client code).
- **Plan tasks:** M0.1 T8 (the `gitleaks` CI job) and T9.
- **Inherited acceptance:**
  - T9: "fails if a `VITE_*` env name matches `/KEY|SECRET|TOKEN|PASSWORD/`", and `npm audit --audit-level=high` "fails on critical".
  - Tests: "a gitleaks run on a planted fake key in a fixture that is excluded from the real scan".

**3. Scope**
- **Included:**
  - `.gitleaks.toml`: extends the default rules; allow-lists `.env.example` placeholder values (`change-me`) and `tools/gitleaks-fixtures/**`.
  - A `gitleaks` job in `ci.yml` that uses the official gitleaks CLI binary (pinned version) rather than the GitHub Action. The action needs a paid licence for organization accounts; see §10, R-3.
  - A `gitleaks-selftest` step that runs gitleaks with `--no-git --source tools/gitleaks-fixtures --config .gitleaks.toml` and **a config override that removes the fixture allow-list**, and expects exit 1.
  - `tools/ci/check-vite-env.mjs`, which scans these sources and fails with each offending name and its location:
    - `.env.example` and any committed `apps/web/.env*` files,
    - `import.meta.env.VITE_*` references in `apps/web/src`, and
    - `envPrefix` / `define` in `vite.config.ts`.
  - A `vite-env` job in `ci.yml`.
  - `.github/workflows/security.yml`: weekly cron plus `workflow_dispatch`; `npm audit --audit-level=high` (the step fails on critical; high is reported); a full-history gitleaks scan; the audit JSON uploaded as an artifact (the "CI report").
  - `.github/dependabot.yml`: weekly `npm` (root, covering workspaces) and `github-actions`; grouped minor/patch updates.
- **Excluded:**
  - Bundle grep of built JS for secrets (P1.14 T5).
  - The patch-within-7-days process enforcement (operational; see §10, G-2).
  - Sentry (M0.2).
- **Behavior after:**
  - A PR that adds a real-looking AWS key turns `gitleaks` red.
  - Adding `VITE_STRIPE_SECRET=` to `.env.example` turns `vite-env` red.
  - The weekly run produces an audit report artifact.
  - Dependabot opens PRs weekly.
- **Edge cases:**
  - The `VITE_` regex is case-insensitive and also catches `VITE_API_TOKEN_URL`. That is intended: rename such variables.
  - `VITE_API_BASE_URL` passes.
  - The fixture key must never be a real credential; use a documented fake pattern that gitleaks still detects.
  - The weekly audit must not fail on moderate or low findings.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `.gitleaks.toml` | New | `[extend] useDefault = true`; `[allowlist]` paths and regexes | SEC-02 |
| `tools/ci/check-vite-env.mjs` | New | Exports `findSecretLikeViteNames(sources)` for tests; the CLI wrapper exits 1 with a report | C-2 |
| `.github/workflows/ci.yml` | Existing (S05) | Adds the `gitleaks` (+ self-test step) and `vite-env` jobs | Wires the checks |
| `.github/workflows/security.yml` | New | Weekly audit and full gitleaks scan; artifact upload | SEC-07, SEC-02 |
| `.github/dependabot.yml` | New | npm and actions, weekly | SEC-07 |
| `tools/gitleaks-fixtures/planted-key.txt` | New (fixture, 0 LOC) | A fake key that matches a default rule | Self-test |
| `tools/ci/check-vite-env.test.mjs` | New (test, 0 LOC) | `node:test` cases | Unit tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `.gitleaks.toml` | New | 20 |
| `tools/ci/check-vite-env.mjs` | New | 50 |
| `.github/workflows/ci.yml` | Modified | 35 |
| `.github/workflows/security.yml` | New | 45 |
| `.github/dependabot.yml` | New | 25 |
| **Total** | | **~175** |

**6. Implementation steps**
1. Write `tools/ci/check-vite-env.test.mjs` first (cases in §7). Then implement `check-vite-env.mjs` with no dependencies: read files, extract names with `/\bVITE_[A-Z0-9_]+\b/g`, and test them against `/KEY|SECRET|TOKEN|PASSWORD/i`.
2. Write `.gitleaks.toml`. Create the fixture and confirm locally that `gitleaks dir tools/gitleaks-fixtures` (with the allow-list removed) detects it, and that a normal `gitleaks git .` run passes.
3. Add the `gitleaks` job to `ci.yml`:
   - download the pinned gitleaks release,
   - run `gitleaks git --redact --config .gitleaks.toml` over the PR commit range,
   - then run the self-test step and invert its exit code.
4. Add the `vite-env` job (`node tools/ci/check-vite-env.mjs`).
5. Write `security.yml`:
   - `on: schedule: - cron: '0 6 * * 1'` and `workflow_dispatch`,
   - an audit job that runs `npm audit --json > audit.json` (report, never fails), then `npm audit --audit-level=critical` (gate), then uploads `audit.json`,
   - a full gitleaks job (`gitleaks git` over full history, `fetch-depth: 0`).

   (The plan text says `--audit-level=high` "fails on critical". Both readings are kept: high and above is reported, critical fails. See §10, A-4.)
6. Write `dependabot.yml`.
7. Run the negative checks on a throwaway PR branch: planted secret → red; secret-like `VITE_` name → red. Trigger `security.yml` manually once and confirm the artifact exists.

**7. Testing plan**
- **Unit (`node:test`, `check-vite-env.test.mjs`):**
  - `VITE_API_BASE_URL` passes.
  - `VITE_SECRET`, `VITE_ai_key`, `VITE_AUTH_TOKEN` and `VITE_DB_PASSWORD` each fail, with the file reported.
  - A name in `import.meta.env.VITE_X_KEY` in a `.tsx` file fails.
  - Non-VITE names (`SESSION_SECRET`) are ignored.
  - Empty input passes.
  - A missing file is skipped without crashing.
- **Self-test:** gitleaks detects the planted key in fixture mode; the real scan ignores the fixture.
- **Integration:** a manual `workflow_dispatch` of `security.yml` succeeds and uploads `audit.json`.
- **Regression risk:** a gitleaks default-rule change could stop detecting the fixture. The self-test catches it.

**8. Acceptance criteria**
- On a clean PR, `gitleaks` and `vite-env` pass.
- A throwaway commit that adds a fake AWS key pattern to `apps/api/src/x.ts` makes `gitleaks` fail.
- Adding `VITE_PAYMENT_SECRET=x` to `.env.example` makes `vite-env` fail and names the variable.
- `security.yml`, run manually, completes and publishes an `audit.json` artifact. A critical advisory (simulated by installing a known-vulnerable version on a throwaway branch) makes the audit step fail.
- Dependabot is active in repository Insights → Dependency graph → Dependabot, for npm and GitHub Actions.

**9. Dependencies and integration**
- **Prerequisites:**
  - S05 (`ci.yml` to extend).
  - S03 (`.env.example` exists for both the gitleaks allow-list and the `VITE_` scan).
  - *Manual:* Dependabot alerts and security updates enabled in the repo settings.
- **Contracts provided:**
  - the CI check names `gitleaks` and `vite-env` (required in S07),
  - the `check-vite-env.mjs` module (P1.14 T5 can extend it to bundle grep), and
  - the weekly report artifact (P1.14 T10).
- **Downstream:** S07 (required checks); P1.14 T5 and T10.
- **Parallel:** can run in parallel with S07.
- **Unresolved:** none blocking.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~321** (new files 284: `.gitleaks.toml`, `tools/ci/gitleaks-selftest.toml`, `check-vite-env.mjs`, `check-audit.mjs`, `security.yml`, `dependabot.yml`; `ci.yml` +37). Above the ~175 estimate mainly because of the exception process and issue creation (D-154). Committed on `slice/pm0.1-s06`, PR #3; founder checked PR #3 (10/10 checks, no conflicts) and approved 2026-10-20; merged into `main`.

**Founder decisions before implementation (2026-10-20)**
- **Audit threshold — fail on high and critical (D-154, supersedes A-4):** the weekly audit fails on any high or critical advisory. A failing weekly run opens (or updates) a GitHub issue labelled `security` listing the advisories.
- **Audit exception process (D-154):** a high advisory in a **dev-only** dependency with **no fix available yet** may be accepted temporarily through a documented exception: package, advisory ID, reason, and a review date at most 30 days ahead. Exceptions are reviewed weekly (listed in every weekly run); an expired exception fails the run. Critical advisories and production dependencies can't be excepted.
- **Dependabot:** weekly, npm (root, covering workspaces) and GitHub Actions; `cooldown` 7 days (matches the version rule; security updates aren't delayed); minor/patch grouped, **major updates as separate PRs, never grouped**; open-PR limits 5 for npm and 3 for Actions (saves CI minutes); Dependabot PRs follow the normal rule — CI must pass and the founder approves; **no auto-merge**.
- **GitHub settings:** after the slice is merged, enable only "Dependabot alerts" and "Dependabot security updates" via the GitHub API, show the founder the API responses, record date/settings/method here, and tell the founder where to check them (Settings → Code security).
- **Negative tests on a throwaway branch:** install a known-vulnerable package with `--ignore-scripts`, never imported or run (lockfile only); confirm the audit gate fails on a **high** advisory and on a **critical** one; test gitleaks with an obviously fake secret matching a known pattern (never a real key); delete the branch afterwards, confirm nothing reached `main`, and report the package, version and advisory used.

**Implementation notes (2026-10-20)**
- **gitleaks 8.30.1** (2026-03-21): official CLI binary, download verified against the release SHA-256 (`551f6fc8…` linux_x64). PR/push runs scan the new commit range (`base..HEAD`; full history when there is no base); the weekly run scans the full history.
- **Allow-lists (`.gitleaks.toml`):** `tools/gitleaks-fixtures/` (self-test only) and the `change-me` placeholder in `.env.example`. The local Docker values (D-151) aren't flagged by the default rules, so they need no allow-list. Self-test config `tools/ci/gitleaks-selftest.toml` = default rules without allow-lists; the fixture's fake AWS key and fake GitHub token must both be detected.
- **`check-vite-env.mjs`:** extracts names case-insensitively (`/VITE_[A-Za-z0-9_]+/g`, so `VITE_ai_key` is caught — the slice's `[A-Z0-9_]` regex would have missed it) and flags `/KEY|SECRET|TOKEN|PASSWORD/i`. Sources: `.env.example`, `apps/web/.env*`, `apps/web/vite.config.ts`, `apps/web/src/**`.
- **Audit exceptions file:** `.github/audit-exceptions.json` — a JSON array of `{ "package", "advisory" (GHSA id), "reason", "reviewBy" (YYYY-MM-DD, ≤ 30 days ahead) }`; empty now. Gate logic in `tools/ci/check-audit.mjs` (13 unit tests): high/critical fail; an exception is valid only for a high advisory in a dev-only dependency (absent from `npm audit --omit=dev`) with no fix, a reason and a review date within 30 days; expired exceptions fail; unused exceptions are listed for removal; every weekly run lists the accepted exceptions (weekly review).
- **Security issue:** the workflow creates the `security` label if missing and opens or comments on the open issue "Weekly security audit failed".
- **Dependabot:** npm (root, covers workspaces) and GitHub Actions, weekly on Mondays, `cooldown.default-days: 7`, `open-pull-requests-limit` 5 / 3, minor+patch grouped (majors separate), no auto-merge. Docker images in `docker-compose.yml` aren't covered (not in scope).
- **PR #3 (clean):** all 10 CI checks pass, incl. `gitleaks` ("gitleaks.tar.gz: OK", no leaks, self-test detected 2 fake keys) and `vite-env`.
- **Negative checks (throwaway draft PR #4, branch `ci-negative-check-s06`, never merged):** `gitleaks` and `gitleaks-history` failed on `aws-access-token` in `apps/api/src/x.ts` (obviously fake key `AKIAZZZZ…`); `vite-env` failed naming `.env.example:47 VITE_PAYMENT_SECRET`; the audit gate failed on **lodash 4.17.20** (high: GHSA-35jh-r3h4-6jhm, GHSA-r5fr-rjxr-66jc) and **minimist 0.0.8** (critical: GHSA-xvch-5gv4-984h), both installed as devDependencies with `--ignore-scripts` and never imported; it opened issue #5 "Weekly security audit failed" (label `security`) and uploaded `audit-report`. `security.yml` ran on that PR through a temporary `pull_request` trigger (only in the throwaway commit). PR #4 closed and branch deleted; issue #5 closed with an explanation; `origin/main` unchanged (`f97a1fa`) — no x.ts, no `VITE_PAYMENT_SECRET`, no lodash; `minimist` 1.2.8 on main is a pre-existing, patched transitive dev dependency.
- **Actions minutes (S06 runs):** 22 jobs, ~7.2 min actual, **~24 billed**. Running total ≈ 48 billed minutes. Weekly cost from now on: ~2 billed minutes per security run.
- **Correction (2026-10-21, D-165, branch `slice/pm0.1-s06-followup`):** the S06 `.env.example` allow-list (`paths` + `regexes`) made gitleaks skip **the whole file**: gitleaks applies `paths` allow-lists before scanning, even with `condition = "AND"` (verified: a fake AWS key added to `.env.example` was not reported with the S06 config). Fixed: value exceptions are regex-only and narrow — `^change-me$` (target: secret) and render.yaml env-name lines `^\s*-\s*key:\s*[A-Z][A-Z0-9_]*\s*(#.*)?$` (target: line); the fixture folder is the only path entry. New CI step "Self-test (project config still scans .env.example and render.yaml)" copies the fake-key fixture to files named `.env.example` and `render.yaml` and requires gitleaks to report both (it fails against the old S06 config on `.env.example`). **Rescan:** all 16 commits of `main` (`c151758`) with the corrected config → no leaks; the only `.env.example` version (`1120f05`) scanned directly → no leaks. Nothing was missed while the file was skipped. PR #12: 10/10 checks, both self-tests passed in CI; founder approved 2026-10-21; merged into `main`.
- **Inline `gitleaks:allow` exceptions (D-167, founder 2026-10-21):** every exception is listed below; CI fails if a new marker has no reason comment next to it. Enforced by `tools/ci/check-gitleaks-allow.mjs` (step in the CI `gitleaks` job; 8 unit tests in `test:tools`): a marker passes only with ≥ 3 words of reason after it on the same line or in a comment on the line directly above; `docs/`, Markdown, `node_modules` and `dist` are skipped. The table (file, line, reason) is kept up to date by hand in the same PR that adds or moves a marker. PR #15: 10/10 checks; founder approved 2026-10-21; merged into `main`.

  | File | Line | Reason |
  |---|---|---|
  | `apps/api/src/main.process.test.ts` | 70 | Deliberately random fake `SESSION_SECRET` used only to prove config values never appear in output (PM0.2-S01). |
  | `apps/api/src/config/env.test.ts` | 158 | Fake Resend API key used only to test that config requires the key when `MAIL_PROVIDER=resend` (PM0.2-S10; line moved by PP1.14-S00b). |
  | `apps/api/src/config/env.test.ts` | 53 | Fake Resend API key in the hosted-environment fixture; production needs Resend (PP1.14-S00b, D-592). |
  | `apps/api/src/config/env.test.ts` | 54 | Fake Sentry DSN in the hosted-environment fixture; production needs one (PP1.14-S00b, D-592). |
  | `apps/api/src/config/env.test.ts` | 147 | Fake Resend API key used only to test that Resend needs no SMTP settings (PP1.14-S00b, D-592). |
  | `apps/api/src/shared/infrastructure/mailer.test.ts` | 10 | Fake Resend API key used only to prove the key never appears in error messages (PM0.2-S10). |
  | `apps/api/src/config/preview.test.ts` | 7 | Fake live `SESSION_SECRET` used only to prove preview mode replaces it (PM0.2-S12; reason in the comment above). |
  | `apps/api/src/config/preview.test.ts` | 8 | Fake live `RATE_LIMIT_PEPPER` used only to prove preview mode replaces it (PM0.2-S12). |

  **`.gitleaksignore` fingerprint exceptions (D-195):** each entry pins one commit, file, rule and line, and has its reason in the file.

  | Fingerprint (commit:file:rule:line) | Reason |
  |---|---|
  | `e3b67a2271623aa696fe6dab2127f139d0d9d4c8:apps/api/src/config/preview.test.ts:generic-api-key:24` | Invented Resend key in the fake "live env" used only to prove preview mode drops it (PM0.2-S12); later replaced by `fake-live-resend-key-for-test`. |
  | `35e8bdebcff14c65d022019a712ab0a1ebdfd543:docs/IMPLEMENTATION_PLAN.md:generic-api-key:3942` | False positive (D-249, PR #59): the plain phrase "in-house auth, S3-compatible storage" read as a keyword plus a key; no secret. |
  | `12210212370d95ac742fb41286cfc8cf3df34b30:docs/product/srs-change-proposals.md:generic-api-key:209` | False positive (D-249, PR #59): the plain phrase "in-house auth, S3-compatible storage" read as a keyword plus a key; no secret. |
  | `7bda2ff8a9f7465e97c496fcf5794b297a0c24bd:.gitleaksignore:generic-api-key:10` | False positive (D-250, PR #59): the D-249 phrase quoted again in the ignore-file comment; no secret. |
  | `7bda2ff8a9f7465e97c496fcf5794b297a0c24bd:docs/slices/M0.1/PHASE_M0.1_SLICES.md:generic-api-key:847` | False positive (D-250, PR #59): the D-249 phrase quoted again in this table; no secret. |
  | `7bda2ff8a9f7465e97c496fcf5794b297a0c24bd:docs/slices/M0.1/PHASE_M0.1_SLICES.md:generic-api-key:848` | False positive (D-250, PR #59): the D-249 phrase quoted again in this table; no secret. |
  | `7bda2ff8a9f7465e97c496fcf5794b297a0c24bd:docs/IMPLEMENTATION_PLAN.md:generic-api-key:3983` | False positive (D-250, PR #59): the D-249 phrase quoted again in the D-249 decision-log row; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:.gitleaksignore:generic-api-key:10` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:docs/slices/M0.1/PHASE_M0.1_SLICES.md:generic-api-key:847` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:docs/slices/M0.1/PHASE_M0.1_SLICES.md:generic-api-key:848` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:docs/product/srs-change-proposals.md:generic-api-key:209` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:docs/IMPLEMENTATION_PLAN.md:generic-api-key:3946` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `890a05b59461fbf27643ba7371ba341a7ef67f44:docs/IMPLEMENTATION_PLAN.md:generic-api-key:3983` | False positive (D-259): the PR #59 squash commit repeats a line already accepted under D-249/D-250; no secret. |
  | `f2a7a8fb928cfc3bece3ae725f84a36d2297e632:apps/api/src/config/preview.test.ts:generic-api-key:38` | Invented `PSEUDONYM_SECRET` in the fake "live env" used only to prove preview mode drops it (P1.12 PR #95, D-563); the line carries `gitleaks:allow`. |
  | `2bbb457ddecff79c5faa3dc29122afbf38538f2e:tools/ci/check-build-secrets.test.mjs:generic-api-key:29` | Invented Resend key in the fake environment of the build-secret check's test (PP1.14-S02, D-603); later replaced by `fake-resend-key-for-tests`. |
  | `2bbb457ddecff79c5faa3dc29122afbf38538f2e:tools/ci/check-build-secrets.test.mjs:generic-api-key:37` | The same invented key in the same test's expected result (PP1.14-S02, D-603); replaced likewise. |
  | `ecb5f0864111ad78704b9914f3276672d313fd74:apps/api/src/config/preview.test.ts:generic-api-key:38` | The D-563 line under its first commit, PP1.12-S01 (D-695): merged slice branches are kept and the full-history scan reads every branch; not a real credential. |

- **Follow-up (founder, 2026-10-20 — later small PR or slice, not now):** add Dependabot updates for the Docker images in `docker-compose.yml` (postgres, redis, rustfs, aws-cli, mailpit) with the same 7-day cooldown and no auto-merge.
- **After merge (2026-10-20):** CI on `main` (`4902fd4`) passed 10/10 (run 39517447065). Manual `workflow_dispatch` of `security.yml` on `main` (run 39517649098) passed: audit "no unexcepted high or critical advisories", full-history gitleaks "10 commits scanned, no leaks found", artifact `audit-report` uploaded (90-day retention).
- **GitHub settings changed (founder-approved, 2026-10-20, via GitHub REST API with `gh api`):** only these two —
  - **Dependabot alerts:** before `GET /repos/ictrobera/ayoungvest/vulnerability-alerts` → 404 (off); `PUT` → 204; after `GET` → 204 (on).
  - **Dependabot security updates:** before `GET /repos/ictrobera/ayoungvest/automated-security-fixes` → `{"enabled":false,"paused":false}`; `PUT` → 204; after → `{"enabled":true,"paused":false}`.
  - Visible in GitHub: repository **Settings → Code security (Advanced Security) → Dependabot**.

---

### PM0.1-S07 — PR workflow and preview deployments (Render + Vercel)

**1. Identity**
- **Feature:** every change goes through a pull request that uses a standard template, and every PR gets:
  - a Vercel preview URL for `apps/web`, and
  - a Render PR-preview URL for `apps/api` (`/api/v1/health`).
- **Value:** completes MNT-01 ("every change goes through a pull request and preview deployment"). As you decided, the hosting choice is the plan's D-2 default: Render + Vercel.

**2. Traceability**
- **SRS:** MNT-01 (pull request and preview deployment).
- **Plan task:** M0.1 T8 (the preview part; D-2 assumed approved as Render + Vercel).
- **Inherited acceptance:**
  - T8: "opening a PR shows all checks and a preview URL".
  - DoD: "A PR gets preview deployments."

**3. Scope**
- **Included:**
  - `.github/pull_request_template.md` (requirement IDs, test evidence, new-dependency justification per the §1.2 rule, migration notes, screenshots for UI, slice ID).
  - `render.yaml` (Blueprint) defining the `ayoungvest-api` web service:
    - Node runtime, `rootDir` = repo root,
    - build `npm ci && npm run build -w @ayoungvest/shared -w @ayoungvest/api`,
    - start `npm run start -w @ayoungvest/api`,
    - health check path `/api/v1/health`,
    - `previews.generation: automatic`, and
    - region `frankfurt` (EU, per D-1's proposed default).
  - `apps/web/vercel.json`:
    - framework `vite`,
    - install and build commands that build shared first (`cd ../.. && npm ci`, then `npm run build -w @ayoungvest/shared -w @ayoungvest/web`),
    - output `dist`, and
    - SPA fallback rewrite to `/index.html`.
  - Manual setup steps recorded in `docs/runbooks/local-dev.md` (or a new short section "Previews and branch protection"):
    - connect the GitHub repo to Vercel (root `apps/web`) and Render (Blueprint),
    - enable branch protection on `main` with required checks from S05 and S06 and PR required before merge.
- **Excluded:**
  - The `/api/*` rewrite from Vercel to the API (§1.6). It is not needed until the web app calls the API (M0.3/P1.1).
  - Worker service (M0.2), managed Postgres and Redis on Render (M0.2 / P1.14 staging), production domains, Cloudflare R2 and secrets in hosting dashboards.
- **Behavior after:** opening a PR produces GitHub checks plus a Vercel bot comment with a preview URL and a Render preview URL. `GET <render-preview>/api/v1/health` → 200 `{"data":{"status":"ok"}}`, and the Vercel preview shows the placeholder.
- **Edge cases:**
  - Monorepo install on Vercel: building from `apps/web` root must still install workspaces; use the root install command.
  - Render free-tier cold start: the health check grace period is configured.
  - Previews must not receive production secrets. None exist yet; document this in the runbook.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `.github/pull_request_template.md` | New (docs, 0 LOC) | PR checklist | MNT-01 PR workflow |
| `render.yaml` | New | API service with PR previews | API previews |
| `apps/web/vercel.json` | New | Monorepo-aware build and SPA rewrite | Web previews |
| `docs/runbooks/local-dev.md` | Existing (S03) | Adds a "Previews and branch protection" section (docs, 0 LOC) | Records the manual setup |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `render.yaml` | New | 30 |
| `apps/web/vercel.json` | New | 15 |
| `apps/api/src/main.ts` | Modified (bind `0.0.0.0` for Render if needed) | 3 |
| `.github/pull_request_template.md` | New | 0 (docs) |
| **Total** | | **~50** |

**6. Implementation steps**
1. Write `.github/pull_request_template.md`.
2. Write `render.yaml` as described above. Confirm `main.ts` listens on `process.env.PORT` on host `0.0.0.0`.
3. Write `apps/web/vercel.json` as described above.
4. **Manual:**
   - In Vercel, import the GitHub repo with root directory `apps/web`.
   - In Render, create a Blueprint from `render.yaml` and enable PR previews.
   - In GitHub, add branch protection on `main`: require a PR, and require the checks `lint`, `typecheck`, `depcruise`, `unit`, `integration`, `e2e`, `build`, `gitleaks` and `vite-env`.
5. Open a test PR and confirm both preview URLs and the health response.
6. Document the setup in the runbook section.

**7. Testing plan**
- **Integration (manual, recorded in the PR):**
  - The Render preview health endpoint returns 200 with the expected JSON.
  - The Vercel preview renders the placeholder, and a deep link (`/anything`) also serves `index.html`.
  - A direct push to `main` is rejected by branch protection.
  - A PR with a failing required check cannot be merged.
- **Config validation:** `render.yaml` passes the Render Blueprint validation in the dashboard; `vercel.json` passes schema validation (`vercel build` locally, optional).
- **Regression risk:** changes to the build order in S02 scripts can break preview builds. The CI `build` job mirrors the same commands.

**8. Acceptance criteria**
- A new PR shows all required checks and two preview links (Vercel web, Render API).
- `curl <render-preview>/api/v1/health` → 200 `{"data":{"status":"ok"}}`.
- The Vercel preview shows the placeholder page.
- Branch protection blocks direct pushes to `main` and merges with red checks.
- The PR template appears when a PR is opened.

**9. Dependencies and integration**
- **Prerequisites:**
  - S02 (`build` and `start` scripts, `PORT` handling).
  - S05 (check names). S06 is needed only for its two required check names; branch protection can be updated after S06.
  - *Manual:* a GitHub repo, a Vercel account and a Render account (M0.4 T2).
- **Contracts provided:** preview URLs per PR; required-check list on `main`.
- **Downstream:** M0.3 DoD ("deployed to the preview"); M0.2 adds the worker service and env to `render.yaml`; P1.14 staging.
- **Parallel:** can run in parallel with S06.
- **Unresolved:** D-2 is assumed approved (Render + Vercel), as you decided. If the founder later picks Railway, only `render.yaml` changes.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: **~24** (`render.yaml` 15, `apps/web/vercel.json` 8; PR template and runbook are docs). `apps/api/src/main.ts` unchanged: `listen(port)` already binds `0.0.0.0` and `[::]` (checked locally). Committed on `slice/pm0.1-s07` (PR #8, 10/10 checks); founder approved 2026-10-20; merged into `main`. Render preview proof follows the founder's Blueprint setup.

**Facts checked before implementation (2026-10-20)**
- GitHub: `GET repos/ictrobera/ayoungvest/branches/main/protection` and `/rulesets` → 403 "Upgrade to GitHub Pro or make this repository public to enable this feature." (read-only check, nothing changed).
- Vercel Hobby: "restricts users to non-commercial, personal use only" (vercel.com/docs/plans/hobby); Pro $20/user/month with a free trial.
- Render: free web services support service (PR) previews; previews bill at the base service's rate; free instances spin down after 15 min idle (~1 min cold start); 750 free instance hours per workspace per month, shared (render.com/docs/free, render.com/docs/service-previews). Blueprint fields: `plan: free`, `region: frankfurt`, `previews.generation: automatic`, `healthCheckPath`, `autoDeployTrigger` (render.com/docs/blueprint-spec).

**Founder decisions (2026-10-20)**
- **Branch protection deferred (D-155):** working rule = branch per slice, PR, all checks green, founder approval before merge; no direct pushes to `main` except the agreed docs commit bundled with a slice merge. Revisit before a second developer/contractor gets write access: upgrade to GitHub Pro/Team and enable protection via the API (PR required, the 10 checks required, no force push or deletion).
- **Web previews deferred (D-156):** D-2 (Vercel) unchanged; `apps/web/vercel.json` kept in the repo, unused for now. Revisit before M0.3's Edge Middleware needs a real Vercel deployment or before showing previews to testers/partners; verify on the free Pro trial, then subscribe to Pro.
- **Render free plan, Frankfurt (D-157):** previews use synthetic or seed data only, never real user data, no production secrets; runbook notes that previews are disposable (Render free databases, if used, may expire or have limits). Show the founder the Render pricing/terms checked and the exact dashboard steps (sign-up, GitHub access limited to the `ayoungvest` repository only, create the Blueprint, enable PR previews).

**Implementation notes (2026-10-20)**
- **`render.yaml`:** `ayoungvest-api`, `runtime: node`, `plan: free`, `region: frankfurt`, build `npm ci && npm run build -w @ayoungvest/shared -w @ayoungvest/api`, start `npm run start -w @ayoungvest/api`, `healthCheckPath: /api/v1/health`, `previews.generation: automatic`, and **`autoDeployTrigger: checksPass`** (my choice: `main` deploys only after the GitHub checks pass). Node version comes from `.nvmrc` (24). No health-check grace-period field exists in the Blueprint spec, so the cold-start edge case is handled by Render's defaults and documented in the runbook.
- **`apps/web/vercel.json`:** framework `vite`, install `cd ../.. && npm ci`, build `cd ../.. && npm run build -w @ayoungvest/shared -w @ayoungvest/web`, output `dist`, SPA rewrite to `/index.html`; valid JSON; unused until D-156's trigger.
- **PR template:** slice ID, requirement IDs, test evidence, new dependencies (exact version, publish date, justification), migrations, checklist (CI green, decisions recorded, no secrets/real data, Ethiopia assumptions, founder approval).
- **Runbook:** new section 7 "Previews and branch protection" with the Render setup steps (GitHub app limited to `ictrobera/ayoungvest`), preview data rules and Render free limits (Postgres expires after 30 days + 14-day grace, 1 GB, one per workspace; Key Value not persisted; not for production), and the deferred Vercel and branch-protection items with their triggers.
- **Sequence:** PR for S07 → founder approval and merge → founder creates the Blueprint from `main` → a throwaway PR proves the Render preview and its health URL.
- **Dependabot first PRs (D-158):** #6 (@types/node 26.6.5) and #7 (TypeScript 7.0.2) conflicted with the S01/S02 pins; founder decision: close both and add `ignore` rules for TypeScript majors and @types/node majors (each with reason and removal trigger in `.github/dependabot.yml`); both triggers added to the new "Revisit triggers" list under the §13.4 decision log.
- **Follow-up requested (founder, 2026-10-20 — tiny next PR):** skip the heavy CI jobs (`integration`, `e2e`, `build`) for docs-only changes (paths under `docs/**` and `*.md`), while `gitleaks` still runs on everything; report the expected monthly Actions minutes including Dependabot.
- **Follow-up implemented (PR #9, branch `slice/pm0.1-s07-followup`):** the `install` job detects whether anything outside `docs/**` and `*.md` changed (PR `base..HEAD` or the pushed range; all jobs run when there is no usable base) and exposes `code`; `build`, `integration` and `e2e` run only when `code == 'true'`. `gitleaks`, `vite-env`, `lint` (incl. format check), `typecheck`, `depcruise` and `unit` always run. Detection logic tested locally (docs only / README / `.md` inside an app → skip; code + docs or a workflow change → run). Detection lives in `install` (no extra job), so code changes don't pay for an additional job.
- **Measured job times (full run on `main`, 2026-10-20):** integration 74 s, lint 22 s, typecheck 18 s, build 17 s, install 15 s, unit 14 s, e2e 13 s, depcruise 10 s, gitleaks 5 s, vite-env 5 s → **3.2 min actual** per full CI run (11 min if every job is rounded up to a whole minute); docs-only run ≈ 1.5 min actual (8 rounded); weekly security run ≈ 0.3 min actual (2 rounded). GitHub Free includes **2,000 minutes/month** for private repositories (docs.github.com, Actions billing); the docs page doesn't state per-job rounding, so both bases are shown.
- **Expected monthly Actions minutes (estimate, incl. Dependabot):** assumptions — own work ~8 PRs/month × ~3 full runs (PR, a fix push, main after merge) = 24 full runs + ~4 docs-only runs; Dependabot ~10 PRs/month (weekly npm minor/patch group ≈ 4, Actions group ≈ 2, separate majors ≈ 3, security updates ≈ 1) × ~3 full runs (PR, a rebase, main after merge) = 30 full runs; weekly security ≈ 4.3 runs. **Total ≈ 180 min/month on actual run time, ≈ 635 min/month if each job is rounded up** — about 9–32 % of the 2,000 included minutes. Dependabot is roughly half of it; if minutes get tight, the biggest levers are a monthly Dependabot schedule, closing unwanted Dependabot PRs quickly, or merging the small jobs. Exact usage: GitHub → Settings → Billing and licensing → Usage (the API needs the `user` scope: `gh auth refresh -h github.com -s user`).
- **Docs-only proof:** throwaway draft PR #10 (docs-only change, based on the follow-up branch) skipped `build`, `integration` and `e2e`; `gitleaks`, `vite-env`, `lint`, `typecheck`, `depcruise` and `unit` passed; log "Code changed: false". PR #9 itself (changes `ci.yml`) correctly ran all 10 jobs. PR #10 closed, branch deleted.
- **Founder decisions on the follow-up (2026-10-20):** approved and merged PR #9; follow-up branches are named `slice/<slice-id>-followup` (D-159); Dependabot stays weekly; plan with the rounded estimate and, if monthly usage goes over 60 % of the free minutes, switch Dependabot to monthly and tell the founder (D-160). Merged branches `slice/pm0.1-s06` and `slice/pm0.1-s07` deleted locally and on GitHub.
- **Render setup (founder, 2026-10-20):** `ayoungvest-api` deployed from the Blueprint (free, Frankfurt, Blueprint-managed) at <https://ayoungvest-api.onrender.com>; `/api/v1/health` returns `{"data":{"status":"ok"}}`; PR Previews set to Automatic.
- **Render preview proof (2026-10-21, throwaway draft PR #11, branch `render-preview-check`, README-only change, never merged):** Render created a GitHub deployment "render-preview-check - ayoungvest-api PR #11" → state `success`, URL <https://ayoungvest-api-pr-11.onrender.com>; `GET /api/v1/health` → **200** `{"data":{"status":"ok"}}` (0.47 s, already warm); `/api/v1/unknown` → 404 (default until M0.2). The PR's CI showed the docs-only skip working (`build`, `integration`, `e2e` skipped; all others passed). After closing PR #11 and deleting its branch, the deployment turned `inactive` and the preview URL returned 404 (preview removed). Production service <https://ayoungvest-api.onrender.com/api/v1/health> → 200.
- **S07 acceptance summary:** PR checks shown ✓ (10 CI checks + Dependabot config check); Render API preview link per PR ✓ and its health 200 ✓; Vercel web preview **deferred (D-156)**; branch protection **deferred (D-155)**, working rule in force; PR template ✓ in the repo (`.github/pull_request_template.md`; GitHub pre-fills it when a PR is opened in the web UI — PRs in this session were created with explicit bodies following the same sections). **Slice 7 complete** apart from the two recorded deferrals.

---

## 5. Slice dependency graph

```
PM0.1-S01 (toolchain)
   ├──▶ PM0.1-S02 (app skeletons) ──┬──▶ PM0.1-S03 (docker + env + runbook)
   │                                │            │
   └──▶ PM0.1-S04 (arch rules) ─────┼────────────┤
                                    ▼            ▼
                              PM0.1-S05 (CI pipeline)  ◀── needs S02, S03, S04
                                    │
                         ┌──────────┴──────────┐
                         ▼                     ▼
              PM0.1-S06 (security scans)   PM0.1-S07 (PR + previews)
```

**Dependency list:**
- S01: none
- S02: S01
- S03: S01 (compose and env); S02 (runbook full-flow check only)
- S04: S01
- S05: S02, S03, S04
- S06: S05, S03
- S07: S02, S05 (S06 only for its required-check names)

There are no circular dependencies.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07.

**Parallel windows:**

| Window | Slices that can run in parallel | Condition |
|---|---|---|
| After S01 | S02, S04, and the compose/env part of S03 | S03's runbook check waits for S02 |
| After S05 | S06, S07 | S07's branch protection adds S06's check names once S06 merges |

**Critical path:** S01 → S02 → S05 → S07.

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs (Edited SRS):**

| Requirement | Part | Slice(s) |
|---|---|---|
| MNT-01 | TypeScript (strict) | S01, S02 |
| MNT-01 | Linting | S01 (config), S05 (CI gate) |
| MNT-01 | Formatting | S01 (config), S05 (CI gate) |
| MNT-01 | Core logic has automated tests | S01 (runner), S02 (first tests), S05 (CI unit/integration/e2e jobs) |
| MNT-01 | Every change goes through a pull request | S07 (template, branch protection) |
| MNT-01 | Preview deployment | S07 |
| MNT-01 | Documented components | Not in M0.1; see G-1 |
| MNT-01 | Architecture guardrails (plan §1.4, T7) | S04 |
| SEC-02 | Secret scanning in CI | S06 |
| SEC-02 | Secrets only in server env (`.env.example`, `.gitignore`) | S01, S03 |
| SEC-07 | Weekly dependency scan, CI report | S06 |
| SEC-07 | Critical patched within 7 days | S06 (detection); process in G-2 |
| C-2 | No secret keys in client code (`VITE_` check) | S06 |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| M0.1 T1: git, workspaces, `.gitignore` | S01 |
| M0.1 T2: tsconfig, ESLint, Prettier, scripts | S01 |
| M0.1 T3: `packages/shared`, exports, both apps import it | S01 (package), S02 (imports verified) |
| M0.1 T4: API skeleton + health | S02 |
| M0.1 T5: web skeleton | S02 |
| M0.1 T6: docker-compose + `minio-init` | S03 |
| M0.1 T7: dependency-cruiser + fixtures | S04 |
| M0.1 T8: CI workflow | S05 (jobs), S06 (gitleaks job), S07 (previews) |
| M0.1 T9: security workflow, Dependabot, gitleaks, `VITE_` check | S06 |
| M0.1 T10: ADR + local-dev runbook | S04 (ADR), S03 (runbook), S07 (runbook previews section) |

**Plan DoD items:**

| Plan DoD item | Verified in |
|---|---|
| Fresh clone + `npm ci` + `docker compose up -d` + `npm run dev` serves both apps | S03 acceptance |
| All CI jobs pass on main | S05 + S06 acceptance |
| A PR gets preview deployments | S07 acceptance |
| Architecture-rule fixtures fail as expected | S04 acceptance |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Root scripts: `dev`, `build`, `lint`, `format:check`, `typecheck`, `test`, `test:int`, `test:tools`, `e2e`, `depcruise`, `db:migrate`, `db:seed` (workspace delegation with `--if-present`) | S01 | All slices, CI, M0.2 (`db:*`, `test:int`), M0.3 (`e2e`) |
| `@ayoungvest/shared` package with `exports` conditions (`types`/`development` → `src`, `default` → `dist`) | S01 | S02, M0.2, M0.3 and every later phase |
| `createApp()` in `apps/api/src/app.ts` (no args in M0.1; becomes `createApp(container)` in M0.2) | S02 | S02 tests; M0.2 T12 harness |
| `apps/api` `start` on `$PORT`; `apps/web` `build` → `dist/` | S02 | S07 (Render/Vercel), S05 (build job) |
| Health response `GET /api/v1/health → 200 {data:{status:'ok'}}` (M0.2 adds the DB/Redis ping and version) | S02 | S07 health check; M0.2 health module |
| Local services: `postgres:5432` (`ayoungvest`, `ayoungvest_test`), `redis:6379`, `minio:9000/9001` (`av-public` public-read, `av-private`), `mailpit:1025/8025` | S03 | S05 integration job, M0.2 T5–T9 |
| `.env.example` variable names | S03 | M0.2 `env.ts`, S05 CI env, S06 `VITE_` check |
| Module folder convention `apps/api/src/modules/<m>/{domain,application,infrastructure,http}` + `index.ts`; the `*.pg.ts` + `*.mysql.md` raw-SQL convention | S04 | Every API phase |
| CI job names (`lint`, `typecheck`, `depcruise`, `unit`, `integration`, `e2e`, `build`, `gitleaks`, `vite-env`) | S05, S06 | S07 branch protection; M0.2 T13 and M0.3 T10 extend the jobs |
| PR template fields (requirement IDs, slice ID, test evidence, new-dependency justification) | S07 | Every later PR |

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Justification |
|---|---|---|---|
| S01 | ~220 | Below | A toolchain is config-heavy and code-light. Merging it with S02 (~430) would combine two distinct verifiable capabilities ("the toolchain works" vs "the apps run") and make a lint or config failure harder to isolate. |
| S02 | ~210 | Below | Two minimal skeletons. The plan says they are deliberately replaced in M0.2/M0.3, so adding code to reach 300 would be waste. |
| S03 | ~135 | Below | Infrastructure declaration only. It is independent of the apps and could be verified alone. |
| S04 | ~150 | Below | The rules and the raw-SQL script are compact. The fixtures and self-test (excluded from the count) make up most of the work. |
| S05 | ~175 | Below | One workflow file. Merging with S06 (~350) would combine the MNT-01 quality gates with the SEC-02/SEC-07 security scanning, two separately verifiable features with different triggers (per-PR vs weekly). |
| S06 | ~175 | Below | Security scanning only. |
| S07 | ~50 | Below | Mostly hosting configuration plus manual dashboard setup; preview deployment is its own observable result. |
| **Total** | **~1,115** | | All 7 slices are below the target range. This is a property of a tooling phase, not padding or over-splitting. No slice exceeds 500 LOC. |

**If you prefer fewer, larger slices:** S01+S02 (~430) and S05+S06 (~350) are the two merges that would land inside the target range, at the cost of the one-feature rule. This document keeps them separate. Say if you want them merged.

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: the target phase is M0.1.
- D-b: the authoritative SRS is the Edited SRS.
- D-c: preview hosting assumes D-2 = Render + Vercel.
- D-d: traceability uses only Edited-SRS IDs. PORT-01 is not cited; the guardrails trace to MNT-01 and plan T7.
- D-e: no GitHub repository exists yet. Creating it is a manual prerequisite of S05.
- D-f: the output goes to `docs/slices/M0.1/`, and slice IDs use the `PM0.1-Sxx` format.

**Assumptions (plan-consistent; please confirm or correct):**
- **A-1:** M0.1 uses Vitest with default settings (no config file), so M0.2 still creates `apps/api/vitest.config.ts` and `vitest.integration.config.ts` as its file table says.
- **A-2:** `apps/api/src/app.ts` (`createApp()`) is created in M0.1, one phase earlier than the plan's table shows, so that the health endpoint can be tested with Supertest. M0.2 extends it rather than creating it. **Confirmed 2026-10-20 (D-148).**
- **A-3:** plan §1.4 rule 4 (raw SQL only in `*.pg.ts` with a sibling `*.mysql.md`) cannot be expressed as a dependency-cruiser rule, which only sees imports. It is implemented as `tools/ci/check-raw-sql.mjs`, chained into `npm run depcruise`. **Confirmed 2026-10-20**, extended to all raw-SQL forms and `*Unsafe` justification comments (see the PM0.1-S04 decisions).
- ~~**A-4:** the plan's "`npm audit --audit-level=high` (fails on critical)" is read as: report high and above, and fail only on critical.~~ **Superseded 2026-10-20 by D-154:** fail on high and critical, with a dev-only, no-fix, ≤30-day exception process.
- **A-5:** proposed dev dependencies not named in plan §1.2: `eslint-plugin-import-x`, `eslint-plugin-i18next`, `eslint-config-prettier`, `typescript-eslint`, `tsx`, `supertest`, and possibly `concurrently`. Each needs the one-line PR justification (§1.2 rule). **Confirmed 2026-10-20:** all of these, including `concurrently`, are adopted (see the S01/S02 implementation notes).
- **A-6:** the Render region is Frankfurt (EU), following D-1's proposed default "EU-region hosting".

**Risks:**
- **R-1:** GitHub Actions service containers cannot pass a command to MinIO. Mitigation: start MinIO with a `docker run` step (S05).
- **R-2:** dependency-cruiser on an unresolved `@prisma/client` (not installed until M0.2). Mitigation: match on the module name and test it in the S04 self-test.
- **R-3:** `gitleaks/gitleaks-action` requires a licence key for GitHub organization accounts. Mitigation: use the pinned gitleaks CLI binary.
- **R-4:** the Vercel monorepo build must install from the repo root. Mitigation: explicit `installCommand` in `vercel.json`; the CI `build` job mirrors it.
- **R-5:** Windows developers: line endings (`.editorconfig` LF + `.gitattributes` [proposed, +1 line]) and Docker Desktop must be installed.

**Gaps (known, not silently dropped):**
- **G-1:** the MNT-01 "documented components" part is not delivered in M0.1. There are no components yet. The natural home is M0.3 (design system), which the plan does not state explicitly. Flag this for the M0.3 decomposition.
- **G-2:** the SEC-07 "critical vulnerabilities are patched within 7 days" part is an operational commitment. M0.1 delivers detection (weekly audit, Dependabot). Enforcement or evidence is in P1.14 T10 per the plan matrix.
- **G-3:** the Edited SRS still describes Supabase (§2.1, SI-01–SI-04, C-1, SEC-01). The plan's FD-3/FD-4 override it. This does not block M0.1, but the SRS should be updated (the plan's "Action for the founder").

**Unresolved questions:** none block M0.1. A-1 to A-6 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase M0.1 requirement mapped to at least one slice | Yes: MNT-01, SEC-02, SEC-07 and C-2 are mapped (§7). Two sub-parts are gaps with an owner: MNT-01 "documented components" (G-1) and the SEC-07 7-day process (G-2). |
| Every plan task T1–T10 mapped | Yes (§7) |
| Every plan DoD item verified by a slice acceptance criterion | Yes (§7) |
| Each slice implements exactly one cohesive feature | Yes: toolchain / app skeletons / local infrastructure / architecture rules / CI / security scanning / PR + previews |
| Each slice has a clear scope boundary (included and excluded) | Yes, in §3 of each slice |
| Production LOC excludes tests, fixtures and docs | Yes (§2 methodology) |
| Exceptions to 300–500 justified, not inflated | Yes (§9) |
| File paths: no existing code; all paths marked New or as created by an earlier slice | Yes |
| Dependencies form a valid order with no cycles | Yes (§5, §6) |
| No slice relies on unimplemented functionality | Yes. Manual prerequisites (GitHub repo, Vercel/Render accounts, Docker, Node 24) are listed explicitly. |
| Tests and acceptance criteria verify observable behavior | Yes |
| No scope leakage into M0.2/M0.3 | Yes. Only `app.ts` moves earlier (A-2), and it is flagged. |
