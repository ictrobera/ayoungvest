# R1 launch gates: Gate A readiness (P1.14 R7)

Decision D-625. Slice plan §0.3 (R7) and §5 (S12). A status brief, checked on **2026-12-10**
against `main` at `86ae8bb`, the live API on `8355eb7` and the live web on `86ae8bb`. Nothing was
fixed for it; the gaps are the follow-ups below.

**Gate A (invite-only pilot) passes only when every item is met, or has a permitted exception, and
Sabona has signed** (Sabona holds the founder's accounts and decisions since 2026-12-23, D-684). Exceptions: only usability or performance items, each with a written reason
and a fix date; never security, privacy or legal (S12).

**Today: not ready.** 4 of the 16 items are met (A2, A5, A7, A9): 7 partly, 5 open (counted row by row, D-638, D-684, D-688). No exception is needed yet.

> **2026-12-23, later (D-685 to D-688):** `9004a1c` from `main` live (the vite fix); PRJ-04 met
> (51 of 54 rows); R1c found no high or medium, so **A2 is met: 4 of 16**. W1 waits for the ZAP
> medium only.

> **Rechecked 2026-12-23 (Y11, D-684), every row,** against `main` at `72e35f3` and the live site
> on Yegara (`ayoungvest.youngvest.net`, which runs that commit since that day, `APP_ENV=production`
> since 2026-12-22). **Still 3 of 16 met** (A5, A7, A9): 8 partly, 5 open. What moved: the API is
> live on a commit from `main` (A1); the Actions minutes reset, and CI, ZAP and Lighthouse ran on
> `main` (A1, A7, A9); R1b's three fixes are merged, but the Yegara code since H2 (Y1 to Y11) has had
> no security review yet, so A2 and W1 stay partly; O-1 closed (W2). Earlier: 2026-12-22 (Y10,
> D-683) for A1, A5, A8; 2026-12-10 for the rest.

## Before any item can close

These block most rows below. They aren't gate items themselves.

| Blocker | State | Owner |
|---|---|---|
| GitHub Actions minutes | **Reset (checked 2026-12-23, D-684).** CI ran on the merge of #184 (`72e35f3`), and ZAP and Lighthouse by hand from Actions. Nothing is paid: CI runs only on merges to `main` (D-644), PRs are checked locally, and the GitHub `db-backup` (the Supabase stand-in's, twice a day) is gone, which saves about 120 minutes a month | Done; watch the monthly use (D-160) |
| API on `main` | **Done (2026-12-23, D-684):** release `72e35f3` from `main`, built with `release.mjs` and activated on Yegara; health reports it, the smoke check passes 12 of 12, the nightly backup runs on `main`'s scripts | Done; each later release from `main` the same way (`deploy.md` §2) |
| Production services (S00b) | **Mostly done on Yegara (Y10, D-683).** The live site runs `APP_ENV=production` since 2026-12-22: files on the server's disk (Y1), email through the account's mailbox `no-reply@youngvest.net` (TLS, signed in; SPF, DKIM and DMARC pass in Gmail), sign-up closed at the API until legal v1, the API's log kept in a file; the smoke check passes all 12 (`production-services.md` §6). **Still missing: Sentry** (production runs with `SENTRY_DSN=off`, accepted and warned about; one `.env` line when the DSN arrives, §5) and DMARC's report address | Sabona (the Sentry account, D-683; DMARC `rua`, Yegara's DNS) |
| `TRUST_PROXY` check | **Done on Yegara, 2026-12-22 (D-683):** the D-190 pair against the live API; a plain request logs `xffCount: 1` and the visitor's own address, one with a forged `X-Forwarded-For: 203.0.113.99` logs `xffCount: 3` and the same visitor address. `TRUST_PROXY=1` (LiteSpeed) is right; nothing changed | Done |

## Gate A items (S12)

| # | Item | Status | Evidence, or what's missing | Owner |
|---|---|---|---|---|
| A1 | All P0 acceptance tests green; §11 R1 rows marked done | **Partly** | **The API is live on `9004a1c`, a commit from `main`** (D-685; `72e35f3` before, D-684). CI on `main` at `9004a1c` (run 51381602792): checks and integration green, the browser tests red on the profile-photo test Y11 switched on (the crop dialog's blob URL under React's development build; fixed in Y12, D-685). CI on `main` ran on 2026-12-23 (run 51321949121): checks, integration on PostgreSQL and the browser tests green; only `integration (mysql)` failed, a job Y11 removes with MySQL (its `db:roles` ran before the tables existed). Y11's branch passes the same checks locally (fast job; 790 integration tests; the rehearsal 12 of 12). `IMPLEMENTATION_PLAN.md` §11: **51 of 54** R1 rows ☑ (D-628, D-683, D-687). Missing: a fully green CI run on `main` (the first merge after Y12); 3 rows: ACC-01 and ACC-02 (the verification email, after the sign-up switch, A3), PRF-08 (the purge on 2026-12-29, A8) | Sabona (matrix, merges) |
| A2 | Internal security review, no open critical/high | **Met** | [`r1-review.md`](../security/r1-review.md): R1 (D-604), no high or medium, F1–F3 fixed; R1b (D-627) over S10 to H2: one medium and two low, all fixed and merged; **R1c (D-688) over Y1 to Y11 (`86ae8bb...9004a1c`): no high or medium**, two low (R1c-F1 the preview tags' `$` patterns, R1c-F2 `SIGN_UP_OPEN` required in production; fix PRs #192, #193). `TRUST_PROXY` checked on the live site. ZAP on `main`: no high (A7) | Sabona (merges #192, #193) |
| A3 | Legal documents published, non-v0 | **Open** | `GET /api/v1/legal/current` serves version `0` of all four. Waits for counsel: C-1 to C-8 in [`notice-check.md`](../privacy/notice-check.md), C-7 (storage in Ethiopia) first. Then Sabona's sign-up switch: counsel's data-hosting wording, `/sign-up` open in production builds, the Sign up and "Start building" links shown (D-229, D-245, D-640; Sign in is already shown, D-680) | Sabona; counsel |
| A4 | USE-01 met (S10) | **Open** | Kit ready: [`usability.md`](usability.md) (D-639): recruitment, consent text and script (approved), help rule, timing sheet, results table. Pre-check (D-640): sign-up is closed in production until the switch after legal v1 (P-1); three majors on the path fixed in UX-F1 to F3 (D-641 to D-643). No sessions held. Before the first: A3 (legal v1) and the sign-up switch (production email and `APP_ENV=production` are done on Yegara, D-683); the contact line, the Amharic and Afaan Oromo versions, the venue and 7 invitations; one trial session | Sabona (recruiting, translations, notes, moderator); exception possible (usability) |
| A5 | Backups configured and restore drill passed (S08) | **Met** (D-681, D-683; rechecked D-684) | On Yegara, where the site runs: the nightly encrypted `pg_dump` and files backup at 03:15 (`deploy/backup.sh`, kept 30 days; ran 2026-12-21 by hand, by cron every night since 2026-12-22, and by hand on `main`'s scripts on 2026-12-23, 2 s each), and the timed drill held on Yegara on 2026-12-21 ([`restore.md`](../runbooks/restore.md) A5: backup to restored scratch database in about 4 minutes, RPO 0.1 h, every table and file compared; [`availability.md`](availability.md)), also rehearsed at load-test size (D-675, D-681). GitHub's `db-backup` (the stand-in's) is removed (Y11). Left for W3, not A5: the backup heartbeat (the monitor), whether JetBackup covers PostgreSQL (Sabona) | Done; next drill each quarter |
| A6 | CSP enforced; no unexplained violation in the last 3 report-only days | **Open** | [`security-automation.md`](security-automation.md): report-only live since 2026-12-04, `CSP_MODE = 'report-only'`. The API's log keeps the reports since 2026-12-22 16:25 UTC (D-683); **none by 2026-12-23 12:00 UTC** (`grep 'csp violation' ~/logs/ayoungvest-api.log`: 0). Missing: the 3 days (from 2026-12-25 16:25 UTC at the earliest; little traffic yet, so a few testers' visits make them count), then the one-line enforce PR. On Yegara the files are on the site's own origin, so `img-src 'self'` already covers them (Y5, D-668); the web's headers come from the generated `.htaccess`, checked against the source in CI (D-666) | Sabona (logs, PR) |
| A7 | ZAP baseline, no open high alert | **Met** (D-633; confirmed D-684) | By hand on 2026-12-10 (D-631), as in `zap-baseline.yml` with the same image: **no high** on the local build, the live web or the live API ([`security-automation.md`](security-automation.md)). **From Actions on `main` (`72e35f3`, 2026-12-23): no high**; the only medium is `style-src 'unsafe-inline'`, so the gate fails until Sabona's acceptance line is in `.zap/rules.tsv` (issue #181). Mediums: `style-src 'unsafe-inline'` for Sabona to accept (D-595; the `rules.tsv` line is written there); CSP report-only on the live web (closes with A6); `Access-Control-Allow-Origin: *` from Cloudflare Pages (fixed in A7-F1, D-632; Pages is gone, D-684). Sabona counts the hand run (D-633); the Actions run confirms it | Sabona; accepts the medium (W1) |
| A8 | Data export and account deletion working end to end | **Partly** (export done; deletion's last step on 2026-12-29) | Tests: `apps/web/e2e/privacy.spec.ts`, `apps/web/e2e/delete-account.spec.ts`, `apps/api/test/integration/privacy.export.test.ts`. **On the live site, 2026-12-22 (Y10, D-683):** export for `tester4`: requested after re-authentication, built, stored on the server's disk, emailed, downloaded (54 KB ZIP, 10 entries, valid). Deletion of a throwaway account made for it: request, the confirm email, confirm, the scheduled email, sign-in refused. Missing: the purge itself after the 7-day grace, due **2026-12-29 16:47 UTC**: check the account is gone and the final email arrived (`y10-delete@youngvest.net` mailbox), then this row is met | Sabona (the 12-29 check) |
| A9 | Performance thresholds passed or excepted | **Met** (D-633; confirmed D-684) | [`performance.md`](performance.md): `lighthouse.yml`'s steps by hand on 2026-12-10 (D-631), median of 3: LCP 0.76 s and CLS 0 on `/`, `/home` and `/opportunities`; PERF-01 met. **From Actions on `main` (`72e35f3`, 2026-12-23): assertions pass, the same medians.** Found and fixed: the workflow dropped `/` (no `--additive`). First load 203.6 of 250 kB. Sabona counts the hand run (D-633); the Actions run confirms it. Load test is Gate B | Sabona; exception possible (performance) |
| A10 | Accessibility audit passed or excepted (S09) | **Partly** | [`r1.md`](../a11y/r1.md): keyboard, reflow and 200% runs, no blocker; A-1 to A-3 fixed (R4-F1 to F3), A-4 and A-5 minor and logged. Missing: NVDA, TalkBack, an Android phone, an iPhone | A tester; exception possible (usability) |

## Workstream pass/fail lines required for Gate A

| # | Workstream | Pass line | Status | Evidence, or what's missing | Owner |
|---|---|---|---|---|---|
| W1 | Security review (S06, R1) | Internal review complete, no open critical/high, mediums fixed or accepted | **Partly** | R1, R1b and R1c (D-688) are complete: no open critical or high, every review medium fixed. Missing: ZAP's `style-src` medium (10055-6), not accepted yet (Sabona, 2026-12-23: "not yet"; A7, issue #181) | Sabona (accepts or rejects the ZAP medium) |
| W2 | Privacy (S07, R2) | Inventory with a purpose for every personal field; encryption doc; drill held; notice matches behavior | **Partly** | [`privacy.md`](privacy.md), [`data-inventory.md`](../privacy/data-inventory.md) (done, CI-checked), [`encryption.md`](../security/encryption.md) (rewritten for Yegara, D-684: O-1 closed; O-2 Sentry at rest and O-3 Yegara's disks open). Missing: breach-runbook contacts and the drill (`breach-response.md` §8); the notice v1 (counsel) | Sabona; counsel |
| W3 | Availability (S08, R3) | Monitors alerting; backups at 30 days; drill within RPO < 24 h, RTO < 8 h, timed; Sentry alert received | **Partly** | [`availability.md`](availability.md). Backups at 30 days and the timed drill: done on Yegara (A5). Missing: the monitor (`ops/monitor/README.md`, "Set-up": Sabona's steps, its defaults now Yegara's addresses, D-684; then the heartbeat URL into the server's `.env`); Sentry alert rules and the forwarded mailbox (`production-services.md` §5, §9), which need the Sentry account | Sabona (monitor, Sentry account) |
| W4 | Accessibility (S09, R4) | No blocker open; majors fixed or scheduled | **Partly** | As A10 | A tester |
| W5 | Usability (S10, R5) | ≥ 4 of 5 publish a project in < 10 min without help | **Open** | As A4: kit ready (D-639), no sessions yet | Sabona |
| W6 | Legal and copy (S11, R6) | Four documents non-v0 and live; copy review signed; StartupET URL; SEC-07 SLA documented; MNT-01 checklist | **Open** | LEG-03 copy review done and texts approved (D-593); `security.yml` and `dependabot.yml` run the audit; the patch SLA is written in [`security-patches.md`](../runbooks/security-patches.md) (D-629). Missing: legal v1 (A3); Sabona's sign-off on the copy review. The StartupET URL is no longer needed for R1: the designation notice it linked from is removed (Sabona, D-690); Q-29 waits for the legal resources (P2.10). The [MNT-01 check](mnt-01-check.md) (D-630) is met except previews (off, D-414, D-421): a known gap for Sabona to accept at sign-off | Sabona; counsel |

Dependabot (rechecked 2026-12-23, D-684): **6 open alerts**, all from after 2026-12-10, none in
the API's runtime packages on the server:

| # | Package | Severity | Since | Where | Fix |
|---|---|---|---|---|---|
| 25, 26 | `vite` (dev server RCE when exposed to the network) | **Critical** | 2026-12-17 | build tool (root and `apps/web`); production serves built files, no Vite server | 8.3.7+: Dependabot #175, #176. **SEC-07: live within 7 days, by 2026-12-24** (no exception for a critical) |
| 29 | `mysql2` (SQL injection under `NO_BACKSLASH_ESCAPES`) | High | 2026-12-22 | Prisma's CLI only (`@prisma/dev`); the app no longer talks to MySQL (Y11) | 3.25.0 when Prisma takes it; within 30 days, or an exception (dev-only) |
| 28 | `semver` (ReDoS in range parsing) | Medium | 2026-12-18 | build and lint tools | Dependabot #179; the next monthly run |
| 32 | `postcss-selector-parser` (CPU exhaustion) | Medium | 2026-12-23 | build tools | the next monthly run |
| 30 | `hono` (AWS Lambda adapter host header) | Low | 2026-12-23 | Prisma's dev server; no Lambda adapter used | Dependabot #185 |

Earlier: #24 (glob) and #6 (minimatch), both medium, dismissed as not used on 2026-12-10 (D-626).

## Proposed order of the follow-ups

Rechecked 2026-12-23 (D-684). Done since 2026-12-10: the Yegara move and production settings
(Y1 to Y10), the API live from `main`, the stand-ins and MySQL gone (Y11), the Actions minutes
reset, ZAP and Lighthouse confirmed from Actions, R1b's fixes merged, the patch SLA and the MNT-01
check.

1. **By 2026-12-24 (SEC-07):** the critical `vite` alert fixed and released (Dependabot #175 and
   #176, then a release from `main`). **Sabona:** merge Y11, so CI on `main` runs without the MySQL
   job (A1's green run); accept the ZAP `style-src` medium with its line in `.zap/rules.tsv` (A7, W1;
   the weekly ZAP then passes).
2. **Done:** R1c, the security review of Y1 to Y11 (A2 met, D-688; merge #192, #193). The release
   from `main`: `9004a1c` (D-685).
3. **Claude, 2026-12-29 after 16:47 UTC:** the purge check (A8, PRF-08 → 52 of 54). PRJ-04 met on
   the live site on 2026-12-23 (D-687).
4. **Sabona:** the 3 days of CSP reports from 2026-12-22 (none so far), then the
   enforce PR (A6).
5. **Sabona:** the free Sentry account (EU), the DSN into `.env` (`production-services.md` §5), its
   alert rules and mailbox (W3); the backup private key and the server's `.env` secrets into
   Bitwarden; DMARC `rua` (§3 there).
6. **Sabona:** the monitor (`ops/monitor/README.md`, Set-up), then the heartbeat URL (W3); the
   breach contacts and drill (W2); whether JetBackup covers PostgreSQL.
7. **Sabona with counsel:** C-1 to C-8 (C-7, the Yegara server's location, first), legal v1 (A3, W6); then Sabona's sign-up switch (ACC-01, ACC-02 → 54 of 54).
8. **A tester:** NVDA, TalkBack, the two phones (A10, W4).
9. **Sabona:** the usability sessions, last, on production with legal v1 (A4, W5); the
   kit is ready ([`usability.md`](usability.md)).
10. This brief rechecked, then Sabona signs.

Counsel (7) is still the longest wait, so it should be under way now.

## Gate B (public launch): still to do

Gate A, plus:

- external penetration test, no open critical/high (S06);
- authenticated active ZAP scan, no open high, mediums fixed or accepted (S03);
- D-1 counsel confirmation of the hosting basis (LEG-01);
- load test passed on paid staging (S02; the local run is in [`r1-load-test.md`](../perf/r1-load-test.md)).

## Sign-off

Gate A: ☐ passed · Exceptions recorded (item, reason, fix date): ______________________

Signed (founder): ______________________ Date: ____________
