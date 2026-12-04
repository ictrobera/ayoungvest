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
| F3 | Low (bug) | The data-export link sent `Content-Disposition: ayoungvest-data-….zip`, which isn't a valid header, so browsers may ignore the filename. | An `attachment` header built like the documents', with a test. | Open (R1-F3) |

## Not covered here

These wait for production:

- the first ZAP scan;
- enforcing the CSP;
- the `TRUST_PROXY` check;
- the external pen test (Gate B).
