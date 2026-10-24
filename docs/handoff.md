# Handoff — 2026-10-21

## Current slice

**PM0.2-S08 — Transactional outbox** on branch `slice/pm0.2-s08`. Implementation is complete; PR open, waiting for CI, the Render preview and the founder's approval.

`main` is at `cc29877` (M0.2-S01 to S07 merged, plus prep PR #22).

## Done in S08 (details: `docs/slices/M0.2/PHASE_M0.2_SLICES.md` → PM0.2-S08 notes)

- D-180: dispatcher runs where the job workers run; multiple dispatchers allowed (leases); retries `min(2^attempts s, 10 min)` ±20 %; dead letters logged at warn with count; read-only `outbox:status`; requeue command and admin dead-letter metric are P1.2 tasks.
- S06/S07 leftovers fixed: throttled schedule-retry warning; `redis.ts` comment.

## Next steps

1. Founder approval of the S08 PR; then merge, confirm CI on `main` and live `/api/v1/health/live`, delete the branch.
2. Then PM0.2-S09 — Object storage.

## Useful context

- Working rules (also in memory): ask, don't assume; save every founder answer to the slice notes / decision log (§13.4) immediately; version rules (stable, > 7 days old, exact pins, compatible; D-177 exception); one branch per slice; founder approval before every merge; Render previews copy env from the live service (D-162/D-164).
- Decision log last ID: **D-180**. M0.4 legal list last item: **PM0.4-S43**.
- Local services: `npm run infra:up` (containers stop when Docker Desktop restarts); local env: `cp .env.example apps/api/.env`.
- `npm audit signatures` for the whole tree failed locally twice with network resets (ECONNRESET); retry when the network is stable.
