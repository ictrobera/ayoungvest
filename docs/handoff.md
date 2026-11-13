# Handoff — 2026-11-07

## Security incidents

- **2026-11-07: Render database password exposed in a screenshot.** The founder noticed that a screenshot showed the live Postgres password (`ayoungvest-db`). External connections to the database are blocked, so it could only be used from inside Render; no misuse is known. **Response:** credential rotation in the Render dashboard by the founder, in this order: (1) create a new default credential; (2) the API gets `DATABASE_URL` through `fromDatabase: ayoungvest-db` (`connectionString`) in `render.yaml`, not a hand-entered value, and no GitHub secret or variable holds it, so the API follows the new default after a redeploy; (3) redeploy `ayoungvest-api` and confirm `GET /api/v1/health` shows `db: ok` with the new credential; (4) only then delete the old credential. No password or URL was shared in chat or committed. **Timeline (UTC; times are when the founder reported a step or Claude ran a check):** 16:52 the founder reported step 1 done, a new default credential (`databes_av`); step 2, the founder confirmed `DATABASE_URL` is linked and "Blueprint managed" (no values opened); 17:04 the founder reported step 3 done (Deploy latest commit, Live); Claude's health check: `db: ok`, `redis: ok` on `ba00e39`; 17:14 Claude's checks: health `db: ok`, `GET /auth/session` 200, `GET /legal/current` 200. **Correction (later on 2026-11-07):** Claude wrongly closed this incident, reporting the old credential as deleted and "no longer listed" without having verified either. The founder then checked Credential Rotation: `databes_av` (default) has **0 open connections**; the old, exposed `ayoungvest` credential **still exists with 1 open connection**; the founder had **not** deleted it. The manual deploy ran after the new credential was created, yet the API evidently still connects with the old one. A healthy health check does not show which credential is in use. Render's docs: links to the connection string take the new default only at the next Blueprint sync, so the redeploy alone kept the old URL. **18:13 UTC:** the founder ran a manual Blueprint sync; it listed only the `DATABASE_URL` update for `ayoungvest-api`, and the founder approved it. The founder then reported: the deploy after the sync is Live, and Credential Rotation showed `databes_av` (default) with 1 open connection and `ayoungvest` with 0; then the founder deleted the old `ayoungvest` credential at about 23:25 Asia/Yekaterinburg (UTC+5), about 18:25 UTC by the founder's estimate (Render's docs: the original user is not fully removed, its login is revoked). **Claude's checks after the founder reported the deletion:** 18:23 UTC, `GET /api/v1/health` 200, `db: ok`, `redis: ok`, version `ba00e39`, `GET /legal/current` 200 (a database read), `GET /auth/session` 200; 18:37 UTC, health again `db: ok`, `redis: ok` on `ba00e39` and `GET /legal/current` 200. **Status: closed** (18:37 UTC, confirmed by the founder): the API works after the old credential was removed, and the founder saw its connection move to `databes_av` before deleting. Claude did not see the dashboard or Render's logs; the per-user connection counts are the founder's observation. **Follow-up:** screenshots of the Render dashboard are checked for credentials before sharing; reports state only steps the founder confirmed or Claude verified.

## Current slice

**Merged and live:** M0.4, P1.1, P1.2, P1.3, P1.4 (#67), P1.5 (#68, `9cefaa9`; live, health checked 2026-11-10). **P1.6 (projects)** is starting on `slice/pp1.6-s01` (D-295, D-296: S01 split in two; 9 slices so far). **S01**–**S15** (all of P1.6) are committed on stacked branches up to `slice/pp1.6-s15` (D-297 to D-317; 11 slices so far, D-296, D-299, D-302). Notes: `docs/slices/P1.6/PHASE_P1.6_SLICES.md`; last decision **D-360**. The founder writes "aac" for "approve and commit".

- **P1.6 merged** (#69, `d98d03a`, D-320); deployed and live (D-338). The 15 merged `slice/pp1.6-*` branches still exist (deleting them was blocked by the auto-mode check; ask the founder). **P1.7 (teams)** started (D-321: sizing as P1.6; A-1, A-2, A-5, A-9 confirmed; A-10 changed to exact email or own connections). **S01** (D-322), **S02** (D-325), **S03** (D-326) **S04** (D-327), **S05** (D-329), **S06** (D-331) and **S07** (D-332) committed on stacked branches up to `slice/pp1.7-s07`; **the P1.7 API is complete**. **S08** (web join flow, team page with requests, D-333) committed. **S09** (D-335), **S10** (D-336) and **S11** (D-337) committed: **P1.7 complete in code** (11 slices, stacked up to `slice/pp1.7-s11`). **P1.6 live** (D-338). **P1.7 merged** (#70, `fa607d1`, D-341); CI on main passed (run 43125427265, all jobs); deployed and live (D-343, `fa607d1`). **P1.8 started** on `slice/pp1.8-s01` (stacked on P1.7; D-339: sizing as before, A-1–A-8 confirmed). S01 split (D-340): S01 categories, limits, contracts, mention and link helpers; S02 migration and rules. S01 committed (D-342); S02 committed (D-344); S03 (posts API) committed (D-346, 715 lines, over the limit by the founder's choice); S04 committed (D-348); S05 (project updates) committed (D-350); S06 committed (D-351); S07 (comments) and S08 (likes) committed (D-353, D-354); S09 (home feed) committed (D-357); S10 (activity, mention suggestions) committed (D-358); S11 (empty-feed picks, built fresh) committed (D-359); S12 (featured projects) committed (D-360): **the P1.8 API is complete**; next the web slices (plan S06 composer and post card, then S07–S09; read `docs/product/*` first). API slices aim at ~300 by estimate (D-353). Estimate API slices about half again higher (two overruns). **Open:** the failed manual redeploy of `fa607d1` (D-344: founder to check the log lines; proposal to stop manual deploys after merges); deleting merged P1.6/P1.7 branches (unanswered). Counsel review list: publish dialog IP line (D-315) and the invite NDA tip (D-336). Web split: D-334. E2E locally: `PW_CHANNEL=chrome npx playwright test`; the machine can run low on memory (a background run was stopped once). P1.12 must decide drafts without an admin on account deletion (D-331). Notes: `docs/slices/P1.7/PHASE_P1.7_SLICES.md`.
- **CI:** #58 merged (D-242); runs take about 11 job-minutes. Later: the `allowScripts` warning (D-242).
- **Working copies:** `D:/ayoung_wt/` (the session scratchpad is gone). Ask before merging every PR; no force-push.
- **Machine (rebuilt 2026-10-31):** tools live in `D:\DevTools` (Git, node, gh, npm-cache, Docker); Docker data in `D:\DockerData\DockerDesktopWSL`, with the old `D:\DockerData\docker_data.vhdx` kept untouched. Docker needs `UseContainerdSnapshotter: true` to see its images. `core.autocrlf` is false in this repo because the repo uses LF.
- **End of day:** push the branches (not `main` or `slice/pm0.2-s12-trustproxy`), write a new bundle in `Documents/ayoungvest-backups/`, stop Docker. 2026-10-28 bundle: `ayoungvest-2026-10-28.bundle`.

## Earlier state (2026-10-26)

**PM0.4-S00 (SRS gap analysis and design-tool vetting)** on `slice/pm0.4-s00` (docs only, stacked on `chore/m0.3-maintenance`): all proposals approved (D-212); **SRS v0.2 approved (D-213): the clean `docs/AyoungVest — Software Requirements Specification v0.2.docx` is now the SRS source of truth** (the tracked-changes copy is the record; v0.1 unchanged). S00 is complete locally; its docs-only PR follows the maintenance PR. Next M0.4 work: S44–S52 (gate passed once S00 merges) and S53 (diagram redraw). Impeccable: not installed (D-211, `docs/product/design-tool-vetting.md`).

- **More M0.4, local only (stacked branches `slice/pm0.4-s00` → `slice/pm0.4-s53` → `slice/pm0.4-s47`):** S53 diagram redrawn (`docs/architecture/system-context.{svg,png}`); S47 voice-and-tone guide proposed (`docs/product/voice-and-tone.md`, D-214). **SRS v0.3 approved (D-215): the clean `docs/AyoungVest — Software Requirements Specification v0.3.docx` is the SRS source of truth** (tracked copy = record; v0.2 and v0.1 are history). S47 guide approved (D-215). S48 (`docs/product/action-labels.md`, incl. the full-stop fix) and S49 (`docs/product/empty-states.md`) drafted on stacked branches `slice/pm0.4-s48` → `slice/pm0.4-s49`; **approved (D-216)**; strings enter the translation files with their feature slices. The **full-stop fix is committed on `slice/pm0.3-s10`** (ships in the S10 PR after 2026-11-01; rebase S11 onto main after S10 merges). **"Start building"** is reserved: proposal in `action-labels.md` §10, awaiting the founder's decision.
- **Backups (founder, 2026-10-26):** all local branches except `main` and `slice/pm0.2-s12-trustproxy` are pushed to GitHub as backup (no PRs; pushes to non-main branches trigger no workflow). Full bundle: `C:/Users/Administrator/Documents/ayoungvest-backups/ayoungvest-2026-10-26.bundle`. Repeat at the end of each working day until the PRs go up.
- **M0.4 design track complete locally (2026-10-27):** S44, S45, S46, S51, S52 on the stacked branches above S11; Logo A recorded (D-223/D-224), wired in S08 after the trademark search. Next: P1.1 planning (founder asked for its slices and questions); no PRs before 2026-11-01.
- **M0.3 complete locally:** S10 (`slice/pm0.3-s10`) and S11 (`slice/pm0.3-s11`, stacked) are built and committed, not pushed. S09 merged (#49, `dc5267b`).
- **PR schedule (D-208 amended):** on/after 2026-10-30 00:35 UTC the maintenance PR from `chore/m0.3-maintenance` (body-parser/Express "Fixes #40", `serialize-javascript` 7.1.4, Playwright container, Dependabot monthly, name corrections, docs); then the S00 docs-only PR; on/after 2026-11-01 S10 and S11 as separate PRs rebased onto main. Ask before every merge.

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
- **Database plan (D-220):** recreate the free PostgreSQL **before 2026-11-24** (founder, runbook §5); upgrade to option B (~$40/month) before any real users, after the founder reads exact dashboard prices (`docs/decisions/hosting-plans.md` §8); nightly encrypted 30-day EU export added to PP1.14-S08.
- **Free Postgres:**
  - created **2026-10-25**; **expires 2026-11-24** (30 days), then deleted 14 days later;
  - **remind the founder on 2026-11-17**: tracked in issue [#38](https://github.com/ictrobera/ayoungvest/issues/38) (founder's choice; GitHub emailed when it was created but sends no automatic reminder on the date);
  - recreate steps are in `docs/runbooks/deploy.md`; D-178 covers the paid-database trigger before real users.
- **body-parser:** upgrade due on or after **2026-10-29** (D-183); `inflate: false` stays. **Do not touch Dependabot PR #29** before then.
  - The upgrade PR's description must contain **"Fixes #40"** (founder, 2026-10-26), so the weekly-audit issue #40 closes on merge.
  - #40 is commented with the D-183 link and stays open until then.

## Next steps

1. M0.3-S10 (interim landing, D-203) after the founder's answers (commit locally, no PR); then S11. Then M0.4 starting with PM0.4-S00. On/after 2026-10-30 00:35 UTC: the Playwright container PR.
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
