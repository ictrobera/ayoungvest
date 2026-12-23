# Privacy Notice check against the code (P1.14 R2)

D-606, 2026-12-05. **The Privacy Notice isn't written yet:** `content/legal/privacy/0.en.md` is the
dev-only placeholder (D-229), and the real v1 comes from counsel (R6). So this check compares what
we have **promised or told counsel** with what the code does:

- SRS v0.3 §5.2 (retention), §5.3 (rights), PRIV-01–03, SEC-06;
- `IMPLEMENTATION_PLAN.md` P1.12 (deletion, export, requests, retention);
- the counsel brief `docs/legal/s03-data-hosting-brief.md` §3–§6 (what counsel was told);
- `docs/launch/analytics.md` (D-600).

Code read on `main` at `a392500` (with this slice's inventory). Each line: what was promised, what
the code does, and the result: **match**, **fixed** (a code or doc bug, fixed here), or **counsel**
(Robera and counsel decide; the notice v1 must say it).

## Matches and mismatches

| # | Topic | Promised | The code | Result |
|---|---|---|---|---|
| 1 | Deleted account data | Removed within 30 days (SRS §5.2) | Hidden at confirmation; purge `DELETION_GRACE_DAYS` (7, at most 23) later; job every 15 min | match |
| 2 | Deletion grace and cancel | 7 days; cancel by contacting support (plan Q-15) | 7 days; **self-service** cancel by the email link or by signing in; a reminder 48 h before the purge | match (better than planned); notice v1 says self-service |
| 3 | What deletion keeps | "except records the law requires" (SRS) | Kept under a pseudonymous ID: consents, audit, moderation actions, reports and appeals (text erased once the case is closed), **case snapshots of reported content**, data-subject requests **with their text**, project updates in shared projects unless the person chose to delete them | **counsel C-1** |
| 4 | Closed opportunities | 3 years | Deleted 1,095 days after closing (nightly) | match |
| 5 | Moderation and audit | 3 years, or longer if the law requires | Never deleted automatically: a monthly review lists them until counsel sets the period | **counsel C-2** (already in the plan) |
| 6 | Notifications | 90 days | Deleted 90 days after creation; **moderation notices 365 days** | match; notice v1 lists the 365 days |
| 7 | Export | Machine-readable, within 7 days | ZIP (JSON, CSV, media) built in minutes; link valid 7 days; then the file is deleted; one a day | match |
| 8 | Data-subject requests | From settings; 30 days (D-7) | `/me/data-requests`; due date 30 days; admin list | match; counsel confirms the deadline (C-2 list) |
| 9 | Backups | Daily, kept 30 days; "deleted data leaves backups at the end of that window" | Nightly encrypted dump kept 30 days as a GitHub Actions artifact | match on time; deleted data is gone from backups up to 30 days **after the purge** (≈ 37 days after confirming); notice v1 says so |
| 10 | Backup location | Brief §5 lists no backup host (plan D-220: R2, EU) | **GitHub** (Microsoft), location not stated; GitHub stores personal data in several places "including … the United States" | **counsel C-5**; fixed in the brief (update note) |
| 11 | Sessions | Expire after 30 days without use (SEC-03) | Expired rows were deleted **only if the cookie came back**, so most stayed forever with an IP hash and user agent | **fixed** in R2-F1 (nightly deletion) |
| 12 | Other retention not in the SRS | — | Content versions 90 days; search-abuse records 90; email-invite log 90; answered join requests and invitations 90; email links 30; deleted posts and comments 30; deleted projects restorable 30; handled outbox events 30 | match (all enforced); notice v1 lists them (the inventory's "Kept" lines) |
| 13 | Analytics | Brief: "Anonymous page views, no cookies, no personal profiles" | Off until the domain (D-600). When on: public pages only, plus 3 funnel events for members (no IDs); Plausible uses the IP and user agent for a daily hash it never stores | match; notice v1 names the events and Plausible's IP use; **counsel C-6** |
| 14 | Data-hosting consent | A separate checkbox, date and wording version recorded (brief §6) | Required at sign-up; recorded with the Privacy Notice version; withdrawn when a deletion is confirmed, granted again on cancel; sign-up stays "Coming soon" in production until counsel's wording (D-245) | match; what withdrawal means is **counsel C-3** |
| 15 | Gender | Brief §4: "Optional sensitive field: Gender" | **No gender field in R1** (inventory: none); it's an R2 backlog item | **fixed** in the brief (update note) |
| 16 | Web host | Brief §5: "provider not yet chosen" | Cloudflare Pages (live), with a Function relaying `/api` | **fixed** in the brief (update note); brief Q4 stays |
| 17 | Email provider | Brief §5: Resend, "Check (possibly United States)" | Resend stores data in the United States, whatever the sending region (`docs/security/encryption.md`) | **counsel C-4** (brief Q5) |
| 18 | Error reports | Brief: cookies, headers, request content, email and IP removed; an internal ID only | As described, API and web (D-172, S09); EU (Frankfurt) | match |
| 19 | IP addresses | Brief: for security and rate limiting; logs keep a shortened form | Logs shorten them; the database keeps salted hashes only (sessions, search abuse, IP blocks) | match |
| 20 | Encryption | SEC-06: TLS 1.2+, provider encryption at rest | Measured and sourced per provider (`docs/security/encryption.md`); Redis on Render's private network was unencrypted (O-1, closes with H2: Redis removed); Sentry's at-rest statement missing (O-2) | open items in `encryption.md` |

## Fixed here

- **R2-F1 (code):** expired sessions are deleted by the nightly retention run (#11).
- **Brief update note (doc):** #10, #15, #16 and #17, added to the top of
  `docs/legal/s03-data-hosting-brief.md` without changing the text counsel received.
- **Production checklist (doc):** Minimum TLS 1.2 on the custom domain (`production-services.md`
  §1, from `encryption.md`).

## Counsel items (Robera with counsel; the notice v1 depends on them)

- **C-1 What deletion keeps.** Is keeping these under a pseudonymous ID allowed, and for how long:
  case snapshots of reported content, reports and appeals of open cases, data-subject requests
  with their text, project updates left in shared projects?
- **C-2 Retention periods.** Moderation records and the audit log (3 years planned, nothing deleted
  yet); the 30-day deadline for requests (D-7); Art. 15 (storage limitation) and Art. 50 (duty to
  destroy).
- **C-3 Withdrawing the hosting consent.** Today the only way is deleting the account (brief Q3).
- **C-4 Resend (United States).** Lapsed (Y10, Y11; D-683, D-684): email goes out through the
  Yegara server's own mail service, and Resend is no longer used.
- **C-5 Backups on GitHub.** Lapsed (Y9, Y11; D-681, D-684): the nightly backup is made and kept,
  encrypted, on the Yegara server (with Robera's weekly downloaded copy); the GitHub workflow is
  gone and its last artifacts expire by 2027-01-22.
- **C-6 Analytics.** Plausible (EU) processes the IP for a daily hash; basis and wording.
- **C-7 Hosting basis (D-1, Gate B).** The law text (Gazette No. 35, 24 July 2024) **Art. 22(1)**:
  "Every data controller or data processor shall ensure the storage, on a server or data center
  located in Ethiopia, of personal data collected or obtained locally." This is the brief's
  "Article 22" question, now read in the text itself; counsel's answer decides the hosting. Also
  Art. 20–21 (cross-border transfer), Art. 33 (registration), Art. 40 (data protection officer),
  Art. 11 (minors).
- **C-8 Breach notification.** Art. 43 (Authority, 72 hours) and Art. 44 (the people affected, 72
  hours, with exceptions): the channel to the ECA and our reading in
  `docs/runbooks/breach-response.md` §4.
