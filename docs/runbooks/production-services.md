# Production services: setup checklist (PP1.14-S00b)

Domain, email (Resend), file storage (Cloudflare R2), error tracking (Sentry), then the switch to
`APP_ENV=production`. Decisions: D-189, D-239, D-589, D-592. It replaces
`email-and-storage-setup.md` (2026-11-20).

**Who does what.** The founder creates the accounts, pays where something costs money, and enters
every secret in the dashboards. Claude never sees a key, a password or a DSN. After each step the
founder sends back only what the step's "Send back" line asks for. Claude checks it and runs the
smoke check (§6).

**Facts and prices.** The plan facts below were read on the providers' pages on 2026-11-20 (the
sources are at the end). Check them again on the day; if a page shows something different, stop and
tell Claude. No price is written here: each cost is read on the provider's page on the day and
approved by the founder first.

## 0. Before you start: the order matters

1. **The S00b PR must be merged and deployed first.** Before it, `render.yaml` held placeholder
   values, and every push to `main` wrote them back over anything set in the dashboard. Since S00b
   these settings are `sync: false`: Render keeps whatever is in the dashboard.
2. Render also **keeps variables that `render.yaml` no longer lists**. You delete those by hand (step
   2.6).
3. `APP_ENV` stays `preview` until step 7. In `preview` the API accepts the old placeholders, so
   steps 1–6 can be done one at a time without breaking anything.

**Send back:** "S00b deployed" once `GET https://ayoungvest-api.onrender.com/api/v1/health` shows
the S00b merge commit as `version`.

## 1. The domain (a cost: approve first)

1. In the **same Cloudflare account** as Pages: **Domain Registration → Register Domains**. Search
   for the name you want, for example `ayoungvest.com`. Read the price on the page, and decide.
   Buying it here means Cloudflare manages its DNS, which steps 2–4 need.
2. **Workers & Pages → `ayoungvest` (the Pages project) → Custom domains → Set up a custom
   domain:** the domain itself (for example `ayoungvest.com`). Wait until it shows **Active**.
3. Check `https://<domain>/robots.txt`: its last line must be `Sitemap: https://<domain>/sitemap.xml`.
4. **Send `pages.dev` to the domain (S04, D-593):** so search engines see one address. Cloudflare
   dashboard → **Bulk Redirects** (under Rules): create a list with one redirect, source URL
   `ayoungvest.pages.dev`, target `https://<domain>`, status **301**, with **Preserve query string**,
   **Subpath matching** and **Preserve path suffix** on; then a Bulk Redirect rule that uses the
   list. Check: `https://ayoungvest.pages.dev/opportunities` opens `https://<domain>/opportunities`.
   (Free; no code and no Function call per page view.)
5. **Minimum TLS 1.2 (SEC-06, R2):** the domain → **SSL/TLS → Edge Certificates → Minimum TLS
   Version → TLS 1.2**. Cloudflare's default is TLS 1.0 (`docs/security/encryption.md`).

**Send back:** the domain name, "Pages custom domain active" and "Minimum TLS 1.2 set".

## 2. Resend (email)

**Free plan (resend.com/pricing, 2026-11-20):** $0 a month, 3,000 emails a month, at most 100 a day,
3 domains. Sending needs a verified domain you own (step 1).

1. Create an account at resend.com, on the Free plan.
2. **Domains → Add domain:** a sending subdomain, for example `mail.ayoungvest.com`. Choose the EU
   region if Resend offers a choice.
3. Resend shows DNS records (an MX record and SPF on a `send.` name, a DKIM record on
   `resend._domainkey.`, possibly others). Add **each one exactly as shown** in **Cloudflare → the
   domain → DNS → Records**. Then press **Verify** in Resend and wait for **Verified**.
4. **API Keys → Create API key:** permission **Sending access**, limited to that domain. Copy it
   once into Bitwarden; Resend won't show it again.
5. **Render → `ayoungvest-api` → Environment** (reveal each value before you paste, D-409):

   | Key | Value |
   |---|---|
   | `MAIL_PROVIDER` | `resend` |
   | `RESEND_API_KEY` | the key from step 4 (secret) |
   | `MAIL_FROM` | `AyoungVest <no-reply@mail.ayoungvest.com>` (your verified domain) |

6. **Delete `MAIL_SMTP_HOST` and `MAIL_SMTP_PORT`** in the same screen. Resend doesn't use them, and
   production refuses their placeholder values (D-592).
7. Save, without deploying yet.

**Send back:** the sending domain, and the DNS **names** Resend asked for (not the values), so the
smoke check looks in the right place.

## 3. DMARC (email authentication policy)

DMARC tells receiving servers what to do with mail that fails SPF and DKIM. We start by only
watching (`p=none`), with the reports going to Cloudflare (D-592).

1. **Cloudflare → the domain → Email → DMARC Management** (that was the menu name when this was
   written). Check on the page whether it costs anything. If it does, stop and ask. If it's free,
   turn it on. It adds or updates the `_dmarc` TXT record with Cloudflare's report address.
2. Check that the record at `_dmarc.<domain>` starts with `v=DMARC1; p=none`.
3. **In two weeks** (write the date in the slice notes): if the reports show only our own mail
   passing, change `p=none` to `p=quarantine`. Claude reads the reports with you.

**Send back:** "DMARC on", and the date for the two-week check.

## 4. Cloudflare R2 (files)

