# R1 internal security review (2026-12-04)

Readiness item R1 (PP1.14 §0.3), decision D-604. Done by Claude for Sabona, as development work.
Robera accepts any open medium findings (there are none).

## Scope and method

- `/security-review` over the P1.14 changes (`main...slice/pp1.14-s09`): no findings.
- By hand, against the checklist:
  - access control and IDOR on the 35 `ownerOnly` and 17 `selfOnly` routes in
    `apps/api/test/authz/matrix.ts`;
  - uploads;
  - sessions and CSRF;
  - the admin and moderation hierarchy;
  - open redirects.
- Every route's gate is already probed by the authorization inventory (PP1.14-S01).

## Result

No high or medium findings. Checked and sound:

- **Ownership:** every service checks the caller's team permission, or that the row is theirs, before
  acting. Where a second ID is in the path (media, join request, invitation, ownership offer,
  member, progress update), the child row must belong to the project in the path.
- **Sessions and CSRF:**
  - The cookie is `httpOnly`, `secure` and `SameSite=Lax`, and every sign-in gets a new session.
  - A password reset ends all sessions; a password change ends all others.
  - The account's status is read on every request.
  - CSRF checks the Origin header and the session token (compared in constant time). Only flows
    that run before a session exists are exempt.
- **Admin and moderation:**
  - Nobody acts on themselves, only admins act on moderators, and curators keep to their queue.
  - Role changes are admin-only and audited, and the last admin can't be removed.
- **Uploads:**
  - The type is judged by the file's bytes, and images are re-encoded to WebP.
  - Documents are always sent as downloads with a safe filename.
  - Macro files and zip bombs are refused.
- **Redirects:** `next` after sign-in must be a same-origin path.

## Findings

| # | Severity | Finding | Fix | Status |
|---|---|---|---|---|
| F1 | Low (privacy) | The API's Sentry scrubber missed compressed IPv6 addresses (`fe80::1:2:3` was sent as `fe80::[ip]`). | The pattern allows empty groups, with a test. | Fixed (R1-F1) |
| F2 | Low (defense in depth) | `safeNextPath` let through tabs, newlines and backslashes, which browsers can turn into `//host`. Not exploitable today: `next` only goes through React Router, which stays on the site. | Refuse any control character or backslash, with tests. | Fixed (R1-F2) |
| F3 | Low (bug) | The data-export link sent `Content-Disposition: ayoungvest-data-….zip`, which isn't a valid header, so browsers may ignore the filename. | A full `attachment; filename="…"` header, with a test. | Fixed (R1-F3) |

## Not covered here

These wait for production:

- the first ZAP scan;
- enforcing the CSP;
- the `TRUST_PROXY` check;
- the external pen test (Gate B).

## R1b: the slices merged after R1 (2026-12-10)

Gate A item A2, decision D-627. Done by Claude for Sabona. Robera accepts any open medium finding.

### Scope and method

- Everything on `main` after R1 (`dd1898b...86ae8bb`): S10, R2-F1, R4-F1 to F3, S11, R3, H1, H2.
- `/security-review` over that range: no high or medium findings.
- By hand, with R1's checklist, hardest on:
  - H2: the rate-limit, sign-in lockout and activity counters and the cache in the database;
  - H1: jobs in the database;
  - R3: the remote restore, the monitor Worker and its heartbeat;
  - R2-F1: the session purge.

### Result

One medium and two low findings, each fixed in its own slice. Checked and sound:

- **Counters (H2):**
  - Every change is one conditional statement, so hits arriving together count correctly. An
    expired row counts as absent.
  - Keys are HMACs, user IDs or fixed prefixes (`rl:`, `rlc:`, `login_fail:`, `login_lock:`,
    `activity:`, `email:sent:`), so request input can't inject a key or collide with another kind.
- **Failing open or closed (H2):** unchanged from Redis. The sign-in, sign-up and password routes
  fall back to an in-memory limit; other limits and the lockout fail open, reported once a minute
  (accepted earlier, D-187). A database outage stops sign-in anyway.
