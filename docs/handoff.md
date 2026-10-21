# Handoff — 2026-10-21

## Current slice

**PM0.2-S05 — Persistence foundation and integration test harness** (Prisma 7, PostgreSQL), on branch `slice/pm0.2-s05`. Implementation is complete; the PR is open and waiting for the founder's approval. Nothing is merged into `main` yet.

`main` is at `a27627b` (M0.2-S01 to S04 merged). Merged branches are deleted automatically after each confirmed merge (D-171).

## Done in S05 (details: `docs/slices/M0.2/PHASE_M0.2_SLICES.md` → PM0.2-S05 notes)

- Decisions: **D-175** (in-house UUIDv7), **D-176** (Prisma 7 setup), **D-177** (standing exception to the 7-day rule for official patch releases that fix high/critical advisories; first use: prisma 7.10.1).
- Prisma **7.10.1** (prisma, @prisma/client, @prisma/adapter-pg), publisher and provenance checked; `npm audit` 0 vulnerabilities.
- Schema, `0000_init` migration, `newId()`, `Clock`, `Tx`/`TransactionRunner`, `prisma.ts`, container wiring, `db:*` scripts, integration harness and tests, CI `integration` job (`db:deploy` → `db:drift` → `test:int`), depcruise R1 for the generated client, raw-SQL check skips test code, ADR 0001 MySQL adapter-swap note.
- All local checks pass, including `test:int` (4/4) and drift checks. Actual LOC ~200 production.

## What's left in S05

1. Founder approval of the PR (after 10/10 CI checks and Render preview health are confirmed).
2. After approval: merge, confirm CI on `main` and live health, delete the branch.

## Next slice

**PM0.2-S06 — Background job runtime and worker process.**

## Useful context

- Working rules (also in memory): ask, don't assume; save every founder answer to the slice notes / decision log (§13.4) immediately; version rules (stable, > 7 days old, exact pins, compatible; D-177 exception); one branch per slice; founder approval before every merge; Render previews copy env from the live service (D-162/D-164).
- Decision log last ID: **D-177**. M0.4 legal list last item: **PM0.4-S43**.
- Local services: `npm run infra:up` (containers stop when Docker Desktop restarts); local env: `cp .env.example apps/api/.env`.
- `npm audit signatures` for the whole tree failed locally twice with network resets (ECONNRESET); retry when the network is stable.