**Free tier (R2 pricing page, 2026-11-20):** each month 10 GB stored, 1 million Class A (write) and
10 million Class B (read) operations, free egress, for **Standard** storage only. R2 must be
subscribed to before API tokens can be made. Subscribing may ask for a payment method even if usage
stays within the free tier: approve that first.

1. **R2 Object Storage →** subscribe (see above).
2. **Create two buckets:** Standard storage, location **EU** (jurisdiction "European Union" if
   offered):
   - `ayoungvest-public`: avatars and project images shown to everyone;
   - `ayoungvest-private`: files only members may download; never made public.
3. **Public bucket only:** bucket → **Settings → Custom Domains → Add**, for example
   `files.ayoungvest.com`. Don't turn on the `r2.dev` address: it's rate-limited and meant for
   development only.
4. **No CORS rule is needed.** Uploads go through the API, and private files are signed links the
   browser opens directly (checked in §6).
5. **API token:** R2 → **Manage API tokens → Create Account API token**, permission **Object Read &
   Write**, limited to the two buckets. Cloudflare shows an **Access Key ID** and a **Secret Access
   Key** once: copy both into Bitwarden. Note the S3 endpoint it shows for EU buckets
   (`https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com`).
6. **Render → `ayoungvest-api` → Environment**, then save without deploying:

   | Key | Value |
   |---|---|
   | `S3_ENDPOINT` | the EU endpoint from step 5 |
   | `S3_REGION` | `auto` |
   | `S3_ACCESS_KEY_ID` | from step 5 (secret) |
   | `S3_SECRET_ACCESS_KEY` | from step 5 (secret) |
   | `S3_BUCKET_PUBLIC` | `ayoungvest-public` |
   | `S3_BUCKET_PRIVATE` | `ayoungvest-private` |
   | `S3_PUBLIC_BASE_URL` | `https://files.ayoungvest.com` (the custom domain) |

   `S3_FORCE_PATH_STYLE` stays `true` (it comes from `render.yaml`).

**Send back:** the public files domain, and "R2 values saved".

### 4a. Files on the server's disk instead (Yegara, PP1.14-Y1, D-646)

On Yegara shared hosting there is no R2: the API keeps files in a folder on the account's disk and
serves them itself (`STORAGE_DRIVER=disk`). Public files (photos) are at
`<API_ORIGIN>/api/v1/files/public/<prefix>/<name>`, cached for a year; private files (post and
project images, evidence, exports) only through a link signed with `STORAGE_URL_SECRET` that expires
after at most an hour (an export link after 5 minutes), as R2's signed links did. Serving a file reads
no session and uses no database connection. Same size and type limits as with R2 (they are checked
before storage).

| Variable | Value |
|---|---|
| `STORAGE_DRIVER` | `disk` |
| `STORAGE_DIR` | an absolute folder **outside** `public_html`, e.g. `/home/<cpanel-user>/ayoungvest-files` |
| `STORAGE_URL_SECRET` | a new random secret of at least 32 characters (secret; changing it ends the open links) |

The `S3_*` variables are then not needed. Layout: `public/` and `private/` hold the files,
`.meta/` their content types, `.tmp/` writes in progress; back up `public/`, `private/` and `.meta/`
together (§4f). The files are not encrypted at rest on shared hosting:
`encryption.md` changes with the move (Y7).

### 4b. The MySQL database on Yegara (PP1.14-Y2, D-648 to D-653)

On Yegara the database is the account's MySQL, reachable only from the same server (`localhost`,
no TLS needed). Two users, as with PostgreSQL (D-251): the **owner** runs the migrations; the
**app** user, which the API uses, may read and write rows but has no right to change tables. Audit
rows are protected by triggers the release creates after the migrations (D-651, D-669): nobody can
change or delete them, not even the owner.

1. **Check first (needed before the first release, §4e), in phpMyAdmin → SQL**, and send Sabona the three values:
   `SHOW VARIABLES WHERE Variable_name IN ('version', 'log_bin', 'log_bin_trust_function_creators');`
   The audit triggers can be created when `log_bin` is `OFF` or `log_bin_trust_function_creators`
   is `ON`. If neither, we keep the audit log's hash chain check instead (it shows any change):
   `MYSQL_AUDIT_TRIGGERS=off` in the settings (§4e). The release says so if it is needed.
2. cPanel → **MySQL® Databases** → *Create New Database*: `ayoungvest` (cPanel adds your account
   name in front, e.g. `<cpanel-user>_ayoungvest`).
3. *Add New User*: `owner`, with a password from the generator made of **letters and digits only**,
   32 characters (symbols would have to be encoded in the URL). *Add User To Database*: owner →
   the database, **ALL PRIVILEGES**.
4. *Add New User*: `app`, another letters-and-digits password. *Add User To Database*: app → the
   database, tick **only SELECT, INSERT, UPDATE, DELETE**.
5. The API's settings (`.env`, §4e), both secret:

| Variable | Value |
|---|---|
| `DATABASE_URL` | `mysql://<cpanel-user>_app:<app password>@localhost:3306/<cpanel-user>_ayoungvest` |
| `MIGRATION_DATABASE_URL` | `mysql://<cpanel-user>_owner:<owner password>@localhost:3306/<cpanel-user>_ayoungvest` |

In a hosted environment a `mysql://` URL must point at `localhost` (the API refuses any other host,
D-653). The tables are created by the release (§4e), run as the owner.

### 4c. Email through the Yegara mailbox (cPanel SMTP, PP1.14-Y4, D-661 to D-665)