- **Cache (H2):** keys are per user, project or setting, as before; an error is a miss.
- **Jobs (H1):**
  - Claims are conditional updates, so one tick wins each job or schedule.
  - Only server code queues jobs. A request only triggers a tick for work it queued.
  - Logs carry the job name and id, never the payload.
  - Accepted: a job running past its 10-minute lease could run twice. No job is that long at pilot
    scale, and emails have their sent marker.
- **Restore (R3):**
  - It refuses without `--ref`, our own project, and any project that already has tables.
  - The URL goes to Docker as an environment variable, the passphrase on stdin.
- **Monitor (R3):**
  - The heartbeat key is compared in constant time; without it the answer is 403.
  - A valid call only records the backup time.
  - Accepted: the key travels in the query string, so it can reach Cloudflare's logs. It can only
    silence the backup alert, and it is replaced from the Worker's secrets.
- **Session purge (R2-F1):** deletes only sessions past `expiresAt`.
- **Web (S11, R4-F1 to F3):** focus and state changes only; no new HTML or link sinks.

### Findings

| # | Severity | Finding | Fix | Status |
|---|---|---|---|---|
| R1b-F1 | Medium (integrity) | `restore-sql.mjs` decoded each stream chunk on its own, so a character split between chunks was corrupted (`ሰላም` became `��ላም`). Amharic letters are 3 bytes, so a real recovery with `remote-db restore` would damage text; the nightly check only counts tables and missed it. | Decode across chunks (`StringDecoder`), with a test that splits a letter. | Fixed (R1b-F1) |
| R1b-F2 | Low (availability) | The public `/projects/:id/meta` and `/profiles/:id/meta` have no rate limit, and since H2 each new random UUID wrote a `cache_entries` row: a script could grow the table until the hourly purge. | Cache only indexable answers (a project or profile a visitor could open); private and unknown ids then take the same path, so caching reveals nothing. | Fixed (R1b-F2) |
| R1b-F3 | Low (availability) | A job whose process died was claimed again after its lease, without checking its attempts, so a job that crashes the process ran again every 10 minutes for good. | A job claimed again after its last attempt is marked failed and reported, not run. | Fixed (R1b-F3) |

## R1c: the Yegara slices merged after H2 (2026-12-23)

Gate A items A2 and W1, decision D-688. Done by Claude for Sabona, who accepts any open medium
finding (Robera is no longer involved, 2026-12-23).

### Scope and method

- Everything on `main` after H2 (`86ae8bb...9004a1c`): Y1 to Y11, the Dependabot bumps of
  2026-12-23. About 6,100 production lines removed (the stand-ins and MySQL) and the rest added.
- `/security-review` over that range (a sub-review of the whole diff, then a false-positive pass
  for each candidate): no finding at 0.7 confidence or more. Its three notes below that are
  the `siteFiles` decoding (below), R1c-F1, and the owner login in the API's environment (below).
- By hand, with R1's checklist, hardest on what is new attack surface:
  - the files route and the signed links (Y1);
  - the API's web pages and link previews, the generated `.htaccess` (Y5, Y8);
  - the release, backup, restore and key scripts on the server (Y6a to Y9);
  - the log file, SMTP, sign-up closed, the production settings (Y4, Y10);
  - the removals of Y11 (the relay, preview mode, S3, Resend, MySQL);
  - the live site, read-only: the document root's private files, and `TRUST_PROXY` (left open by
    R1).

### Result

No high or medium findings. Two low findings, each fixed in its own PR. Checked and sound:

