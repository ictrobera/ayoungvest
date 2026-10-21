# Handoff — 2026-10-21

## Current slice

**PM0.2-S05 — Persistence foundation and integration test harness** (Prisma 7, PostgreSQL), on branch `slice/pm0.2-s05` (work-in-progress commit, pushed as a branch only — no PR yet, nothing merged into `main`).

`main` is at `a27627b` (M0.2-S01 to S04 merged; CI green; live Render service `https://ayoungvest-api.onrender.com/api/v1/health` returns 200). Merged branches are deleted automatically after each confirmed merge (D-171).

## Done in S05 (details: `docs/slices/M0.2/PHASE_M0.2_SLICES.md` → PM0.2-S05 notes)

- Decisions recorded: **D-175** (in-house UUIDv7 with `node:crypto`, `uuid` test-only) and **D-176** (Prisma 7 setup: adapter-pg, generated client in `apps/api/src/generated/prisma`, `prisma.config.ts`, R1 extended).
- Prisma 7.10.0 schema with `OutboxEvent`; migration `prisma/migrations/0000_init` created and applied to the local dev DB; no drift (migrations-only test DB vs schema → "No difference detected").
- `newId()`, `Clock`, `Tx`/`TransactionRunner`, `prisma.ts`, container wiring, `db:*` scripts, `scripts/with-test-db.mjs`, integration harness + test (4 passing against `ayoungvest_test`), CI `integration` job (`db:deploy` → `db:drift` → `test:int`), depcruise R1 for the generated client, raw-SQL check skips test code.
- All local checks pass: lint, typecheck, format, unit (118 + 1 skipped), test:tools (83), depcruise, build, test:int.

## What's left in S05

1. **Resolve the audit finding (blocking, see open question 1).**
2. Add the MySQL adapter-swap note to ADR 0001 (PORT-01) per D-176.
3. Record actual LOC in the S05 notes.
4. Open the PR, confirm 10/10 CI checks (integration job now applies migrations, checks drift and runs real DB tests) and the Render preview health, then ask the founder for approval; merge, confirm CI on `main` and live health, delete the branch.

## Open questions for the founder

1. **Prisma 7.10.0 has 4 high `npm audit` advisories** in its CLI's dependencies (`deepmerge-ts` GHSA-ggr8-5vv4-36mx; `mysql2` GHSA-3f6p-5ww8-9rcr and GHSA-rgwj-5xj2-c3m3). They're fixed in **prisma 7.10.1**, published 2026-10-15T19:25Z, which passes the 7-day version rule on **2026-10-22T19:25Z**. The weekly audit gate (D-154) fails on high advisories and can't except them because a fix exists. Options:
   - **(a) Wait** and upgrade prisma, @prisma/client and @prisma/adapter-pg to 7.10.1 on/after 2026-10-22T19:25Z (no rule change) — recommended if a one-day wait is fine;
   - (b) take 7.10.1 now as a recorded security exception to the 7-day rule;
   - (c) keep 7.10.0 and accept a failing weekly audit until then.
2. None other open. (The `user` scope for Actions billing won't be granted — the founder checks usage monthly; I only flag high run counts.)

## Next exact step

In a new session, on branch `slice/pm0.2-s05` with Docker Desktop running:

1. Ask the founder open question 1 (unless already answered).
2. If (a) and it's after 2026-10-22T19:25Z: `npm install @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1 -w @ayoungvest/api` and `npm install -D prisma@7.10.1 -w @ayoungvest/api`, confirm `npm audit` shows 0 high, then rerun `npm run db:generate -w @ayoungvest/api`, lint, typecheck, test, test:tools, depcruise, build and `npm run test:int`.
3. Continue with "What's left" items 2–4.

## Useful context

- Working rules (also in memory): ask, don't assume; save every founder answer to the slice notes / decision log (§13.4) immediately; version rules (stable, > 7 days old, exact pins, compatible); one branch per slice `slice/<slice-id>` (follow-ups `slice/<slice-id>-followup`, prep work `slice/<slice-id>-<purpose>`); founder approval before every merge; Render previews copy env from the live service (D-162/D-164).
- Decision log last ID: **D-176**. M0.4 legal list last item: **PM0.4-S43**.
- Local services: `docker compose up -d --wait`; local env: `cp .env.example apps/api/.env`.
