# Handoff — 2026-10-25

## Current slice

**M0.3-S03 (i18n)** on `slice/pm0.3-s03`. M0.2 is complete: S10 PR A (#33), S10 PR B (#34), S11 (#35) and S12 (#36, `026328b`) were merged on 2026-10-25. Live: `/api/v1/health` 200 with `db: ok`, `redis: ok`.

## Open items (parked by the founder, 2026-10-25)

- **TRUST_PROXY (D-196):** "TRUST_PROXY=1 is wrong on Render (xffCount 3); planned fix is TRUST_PROXY=3 in one PR plus verification via the existing request log; must be fixed before any real users and no later than P1.14."
  - The finding is on the local branch `slice/pm0.2-s12-trustproxy`, kept and **unpushed**.
- **Migrations log line:** confirm `migrations applied` with `0000_init` in the first post-merge deploy (about 21:51–21:53 UTC on 2026-10-25), and that there are no `outbox poll failed` warnings.
- **Render dashboard check:** confirm `ayoungvest-db` and `ayoungvest-redis` are in Frankfurt and Key Value is set to `noeviction`.
- **Free Postgres:**
  - created **2026-10-25**; **expires 2026-11-24** (30 days), then deleted 14 days later;
  - **remind the founder on 2026-11-17**;
  - recreate steps are in `docs/runbooks/deploy.md`; D-178 covers the paid-database trigger before real users.
- **body-parser:** upgrade due on or after **2026-10-29** (D-183); `inflate: false` stays. **Do not touch Dependabot PR #29** before then.

## Next steps

1. Finish M0.3-S03: lint, typecheck, unit, Playwright, screenshots, notes, PR. **Ask the founder before merging** (public text, D-192/D-194).
2. Then pick up the open items above when the founder asks, and send the Postgres reminder on 2026-11-17.

## Useful context

- **Working rules (also in memory):**
  - ask, don't assume;
  - save every founder answer to the slice notes and the decision log (§13.4) right away;
  - version rules: stable, more than 7 days old, exact pins, compatible; D-177 exception;
  - one branch per slice; founder approval before every merge (except standing pre-approvals);
  - `gitleaks:allow` markers need a reason; `.gitleaksignore` entries go by fingerprint (D-167, D-195).
- **IDs:** decision log ends at **D-196**; D-193/D-194 are on the S03 branch. M0.4 legal list ends at **PM0.4-S43**.
- **Local setup:**
  - services: `npm run infra:up` (Docker Desktop has stopped on its own twice; restart it if needed);
  - local env: `cp .env.example apps/api/.env`;
  - a checksum-verified gitleaks 8.30.1 is in the session scratchpad (never in the repo).