- **Files and signed links (Y1):**
  - Keys must match `<prefix>/<name>` with one slash, and `.` and `..` are refused. Express
    decodes `%2F` before the check, so traversal fails (`..%2F..%2F.env` → 403 or 404).
  - The HMAC-SHA256 covers the bucket, the key, the expiry and the download name, and is compared
    in constant time. Links live at most an hour. A wrong signature gets 403 (checked on the
    live site with a tester's project image, D-687).
  - Private files are `private, no-store`; public ones get new random keys, so caching them for a
    year reveals nothing. The files folder is outside the web root, and writes go through `.tmp`
    and a rename.
  - Account deletion still erases the files (the same eraser calls as with S3).
- **Web pages (Y5, Y8):**
  - Link previews escape every value from the database (`escapeHtml`), except the `$` patterns of
    R1c-F1.
  - LiteSpeed decodes the path before the `.htaccess` rewrites, so `/%77eb-headers.json` and
    `/%5Fheaders` are 404 like the plain names. Dotfiles, `php.ini`, `.user.ini` and directory
    listings are 403 (checked on the live site).
  - `siteFiles` checks its private-file list against the raw path, while `express.static` decodes
    it, so `/%5Fheaders` would pass. It only runs with `WEB_SERVE_FILES`, which production doesn't
    set (LiteSpeed serves the files), and the files it guards hold no secret. Noted, not fixed.
- **Release (Y6a, Y8):**
  - `install-node.sh` checks Node.js against nodejs.org's SHA-256 list over HTTPS.
  - `activate.sh` quotes its variables, checks health for the exact commit, and keeps the
    previous `dist`.
  - The archive is checked with `sha256sum -c` before unpacking.
- **Backups and restores (Y6b, Y7, Y9):**
  - Each file gets a new AES-256-GCM key, wrapped with RSA-OAEP-SHA256 (4096-bit). The server
    holds only the public key.
  - Opening a backup writes `.part` and renames it only after the GCM tag checks out, so a changed
    or cut file never becomes a dump.
  - The restore runs in one transaction with `ON_ERROR_STOP`. Passwords go through a mode-600
    `PGPASSFILE` in a private temporary folder, never on the command line or in the environment.
  - Archives are written 0600 into a 0700 folder; no plaintext touches the disk.
- **Logs (Y10):**
  - The log file is 0600 in a 0700 folder.
  - Cookies, `Authorization`, the CSRF token, passwords, tokens and email fields are redacted,
    and email-like text is scrubbed.
  - Request URLs are logged without the query string, so signed links' `sig` never reaches the
    log.
- **SMTP (Y4):** `rejectUnauthorized: true`, TLS 1.2 or newer, and production refuses SMTP
  without TLS or without the login.
- **Sign-up closed (Y10):** one code path creates accounts, and the route answers 404 before
  validation when closed. The default was open (R1c-F2).
- **Search (Y8):** the keyword SQL is built with `Prisma.sql` parameters only (`check-raw-sql`
  holds); a query is capped at 100 characters.
- **`TRUST_PROXY=1` (left open by R1):** a request with a forged `X-Forwarded-For` was logged with
  the real client address (shortened), so LiteSpeed's hop is the one trusted.
- **Removals (Y11):** no code reads `WEB_PROXY_SECRETS`, `STORAGE_DRIVER`, `MAIL_PROVIDER` or the
  preview variables any more; the relay's header is only still in the log redaction list. Every
  workflow declares its permissions, and none uses `pull_request_target`.
- **Noted for D-251 (not a finding today):** `app.cjs` loads the whole `.env`, so the API process
  also sees `MIGRATION_DATABASE_URL`. On Yegara both URLs are the one login `youngvng_api` (D-251
  open), so there is nothing to separate yet. When the second, DML-only login is switched over
  (tested 2026-12-23, D-687), the owner URL goes to a file only the release and backup scripts
  read, not the API's `.env`. **Done in D-692, live since 2026-12-24 (release `34c266a`):** `.env.owner`, read by the release
  (`start-release.mjs`, `db-grants.mjs`), the backup and the restore; `app.cjs` and the tick load
  `.env` alone. The switch also found that cPanel hands every table to the database's role, which
  both logins hold, whenever a database or login of the account is deleted; `db:grants` takes them
  back before and after each release's migrations and each night, and stops a release while the
  app login owns anything (`production-services.md` §4h).

### Findings

| # | Severity | Finding | Fix | Status |
|---|---|---|---|---|
| R1c-F1 | Low (integrity) | `tagPage` inserted the preview tags with a replacement **string**, where `$&`, `$'` and `` $` `` splice in the page. `escapeHtml` leaves `$` and turns the next character into an entity, so `Earn $"more"` pasted the default meta block into `og:title`. Only the site's own markup, no script. | A replacer function, with a test of each pattern. | Fix PR #192 |
| R1c-F2 | Low (compliance) | `SIGN_UP_OPEN` defaults to `true`, so a production `.env` that lost the line would open sign-up before legal v1 (A3). | Production refuses to start without the line, with a test. The live `.env` has it. | Fix PR #193 |
