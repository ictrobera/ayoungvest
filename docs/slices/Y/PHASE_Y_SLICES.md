# Phase Y — the move to Yegara shared hosting: slices

**Decision:** D-645 (2026-12-13). Built on D-616 (Yegara is the final host), D-618 (no Redis, no
always-on worker: done in H1, H2), D-620 (MySQL; Node.js version not a constraint).
**Target:** Yegara Premium shared cPanel hosting, no VPS. Node.js through Setup Node.js App
(Passenger behind LiteSpeed), MySQL on `localhost` only, cPanel cron, 20 database connections,
100 processes, 30 requests at once, 2 GB memory, 150 outgoing emails an hour, no Redis, no
WebSockets, no always-on workers, no remote database access, daily JetBackup (about three weeks).
**Slice IDs:** `Y1` to `Y7`, branches `slice/pp1.14-y<n>-…`. Sizes are production lines (tests,
generated migrations and docs excluded), as in P1.14.

## 1. What has to change, counted (2026-12-13, on `slice/pp1.14-ci-budget`)

| Area | Where | Count |
|---|---|---|
| Files | `storage.s3.ts`, the only `Storage` adapter; R2 for public and private files | 1 adapter, 8 port methods, 44 call sites (unchanged by the move) |
| Prisma | `provider = "postgresql"`, `@prisma/adapter-pg` in `prisma.ts`, `DATABASE_URL` must be `postgresql://` with `sslmode=verify-full` when hosted | 3 spots |
| Migrations | 22 PostgreSQL migrations | `CREATE EXTENSION pg_trgm` 1; GIN and trigram indexes 4 and `tsvector` columns 2 (all in `0010_p1_9_search`); `TEXT[]` 1 (`purged_modules`); `JSONB` 15 columns in 12 files, 4 with a `'[]'` default; enum types 48 lines in 11 files; a `DO` block on `pg_roles` and 22 `GRANT`/`REVOKE` lines in 6 files (the two roles) |
| Raw SQL | 6 `*.pg.ts` files, 405 lines, 25 raw queries (already isolated, PORT-01; `check-raw-sql.mjs` keeps it so) | `search-documents.pg.ts` (`ON CONFLICT`, `to_tsvector`), `people-search.pg.ts` and `project-search.pg.ts` (`plainto_tsquery`, `%` trigram, `similarity`, `date_trunc`, `NULLS LAST`), `opportunity-search.pg.ts`, `db.probe.pg.ts`, `db-smoke.pg.ts` (`pg_stat_ssl`); 45 `::` casts in the four search files |
| Prisma queries | `mode: 'insensitive'` (PostgreSQL only in Prisma) | 6, in 5 files (admin users, sources, listings ×2, mention search, opportunities index) |
| Scripts | `pg` in `db-roles.mjs`, `load-db.mjs`, `db-activity.mjs`; `with-test-db.mjs`, `remote-db.mjs` | 5 |
| Backups | `db-backup.yml` (`pg_dump`, restore check), `docs/runbooks/restore.md` | 1 workflow, 1 runbook |
| Email | `mailer.smtp.ts` exists; production refuses `MAIL_PROVIDER=smtp` (D-592; accepted with TLS and a login since Y4, D-661) | 1 rule |
| Web | Cloudflare Pages: `_headers` (security headers, CSP), `functions/` (the `/api` relay, `_middleware.ts`, link previews for projects, opportunities and profiles, `robots.txt`, 4 sitemaps) | 11 functions, 1 headers file |
| Already done | Redis, BullMQ and the worker gone (H1, H2); jobs run by a tick (`npm run tick` from cron, `JOB_TICK=cron`) | — |

Built since: the MySQL forms of the six `*.pg.ts` files (`*.mysql.ts`, Y3), and
`prisma/mysql-allow.json` with the 5 schema lines that differ.

## 2. Slices

