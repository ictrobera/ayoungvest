# R1 launch gates: Gate A readiness (P1.14 R7)

Decision D-625. Slice plan §0.3 (R7) and §5 (S12). A status brief, checked on **2026-12-10**
against `main` at `86ae8bb`, the live API on `8355eb7` and the live web on `86ae8bb`. Nothing was
fixed for it; the gaps are the follow-ups below.

**Gate A (invite-only pilot) passes only when every item is met, or has a permitted exception, and
Robera has signed.** Exceptions: only usability or performance items, each with a written reason
and a fix date; never security, privacy or legal (S12).

**Today: not ready.** 2 of the 16 items are met (A7, A9, by hand: D-633): 9 partly, 5 open (counted row by row, D-638). No exception is needed yet.

## Before any item can close

These block most rows below. They aren't gate items themselves.

| Blocker | State | Owner |
|---|---|---|
| GitHub Actions minutes | The private repo's free 2,000 minutes a month ran out on 2026-12-06 (2,040 used from 1 to 6 December, by CI on every PR push); the $0 limit then refuses every job: no CI, no backups; ZAP and Lighthouse run by hand instead (D-622, D-623, D-631). Nothing is paid: since D-644 CI runs only on merges to `main` (about 1,000 minutes a month with the scheduled runs), PRs are checked locally, and the jobs start again when the minutes reset | Waits for the reset; nobody pays |
| API on `main` | Live on `8355eb7` (H1, still on Redis); `86ae8bb` (H2) waits for a manual Render deploy, then Redis is deleted (O-1) | Robera |
| Production services (S00b) | `APP_ENV=preview`; no domain, no file storage, no production email, no Sentry: uploads, email and the files and mail smoke checks fail (`production-services.md`). The pilot runs on Yegara (D-647): files on the account's disk (Y1, built) and email through its mail server (Y4, built: TLS and a login, at most 120 an hour; Robera's mailbox and Email Deliverability steps in `production-services.md` §4c) replace R2 and Resend; Sentry and the domain we already have stay | Robera (Sentry, the domain's name); Sabona (the Yegara move Y2–Y7, the `APP_ENV=production` PR, smoke check) |
| `TRUST_PROXY` check | Waiting since S03 (`deploy.md` §6, D-196: before any real users) | Robera with Sabona |

## Gate A items (S12)

| # | Item | Status | Evidence, or what's missing | Owner |
|---|---|---|---|---|
| A1 | All P0 acceptance tests green; §11 R1 rows marked done | **Partly** | Green locally on `86ae8bb`'s tree (D-622, D-624: unit 121 + 586 + 651, integration 760, browser 207 passed, 1 flaky on retry). `IMPLEMENTATION_PLAN.md` §11: 46 of 54 R1 rows ☑ with their tests (D-628). Missing: a green CI run on `main` (after the minutes reset, D-644); the API live on the tested commit; the other 8 rows wait for S00b (email: ACC-01, ACC-02, ACC-05, PRF-08; files: PRF-07, PRJ-04, NET-05; both: PRF-09), then the smoke check and A8 | Sabona (matrix); Robera (deploy) |
| A2 | Internal security review, no open critical/high | **Partly** | [`r1-review.md`](../security/r1-review.md): R1 (D-604), no high or medium, F1–F3 fixed; R1b (D-627) over S10 to H2, `/security-review` and the hand review: no high, one medium (R1b-F1, the restore corrupted letters split between chunks) and two low, each in its own slice (R1b-F1 to F3); ZAP: no high (A7). Missing: those three merged | Sabona |
| A3 | Legal documents published, non-v0 | **Open** | `GET /api/v1/legal/current` serves version `0` of all four. Waits for counsel: C-1 to C-8 in [`notice-check.md`](../privacy/notice-check.md), C-7 (storage in Ethiopia) first. Then Sabona's sign-up switch: counsel's data-hosting wording, `/sign-up` open in production builds, the Sign up and "Start building" links shown (D-229, D-245, D-640; Sign in is already shown, D-680) | Robera; counsel |
| A4 | USE-01 met (S10) | **Open** | Kit ready: [`usability.md`](usability.md) (D-639): recruitment, consent text and script (approved), help rule, timing sheet, results table. Pre-check (D-640): sign-up is closed in production until the switch after legal v1 (P-1); three majors on the path fixed in UX-F1 to F3 (D-641 to D-643). No sessions held. Before the first: A3 (legal v1) and the sign-up switch, production email (S00b) and `APP_ENV=production`; Robera's contact line, the Amharic and Afaan Oromo versions, the venue and 7 invitations; one trial session | Robera (recruiting, translations, notes); Sabona (moderator); exception possible (usability) |
| A5 | Backups configured and restore drill passed (S08) | **Partly** | [`availability.md`](availability.md): `db-backup.yml` twice a day, restore-checked, 30 days. Missing: **no backup since 2026-12-06** (the Actions minutes ran out, D-644); the timed drill ([`restore.md`](../runbooks/restore.md) A5 on Yegara) not held; rehearsed locally at load-test size (D-675) | Robera with Sabona |
| A6 | CSP enforced; no unexplained violation in the last 3 report-only days | **Open** | [`security-automation.md`](security-automation.md): report-only live since 2026-12-04, `CSP_MODE = 'report-only'`. Missing: the 3 days of `csp violation` log lines (`production-services.md` §8), the one-line enforce PR. On Yegara the files are on the site's own origin, so `img-src 'self'` already covers them (Y5, D-668); the web's headers come from the generated `.htaccess`, checked against the source in CI (D-666) | Robera (logs); Sabona (PR) |
| A7 | ZAP baseline, no open high alert | **Met** (D-633) | By hand on 2026-12-10 (D-631), as in `zap-baseline.yml` with the same image: **no high** on the local build, the live web or the live API ([`security-automation.md`](security-automation.md)). Mediums: `style-src 'unsafe-inline'` for Robera to accept (D-595; the `rules.tsv` line is written there); CSP report-only on the live web (closes with A6); `Access-Control-Allow-Origin: *` from Cloudflare Pages (fixed in A7-F1, D-632). Sabona counts the hand run (D-633); the first weekly run after the minutes reset confirms it | Sabona; Robera accepts the medium (W1) |
| A8 | Data export and account deletion working end to end | **Partly** | Tests: `apps/web/e2e/privacy.spec.ts`, `apps/web/e2e/delete-account.spec.ts`, `apps/api/test/integration/privacy.export.test.ts` (green locally). Missing in production: the export is stored in R2 and announced by email, and deletion is confirmed by email, so both need S00b; then one real run each | Robera (S00b); Sabona (the run) |
| A9 | Performance thresholds passed or excepted | **Met** (D-633) | [`performance.md`](performance.md): `lighthouse.yml`'s steps by hand on 2026-12-10 (D-631), median of 3: LCP 0.76 s and CLS 0 on `/`, `/home` and `/opportunities`; PERF-01 met. Found and fixed: the workflow dropped `/` (no `--additive`). First load 203.6 of 250 kB. Sabona counts the hand run (D-633); the first weekly run after the minutes reset confirms it. Load test is Gate B | Sabona; exception possible (performance) |
| A10 | Accessibility audit passed or excepted (S09) | **Partly** | [`r1.md`](../a11y/r1.md): keyboard, reflow and 200% runs, no blocker; A-1 to A-3 fixed (R4-F1 to F3), A-4 and A-5 minor and logged. Missing: NVDA, TalkBack, an Android phone, an iPhone | A tester; exception possible (usability) |

## Workstream pass/fail lines required for Gate A

| # | Workstream | Pass line | Status | Evidence, or what's missing | Owner |
|---|---|---|---|---|---|
| W1 | Security review (S06, R1) | Internal review complete, no open critical/high, mediums fixed or accepted | **Partly** | As A2: the review is complete for everything on `main`; R1b-F1 (medium) waits for its merge | Sabona; Robera accepts mediums |
| W2 | Privacy (S07, R2) | Inventory with a purpose for every personal field; encryption doc; drill held; notice matches behavior | **Partly** | [`privacy.md`](privacy.md), [`data-inventory.md`](../privacy/data-inventory.md) (done, CI-checked), [`encryption.md`](../security/encryption.md) (O-1 closes when Redis is deleted; O-2 Sentry at rest open). Missing: breach-runbook contacts and the drill (`breach-response.md` §8); the notice v1 (counsel) | Robera; counsel; Sabona (docs) |
| W3 | Availability (S08, R3) | Monitors alerting; backups at 30 days; drill within RPO < 24 h, RTO < 8 h, timed; Sentry alert received | **Partly** | [`availability.md`](availability.md). Missing: the monitor (`ops/monitor/README.md`); backups running (after the minutes reset); the drill; Sentry alert rules and the forwarded mailbox (`production-services.md` §5, §9), which need the Sentry account | Robera; Sabona |
| W4 | Accessibility (S09, R4) | No blocker open; majors fixed or scheduled | **Partly** | As A10 | A tester |
| W5 | Usability (S10, R5) | ≥ 4 of 5 publish a project in < 10 min without help | **Open** | As A4: kit ready (D-639), no sessions yet | Robera; Sabona |
| W6 | Legal and copy (S11, R6) | Four documents non-v0 and live; copy review signed; StartupET URL; SEC-07 SLA documented; MNT-01 checklist | **Open** | LEG-03 copy review done and texts approved (D-593); `security.yml` and `dependabot.yml` run the audit; the patch SLA is written in [`security-patches.md`](../runbooks/security-patches.md) (D-629). Missing: legal v1 (A3); Robera's sign-off on the copy review; the StartupET URL (Q-29). The [MNT-01 check](mnt-01-check.md) (D-630) is met except previews (off, D-414, D-421): a known gap for Robera to accept at sign-off | Robera; counsel; Sabona (SLA, MNT-01) |

Dependabot: no open alert. #24 (glob) and #6 (minimatch), both medium, were dismissed as not used
on 2026-12-10 (D-626): build, lint and test tools only, on our own patterns, and the parents can't
take the patched majors (as D-565, D-588).

## Proposed order of the follow-ups

1. **The Actions minutes reset** (nobody pays, D-644). Then Sabona: CI on `main`, a `db-backup` run by hand with its
   restore check, the first weekly ZAP and Lighthouse runs (A1, A5; A7 and A9 are met by hand, D-631, D-633,
   and the weekly runs confirm them).
2. **Robera:** Render deploy of `86ae8bb`, then delete Redis (O-1); the `TRUST_PROXY` check with
   Sabona.
3. **Sabona:** the Yegara move, Y2 to Y7 (`docs/slices/Y/PHASE_Y_SLICES.md`; the pilot runs there,
   D-647). **Robera:** Sentry; the domain's name. **Sabona:** the `APP_ENV=production` PR, the
   smoke check, one export and one deletion in production (A8).
4. **Sabona:** the ZAP findings; the review of S10 to H2 is done (R1b, D-627), its
   three fixes to merge (A2); the §11 matrix (A1, 46 of 54, D-628); the patch SLA and the MNT-01 check (W6, done: D-629, D-630).
5. **Robera with Sabona:** the 3 days of CSP reports, then the enforce PR (A6).
6. **Robera:** the monitor, the Sentry rules and mailbox, the timed restore drill (W3); the breach
   contacts and drill (W2).
7. **Robera with counsel:** C-1 to C-8 (C-7 first), legal v1 published, the StartupET URL (A3, W6).
8. **A tester:** NVDA, TalkBack, the two phones (A10).
9. **Robera with Sabona:** the usability sessions, last, on production with legal v1 (A4); the kit is
   ready ([`usability.md`](usability.md)), and recruiting and the two translations can start now.
10. This brief rechecked, then Robera signs.

Steps 1 to 3 unblock most rows, and 7 is the longest wait, so start counsel now.

## Gate B (public launch): still to do

Gate A, plus:

- external penetration test, no open critical/high (S06);
- authenticated active ZAP scan, no open high, mediums fixed or accepted (S03);
- D-1 counsel confirmation of the hosting basis (LEG-01);
- load test passed on paid staging (S02; the local run is in [`r1-load-test.md`](../perf/r1-load-test.md)).

## Sign-off

Gate A: ☐ passed · Exceptions recorded (item, reason, fix date): ______________________

Signed (founder): ______________________ Date: ____________