On Yegara the API sends through the account's own mail server instead of Resend: nothing to buy,
the hosting includes it. The server sends at most 150 emails an hour for the account; the API
stays at **120 in any 60 minutes**, counted for all its processes together (D-662). Emails over
that wait in the queue and go out in the next window, oldest first, none dropped; verification,
password reset and deletion emails go before the others and always have 20 of the 120 kept for
them (D-663). Production refuses SMTP without TLS or without the login (D-661).

The domain is the one we already have (its name before Y5); `<domain>` below.

1. cPanel → **Email Accounts → Create**: `no-reply@<domain>`, a password from the generator
   (store it in Bitwarden; Sabona never needs it). It is the sender; a member who answers an
   email lands in this mailbox.
2. On that account: **Connect Devices**. Under *Secure SSL/TLS Settings* note the **outgoing
   server** and the **SMTP port** (usually `mail.<domain>` and `465`). Send these two to Sabona.
3. cPanel → **Email Deliverability**: the domain must show **SPF** and **DKIM** as *Valid*. If it
   says *Problems exist*, press **Manage** and then **Install the suggested record** for each.
   This works when the domain's DNS is on Yegara (cPanel's Zone Editor). If the DNS is somewhere
   else, copy the suggested SPF and DKIM records shown there into that DNS exactly, then check
   again here.
4. **DMARC** (watching only, as §3; reports to a free forwarder): cPanel → **Forwarders → Add
   Forwarder**: `dmarc@<domain>` to your own address. Then add a TXT record (Zone Editor, or the
   DNS host) named `_dmarc.<domain>` with
   `v=DMARC1; p=none; rua=mailto:dmarc@<domain>`. In two weeks, if the reports show only our own
   mail passing, change `p=none` to `p=quarantine` (§3.3).
5. The API's settings (`.env`, §4e), the password secret:

   | Variable | Value |
   |---|---|
   | `MAIL_PROVIDER` | `smtp` |
   | `MAIL_SMTP_HOST` | the outgoing server from step 2, e.g. `mail.<domain>` |
   | `MAIL_SMTP_PORT` | `465` |
   | `MAIL_SMTP_TLS` | `implicit` (or `starttls` with port `587`) |
   | `MAIL_SMTP_USER` | `no-reply@<domain>` |
   | `MAIL_SMTP_PASS` | the mailbox password (secret) |
   | `MAIL_FROM` | `AyoungVest <no-reply@<domain>>` |

   Leave `MAIL_HOURLY_LIMIT` unset (120) and `RESEND_API_KEY` out. The server's certificate is
   always checked: if the test below says `TLS failed`, the host doesn't match the certificate;
   use exactly the host that Connect Devices shows under *Secure* settings.
6. **Check** after the first release (§4e), in cPanel → Terminal: `cd ~/ayoungvest-api`, then with
   your own address
   (never a member's; the command refuses members' addresses):
   `npm run mail:test -- --to <your address>`. It prints `mail:test: sent (smtp, TLS, signed in);
   1 of 120 emails this hour.` and never the host, the login or the password. In Gmail:
   **⋮ → Show original**: SPF, DKIM and DMARC must each say **PASS**. Claude checks the public
   records: `node tools/ops/smoke-production.mjs … --mail-domain <domain> --spf-name <domain>
   --dkim-name default._domainkey.<domain>`.

**Send back:** the outgoing server and port (step 2), "SPF and DKIM valid", "DMARC added" with the
date for the two-week check, and the `mail:test` line.

**Done on the live site (PP1.14-Y10, 2026-12-22, D-683).** Over SSH with cPanel's `uapi` (the
password made on the server and written straight into `.env`, never shown, typed or sent through
the cPanel MCP):

- The mailbox `no-reply@youngvest.net` (quota 250 MB). Its password exists only in
  `~/ayoungvest-api/.env`; to change it: cPanel → Email Accounts → Manage → password, then the
  same value in `.env` and `touch ~/ayoungvest-api/tmp/restart.txt`.
- **The host is `zombie.hostns.io`, not `mail.youngvest.net`:** `mail.youngvest.net` resolves to
  Cloudflare's proxy (the domain's DNS is in Yegara's client area, Cloudflare-backed), which
  carries no SMTP. The server's own name has a certificate that verifies (`openssl s_client
  -verify_hostname`: return code 0); `localhost` doesn't match it. Settings: `MAIL_SMTP_HOST=
  zombie.hostns.io`, `MAIL_SMTP_PORT=465`, `MAIL_SMTP_TLS=implicit`, `MAIL_SMTP_USER=
  no-reply@youngvest.net`, `MAIL_FROM=AyoungVest <no-reply@youngvest.net>`. It accepts TLS 1.2 and
  1.3 and refuses 1.0 and 1.1.
- **Email Deliverability** (`uapi EmailAuth validate_current_spfs|dkims|ptrs`): SPF valid
  (`v=spf1 ip4:91.204.209.13 include:spf.hostns.io +a +mx -all`), DKIM valid
  (`default._domainkey.youngvest.net`), reverse DNS valid (`zombie.hostns.io`). Nothing to install.
- **DMARC** already published: `v=DMARC1; p=none;` with no report address. The `rua=` forwarder
  of step 4 is still to add (the record is in Yegara's client area, not in cPanel's Zone Editor).
- `npm run mail:test -- --to <Sabona's Gmail, a + alias>` (the admin's own address is a member's
  and refused): `mail:test: sent (smtp, TLS, signed in); 1 of 120 emails this hour.` Gmail →
  Show original: **SPF PASS** (sent out through Yegara's relay 213.5.181.245, covered by
  `include:spf.hostns.io`), **DKIM PASS** (`youngvest.net`), **DMARC PASS**; in the inbox, not spam.
