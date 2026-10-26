# Handoff — 2026-10-26

## Current slice

**M0.3-S10 (interim landing)** on `slice/pm0.3-s10`: built and committed locally (D-207), **not pushed** (PR freeze, D-206). Goes into the batch PR on/after 2026-10-30 00:35 UTC (D-208) with body-parser/Express (+ "Fixes #40"), `serialize-javascript` 7.1.4, the Playwright container, Dependabot monthly and the name corrections; then close #50 and #29. S09 merged (#49, `dc5267b`).

**M0.3-S11 (component docs and dev gallery)** on `slice/pm0.3-s11` (stacked on S10): built and committed locally (D-209), not pushed. **M0.3 is complete** once S10/S11 land in the batch PR. Next: **M0.4, starting with PM0.4-S00** (SRS gap analysis and design-tool vetting, docs only); read `docs/product/design-references.md` and `docs/product/entrepreneurial-ux-context.md` first.

- **PR freeze until 2026-11-01 (D-206):** CI minutes ~80% used. Build and commit slices locally; **open no PRs unless the founder asks**. After 2026-10-30, batch: body-parser + `serialize-javascript` 7.1.3 override (one PR, "Fixes #40"), the Playwright container, the name corrections, and this branch's Dependabot-monthly change and docs.
- **Network note:** `gh` may resolve `api.github.com` to an unreachable address from this machine; curl to `140.82.121.6` works.

- **PWA kill switch:** `PWA_KILL_SWITCH=true` at build time ships a self-unregistering service worker (`docs/runbooks/deploy.md` §9). Lighthouse CI waits for the hosting decision (D-205).

- **M0.4 inputs (D-203):** `docs/product/design-references.md` and `docs/product/entrepreneurial-ux-context.md` (Proposed). **Read both at the start of M0.4 and in every P1 UI slice.** M0.4 starts with PM0.4-S00 (SRS gap analysis and design-tool vetting, docs only); then S44–S52.

- **Playwright container PR (D-202):** prepared on the local branch `ci/playwright-container` (CI change + the "M0.3 bundle follow-up" name corrections). **Open it on or after 2026-10-30 00:35 UTC** (image digest `sha256:47b510dd…b8ea` built 2026-10-23), show the e2e time before/after, ask before merging.

- **Merged on 2026-10-26:** M0.3-S06 (#43, `760188b`), Dependabot #39 (`c8b40db`), S05 PR A (#41) and PR B (#42), all founder-approved.
- **Bundle:** first load 193 kB of 250 kB; analysis and options in the S06 notes (founder asked for a report only, no changes yet).
- **Merged on 2026-10-25:** M0.3-S03 (#37, `84d486e`, founder-approved), and all of M0.2: S10 PR A (#33), S10 PR B (#34), S11 (#35), S12 (#36, `026328b`).
- **Live:** `/api/v1/health` 200 with `db: ok`, `redis: ok`.

## Open items (parked by the founder, 2026-10-25)

- **TRUST_PROXY (D-196):** "TRUST_PROXY=1 is wrong on Render (xffCount 3); must be fixed before any real users and no later than P1.14." **Planned fix (founder, 2026-10-26, replaces "TRUST_PROXY=3"):** the web proxy adds a secret header; the API trusts the proxy's visitor-IP header only when the secret is present, and otherwise uses Render's chain with a freshly measured hop count (see `docs/hosting/web-hosting-comparison.md`).
  - The finding is on the local branch `slice/pm0.2-s12-trustproxy`, kept and **unpushed**.
  - **Timing (D-200):** fix after the web proxy is live; deadline unchanged: before any real users, regardless of hosting.
  - **Interacts with S07 (risk R-1):** the planned Vercel `/api/*` proxy adds a hop in front of Render, so the right count may differ for requests from the web app. Verify the count again once the proxy is live, before fixing the value.
- **Migrations log line:** confirm `migrations applied` with `0000_init` in the first post-merge deploy (about 21:51–21:53 UTC on 2026-10-25), and that there are no `outbox poll failed` warnings.
- **Render dashboard check:** confirm `ayoungvest-db` and `ayoungvest-redis` are in Frankfurt and Key Value is set to `noeviction`.
- **Free Postgres:**
  - created **2026-10-25**; **expires 2026-11-24** (30 days), then deleted 14 days later;
  - **remind the founder on 2026-11-17**: tracked in issue [#38](https://github.com/ictrobera/ayoungvest/issues/38) (founder's choice; GitHub emailed when it was created but sends no automatic reminder on the date);
  - recreate steps are in `docs/runbooks/deploy.md`; D-178 covers the paid-database trigger before real users.
- **body-parser:** upgrade due on or after **2026-10-29** (D-183); `inflate: false` stays. **Do not touch Dependabot PR #29** before then.
  - The upgrade PR's description must contain **"Fixes #40"** (founder, 2026-10-26), so the weekly-audit issue #40 closes on merge.
  - #40 is commented with the D-183 link and stays open until then.

## Next steps

1. PM0.4-S00 (docs only): send its questions; build and commit locally (no PR until asked). On/after 2026-10-30 00:35 UTC: the batch PR (D-208). Then M0.4 starting with PM0.4-S00. On/after 2026-10-30 00:35 UTC: the Playwright container PR.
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
