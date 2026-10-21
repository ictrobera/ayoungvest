# Handoff — 2026-10-21

## Current slice

**PM0.2-S06 — Background job runtime and worker process** on branch `slice/pm0.2-s06`. Implementation is complete; the PR is open and waits for the founder's approval.

`main` is at `e62decc` (M0.2-S01 to S05 merged). Merged branches are deleted automatically after each confirmed merge (D-171).

## Done in S06 (details: `docs/slices/M0.2/PHASE_M0.2_SLICES.md` → PM0.2-S06 notes)

- Decision **D-178**: Render has no free background workers ($7/month minimum). S06 adds a `WORKER_MODE` switch (`separate` default, `in-process` lets the API run the job workers); S12 decides the hosted setup. Jobs must be idempotent; important jobs go through the outbox. Revisit trigger: paid worker and persistent Redis before any real users.
- bullmq 6.3.14 and ioredis 6.0.0; `JobQueue` port, BullMQ adapter, `JobRegistry`, `startJobWorkers`, `src/worker.ts`, `start:worker`, `dev` runs API and worker.
- `npm run dev` fix on Windows: `concurrently --raw` (tsx watch hangs with a piped stdin).

## What's left in S06

1. Founder approval of the PR (after 10/10 CI checks and Render preview health are confirmed).
2. After approval: merge, confirm CI on `main` and live health, delete the branch.

## Next slice

**PM0.2-S07 — Health check with dependency status and module registration.**

## Useful context

- Working rules (also in memory): ask, don't assume; save every founder answer to the slice notes / decision log (§13.4) immediately; version rules (stable, > 7 days old, exact pins, compatible; D-177 exception); one branch per slice; founder approval before every merge; Render previews copy env from the live service (D-162/D-164).
- Decision log last ID: **D-178**. M0.4 legal list last item: **PM0.4-S43**.
- Local services: `npm run infra:up` (containers stop when Docker Desktop restarts); local env: `cp .env.example apps/api/.env`.
- `npm audit signatures` for the whole tree failed locally twice with network resets (ECONNRESET); retry when the network is stable.