- The smoke check reads these names with `--mail-dns cpanel` (§6).

### 4d. The site on Yegara (LiteSpeed, PP1.14-Y5, D-666, D-667)

On Yegara the site and the API share the domain: the site is the `public_html` folder, the API
the Node.js app at `https://<domain>/api`. The release (§4e) copies the built site into
`public_html`, including its `.htaccess` (security headers, page rules, caching); nothing in it is
edited by hand. There is no relay and no relay secret.

1. cPanel → **Domains**: for `<domain>`, turn **Force HTTPS Redirect** on.
2. cPanel → **SSL/TLS Status**: `<domain>` and `www.<domain>` show a valid certificate
   (AutoSSL, free). If not, press **Run AutoSSL** and check again later.
3. The API's settings (`.env`, §4e):

   | Variable | Value |
   |---|---|
   | `APP_ORIGIN` | `https://<domain>` |
   | `API_ORIGIN` | `https://<domain>` |
   | `WEB_DIST_DIR` | `/home/<cpanel-user>/public_html` |
   | `TRUST_PROXY` | `1` |

   Leave `WEB_PROXY_SECRETS` out.
4. **After the first deploy:** the `TRUST_PROXY` check (`deploy.md` §6) with `https://<domain>`
   instead of the Render address; the two `request completed` lines are in the API's log file
   (cPanel → File Manager → the app folder → `stderr.log`, or Terminal:
   `grep <request id> ~/<app folder>/stderr.log`). Send Sabona `clientIp` and `xffCount` of each.
5. Claude runs the smoke check with `--api`, `--web` and `--files` all `https://<domain>`. It
   covers what can't be tried before Yegara: that LiteSpeed sends the web's headers on pages
   but not on `/api`, the link-preview pages, the landing page and the caching.

**Send back:** "HTTPS forced, certificate valid", and the two log lines' `clientIp` and `xffCount`.

### 4e. The API app and each release (Yegara, PP1.14-Y6, D-669 to D-671)

The release is built on a developer's machine and arrives as one file; on Yegara you paste one
command into cPanel → Terminal. Nothing is built on the server. Once, before the first release:

1. cPanel → **Setup Node.js App → Create Application**: Node.js version **24** (or the newest
   offered above it), Application mode **Production**, Application root `ayoungvest-api`,
   Application URL `<domain>/api`, Application startup file `app.cjs`. **Create**. Leave its
   environment variables empty: the settings are in one file (step 3), which the cron job reads too.
2. cPanel → **File Manager**: a folder `ayoungvest-releases` in your home folder (next to
   `public_html`).
3. In `ayoungvest-api`: a new file `.env` (File Manager → **Settings → Show Hidden Files**), one
   `NAME=value` per line: the settings of §4a to §4d, the rest as on Render (`render.yaml`'s
   `ayoungvest-api` list, new secrets generated as for Render), and:

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `APP_ENV` | `preview` (`production` only at §7) |
   | `JOB_TICK` | `cron` |
   | `MYSQL_AUDIT_TRIGGERS` | `on`, or `off` if §4b step 1 said neither |

   Leave `DATABASE_POOL_SIZE` and `CRON_TICK_MINUTES` out (3 connections per process, a tick every
   5 minutes: together under Yegara's 20 connections). Then **Change Permissions**: `600`.

**Each release:**

4. Sabona (or whoever builds) sends `ayoungvest-<commit>.tar.gz` and its `.sha256`, or uploads
   them with the release script over FTPS. Otherwise upload both into `ayoungvest-releases`
   (File Manager → **Upload**).
5. cPanel → **Terminal**: paste the one line the release printed (`cd ~/ayoungvest-releases &&
   sha256sum -c … && tar -xzf … && bash release-<commit>/deploy/activate.sh`). It takes about 3
   minutes the first time, under 1 minute when no package changed, and ends with
   `Done in … s: <commit> is live`. If it stops, the previous release keeps running; send Sabona
   the last 20 lines.
6. **First release only:** cPanel → **Cron Jobs → Add New Cron Job**, *Every 5 minutes*, the
   first command the release printed: `bash /home/<cpanel-user>/ayoungvest-api/deploy/cron-tick.sh`
   (the second, the backup, is §4f).
   If cPanel refuses every 5 minutes, choose the shortest it allows and set `CRON_TICK_MINUTES` to
   that number in `.env`. The tick writes to `~/logs/ayoungvest-tick.log`.
7. **Check**, in Terminal: `cd ~/ayoungvest-api && npm run db:smoke` must print
   `ok: <cpanel-user>_app on this machine; …`; then `npm run db:activity` (connections per login,
   no password shown); then `mail:test` (§4c step 6).

**Rollback** (a release that works worse than the one before): in Terminal,
`AV_SKIP_MIGRATIONS=1 bash ~/ayoungvest-releases/release-<previous commit>/deploy/activate.sh`. The
three newest releases are kept. A database change is never undone this way: ask Sabona first.

**Send back:** the Node.js version Setup Node.js App shows, the `Done in …` line of the first
release, the `db:smoke` line, whether cron accepted every 5 minutes, and anything the release said
about the audit triggers.

### 4f. Nightly backups and our weekly copy (Yegara, PP1.14-Y6b, D-672, D-673; PostgreSQL: Y9, D-681)

Every night the server writes two encrypted files into `~/ayoungvest-backups`: the database
(`pg_dump` of `youngvng_ayoungvest`, Yegara's own PostgreSQL 13.23 client, the server's version)
and the uploaded files, kept 30 days. They are encrypted to a key whose private half never goes to
the server: only that key and its passphrase open them. `scripts/backup.mjs` picks `pg_dump` or
`mysqldump` from the database URL, so nothing in `.env` says which.

**Done on 2026-12-21 (Claude, over SSH):** a key pair made on Sabona's computer (step 1, files in
`~/.config/ayoungvest/backup-key/`), its public line in `~/ayoungvest-api/.env`, the cron line
(step 3) in the account's crontab, one backup run by hand, opened, and restored into a scratch
database (`availability.md`). Still to do: steps 1b, 2's heartbeat, 5.

