# Evidence: security automation (P1.14)

Decisions: D-594 (PP1.14-S01), D-595 (PP1.14-S02), D-596 (PP1.14-S03). Requirements: SEC-01
(authorization on every route), SEC-02 (no secrets in the web build), SEC-04 (web headers, CSP,
uploads, ZAP), SEC-05 (rate limits), SEC-06 (transport).

## Authorization inventory (SEC-01)

`apps/api/test/authz/matrix.ts` has one line for every `/api/v1` route (214 on 2026-12-03; 215
with S02's `POST /csp-reports`) saying
who may call it:

| Access | Routes | Who passes the gate |
|---|---|---|
| `pub()` | 34 | everyone, signed in or not |
| `member()` | 68 | any signed-in account, confirmed email or not |
| `verified()` | 55 | signed in with a confirmed email (ACC-03) |
| `roles(['admin'])` | 30 | admins |
| `roles(['curator', 'admin'])` | 16 | curators and admins |
| `roles(['moderator', 'admin'])` | 8 | moderators and admins |
| `roles(['curator', 'moderator', 'admin'])` | 3 | staff (each sees only their own queue) |

Flags: `recentAuth` (9 routes: password re-entered within 10 minutes), `session` (1: sign-out gets
a session of its own), `ownerOnly` (35) and `selfOnly` (17), see below.

`apps/api/test/integration/authz-inventory.test.ts` runs in the integration suite on every PR:

1. It walks the Express router and fails on any route without a line, and on any line whose route
   is gone.
2. It sends every route one request as each of six actors: visitor, unverified member, member,
   curator, moderator, admin. Path IDs are random and bodies empty, with the CSRF token on writes.
   A denied actor must get the gate's answer: 401 `UNAUTHENTICATED`, 403 `EMAIL_NOT_VERIFIED` or
   403 `FORBIDDEN`. An allowed actor must not, and gets the handler's answer instead (400, 404,
   422, 200…). On a `recentAuth` route an allowed actor gets 403 `REAUTH_REQUIRED`, because probe
   actors never re-entered their password. Any 5xx fails.

Because it sends real requests, it also catches checks made in services after the guards, not only
the guard middleware. A run takes about 5 seconds for 1,284 requests (limits raised for that app
only).

