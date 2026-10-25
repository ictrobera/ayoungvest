# Handoff — 2026-10-25

## Current slice

M0.2's last slice, S12, is waiting for the founder's explicit approval. `main` is at `c3d6ccd`: S10 PR A (#33, `bf2d480`), S10 PR B (#34, `db73c5c`) and S11 (#35, `c3d6ccd`) were merged on 2026-10-25 under the founder's pre-approvals.

## Waiting

- **S12 (Render deployment)** is on `slice/pm0.2-s12`, rebased onto `main`. Its PR needs **explicit approval**, because it creates Render resources (D-181).
- **After S12 merges (founder):**
  1. one test request for the TRUST_PROXY check (`deploy.md` §6);
  2. record the free Postgres creation and expiry dates;
  3. confirm in the dashboard that `ayoungvest-db` and `ayoungvest-redis` exist in Frankfurt, with Key Value set to `noeviction`.
- **M0.3-S03 (i18n)** is a local WIP commit on `slice/pm0.3-s03` (`8e6b508`).
  - Still to do: lint, unit tests, Playwright, screenshots, LOC, notes, then the PR.
  - Ask the founder before merging (public text, D-192/D-194).
- **body-parser** upgrade is due on or after **2026-10-29** (D-183); `inflate: false` stays. **Do not touch Dependabot PR #29** before then.

## Next steps

1. Get the founder's decision on the S12 PR. Then confirm CI on `main` and live `/api/v1/health/live`, and run the post-merge founder checks.
2. Finish M0.3-S03: rebase it onto `main` and continue the remaining checks.

## Useful context

- **Working rules (also in memory):**
  - ask, don't assume;
  - save every founder answer to the slice notes and the decision log (§13.4) right away;
  - version rules: stable, more than 7 days old, exact pins, compatible; D-177 exception;
  - one branch per slice; founder approval before every merge (except standing pre-approvals);
  - Render previews copy env from the live service (D-162/D-164);
  - every `gitleaks:allow` marker needs a reason and a row in the PM0.1-S06 table (D-167).
- **IDs:** decision log on `main` ends at **D-192** (D-193/D-194 are on the S03 branch). M0.4 legal list ends at **PM0.4-S43**.
- **Local setup:**
  - services: `npm run infra:up` (rebuilt 2026-10-25 after Docker Desktop's data was wiped);
  - local env: `cp .env.example apps/api/.env`.