1. **The key pair, once, on your own computer** (Terminal, in the repository's `apps/api`):
   `node scripts/backup-keys.mjs new ~/Desktop`. Choose a passphrase of at least 16 characters
   (Bitwarden's generator). It writes `ayoungvest-backup-private.pem` and prints a line
   `BACKUP_PUBLIC_KEY=…`. In Bitwarden, a new secure note **AyoungVest backup key** with the
   passphrase and the `.pem` file attached; then delete the `.pem` from the Desktop.
   1b. **Today's key** (made 2026-12-21): Sabona puts `ayoungvest-backup-private.pem` and
   `passphrase.txt` from `~/.config/ayoungvest/backup-key/` into that Bitwarden note, then deletes
   the folder. (To use a new pair instead: step 1, replace the line in `.env`; the backups already
   made stay readable only with the old key, so keep it until they have aged out, 30 days.)
2. In `~/ayoungvest-api/.env` (600): the `BACKUP_PUBLIC_KEY=…` line and
   `BACKUP_HEARTBEAT_URL=` the monitor's heartbeat address (`ops/monitor/README.md` step 5).
   Without the heartbeat the backup still runs; the log says `no heartbeat address set`.
3. The cron line (over SSH, `crontab -e`; or cPanel → **Cron Jobs**, *Once Per Day*, minute `15`,
   hour `3`): `15 3 * * * bash /home/youngvng/ayoungvest-api/deploy/backup.sh`.
4. **Check** the next morning, over SSH: `tail -1 ~/logs/ayoungvest-backup.log` shows
   `backup: ayoungvest-<date> in … s: database … MB, files … MB; … heartbeat sent.` (To try it
   at once: `bash ~/ayoungvest-api/deploy/backup.sh`, then the same `tail`.) Disk: about 2 MB a
   night at today's size, 30 nights kept.
5. The monitor (Cloudflare → the Worker → **Settings → Variables and Secrets**, type Text):
   `CHECK_URLS` = `api=https://ayoungvest.youngvest.net/api/v1/health,web=https://ayoungvest.youngvest.net/`,
   and `BACKUP_DOWNLOAD_URL` = `https://zombie.hostns.io:2083`. Then **Edit code**: replace
   everything with the new `ops/monitor/worker.js`, Deploy.

**Every Monday** the Telegram group gets `Monitor running …` with `Weekly copy (Robera): download
both files of ayoungvest-<date> …`. Open the link, sign in, **File Manager → ayoungvest-backups**,
select the two files with that date, **Download**, and keep them on your computer (or an external
drive); delete copies older than five weeks (the server keeps 30 days). Opening one is in `restore.md` (Y7).

**Send back:** the `tail` line of step 4 and the time of the first Monday message.

### 4g. The cut-over: Yegara live, the stand-ins off (PP1.14-Y7)

No data is copied: the pilot starts on Yegara (D-647), and the stand-ins hold test data only.
In this order, each step only after the one before it works:

1. §4a to §4f done; the first release live at `https://<domain>`; Claude's smoke check (§4d
   step 5) passed; the backup ran one night and `restore.md` A5 (the drill) was held once.
2. The monitor already checks Yegara (§4f step 5). Watch a day with no alert.
3. **Render** → `ayoungvest-api` → Settings → **Suspend Web Service**. After two quiet weeks,
   **Delete Web Service**.
4. **Supabase** → the project → Settings → **Pause project**; after two weeks, **Delete
   project**. The backup secrets in GitHub (`BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE`) go too,
   and Actions → **db-backup** → ⋯ → **Disable workflow**.
5. **Cloudflare** → Workers & Pages → the Pages project `ayoungvest` → Settings → **Delete
   project** (any custom domain on it first: Custom domains → Remove). The monitor Worker stays.
6. Tell Sabona the dates: Claude then removes the stand-ins' code (Pages Functions and the relay,
   the PostgreSQL client and `db-backup.yml`) in its own PR.

**Send back:** the date of each step.

### 4h. The API on Yegara without a container (PP1.14-Y8, D-679)

**Why:** cPanel's Web Apps (a container per app, D-677) kept going down on Yegara: `WebApp::diagnose`
said `cause: wedged`, `three_way: port`; the app was healthy inside, but the server stopped reaching
the container's port until a restart (9 times in 2 hours, 2026-12-17). Yegara ships **no Node.js**
(no Setup Node.js App, nothing in `/opt/cpanel/ea-nodejs*`), but its LiteSpeed has its own Node.js
runner (`lsnode`). So we keep our own Node.js 24 in `~/node24`, and LiteSpeed runs the API with it
from the same `.htaccess` lines Setup Node.js App would write. Live since 2026-12-17 (release
`48b63b6`, health `db: ok`, no container).

