# Handoff — 2026-10-21

## Current slice

M0.2 is in its last slices. `main` is at `9154306` (S01–S09 merged, plus prep PRs #22, #25 and security PR #26).

## Waiting

- **S10 (email)**: built and split into `slice/pm0.2-s10a` (PR A, ~410 LOC) and `slice/pm0.2-s10b` (PR B, ~212 LOC), both local. Open them only after upgrading nodemailer to the newest eligible fixed version (≥ 10.1.4) on/after **2026-10-25 12:00 UTC** (D-185). Pre-approved under D-186: merge A then B if CI 10/10, preview healthy and audit = body-parser only.
- **S11 (rate limiting)**: built on `slice/pm0.2-s11` (based on s10b), all checks pass locally; rebase onto `main` after S10 and open the PR then. Prep PR #28 (`RATE_LIMIT_PEPPER`, generateValue) merged as `fde2f0c`. **Pre-approved:** after S10 A and B merge, rebase S11 onto `main` and merge if CI 10/10, preview healthy, audit = body-parser only; send a summary.
- **body-parser** upgrade due on/after **2026-10-29** (D-183); `inflate: false` stays.

## Founder instructions (2026-10-24)

- Wait until **2026-10-25 12:00 UTC**, then continue as planned: nodemailer upgrade → S10 PR A → PR B → S11 (pre-approved) → S12 (explicit approval).
- **Do not touch Dependabot PR #29** (body-parser 2.4.0) before **2026-10-29**.
- Privacy fix PR #30 merged (`dc0c137`, live 2026-10-24 12:28 UTC); affected log lines gone by 2026-10-31 12:28 UTC (D-191).

## Next steps

1. After 2026-10-25 12:00 UTC: upgrade nodemailer in s10a (and rebase s10b, s11), run all checks, open PR A, then PR B; merge per D-186; confirm CI on `main` and live `/api/v1/health/live`.
2. Rebase S11 on `main`, open its PR, merge under the founder's pre-approval if the conditions hold; send a summary.
3. **S12 (Render deployment)** is built on `slice/pm0.2-s12` (based on s11): rebase onto `main` after S11 merges, open the PR and ask for explicit approval (it creates Render resources, D-181). After merge: founder's TRUST_PROXY test request, record the free Postgres expiry date, confirm resources in the dashboard. Also tell the founder: request logs before S12 contained full client IPs (fixed in S12).

## Useful context

- Working rules (also in memory): ask, don't assume; save every founder answer to the slice notes / decision log (§13.4) immediately; version rules (stable, > 7 days old, exact pins, compatible; D-177 exception); one branch per slice; founder approval before every merge; Render previews copy env from the live service (D-162/D-164).
- Decision log last ID: **D-190**. M0.4 legal list last item: **PM0.4-S43**.
- Local services: `npm run infra:up` (containers stop when Docker Desktop restarts); local env: `cp .env.example apps/api/.env`.
- `npm audit signatures` for the whole tree failed locally twice with network resets (ECONNRESET); retry when the network is stable.
