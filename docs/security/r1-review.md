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