**What is where** (account `youngvng`, home `/home/youngvng`):

| | |
|---|---|
| `~/node24` | Node.js 24 from nodejs.org (`deploy/install-node.sh`) |
| `~/nodevenv/ayoungvest-api/24/bin/activate` | puts `~/node24/bin` on the PATH; `activate.sh`, `cron-tick.sh` and `backup.sh` look here |
| `~/ayoungvest-api` | the API: release code, `.env` (600), `tmp/restart.txt` |
| `~/ayoungvest` | the site (the subdomain's document root), filled by each release |
| `~/ayoungvest/api/.htaccess` | `deploy/api.htaccess`: LiteSpeed runs `app.cjs` under `/api` with `~/node24` |
| `~/ayoungvest-files` | uploaded files (`STORAGE_DIR`, 700) |
| crontab | `*/5 * * * * … deploy/cron-tick.sh` (the tick) and `15 3 * * * bash /home/youngvng/ayoungvest-api/deploy/backup.sh` (the backup, §4f) |
| `~/ayoungvest-backups` | our encrypted nightly backups, 30 days (700) |
| `~/logs/ayoungvest-api.log` | the API's request and error log (`LOG_FILE`, 600; moved to `.1` at 10 MB, D-683). lsnode keeps only stderr, in `~/ayoungvest-api/stderr.log` |
| `~/logs/ayoungvest-tick.log` | the cron tick's log (moved to `.1` at 5 MB) |
| PostgreSQL | database `youngvng_ayoungvest`, login `youngvng_api` (cPanel → PostgreSQL Databases) |

**Access:** SSH with a key (cPanel → Security → SSH Access → Import Key, then **Authorize**); the
cPanel interface on this server has no Terminal page. Connections to the server drop now and then
(about 1 in 6): run long commands with `nohup … &` and a log file, and retry a dropped connection.

**Set up from nothing** (what was done on 2026-12-17):

1. The subdomain `ayoungvest.youngvest.net` with document root `ayoungvest` (cPanel → Domains). If
   a Web App had it, deleting the Web App **deletes the subdomain too**: create it again. AutoSSL
   covers it; Yegara's DNS manager keeps `ayoungvest` at `91.204.209.13` with the proxy **off**.
2. The database and login (cPanel → PostgreSQL Databases), the login added with All privileges.
3. Over SSH: unpack the release in `~/ayoungvest-releases`, then
   `bash release-<commit>/deploy/install-node.sh`, `mkdir -p ~/ayoungvest-api ~/ayoungvest/api`, and
   `cp release-<commit>/deploy/api.htaccess ~/ayoungvest/api/.htaccess`.
4. `~/ayoungvest-api/.env` (600) as in §4e step 3, with `DATABASE_URL` and `MIGRATION_DATABASE_URL`
   `postgresql://youngvng_api:<password>@localhost:5432/youngvng_ayoungvest`, `JOB_TICK=cron`,
   `TRUST_PROXY=1`, `WEB_DIST_DIR=/home/youngvng/ayoungvest`, `STORAGE_DRIVER=disk`,
   `STORAGE_DIR=/home/youngvng/ayoungvest-files`. No `PORT`, `WEB_SERVE_FILES` or
   `MYSQL_AUDIT_TRIGGERS`. Since Y10 (D-683): `APP_ENV=production`, `SIGN_UP_OPEN=false` (until
   legal v1), `LOG_FILE=/home/youngvng/logs/ayoungvest-api.log`, `SENTRY_DSN=off` (until the DSN,
   §5), and the mail settings of §4c. Check a changed `.env` before restarting:
   `PORT=3000 node --env-file=.env -e "import('./dist/config/env.js').then(m=>m.loadConfig())"`
   prints nothing when it's valid, else each wrong setting by name (never its value).
5. The release: `cd ~/ayoungvest-releases && sha256sum -c … && tar -xzf … && AV_WEB_DIR=$HOME/ayoungvest
   nohup bash release-<commit>/deploy/activate.sh > ~/logs/ayoungvest-release-<commit>.log 2>&1 &`.
   It ends with `Done in … s: <commit> is live`.
6. The crontab lines above (`crontab -e`), the tick's and the backup's (§4f, `pg_dump` since Y9,
   D-681), and `BACKUP_PUBLIC_KEY` in `.env` (§4f step 2).

**Each release:** step 5 (with `AV_WEB_DIR`). **Rollback:** as §4e, with `AV_WEB_DIR=$HOME/ayoungvest`.

**Node.js updates:** when a Node.js 24 security release comes out, over SSH:
`bash ~/ayoungvest-releases/release-<commit>/deploy/install-node.sh` (the previous Node stays in
`~/node24.prev`), then `touch ~/ayoungvest-api/tmp/restart.txt` and check
`/api/v1/health`. Back: `rm -rf ~/node24 && mv ~/node24.prev ~/node24`, restart again.

**Open:** one database login for migrations and the app (whether cPanel lets the owner restrict a
second login, D-251, is to be tested); `db:smoke` reports it.

## 5. Sentry (error tracking)

1. Create an account at sentry.io. **Choose the EU data region** when asked. It can't be changed
   later, and the rest of our data is in Frankfurt (D-386). Read the free plan's limits on Sentry's
   pricing page and show them to the founder (Claude doesn't write numbers it hasn't checked).
2. **Create a project:** platform **Node.js / Express**, name `ayoungvest-api`.
3. **Project settings → Security & Privacy:** turn on **Prevent storing of IP addresses**, and keep
   the **data scrubber** on. Our API already removes cookies, headers, bodies, query strings, emails
   and IP addresses before sending (D-172). These settings are a second layer.
4. **Project settings → Client Keys (DSN):** copy the DSN into Bitwarden.
5. **On Yegara (since Y10, D-683), one line:** send Claude "Sentry DSN saved" and Claude runs, over
   SSH, `cd ~/ayoungvest-api && sed -i 's|^SENTRY_DSN=off$|SENTRY_DSN=<the DSN>|' .env && touch
   tmp/restart.txt` (or the founder does it in cPanel → File Manager: `.env`, the `SENTRY_DSN=off`
   line). The start line `error tracking is off` disappears from `~/logs/ayoungvest-api.log`.
   Until then production runs with `SENTRY_DSN=off`, which it accepts and warns about at every
   start. (On Render it was: **Render → `ayoungvest-api` → Environment:** `SENTRY_DSN` = the DSN.)
6. **Alert rules (R3, D-615; MNT-02):** in each project (`ayoungvest-api`, and `ayoungvest-web`
   once it exists), **Alerts → Create Alert → Issues**:
   - "A new issue is created" → email; name it `New error`.
   - "The issue is seen more than 10 times in one hour" → email; name it `Error spike`.
   Then Admin → Audit log → **Send a test error**: the `New error` email arrives within minutes.

**Send back:** "Sentry DSN saved", and the region you chose.

## 6. Deploy and smoke check (still in `preview`)

**On Yegara (PP1.14-Y10, D-683)** the release is §4h step 5, and the check is:

```sh
node tools/ops/smoke-production.mjs --api https://ayoungvest.youngvest.net \
  --web https://ayoungvest.youngvest.net --files https://ayoungvest.youngvest.net \
  --domain youngvest.net --mail-domain youngvest.net --mail-dns cpanel --sign-up closed \
  --version <deployed commit>
```

`--mail-dns cpanel` reads SPF on the domain and DKIM at `default._domainkey`; `--sign-up closed`
checks the API answers 404 to an empty sign-up (nothing is read or created). The founder's steps
3.1 to 3.4 below stay as written (3.4 waits for the Sentry DSN). The steps below are Render's.

1. **Render → `ayoungvest-api` → Manual Deploy → Deploy latest commit.** Wait for **Live**.
2. **Claude runs the read-only check** (public URLs and public DNS only):

   ```sh
   node tools/ops/smoke-production.mjs --api https://ayoungvest-api.onrender.com \
     --web https://<domain> --domain <domain> --mail-domain <sending domain> \
     --files https://<files domain> --version <deployed commit>
   ```

   If Resend used other DNS names, add `--spf-name` and `--dkim-name`. It also checks the web's
   security headers on a page and on `robots.txt` (S02, D-595), a link-preview page, and that the
   files are allowed by the CSP's `img-src` (on Yegara the files are on the site's own origin,
   covered by `'self'`, D-668).
