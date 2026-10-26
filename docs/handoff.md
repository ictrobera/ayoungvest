# Handoff — 2026-10-25

## Current slice

**M0.3-S05 (app navigation and layouts)**: built (founder decisions D-197); split into two PRs (D-198).

- **PR A** (`slice/pm0.3-s05a`, ~241 LOC): routes, nav config, theme toggle, skip link, strings, react-router 8.4.0.
- **PR B** (`slice/pm0.3-s05b`, on top of A): nav components, layouts, temporary `/__layouts` test page, E2E tests, screenshots.
- Each needs the founder's approval before merging. The original combined branch `slice/pm0.3-s05` is local only; delete it once both PRs are merged.

- **Merged on 2026-10-25:** M0.3-S03 (#37, `84d486e`, founder-approved), and all of M0.2: S10 PR A (#33), S10 PR B (#34), S11 (#35), S12 (#36, `026328b`).
- **Live:** `/api/v1/health` 200 with `db: ok`, `redis: ok`.

## Open items (parked by the founder, 2026-10-25)

- **TRUST_PROXY (D-196):** "TRUST_PROXY=1 is wrong on Render (xffCount 3); planned fix is TRUST_PROXY=3 in one PR plus verification via the existing request log; must be fixed before any real users and no later than P1.14."
  - The finding is on the local branch `slice/pm0.2-s12-trustproxy`, kept and **unpushed**.
- **Migrations log line:** confirm `migrations applied` with `0000_init` in the first post-merge deploy (about 21:51–21:53 UTC on 2026-10-25), and that there are no `outbox poll failed` warnings.
- **Render dashboard check:** confirm `ayoungvest-db` and `ayoungvest-redis` are in Frankfurt and Key Value is set to `noeviction`.
- **Free Postgres:**
  - created **2026-10-25**; **expires 2026-11-24** (30 days), then deleted 14 days later;
  - **remind the founder on 2026-11-17**: tracked in issue [#38](https://github.com/ictrobera/ayoungvest/issues/38) (founder's choice; GitHub emailed when it was created but sends no automatic reminder on the date);
  - recreate steps are in `docs/runbooks/deploy.md`; D-178 covers the paid-database trigger before real users.
- **body-parser:** upgrade due on or after **2026-10-29** (D-183); `inflate: false` stays. **Do not touch Dependabot PR #29** before then.
  - The upgrade PR's description must contain **"Fixes #40"** (founder, 2026-10-26), so the weekly-audit issue #40 closes on merge.
  - #40 is commented with the D-183 link and stays open until then.
- **Dependabot #39** (10 minor/patch updates): leave it until S05 PR B merges, then review it under the 7-day rule and tell the founder which updates are eligible.

## Next steps

1. M0.3-S05: wait for the founder's answers to the clarifying questions, record them in the S05 notes and the decision log, then build it. Recommended order: S05 → S06 → S07 → S08 → S04 → S09 → S10 → S11.
2. Pick up the open items above when the founder asks, and send the Postgres reminder on 2026-11-17 (issue #38).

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