**Not covered here (D-594 Q-2):** whether a member can reach another member's resource (IDOR).
Random IDs answer 404, so the inventory checks the gate only. Ownership stays in each feature's
`[SEC-01]` tests. The `ownerOnly` routes (limited to the resource's owner, author or team) and
`selfOnly` routes (the ID in the path must be the caller's own) are R1's list to check by hand.
Visibility rules on public reads (private projects, hidden posts) are also feature-tested.

## Rate-limit attachment (SEC-05)

`createRateLimit` marks each limit handler with its policy name
(`shared/http/middleware/rate-limit-mark.ts`). The search tier middleware, which picks one of three
policies per request, marks itself with all three. `rate-limit-attachment.test.ts`:

1. compares every route's policies, read from the router without requests, with its `EXPECTED`
   table (30 routes);
2. checks that every policy is attached to some route, except `message` and `ai`, whose features
   (R2 messages, R3 AI) don't exist yet;
3. sets every limit to 1 and checks that the second request on one route per policy answers 429,
   and that the 429 came from that policy's counter (22 policies).

The mechanism itself (keys, the database counters since PP1.14-H2, failing open, the in-memory fallback) is covered by
`rate-limit.test.ts` (unit and integration).

## Adding a route

- Add its line to `test/authz/matrix.ts`, in its module's group, with the access it should have
  and any flags. The inventory fails until you do.
- If it has a rate limit, add it to `EXPECTED` in `rate-limit-attachment.test.ts`. A new policy also
  needs a `TRIP` line (a route, an actor and a body that passes validation).
- If the inventory says a route answers differently from its line, decide which one is wrong. Fix
  the route when its guard is weaker than intended.

## Findings (2026-12-03)

- `POST /moderation/users/:id/actions` (an account action without a case) let curators past its
  gate. The domain rule (`canAct`) always refused them, but only after the body check and the
  account lookup. So a curator got 422 or 404 instead of 403, and could tell whether an account ID
  exists. **Fixed in S01 (D-594 Q-5):** the gate is now moderators and admins. A `[SEC-01]` test in
  `moderation.accounts.test.ts` covers a real account with a valid body. The web app shows these
  actions only on the admin user page, which curators can't open.
- No other route answered differently from its intended access. Two draft lines were wrong, not the
  routes: the connections lists are for signed-in members (D-286), not public.

## Checks

The negative checks were run on 2026-12-03 with planted changes and not committed. An unlisted
`GET /authz-planted` failed the first inventory test. `GET /admin/settings` with its admin guard
removed failed the second (200 for visitor, unverified, member, curator and moderator). Removing
`connectionsList` from the network routes failed all three attachment tests.

## Web security headers and CSP (SEC-04)

One module, `apps/web/edge/security-headers.ts`, defines the headers (D-595 Q-1). They go out in
three ways (Cloudflare Pages' `_headers` and Functions middleware until Y5, removed in Y11, D-684):

- **Static files on Yegara:** the Vite build writes them into the site's `.htaccess`, which
  LiteSpeed applies to everything outside `/api` (PP1.14-Y5, D-666).
- **The API's own pages:** the link-preview pages it renders carry them from `web-headers.json`;
  `robots.txt` and the sitemaps too. Everything else under `/api` keeps the API's own, stricter
  headers.
- **Browser tests:** `vite preview` sends them with the policy **enforced**, and the shared fixture
  fails any test that causes a CSP violation. The whole suite (200 tests on 2026-12-03) runs under
  the policy.

The policy:

```
default-src 'self'; script-src 'self' '<theme script hash>'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self';
connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self';
form-action 'self'; frame-ancestors 'none'; report-uri /api/v1/csp-reports
```

- `style-src 'unsafe-inline'`: toasts and the dialog scroll lock add `<style>` elements at run time.
  A static site can't use nonces, and styles can't run script.
- `img-src`: `'self'` covers every file: the API serves them under the site's own
  `/api/v1/files/` (Y1, D-668).
- No `upgrade-insecure-requests`: it's ignored while report-only, and every allowed source is https
  anyway.
- **`report-uri` only, no `report-to`.** Chrome ignores `report-uri` when `report-to` is set. In
  the browser tests, Chromium queued `report-to` reports but never delivered them, not even to a
  local server that accepted everything, while `report-uri` reports arrived at once. The endpoint
  still accepts both formats.

Other headers (D-595 Q-5): `X-Content-Type-Options: nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment,
usb, browsing-topics off), `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`,
`Strict-Transport-Security: max-age=31536000; includeSubDomains`.

**Report-only first (D-590 Q-2, D-595 Q-2).** `CSP_MODE` starts at `report-only`. After a week in
production, the founder sends the `csp violation` log lines from the last 3 days
(`production-services.md` §8). When none is unexplained, a one-line PR sets `CSP_MODE = 'enforce'`,
recorded as a D-number.

**Reports (D-595 Q-4).** `POST /api/v1/csp-reports` takes `application/csp-report` and
`application/reports+json` (16 KB at most, 30 a minute per IP, policy `cspReport`) and answers
204. It logs one warn line per violation, message `csp violation`, with only the directive, the
blocked origin (or `inline`, `eval`, `data`, `blob`), the page path without query, and the script
file and position. It's CSRF-exempt, because it changes nothing, and it isn't sent to Sentry.

**Found while building:** Zod 4 probes once for `new Function` to speed up parsing. Under the
policy the probe is blocked (and caught), but it reported a violation on every page that parsed
data (`/opportunities` first). The web now runs Zod in `jitless` mode
(`apps/web/src/app/zod-config.ts`); the API keeps the fast path.

## CI checks on the web build

Both run in the existing CI build job, after `npm run build` (no new workflow, D-519):

- **CSP hashes (D-595 Q-7):** `tools/ci/check-csp-hash.mjs` hashes every inline script in the
  built `index.html` and fails unless they're exactly `INLINE_SCRIPT_HASHES`. A changed theme script
  fails it with the hash to use.
- **Build secrets (SEC-02, D-595 Q-6):** the build step gets a canary in `AV_BUILD_CANARY`, not a
  `VITE_` variable. `tools/ci/check-build-secrets.mjs` fails if the canary, or the value of any
  variable named like a secret (`KEY`, `SECRET`, `TOKEN`, `PASSWORD`, `DSN`; not `VITE_`), appears
  in `apps/web/dist`. It names the file and the variable, never the value, and fails if the canary
  is missing, so it can't pass by accident.

Checked on 2026-12-03 with planted changes, not committed. A production build with
`envPrefix: ['VITE_', 'AV_']` and `import.meta.env.AV_BUILD_CANARY` in `main.tsx` failed the
secrets check (`assets/index-….js  AV_BUILD_CANARY`). A changed theme script fails the hash check
(its unit test). An inline script injected in the browser was blocked, and its report reached the
API in under a second (`security-headers.spec.ts`).

## Office documents and zip bombs (SEC-04, D-596 Q-1, Q-2)

Word, Excel and PowerPoint files are zips. The server only ever unpacks `[Content_Types].xml`
(1 MB at most) to recognise them, so a zip bomb can't hurt it. It could hurt the people who
download and open the file, though. Before a document is stored, `documentInspector.unpackedCheck`
(`projects/infrastructure/document-validator.ts`):

- reads the zip's central directory and refuses more than **1,000 entries**, Zip64 markers,
  encrypted entries and compression methods other than stored and deflate (415
  `UNSUPPORTED_TYPE`);
- unpacks every entry as a stream, off the main thread, discarding the output and counting the
  bytes. It stops as soon as the total passes **50 MB** and answers 413
  `DOCUMENT_TOO_LARGE_UNPACKED`. The project editor says: "{{name}} can’t be added: it’s over 50 MB
  once opened. Save a smaller copy and try again."

The **real** size is measured, because the sizes a zip declares can be forged; a unit test forges
them to 1 byte. The cost is at most 50 MB of unpacking per document upload (3 documents per
project, 60 uploads an hour). One trade-off: XML compresses 10–20×, so an unusually large
spreadsheet of data can be refused.

## Transport (SEC-06, D-596 Q-3, Q-4)

- **Database:** in `staging` and `production`, `DATABASE_URL` must have `sslmode=verify-full`, or be
  a server on the same machine (Yegara's PostgreSQL on `localhost`, D-678, where nothing crosses a
  network), or the API refuses to start, naming the variable but never its value.
- **Redis:** removed in PP1.14-H2 (D-618): counters, the cache and jobs are in the database.
- **HTTPS:** the API sends HSTS for 1 year with `includeSubDomains` (helmet), and the web the same
  (S02). LiteSpeed forces HTTPS with AutoSSL's certificate.
- **`TRUST_PROXY=1`:** rechecked on Yegara with two requests, one with a made-up
  `X-Forwarded-For` (`deploy.md` §3; right on 2026-12-22, D-683).

## ZAP baseline (SEC-04, D-596 Q-5, Q-6)

`.github/workflows/zap-baseline.yml` runs on Mondays at 07:00 UTC and by hand, never on pull
requests (D-519). It starts the browser tests' stack on the runner (Postgres, Mailpit, the seeded
test database, the API with files on disk), builds the web for production and serves it with
`vite preview`, which sends the enforced S02 headers and proxies `/api`. ZAP 2.17.0 (pinned by
digest) then runs `zap-baseline.py` against `http://localhost:4173`, not signed in, with the AJAX
spider for 3 minutes, so it finds the app's routes. The signed-in full scan is Gate B.

`tools/ci/zap-gate.mjs` reads the JSON report. A medium or high alert fails the run unless
`.zap/rules.tsv` accepts it (`<plugin id>\tIGNORE\t(reason)`, the reason at least 3 words). The
summary goes to the job page, and on failure to one open `security` issue (a comment if it exists).
Low and informational alerts are only in the report, kept 90 days.

**Status (2026-12-03):** no scan has run yet. Pulling the image from `ghcr.io` timed out from the
development machine, and a by-hand run needs the workflow on `main`, so the first scan runs after
the merge. `.zap/rules.tsv` starts empty. Each medium alert it reports is either fixed or accepted
there, with a reason, in a follow-up PR; CSP `style-src 'unsafe-inline'` (accepted in D-595) is
expected among them.

### By hand for Gate A (A7, 2026-12-10, D-631)

Actions is blocked by billing, so the scan ran by hand on the development machine: the workflow's
steps on the same seeded test database (Postgres 17.11, Mailpit, RustFS), the API with
`APP_ENV=test`, the production web build of `slice/pp1.14-mnt01` on `vite preview`. Then the same
image, `zap-baseline.py` options and rules, and `zap-gate.mjs`. The image came from Docker Hub
(`zaproxy/zap-stable:2.17.0`), because `ghcr.io` timed out again; Docker Hub serves the same index
digest (`sha256:9624669d…`), so it's the same image. The same passive baseline then ran against the
live web (`https://ayoungvest.pages.dev`, which relays `/api`) and the live API origin (its health
route; it serves JSON only, so no AJAX spider).

| Target | High | Medium | Gate |
|---|---|---|---|
| Local build, as in the workflow (238 URLs) | 0 | `10055-6` CSP: `style-src 'unsafe-inline'` | fails until accepted |
| Live web, `86ae8bb` | 0 | `10038-1` CSP header not set; `10098` `Access-Control-Allow-Origin: *` | fails |
| Live API, `8355eb7` | 0 | 0 | passes |

Low alerts: `Cross-Origin-Embedder-Policy` and `Cross-Origin-Resource-Policy` not set, and CSP
notices. Left as they are: COEP would block cross-origin images without CORP, such as R2's signed
links, and the app needs no cross-origin isolation.

The three mediums:

- **`style-src 'unsafe-inline'` (`10055-6`):** accepted in D-595: toasts and the dialog scroll lock
  add `<style>` elements, a static site can't use nonces, and styles can't run script. **For Robera
  to accept** as this line in `.zap/rules.tsv`:
  `10055-6	IGNORE	(toasts and the dialog scroll lock add style elements; D-595)`.
- **CSP header not set (`10038-1`):** the live web sends the policy report-only (D-590 Q-2). It
  closes with A6's enforce PR; the local build, which enforces it, has no such alert.
- **`Access-Control-Allow-Origin: *` (`10098`):** Cloudflare Pages adds it to static files and to
  Function responses served from them (`/`, the app shell, assets, the manifest). It isn't on
  `/api`: the relay keeps the API's CORS, which allows only the web's origin. The files it covers
  are public and the same for everyone, and `*` never sends cookies, so nothing private could be
  read. Fixed anyway in its own slice (A7-F1, D-632): `_headers` detaches it
  and the Functions middleware deletes it; the smoke check's web header lines fail while it's sent.

**Found: one rule hid all of a plugin's alerts.** The gate matched rules by plugin id, and plugin
`10055` raises every CSP alert, so accepting `style-src` would also have accepted a later
`script-src 'unsafe-inline'`. A rule's id may now be an alert reference (`10055-6`) for one alert
only (D-631). ZAP itself reads plugin ids only (it fails on any other id), so the workflow gives ZAP
a copy of the rules without those lines.

### From Actions on `main` (2026-12-23, Y11, D-684)

The free minutes reset (D-644), so the workflow ran by hand from Actions on `main` (`72e35f3`,
run 51323709159): **no high alert**. One medium, `10055-6` CSP `style-src 'unsafe-inline'`, the
one above that waits for Robera's acceptance line in `.zap/rules.tsv`; until then the gate fails
and the run comments on the open `security` issue (#181). Lows: CSP notices, a Unix timestamp in
a response, CORP and COEP not set (as above). This confirms A7's hand run.