| Slice | What | Size | Depends on |
|---|---|---|---|
| **Y1** | **Files on disk.** A `DiskStorage` adapter behind the `Storage` port, chosen by `STORAGE_DRIVER=disk` (D-646): files under `STORAGE_DIR` outside the web root, public ones at a stable API URL, private ones through HMAC-signed links that expire; served by `/api/v1/files/...` without a session or a database connection; the same contract tests on both adapters | ~450 (built) | — |
| **Y2** | **MySQL schema and migrations** (built, D-648 to D-655). Side by side with PostgreSQL until Y7: a generated MySQL schema (`prisma/mysql/schema.prisma`) with its own client and one baseline migration, picked by a `mysql://` `DATABASE_URL`; `FULLTEXT` `ngram` indexes; `String[]` → JSON; JSON defaults as expressions; `insensitive()` for the 6 case-insensitive filters; `READ COMMITTED` on MySQL; MySQL 8.0 in Docker and in CI's integration matrix; the two DB users (owner, `app_user` that can't change or delete audit rows: triggers) as grants locally and as cPanel privileges on Yegara | ~440 (built) | Q-2 |
| **Y3** | **Search and the other raw SQL on MySQL** (built, D-656 to D-660). The 6 `*.pg.ts` files get `*.mysql.ts` forms, picked by the database at composition: `INSERT … ON DUPLICATE KEY UPDATE`; word and typo matching that behaves as `'word':*` and `pg_trgm` do, ranked by `MATCH … AGAINST` on the `ngram` index; `DATE()` for `date_trunc`, `IS NULL` ordering for `NULLS LAST`; the health probe and the database smoke check; search text as `TEXT` and the full-text indexes without stopwords; `test/mysql-pending.json` emptied (all 112 files run on MySQL) | ~540 (410 without comments; built) | Y2, Q-2 |
| **Y4** | **Email through cPanel SMTP** (built, D-661 to D-665). Production accepts `MAIL_PROVIDER=smtp` with TLS (`MAIL_SMTP_TLS` implicit or STARTTLS, certificate checked) and the login; at most 120 emails in any 60 minutes for all processes (`MAIL_HOURLY_LIMIT`, slots in `counters`), the rest queued; security emails first (`jobs.priority`); SPF, DKIM and DMARC from cPanel's Email Deliverability (`production-services.md` §4c); `npm run mail:test` sends one | ~350 (built) | Q-3 |
| **Y5** | **The web on LiteSpeed** (built, D-666 to D-668). `public_html/.htaccess`: the SPA fallback, the security headers and CSP from `_headers`, long caching for hashed assets; the API on the same domain under `/api` (Setup Node.js App's application URL), so the relay and `WEB_PROXY_SECRETS` go and `TRUST_PROXY` counts LiteSpeed; robots, the sitemaps and the link previews move from Pages Functions into the API with rewrites; CSP `img-src` and `connect-src` become `'self'` | ~400 (~460 built, ~590 with the checks) | Q-3 |
| **Y6a** | **Deploy and cron** (built, D-669 to D-671). A release script: build on the developer's machine (Yegara's process and memory limits) from one commit, one archive uploaded (FTPS or File Manager), one command in cPanel → Terminal: packages when the lockfile changed, `prisma migrate deploy`, the audit triggers behind `MYSQL_AUDIT_TRIGGERS`, the code swapped, the site into `public_html`, Passenger restarted and checked; the pool sized so all processes stay under 20 connections; the cron tick; the MySQL form of `db:activity`; a local rehearsal | ~660 (~430 without the rehearsal) | Y2, Y5 |
| **Y6b** | **Backups** (built, D-672, D-673). cPanel cron: a nightly `mysqldump` plus the files folder, encrypted, kept 30 days, with the backup heartbeat; our own copy off the server (Q-4: one link and a weekly reminder); the monitor's URLs | ~250 | Y6a, Q-4 |
| **Y7** | **Restore runbook and the cut-over** (local part built, D-674 to D-676). `restore.md` for MySQL and the files (from our copy and from JetBackup), the timed drill on Yegara (RPO < 24 h, RTO < 8 h); `encryption.md` and the data inventory's hosting lines; if the pilot runs before the move (Q-1), a one-off copy of PostgreSQL to MySQL and of R2 to disk, checked by row counts and checksums; DNS, the smoke check, then Render, Supabase and Pages switched off | ~250 | Y1–Y6 |
| **Y8** | **On Yegara: PostgreSQL, then no container** (D-677 to D-679). First one cPanel Web App; it kept losing its port, so the API now runs on our own Node.js 24 behind LiteSpeed (`deploy/install-node.sh`, `deploy/api.htaccess`, runbook §4h). The API serves the site in one container (`WEB_SERVE_FILES`, `start-webapp.mjs`); the release also writes a Web App archive built locally; Yegara's database is MariaDB, not MySQL 8, so the app runs on Yegara's PostgreSQL 13, with search counting trigrams itself (no pg_trgm there); local-socket PostgreSQL needs no TLS | ~500 | Y7 |
| **Y9** | **Backups and the restore on PostgreSQL** (built, D-681). `backup.mjs` and `backup-restore.mjs` pick `pg_dump`/`psql` or `mysqldump`/`mysql` from the URL; plain SQL without owners, grants or comments, the password in a temporary PGPASSFILE, "dump complete" required; the restore all or nothing, then migrations and the app login's grants; the drill and the rehearsal on PostgreSQL 13 without pg_trgm; on Yegara the cron line, one backup, opened and restored into a scratch database | ~590 (~270 without the drill and rehearsal) | Y8 |
| **Y10** | **Production settings on Yegara** (built and live, D-683). The mailbox and SMTP settings (`zombie.hostns.io:465`), SPF, DKIM and DMARC passing; `SENTRY_DSN=off` accepted in production until the account exists; the API's log as a file (`LOG_FILE`; lsnode drops stdout); `TRUST_PROXY=1` measured right; sign-up closed at the API (`SIGN_UP_OPEN=false`); `APP_ENV=production`; the smoke check for cPanel's mail records and closed sign-up; password reset, data export and an account deletion run once on the live site | ~150 (~330 with tests) | Y9 |
| **Y11** | **`main` on Yegara, the stand-ins gone** (built, D-684; `main` live). Release `72e35f3` from `main` activated (smoke check 12 of 12, backup on `main`'s scripts); the stand-ins' code, config, CI and docs removed (Pages Functions and the relay, Render's preview mode, the Supabase tools, Resend, the S3/R2 adapter and RustFS, the GitHub `db-backup`), and MySQL support (Sabona chose): disk storage and SMTP are the only adapters, locally too; `*.mysql.md` notes keep PORT-01; a failed migration run retried once; Gate A rechecked, CI, ZAP and Lighthouse run on `main` | ~360 added, ~6,100 removed (production code) | Y10 |
| **Y12** | **The vite fix live, the crop dialog fixed** (built, D-685; `9004a1c` live). Release from `main` after #188 and the Dependabot bumps (vite 8.4.4, alerts #25/#26); the server's ignored `.env` lines and old build files deleted; CI's browser tests on `main` red on the newly enabled photo test: the crop dialog's blob URL died under StrictMode, now tied to the `<img>` by a callback ref | ~20 | Y11 |

**Total ~2,300 lines in 7 slices** (Y6 built as Y6a and Y6b). Order: Y1 → Y2 → Y3 → (Y4, Y5 in either order) → Y6a → Y6b → Y7.
Each slice keeps the free stand-ins working (both adapters, both databases until Y7, D-648), so
`main` stays deployable on Render the whole time. Gate A's evidence (backups, the drill, ZAP, Lighthouse,
the smoke check) is taken on whichever host the pilot runs on (Q-1).

## 3. Questions for Sabona (business and infrastructure)

**Answered 2026-12-13 (D-647):** Q-1 move first, the pilot runs on Yegara; Q-2 MySQL 8 (the
`ngram` parser as planned, no trigram table); Q-3 a domain we already have (its name before Y5);
Q-4 Robera downloads the encrypted backup once a week (Y6b makes it one link and a reminder).
The asked questions, with the recommendations given:

- **Q-1 Where the R1 pilot runs.** Recommended: **move first, pilot on Yegara.** S00b (domain,
  email, files) and Gate A's evidence would otherwise be set up twice, and real members' data
  would have to be copied from PostgreSQL to MySQL (Y7's riskiest part); counsel's hosting wording
  (C-7) should describe the host the members actually use. The move takes about 7 slices, while
  legal v1 is the longest wait anyway.
- **Q-2 Which database engine the Yegara account runs** (cPanel → phpMyAdmin or "MySQL Databases"
  shows it): MySQL 8 or MariaDB. The planned search uses MySQL's `ngram` full-text parser, which
  MariaDB doesn't have; on MariaDB Y3 needs a trigram table of our own (+~150 lines).
- **Q-3 The domain.** The site and the API on one domain served by the Yegara account (the API
  under `/api`). Which domain is it, and does it come with the hosting?
- **Q-4 Our own backup copy off the server.** JetBackup is "a safety net, not an archive". Free
  options: the nightly encrypted dump uploaded by the cron script to a Google Drive folder of a
  project account (15 GB free) (recommended); or a weekly download to Robera's computer.

## 4. Slice notes

### Y1 — Files on disk (D-646)

Built on `slice/pp1.14-y1-disk-files`, stacked on CI-B (#166).

- **Config:** `STORAGE_DRIVER` (`s3` default, or `disk`); with `disk`, `STORAGE_DIR` (absolute)
  and `STORAGE_URL_SECRET` (32+ characters when hosted) are required and the `S3_*` variables
  aren't; with `s3` every `S3_*` variable is required as before. A preview always gets placeholder
  S3, never the live disk.
- **Adapter:** `storage.disk.ts`; shared key, TTL and cache rules moved to `storage.common.ts`.
  Writes go to `.tmp/` and are renamed into place; the content type lives in `.meta/`.
- **Serving:** `GET /api/v1/files/public/:prefix/:name` and `GET /api/v1/files/private/:prefix/:name`
  (module `files`, registered before identity). Private links carry `exp`, an optional `dl` (the
  download's `Content-Disposition`) and `sig`, an HMAC-SHA256 of bucket, key, expiry and `dl`;
  a wrong or expired link answers 403 and a missing file 404, as S3 does. Headers: the stored type,
  `Cache-Control` (public: a year, immutable; private: `private, no-store`), the API's CSP
  (`default-src 'none'`) and `nosniff`, `Cross-Origin-Resource-Policy: cross-origin` so the web on
  another origin (Pages, until Y5) can show them. With S3 both routes answer 404.
- **Size and type limits** are checked by the upload services before storage, so they hold for both
  adapters (tested on disk: 413, 415).
- **Tests:** `storage.disk.test.ts` (unit: keys, links, tampering, expiry, layout);
  `storage.contract.test.ts` (the same 8 checks on RustFS and on disk through HTTP);
  `files.disk.test.ts` (the whole API on disk: the routes, an avatar upload with its limits and the
  old file deleted, the data export built from files on disk and downloaded through a signed link).
- **Docs:** `production-services.md` §4a. The data inventory is unchanged: keys and columns stay.

### Y2 — MySQL schema and migrations (D-648 to D-655)

Built on `slice/pp1.14-y2-mysql`, stacked on Y1 (#167). PostgreSQL stays the default (Sabona, D-648).

- **Schema:** `prisma/mysql/schema.prisma` is generated by `node tools/ci/check-mysql-schema.mjs
  --write` from `schema.prisma`, `mysql-allow.json` (each item's MySQL line) and `mysql-lines.json`
  (lines valid on both but different on MySQL). Indexed or defaulted strings are `VARCHAR(191)`,
  the rest `TEXT`. The fast job fails when the committed copy is out of date (D-649).
- **Migration:** one baseline, `prisma/mysql/migrations/0000_baseline`, edited after
  `migrate diff --from-empty`: `utf8mb4_0900_ai_ci`, the 9 JSON defaults, `WITH PARSER ngram`, the
  audit genesis row and 4 triggers. `db:drift` is clean on MySQL (D-650).
- **Users:** `db:roles` on a `mysql://` URL creates `app_user` with SELECT, INSERT, UPDATE, DELETE
  on the database; the triggers keep audit rows unchanged for everyone. The triggers need the binary
  log off or `log_bin_trust_function_creators` on: Docker and CI run `--skip-log-bin`, and Robera
  checks Yegara's settings (`production-services.md` §4b) before Y6 (D-651).
- **Client:** `createPrismaClient` picks the MySQL client and the MariaDB adapter for `mysql://`;
  every MySQL session runs `READ COMMITTED`; `insensitive()` and `jsonPath()` cover the two
  query differences; MySQL's foreign-key error 1216 is recognised (D-652, D-655).
- **Config:** `mysql://` accepted; hosted only on `localhost` (D-653).
- **Tests:** `npm run db:deploy:test:mysql`, `db:roles:test:mysql`, `test:int:mysql` (the
  `MYSQL_*_URL_TEST` lines of `.env.example`). 90 of 111 integration files run on MySQL; the 21 in
  `test/mysql-pending.json` all go through the PostgreSQL search SQL (directly, or through the
  outbox handlers that reindex) and come back in Y3. CI's `integration` job runs both databases.
  New checks: the audit triggers, mixed-case queries at the 6 filters, the generator's rules.
- **Unchanged until Y6/Y7:** `load-db.mjs`, `db-activity.mjs`, `remote-db.mjs`, `db-backup.yml`
  (PostgreSQL tools); the data inventory (it lists the PostgreSQL columns; on MySQL only the two
  `tsv_*` columns are missing).

### Y3 — Search and the other raw SQL on MySQL (D-656 to D-660)

Built on `slice/pp1.14-y3-mysql-sql`, stacked on Y2 (#168). Not split: the pending list empties
only with all of it, and a split would leave a 90-line smoke-check slice.

- **Adapters:** `search-documents`, `people-search`, `project-search`, `opportunity-search`,
  `db.probe` and `db-smoke` each have a `*.mysql.ts` form; the module picks one with
  `databaseOf(prisma)` (set by `createPrismaClient` from `providerOf`). `check-raw-sql` allows raw
  SQL in `infrastructure/*.pg.ts` and `*.mysql.ts`; a `*.pg.ts` needs its `*.mysql.ts` (or a
  `*.mysql.md` note). The six notes are replaced by the code.
- **Matching** (`search/infrastructure/keyword.mysql.ts`, D-656): the text is stored normalized,
  split at joiners and padded; a word match needs every query word at a word start; a typo match
  needs 60% of the query's `pg_trgm` trigrams; `MATCH … AGAINST` ranks. Binary comparison, so
  accents count as with `simple`. What differs from PostgreSQL is in D-656.
- **Schema** (`0001_search_text`, D-657): `public_text` and `member_text` are `TEXT` (they were
  `VARCHAR(191)`); the two full-text indexes rebuilt without stopwords.
- **Also:** finished purge steps appended without `push` (D-658); the smoke check on MySQL wants a
  local connection and tries the audit triggers on a scratch row it rolls back (D-659); Hub text
  normalized before it is stored on MySQL.
- **Tests:** all integration files on both databases; new: long text and hyphenated words (both
  databases), the smoke facts, the MySQL matcher and the local-connection check (unit). 112 files,
  781 tests on each database; the browser suite 208 on each, MySQL locally only (D-660).


### Y4 — Email through cPanel SMTP (D-661 to D-665)

Built on `slice/pp1.14-y4-smtp-mail`, stacked on Y3 (#169). Not split: about 350 production lines.

- **Config** (D-661): `MAIL_SMTP_TLS` (`implicit`, `starttls`, `off`; unset: implicit on 465). In
  production, SMTP needs TLS and `MAIL_SMTP_USER` and `MAIL_SMTP_PASS`, and `MAIL_HOURLY_LIMIT` at
  most 150; Resend stays accepted. The certificate is always checked, TLS 1.2 or newer; short
  connection timeouts.
- **Limit** (D-662): `MailSendLimit` (`shared/infrastructure/email/send-limit.ts`): `limit` slots
  as `counters` rows, each taken for an hour by one conditional statement; a sliding hour. Without
  a slot the email job throws `JobDeferredError` and the tick gives it back untouched.
- **Order** (D-663): templates marked `security` (verification, sign-up with an existing address,
  password reset and change, deletion confirm, scheduled, cancelled, final); `jobs.priority`
  (migrations `0021_p1_14_job_priority`, MySQL `0002_job_priority`), 0 first, then oldest first;
  20 of the 120 kept for security emails.
- **Failures** (D-664): 10 attempts, doubling from 2 s; 5xx fails at once except cPanel's hourly
  cap; login, certificate and STARTTLS failures are configuration errors.
- **Smoke** (D-665): `npm run mail:test -- --to <address>` (`src/scripts/mail-test.ts`); not to a
  member's address; prints no host, login or password. Its text approved by Sabona (2026-12-14).
- **Docs:** `production-services.md` §4c: the mailbox, Connect Devices, Email Deliverability
  (SPF, DKIM), DMARC with a forwarder, the settings, the check.
- **Tests:** config rules (unit); the TLS options and error classes (unit); `email.limit.test.ts`
  on both databases: two processes take exactly the limit, the queue order under a limit of 6
  (security first, the rest next hour oldest first, none dropped, other jobs still run), the test
  command, and sign-up, verification, password reset and sign-in through Mailpit.

### Y5 — The web on LiteSpeed (D-666 to D-668)

Built on `slice/pp1.14-y5-litespeed`, stacked on Y4 (#170). Not split: about 460 production lines (590 with the check tools), most of it the preview module.
The domain stays `<domain>` everywhere; nothing in the build depends on its name.

- **Build** (D-666): `vite build` writes `dist/.htaccess` (`apps/web/edge/htaccess.ts`) and
  `dist/web-headers.json` from `security-headers.ts`; `prerender-landing.ts` also writes
  `dist/landing.html` (the shell with the landing inside). `_headers` and `functions/` stay for
  Pages until Y7.
- **Rules:** `/api` untouched; robots, sitemaps and previews rewritten into the API; `/` for
  visitors (no `av_sid`) is `landing.html`, for members `index.html`; `/assets/*` a year immutable,
  a missing one a 404; app paths fall back to `index.html`; build files a 404. The web's headers on
  everything outside `/api` (`SetEnvIf` → `AV_API`).
- **API:** module `web`: `GET /api/v1/web/robots.txt` (sitemap on `APP_ORIGIN`); with
  `WEB_DIST_DIR`, `GET /api/v1/web/pages/:kind/:id` (`u`, `projects`, `opportunities`) renders
  `index.html` with the preview tags under the web's headers (`web-headers.json`), `noindex` unless
  indexable, and `siteAliases` maps the site's own paths (`site-paths.ts`, the same list as the
  `.htaccess` rewrites) in case Passenger passes them unchanged.
- **Proxy** (D-667): `TRUST_PROXY=1`, no `WEB_PROXY_SECRETS` on Yegara; the relay stays for Pages
  until Y7. **CSP** (D-668): `img-src 'self' data: blob:`, `connect-src 'self'`.
- **Checks:** `tools/ci/check-htaccess.mjs` in CI's build job (headers, JSON and API rewrites match
  their sources); `check-csp-hash` covers `landing.html`; the smoke check adds the preview page,
  hashed-asset caching (one origin only) and `'self'` for files on the site's origin.
- **Tested locally:** `tools/ops/htaccess-test.mjs` runs the built site on Apache httpd 2.4.66 in
  Docker, the `api/` folder relaying to a local API as Passenger would: 36 checks, with the API
  seeing either the rewritten or the original address. **Not testable off Yegara:** LiteSpeed's
  own reading of `SetEnvIf`, `Header … env=` and `R=404`; what address Passenger passes; how many
  hops add `X-Forwarded-For` (the `TRUST_PROXY` check, `production-services.md` §4d); AutoSSL.
- **Tests:** `web.pages.test.ts` (both databases): previews, escaping, headers, aliases, no pages
  without `WEB_DIST_DIR`, a 500 without `web-headers.json`; unit tests for the tags, the
  `.htaccess` and the check.
- **Robera:** `production-services.md` §4d (Force HTTPS, AutoSSL, the settings, the check after
  the first deploy).

### Y6a — Deploy and cron (D-669 to D-671)

Built on `slice/pp1.14-y6-deploy`, stacked on Y5 (#171). Y6 split in two: the backups are Y6b.
About 660 production lines, 430 of them without the rehearsal tool; not split further, since the
rehearsal is the release's test.

- **Release** (D-670): `node tools/release/release.mjs [--ftp-host … --ftp-user …]` builds one
  commit in a clean worktree and writes `ayoungvest-<sha>.tar.gz` and `.sha256`; it prints the one
  command for cPanel → Terminal, which runs `deploy/activate.sh`: packages (only when the lockfile
  changed), migrations as the owner, triggers, code (`dist.prev` kept), seed, site (assets first,
  old ones kept 30 days), `tmp/restart.txt`, then health must report the new commit. Three
  releases kept; rollback with `AV_SKIP_MIGRATIONS=1`. `app.cjs` is Passenger's startup file.
- **Packages** (D-671): the runtime lockfile comes from the repo's lockfile and root `overrides`;
  any version the repo doesn't have stops the release.
- **Triggers** (D-669): out of the MySQL baseline into `scripts/db-audit-triggers.mjs` (release
  and `db:roles`); `MYSQL_AUDIT_TRIGGERS=off` leaves the hash chain check as the guard.
- **Connections and cron** (D-670): `DATABASE_POOL_SIZE` (3 hosted, 2 for a tick);
  `CRON_TICK_MINUTES` (5) sets the tick's budget; `deploy/cron-tick.sh` loads Setup Node.js App's
  Node and logs to `~/logs/ayoungvest-tick.log`. The seed is compiled (`src/scripts/db-seed.ts`).
- **Server commands:** `npm run db:smoke` (accepts `<cpanel-user>_app`), `db:activity` (MySQL
  form), `mail:test`, `admin:create`, `outbox:status`, in `~/ayoungvest-api`.
- **Tested locally:** `tools/release/rehearse.mjs` on a real archive: 11 checks pass (Docker makes
  `db:smoke` stop at its locality test; D-671). **Not testable off Yegara:** Passenger, LiteSpeed,
  Setup Node.js App's environment, the FTPS upload, Yegara's process, connection and cron limits.
- **Tests:** unit tests for the settings, the pool size, the tick budget, the app login and the
  release's package checks.
- **Robera:** `production-services.md` §4e (the Node.js app, `.env`, each release, the cron job,
  the checks, rollback).

### Y6b — Backups (D-672, D-673)

Built on `slice/pp1.14-y6b-backups`, stacked on Y6a. About 440 production lines (380 without comments), not split.

- **Encryption** (D-672): `scripts/backup-crypt.mjs`, a new AES-256-GCM key per file encrypted to
  an RSA-4096 public key; `BACKUP_PUBLIC_KEY` is all the server holds. `scripts/backup-keys.mjs
  new` makes the pair (private key under its own passphrase, kept in Bitwarden); `open` decrypts
  one file and refuses a changed or cut-short one.
- **Nightly** (D-673): `deploy/backup.sh` (cron 03:15) → `scripts/backup.mjs`: `mysqldump` as the
  owner (option file, never the password as an argument) → gzip → encrypted; `STORAGE_DIR`'s
  folders the same; `.part` until complete; a dump without its closing line fails; 30 days kept;
  the heartbeat with name and size; `~/logs/ayoungvest-backup.log`.
- **Weekly copy (Q-4):** the monitor keeps the newest backup's name and size from the heartbeat;
  its Monday message reminds Robera with `BACKUP_DOWNLOAD_URL` (cPanel). The monitor's URLs for
  Yegara are in `production-services.md` §4f.
- **Tested locally:** `backup.test.ts` (encryption round trip, a changed, cut-short or foreign
  file, the wrong passphrase, names, expiry, the option file, a run with a stand-in mysqldump and
  a heartbeat server, a dump cut short); `monitor.test.mjs`; the rehearsal runs `backup.sh` on the
  real database through Docker's mysqldump and opens both files (12 checks pass). **Not testable off
  Yegara:** that cPanel's `mysqldump` is on cron's path, the disk quota with 30 nights of files.
- **Robera:** `production-services.md` §4f (the key pair, two settings, the cron line, the check,
  the monitor's settings, the Monday download).

### Y7 — Restore, the drill and the documents (D-674 to D-676)

Built on `slice/pp1.14-y7-restore`, stacked on Y6b (#173): the local part. The cut-over itself
(the stand-ins switched off) and the drill on Yegara are Robera's steps; no data copy (D-647).
About 500 production lines without comments (270 of them the drill tool), not split.

- **Restore** (D-674): `npm run restore` on the server (`scripts/backup-restore.mjs`): a new,
  empty database only; the dump through `mysql` (option file), its triggers left out and made
  again; newer migrations; files unpacked, folders there before moved aside. `restore.md` A:
  JetBackup first (A2), ours (A3), what a restore undoes (A4), the drill (A5, `.env.drill`); B
  keeps Supabase until the cut-over.
- **Drill** (D-675): `tools/release/restore-drill.mjs` at load-test size: 0.9 minutes from the
  opened backup to a healthy API, every table and file identical (`availability.md`).
  `docker-mysql.mjs` gives the drill and the rehearsal the same Docker clients.
- **Documents** (D-676): the data inventory's "Where the data is held" (generated); `encryption.md`
  Yegara rows and O-3; Robera's copies kept five weeks; the reminder, `availability.md` and
  r1-gate A5 point at `restore.md` A5.
- **Tests:** `backup-restore.test.ts` (trigger blocks dropped in any chunking, the backup's time,
  the arguments); the drill; the rehearsal (12 checks).
- **Robera:** `production-services.md` §4g (the cut-over), `restore.md` A5 each quarter, O-3 (ask
  Yegara about disk encryption and the server's location).

### Y9 — Backups and the restore on PostgreSQL (D-681)

Built on `slice/pp1.14-y9-pg-backups`, from `main` (`8083a86`). About 590 production lines net
(770 added, 180 removed): the server scripts ~270, the drill, the rehearsal and the Docker helper
~320. Not split: the drill and the rehearsal are the scripts' test.

- **Why:** production on Yegara is PostgreSQL 13.23 (D-678); Y6b and Y7 backed up and restored
  with `mysqldump` only, and the GitHub `db-backup` hasn't run since 2026-12-06, so the live site
  had no backup of its own.
- **Checked first, over SSH:** `pg_dump`, `pg_restore`, `psql` 13.23 in `/usr/bin`, the server's
  version: no fallback needed.
- **Backup** (`backup.mjs`, `pg-client.mjs`): `pg_dump --format=plain --schema=public --no-owner
  --no-privileges --no-comments`, the password in a PGPASSFILE in a private temporary folder;
  the Y6b rules unchanged (RSA-4096 + AES-256-GCM per file, `.part`, closing line, 30 days,
  heartbeat with name and size).
- **Restore** (`backup-restore.mjs`, `db-grants-pg.mjs`): a new, empty database only; `psql` in
  one transaction that stops at the first error, restore-sql.mjs for the schema's `CREATE`; the
  newer migrations; the app login's grants when the app has a login of its own (`db:roles` now
  uses the same statements).
- **Rehearsed:** `restore-drill.mjs` (default PostgreSQL 13.23 without pg_trgm, `--db mysql` for
  Y7's) and `rehearse.mjs` (the same, one login as on Yegara; now also restores its backup with
  `.env.drill`). Timings in `availability.md`. `release.test.mjs` checks every server script's
  imports are shipped.
- **On Yegara (2026-12-21):** the scripts copied in (the API stays on `8083a86`),
  `BACKUP_PUBLIC_KEY` set, `15 3 * * * bash /home/youngvng/ayoungvest-api/deploy/backup.sh` in
  the crontab, one backup run by hand, opened with `backup-keys.mjs`, restored into the scratch
  database `youngvng_drill` (cPanel allows a second database), compared, deleted.
- **Restored deletions** (D-682, Sabona chose A on 2026-12-22): `npm run privacy:redelete`
  deletes again, at once and without email, the accounts deleted after the backup (restore.md
  A4); the tick stays paused from before the restore until then. `privacy.redelete.test.ts` on
  both databases. Y6b's Monday reminder text approved the same day.
- **Open:** the private key into Bitwarden (Sabona); the heartbeat URL (the monitor isn't set up);
  whether JetBackup covers PostgreSQL (Robera); the backup alert's text (Sabona's approval). A release from `main` before this merges would put the MySQL-only
  `backup.mjs` back.

### Y10 — Production settings on Yegara (D-683)

Built on `slice/pp1.14-y10-production`, stacked on Y9 (#183). About 150 production lines (the log
file ~60, config ~35, the sign-up gate ~10, the smoke check ~35), plus tests; the rest is work on
the live server and documents.

- **Why:** the live site ran `APP_ENV=staging` with an unreachable SMTP host and no Sentry, so no
  email went out (verification, reset, deletion, export) and Gate A's A1, A4 and A8 couldn't move.
- **Email (live):** `no-reply@youngvest.net` made with `uapi` over SSH, password generated on the
  server into `.env`; host `zombie.hostns.io` on 465 (implicit TLS) because `mail.youngvest.net`
  is behind Cloudflare's proxy; SPF, DKIM, reverse DNS valid; `mail:test` → Gmail: SPF, DKIM,
  DMARC pass, inbox (`production-services.md` §4c).
- **Sentry:** Sabona chose to switch now; `SENTRY_DSN=off` is accepted in production (read as
  unset, warned at each start). When the DSN arrives it's one line (`production-services.md` §5).
- **The log** (`log-file.ts`, `LOG_FILE`, `LOG_FILE_MAX_MB`): lsnode keeps only stderr, so the
  API's stdout log was lost. Now `~/logs/ayoungvest-api.log` (600), moved to `.1` at 10 MB.
- **`TRUST_PROXY`:** measured with the D-190 pair against the live API: `1` is right.
- **Sign-up closed** (`SIGN_UP_OPEN=false`): `POST /auth/sign-up` is a 404 before anything is read,
  until legal v1 (A3). Sign-in unaffected (`identity.sign-up.test.ts`).
- **Switched:** release `f0dea25` activated first, then `APP_ENV=production`, `SENTRY_DSN=off`,
  `LOG_FILE`, `SIGN_UP_OPEN=false` in `.env` (backup `.env.before-y10`), checked, restarted; the start
  line says `appEnv: production`. Secrets kept (48 random characters each, already real).
- **Smoke check** (`--mail-dns cpanel`, `--sign-up closed`): 12 of 12 pass on the live site.
- **Run once on the live site (2026-12-22):** password reset (`tester5`), data export (`tester4`),
  deletion of the throwaway `y10-delete@youngvest.net` through the email confirmation; the purge
  is due 2026-12-29 16:47 UTC. Test mailboxes for those three addresses (passwords in
  `~/.config/ayoungvest/live-test-mailboxes.txt`).
- **Docs:** `r1-gate.md` (A1 50 of 54, A5 met, A8, A6, W3, the blockers), `production-services.md`
  (§4c, §4h, §5, §6, §7, §9), `ops/monitor/README.md` ("On Yegara"), `encryption.md` (the mail
  server, the log, TLS measured), the data inventory (email through Yegara, the log).
- **Open:** the Sentry account (Sabona); the monitor and its heartbeat URL (Robera); DMARC's
  `rua=` (Yegara's DNS); the 12-29 purge check; a Bitwarden copy of the server's `.env` secrets
  (no backup holds them); one project upload for PRJ-04.

### Y11 — `main` on Yegara, the stand-ins and MySQL removed (D-684)

Built on `slice/pp1.14-y11-main-on-yegara`, from `main` after #183 and #184 merged (`72e35f3`).
About 360 production lines added and 6,100 removed (tests, docs and generated code excluded); 189
files in the code commit.

- **Why:** the site has run only on Yegara since Y8/Y10, but it ran Y10's branch, not `main`, and
  the code still carried every stand-in (Render, Supabase, Cloudflare Pages and R2, Resend) and a
  MySQL form no host of ours runs.
- **Release from `main`:** #183 and #184 merged at Sabona's request (#184 retargeted to `main`
  first). `72e35f3` built with `release.mjs`, uploaded with scp, activated; `.env` unchanged. The
  first activation stopped at the migrations with no Prisma error; by hand they were up to date and
  the second activation passed. Health shows `72e35f3…`, the smoke check 12 of 12, one backup by
  hand on `main`'s scripts. So `start-release.mjs` now says how a failed run ended (status, signal,
  spawn error) and retries once when Prisma reported no error.
- **Stand-ins (Sabona: "forget all supabase render or anything except yegara"):** removed
  `functions/`, the relay and `WEB_PROXY_SECRETS`, `_routes.json`, `_headers` and the prerendered
  fragment; `render.yaml`, preview mode (`IS_PULL_REQUEST`, `APP_ENV=preview`, `RENDER_GIT_COMMIT`);
  `remote-db.mjs`, `db-url.mjs` and the Supabase CA; the Resend mailer and `MAIL_PROVIDER`; the S3
  adapter, `STORAGE_DRIVER`, RustFS and its CI steps; `db-backup.yml` (still backing up the
  stand-in). The docs that existed only for them went or were rewritten for Yegara
  (`deploy.md`, `production-services.md`, `restore.md`, `local-dev.md`, `breach-response.md`,
  `encryption.md`, the monitor's README); historical slice notes and the decision log stay.
- **MySQL (Sabona chose "remove"):** the second schema and client, the six `*.mysql.ts` forms, the
  MariaDB driver, the audit-trigger script, the MySQL paths of the scripts, the drill and the
  rehearsal, Docker's and CI's MySQL. Each `*.pg.ts` has a `*.mysql.md` note pointing at
  `git show 72e35f3:<path>.mysql.ts`, so PORT-01's guardrail stays (`check-raw-sql.mjs`).
- **Local dev:** Docker runs PostgreSQL and Mailpit only; files go to `apps/api/.storage`
  (`STORAGE_DIR=.storage` in `.env.example`), each integration test file to its own temp folder,
  the browser tests to one under the system's temp folder, with file links on the web's origin as
  on Yegara (the profile-photo test runs in CI again).
- **Small choices:** the pg pool takes `DATABASE_POOL_SIZE` only when set (as it has run since Y8);
  the authorization inventory's `signedLink` flag; the smoke check takes a 7-character commit and
  cPanel's mail records by default; the monitor's defaults are Yegara's two addresses.
- **Gate A rechecked** (`docs/launch/r1-gate.md`): CI on `main` green except the MySQL job removed
  here; ZAP (no high) and Lighthouse (LCP 0.76 s, CLS 0) from Actions on `main`; A2 and W1 wait for
  a review of Y1 to Y11 (R1c). Still 3 of 16.
- **Checks:** fast job; `test:int` on PostgreSQL, 114 files and 790 tests; `rehearse.mjs` 12 of 12;
  the touched browser specs (24 passed).
- **Next release:** the first one with this branch installs packages (the lockfile lost the AWS
  SDK and MariaDB); afterwards delete `STORAGE_DRIVER` and `MAIL_PROVIDER` from the server's `.env`
  (ignored) and the old build files left in `~/ayoungvest` (`_headers`, `_routes.json`,
  `prerender/`; the `.htaccess` refuses them meanwhile).
- **Open:** the Sentry account and DSN, the backup alert's text, the backup private key and the
  server's `.env` secrets into Bitwarden, DMARC `rua` (Sabona); the monitor (Robera); the 12-29
  purge check (A8, PRF-08); R1c.

### Y12 — The vite fix live, the crop dialog fixed (D-685)

Built on `slice/pp1.14-y12-release-ci`, from `main` at `9004a1c` (Sabona merged #188, #176, #179,
#185 and #186 on 2026-12-23).

- **Release:** `9004a1c` built with `release.mjs`, uploaded with scp, activated in 18 s (packages
  reinstalled: no AWS SDK or MariaDB driver). Then, over SSH: `.env` copied to `.env.before-y11`,
  the ignored `STORAGE_DRIVER` and `MAIL_PROVIDER` lines deleted, `.env` checked, the API
  restarted; `_headers`, `_routes.json` and `prerender/` deleted from `~/ayoungvest`. Health shows
  `9004a1c…`, the smoke check 12 of 12, one backup by hand (16:40 UTC). The vite alerts (#25, #26,
  critical) are closed in production before SEC-07's deadline.
- **CI on `main`:** the browser job failed on the photo test Y11 had switched on. CI builds the web
  with `NODE_ENV=test`, so React runs in development mode, and StrictMode's extra effect clean-up
  revoked the crop dialog's blob URL before the photo loaded; Save stayed disabled until the 30 s
  timeout. Fixed in `CropDialog.tsx`: a callback ref with a clean-up makes and revokes the URL with
  the `<img>` itself. Reproduced and checked locally with `NODE_ENV=test`. Production never ran
  the double clean-up, so the live site was not affected.
- **Small choice:** `getByLabel('Name', { exact: true })` in the profile spec (a retry also matched
  `Link name`).
- **Dependencies (stacked PR, D-686):** npm overrides put `mysql2` 3.26.1 under Prisma 7.10.1
  (alert #29) and `semver` 7.8.6 for the 7.x users (alert #28); #187's Prisma 8.0.1 is a day old
  and a major ahead of the client, so it waits for its own slice.
- **Open:** A1 waits for a fully green CI run on `main` after this merges; R1c.