3. **The founder, in the browser** at `https://<domain>`, signed in as the admin account:
   1. **Upload:** change your profile photo. It shows, and the image address starts with the files
      domain. Then run the script again with `--file-url <that image address>`.
   2. **Private files:** add an image to one of your projects; it shows (the private bucket, through
      a signed link). Then **Settings → Data export**: request an export and download it when the
      email arrives.
   3. **Email:** sign out, then **Forgot password** with your own address. The email arrives (check
      spam). In Gmail: **⋮ → Show original**. SPF, DKIM and DMARC must each say **PASS**.
   4. **Error tracking (D-172):** **Admin → Audit log → Send a test error.** The page says it was
      sent. In Sentry, open the event "Test error sent by an admin (D-172 check)" and check:
      `environment` = `preview` (it becomes `production` after step 7), `release` = the deployed
      commit, the user shows **an ID only**. There must be no cookies, headers, request body, query
      string, email address or IP address anywhere in the event.
4. **Send back:** a pass or fail for each of 3.1–3.4, and screenshots without secrets or personal
   details.

## 7. Switch to production (its own PR, D-592)

**On Yegara it's `.env`, not a PR (done 2026-12-22, D-683).** What production requires there, and
how each is met:

| Production rule (D-592, D-661) | On Yegara |
|---|---|
| No placeholder or local Docker value in any setting | The five secrets are 48 random characters each, made on the server (kept: a new `SESSION_SECRET` would sign everyone out, a new `PSEUDONYM_SECRET` would change deleted members' pseudonyms) |
| `https://` origins | `APP_ORIGIN` = `API_ORIGIN` = `https://ayoungvest.youngvest.net` |
| PostgreSQL over TLS with `verify-full`, unless on the same machine | `localhost` (D-678) |
| `SENTRY_DSN` | `off` until the account exists (§5); a warning at each start |
| SMTP with TLS and the login, at most 150 an hour | §4c: implicit TLS on 465, `no-reply@youngvest.net`, 120 an hour |
| (new) Sign-up closed until legal v1 | `SIGN_UP_OPEN=false`: the API's sign-up is a 404; the web's production build shows "Coming soon" |
| (new) A log that survives | `LOG_FILE` (lsnode drops stdout) |

The order that keeps the site up: activate the release first (old settings), then change `.env`,
check it (§4h step 4), and `touch ~/ayoungvest-api/tmp/restart.txt`. The old code refuses
`SENTRY_DSN=off`, and lsnode restarts the app on the next request after 5 idle minutes, so never
put the new settings under an older release. The start line in `~/logs/ayoungvest-api.log` says
`"appEnv":"production"`. Back: `cp .env.before-y10 .env` (staging) and restart.

On Render it was:

1. Claude opens a one-line PR: `APP_ENV: production` (and `APP_ORIGIN` = `https://<domain>`) in
   `render.yaml`. The founder approves the merge.
2. Production refuses placeholders and requires `SENTRY_DSN` and Resend, or SMTP with TLS and
   the login (§4c, D-661). **If anything is missing,
   the new deploy fails at start with the variable's name in the log, and Render keeps the previous
   version serving.** Fix the value, then deploy again.
3. After **Live**: the smoke check again, and step 6.3.4 again (now `environment` = `production`).

**Send back:** "Live", and the test event's environment.

## 8. Still open after this checklist

- **Legal documents v1:** production still serves version `0` of all four. The lawyer's work (R6);
  a Gate A item.
- **The web CSP is report-only (S02, D-595):** for one week after S02 is deployed (D-590 Q-2).
  Near the end, **Render → `ayoungvest-api` → Logs**, search `csp violation`, and send Claude the
  lines from the last 3 days. They hold the directive, the blocked origin and the page path (which
  may include a profile or project ID), no IP or cookie. When none is unexplained, Claude opens the
  one-line PR that enforces the policy.
- **Analytics (S07, D-600):** built and switched off. After the domain: create the Plausible Cloud
  site (EU; price approved first), Claude's one-line PR adds its endpoint to the CSP, then set
  `VITE_PLAUSIBLE_DOMAIN` in Cloudflare Pages (Production) and redeploy
  (`docs/launch/analytics.md`).
- **Web error reporting (S09, D-602):** built and switched off. To switch it on:
  1. In Sentry (the same account, EU region), create a second project: platform **Browser
     JavaScript**, name `ayoungvest-web`. In its settings, turn on **Prevent storing of IP
     addresses** and keep the data scrubber on (as in §5); under **Client Security**, set
     **Allowed Domains** to the site's domain.
  2. Send Claude the DSN's host (the part after `@`, like `o123.ingest.de.sentry.io`). Claude's
     one-line PR adds it to the CSP (`ERROR_REPORTING_SOURCES`); until then the web build refuses
     the DSN.
  3. After that PR is merged: **Cloudflare Pages → Settings → Variables (Production)**:
     `VITE_SENTRY_DSN` = the DSN (public by design, but keep it in Bitwarden with the rest) and
     `VITE_APP_ENV` = `production`. Redeploy.
  4. Admin → Audit log → **Send a test error**: two events should appear in Sentry, one from the
     server and one from the browser.
- **Uptime monitors and the backup heartbeat:** §9.
- **The StartupET link:** the founder sends the official address (plan Q-29); Claude adds it
  (`apps/web/src/shared/config/links.ts`).
- **DMARC `p=quarantine`:** the two-week check from step 3.

## 9. Uptime monitors and the backup heartbeat (R3, D-617)

**State on 2026-12-22 (Y10):** the Worker isn't set up (no heartbeat URL has reached us since Y9;
Claude can't see the Cloudflare account), so the server's `.env` has no `BACKUP_HEARTBEAT_URL` and
the backup runs without one. Robera's steps: `ops/monitor/README.md`, "On Yegara"; then Claude adds `BACKUP_HEARTBEAT_URL=<url>` to `~/ayoungvest-api/.env` over SSH and
runs `bash ~/ayoungvest-api/deploy/backup.sh` once, so the Worker sees a heartbeat.

Our own monitor, a free Cloudflare Worker alerting a Telegram group: set up from
`ops/monitor/README.md`. It checks the API's health, the web and the relay every 5 minutes, and
alerts when no good backup arrived for 24 hours (`BACKUP_HEARTBEAT_URL`). It checks addresses only,
so it carries over to Yegara (D-616).

**Sentry's emails (free plan, one user):** the Sentry account uses one mailbox whose inbox forwards
Sentry's emails to the other person (a filter on the sender `sentry.io`).

## Notes from the D-239 review (2026-12-03)

- **AWS SDK (`@aws-sdk/client-s3`):** since 3.729 the SDK adds CRC32 checksums to every request by
  default. R2 supports them only in part, and Cloudflare's SDK guidance turns them off. The S3
  client now sets `requestChecksumCalculation` and `responseChecksumValidation` to
  `WHEN_REQUIRED` (unit test: signed links carry no checksum parameter). Step 6.3.1 confirms
  uploads on R2.
- **Sentry (`@sentry/node` 11):** the reporter sets each personal-data option explicitly
  (`dataCollection` all off, no tracing, no local variables, scrubbing in `beforeSend`), so a
  changed default can't turn one back on. Step 6.3.4 checks the real event, and step 5.3 adds
  Sentry's own scrubbing.

## Sources

- [Resend pricing](https://resend.com/pricing) and [Resend domains](https://resend.com/docs/dashboard/domains/introduction) (read 2026-11-20)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/), [R2 API tokens](https://developers.cloudflare.com/r2/api/s3/tokens/) (read 2026-11-20)
- [R2 S3 API compatibility](https://developers.cloudflare.com/r2/api/s3/api/) and [R2 with aws-sdk-java](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-java/) (the checksum guidance; read 2026-12-03)
- [Render Blueprint reference](https://render.com/docs/blueprint-spec) (`sync: false`, and variables left out of the file; read 2026-12-03)
