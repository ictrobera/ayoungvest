# Production services on Yegara (PP1.14-S00b; Yegara: Y1 to Y11)

The live site's services, all on one Yegara shared hosting account (`zombie.hostns.io`, cPanel
user `youngvng`): the site and the API (§4h), the database, the uploaded files (§4a), email (§4c),
backups (§4f), then error tracking (§5), the smoke check (§6) and production's settings (§7).
Decisions: D-189, D-239, D-592, and D-646 to D-684. Since Y11 (D-684) nothing runs on the free
stand-ins used before (Render, Supabase, Cloudflare Pages and R2, Redis); their steps are in this
file's history.

**Who does what.** Sabona or Robera create accounts and enter every secret; Claude works on the
server over SSH with the deploy key and never prints a password or key. No step here may cost
money beyond the Yegara hosting (D-616).

## 3. DMARC (email authentication policy)

DMARC tells receiving servers what to do with mail that fails SPF and DKIM. We start by only
watching (`p=none`, D-592). `_dmarc.youngvest.net` is `v=DMARC1; p=none;` (measured 2026-12-23),
without a report address yet.

1. Choose a mailbox for the reports (one of the account's own, e.g. `dmarc@youngvest.net`, made in
   cPanel → Email Accounts).
2. In Yegara's DNS manager (my.yegara.com → Manage DNS), change the `_dmarc` TXT record to
   `v=DMARC1; p=none; rua=mailto:<that mailbox>`.
3. **In two weeks** (write the date in the slice notes): if the reports show only our own mail
   passing, change `p=none` to `p=quarantine`. Claude reads the reports with you.

**Send back:** "DMARC rua set", and the date for the two-week check.

## 4. Yegara

### 4a. Files on the server's disk (PP1.14-Y1, D-646)

The API keeps files in a folder on the account's disk and serves them itself (the only storage
since Y11, D-684). Public files (photos) are at
`<API_ORIGIN>/api/v1/files/public/<prefix>/<name>`, cached for a year; private files (post and
project images, evidence, exports) only through a link signed with `STORAGE_URL_SECRET` that expires
after at most an hour (an export link after 5 minutes). Serving a file reads no session and uses
no database connection. Size and type limits are checked before storage.

| Variable | Value |
|---|---|
| `STORAGE_DIR` | an absolute folder **outside** `public_html`, e.g. `/home/<cpanel-user>/ayoungvest-files` |
| `STORAGE_URL_SECRET` | a new random secret of at least 32 characters (secret; changing it ends the open links) |

Layout: `public/` and `private/` hold the files,
`.meta/` their content types, `.tmp/` writes in progress; back up `public/`, `private/` and `.meta/`
together (§4f). The files are not encrypted at rest on shared hosting (`encryption.md`, O-3).

### 4c. Email through the Yegara mailbox (cPanel SMTP, PP1.14-Y4, D-661 to D-665)

The API sends through the account's own mail server: nothing to buy,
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

   Leave `MAIL_HOURLY_LIMIT` unset (120). The server's certificate is
   always checked: if the test below says `TLS failed`, the host doesn't match the certificate;
   use exactly the host that Connect Devices shows under *Secure* settings.
6. **Check** after the first release (§4e), over SSH: `cd ~/ayoungvest-api`, then with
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

### 4d. The site and the API on one domain (LiteSpeed, PP1.14-Y5, D-666, D-667)

The site and the API share the domain `ayoungvest.youngvest.net`: the site is the subdomain's
document root (`~/ayoungvest`), the API runs under `/api`. Each release copies the built site in,
with its generated `.htaccess` (security headers, page rules, caching); nothing in it is edited by
hand. HTTPS is forced and the certificate is AutoSSL's (free). `APP_ORIGIN` and `API_ORIGIN` are
both `https://ayoungvest.youngvest.net`, `TRUST_PROXY=1` (checked: `deploy.md` §3).

### 4e. Releases (PP1.14-Y6, D-669 to D-671)

Built on a developer's machine, one archive uploaded, one command over SSH: `deploy.md` §2 and
§4h step 5. Y6 planned Setup Node.js App and cPanel → Terminal; this account has neither, so the
API runs as §4h says (D-679). The cron tick writes to `~/logs/ayoungvest-tick.log`. Rollback:
`AV_SKIP_MIGRATIONS=1 bash ~/ayoungvest-releases/release-<previous commit>/deploy/activate.sh`
(the three newest releases are kept); a database change is never undone this way.

### 4f. Nightly backups and our weekly copy (Yegara, PP1.14-Y6b, D-672, D-673; PostgreSQL: Y9, D-681)

Every night the server writes two encrypted files into `~/ayoungvest-backups`: the database
(`pg_dump` of `youngvng_ayoungvest`, Yegara's own PostgreSQL 13.23 client, the server's version)
and the uploaded files, kept 30 days. They are encrypted to a key whose private half never goes to
the server: only that key and its passphrase open them (`scripts/backup.mjs`).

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
| `~/ayoungvest-api/.env.owner` | the owner's `MIGRATION_DATABASE_URL` (600), read only by the release, the backup and the restore, never by the API (D-692; below) |
| `~/ayoungvest` | the site (the subdomain's document root), filled by each release |
| `~/ayoungvest/api/.htaccess` | `deploy/api.htaccess`: LiteSpeed runs `app.cjs` under `/api` with `~/node24` |
| `~/ayoungvest-files` | uploaded files (`STORAGE_DIR`, 700) |
| crontab | `*/5 * * * * … deploy/cron-tick.sh` (the tick) and `15 3 * * * bash /home/youngvng/ayoungvest-api/deploy/backup.sh` (the backup, §4f) |
| `~/ayoungvest-backups` | our encrypted nightly backups, 30 days (700) |
| `~/logs/ayoungvest-api.log` | the API's request and error log (`LOG_FILE`, 600; moved to `.1` at 10 MB, D-683). lsnode keeps only stderr, in `~/ayoungvest-api/stderr.log` |
| `~/logs/ayoungvest-tick.log` | the cron tick's log (moved to `.1` at 5 MB) |
| PostgreSQL | database `youngvng_ayoungvest` (cPanel → PostgreSQL Databases); logins `youngvng_api`, the owner (migrations, grants, backups), and `youngvng_app`, the API's (rows only; D-692, below) |

**Access:** SSH with a key (cPanel → Security → SSH Access → Import Key, then **Authorize**); the
cPanel interface on this server has no Terminal page. Connections to the server drop now and then
(about 1 in 6): run long commands with `nohup … &` and a log file, and retry a dropped connection.

**Set up from nothing** (what was done on 2026-12-17):

1. The subdomain `ayoungvest.youngvest.net` with document root `ayoungvest` (cPanel → Domains). If
   a Web App had it, deleting the Web App **deletes the subdomain too**: create it again. AutoSSL
   covers it; Yegara's DNS manager keeps `ayoungvest` at `91.204.209.13` with the proxy **off**.
2. The database and the two logins `youngvng_api` and `youngvng_app` (cPanel → PostgreSQL
   Databases), each added to the database with All privileges (below, "Two logins").
3. Over SSH: unpack the release in `~/ayoungvest-releases`, then
   `bash release-<commit>/deploy/install-node.sh`, `mkdir -p ~/ayoungvest-api ~/ayoungvest/api`, and
   `cp release-<commit>/deploy/api.htaccess ~/ayoungvest/api/.htaccess`.
4. `~/ayoungvest-api/.env` (600) as in §4e step 3, with `DATABASE_URL`
   `postgresql://youngvng_app:<password>@localhost:5432/youngvng_ayoungvest`, and
   `~/ayoungvest-api/.env.owner` (600) with only `MIGRATION_DATABASE_URL`
   `postgresql://youngvng_api:<password>@localhost:5432/youngvng_ayoungvest`; then `JOB_TICK=cron`,
   `TRUST_PROXY=1`, `WEB_DIST_DIR=/home/youngvng/ayoungvest`,
   `STORAGE_DIR=/home/youngvng/ayoungvest-files`, `STORAGE_URL_SECRET`. No `PORT` or
   `WEB_SERVE_FILES` (`STORAGE_DRIVER` and `MAIL_PROVIDER` are ignored since Y11). Since Y10 (D-683): `APP_ENV=production`, `SIGN_UP_OPEN=false` (until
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

**Two logins (D-251, D-692).** The API and its cron tick connect as `youngvng_app` (`DATABASE_URL`
in `.env`), which may only read and write rows: audit rows insert-only, no migration history, and
no `ALTER`, `DROP`, `TRUNCATE` or rule on our tables, which belong to the owner. Migrations, the
grants, the backup and the restore connect as the owner, `youngvng_api`, whose
`MIGRATION_DATABASE_URL` is in `.env.owner`, not `.env`: `app.cjs` and the tick load `.env` alone,
so the API's process never holds the owner login (R1c, D-688). `npm run db:smoke` checks the app
login from the catalog: `ok: youngvng_app on this machine; …; rows only (owns nothing; …)`.

How cPanel works here (tested on scratch databases, 2026-12-24):

- **"Grant all privileges" makes a login a member of a role named like the database**
  (`youngvng_ayoungvest`), which owns the database; pg_hba then admits the login to that database
  and to no other, `postgres` and `template1` included. Through that role the app login holds the
  database owner's rights on the database itself (`ALTER DATABASE … SET`, `CONNECTION LIMIT`,
  schemas of its own), never on our tables. PostgreSQL 13 also lets it make objects in `public`
  (the schema belongs to `postgres`). `db:smoke` and `db:grants` name anything it owns.
- **Deleting any PostgreSQL database or login of the account hands every table in every database
  of the account to that database's role**, which both logins hold: the app login then owns our
  tables until the owner takes them back. Creating databases or logins, granting, revoking and
  changing passwords don't. So **after deleting a database or login in cPanel, run
  `cd ~/ayoungvest-api && npm run db:grants`.** It also runs before and after each release's
  migrations and after each nightly backup (`deploy/backup.sh`), so the longest the app login can
  hold our tables after someone else's deletion is a day.

What `db:grants` does, as the owner, in one transaction: it takes back our tables and enum types
(the names in `prisma/migrations`) from the database's role, unless a table has a rule, trigger
or policy (ours have none; one the app login added while it held the table would run with the
owner's rights); it makes the app login's grants; then it checks the catalog and fails while the
app login owns anything, or a table has a rule, trigger or policy. A release stops there, before
its migrations. Its line: `youngvng_app may read and write the … tables of youngvng_ayoungvest;
audit rows insert-only, no migration history, nothing beyond rows (… statements)`, plus `the owner
took back …` after a deletion, and PostgreSQL's note that it granted no USAGE on `public` (every
login has that already). **When it fails:** connect as the login it names, look at each object or
rule (`psql` with the URL from `.env`), drop what isn't ours, and find out how it got there (an
attacker with the app's password is the likely reason: change both passwords, `breach-response.md`);
then run `npm run db:grants` again.

**The switch** (once, over SSH, after a release with D-692 is live; this order keeps the API up).
**Done on 2026-12-24 with release `34c266a`**; its step 3 took back the 78 tables that the
morning's scratch-database deletions had handed to the database's role:

1. cPanel → PostgreSQL Databases: a login `youngvng_app` with a generated password, then **Add
   User to Database** with All privileges on `youngvng_ayoungvest`. Over SSH the same is
   `uapi Postgresql create_user` and `uapi Postgresql grant_all_privileges`, with the password
   made on the server. Delete no database or login after this step without running step 3 again.
2. A copy of `.env` as `.env.before-d251` (600), for a rollback; then `~/ayoungvest-api/.env.owner`
   (600) holding the `MIGRATION_DATABASE_URL=` line from `.env`.
3. `cd ~/ayoungvest-api && npm run db:grants -- --login youngvng_app` prints the line above.
4. In `.env`: `DATABASE_URL` on `youngvng_app` and its password, the `MIGRATION_DATABASE_URL` line
   deleted. Check it (step 4's command above), then `touch tmp/restart.txt`.
5. Health shows `db: ok`; `npm run db:smoke` passes; `npm run db:activity` lists `youngvng_app`;
   one backup by hand (`bash deploy/backup.sh`, then the last two lines of its log).

**Passwords:** for `youngvng_app`, cPanel → Change Password, then `DATABASE_URL` in `.env` and
`touch tmp/restart.txt`; for `youngvng_api`, then `.env.owner` (no restart: the next release and
backup read it).

**Rollback to a release before D-692:** those know one login only (their backup reads the owner
URL from `.env`, and nothing takes tables back), so put `.env` back as it was before the switch
(the copy in `.env.before-d251`, 600: `DATABASE_URL` and `MIGRATION_DATABASE_URL` on
`youngvng_api`), `touch tmp/restart.txt`, and only then activate the old release.

## 5. Sentry (error tracking)

1. Create an account at sentry.io. **Choose the EU data region** when asked. It can't be changed
   later. Read the free plan's limits on Sentry's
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
   start.
6. **Alert rules (R3, D-615; MNT-02):** in each project (`ayoungvest-api`, and `ayoungvest-web`
   once it exists), **Alerts → Create Alert → Issues**:
   - "A new issue is created" → email; name it `New error`.
   - "The issue is seen more than 10 times in one hour" → email; name it `Error spike`.
   Then Admin → Audit log → **Send a test error**: the `New error` email arrives within minutes.

**Send back:** "Sentry DSN saved", and the region you chose.

## 6. Release and smoke check

The release is §4h step 5 (`deploy.md` §2). Then Claude runs the read-only check (public URLs and
public DNS only):

```sh
node tools/ops/smoke-production.mjs --api https://ayoungvest.youngvest.net \
  --web https://ayoungvest.youngvest.net --files https://ayoungvest.youngvest.net \
  --domain youngvest.net --mail-domain youngvest.net --sign-up closed \
  --version <deployed commit, full or its first 7 characters>
```

It reads SPF on the domain and DKIM at `default._domainkey` (cPanel's records; `--mail-dns cpanel`
is still accepted), checks the API answers 404 to an empty sign-up while sign-up is closed (nothing
is read or created), the web's security headers on a page and on `robots.txt` (S02, D-595), a
link-preview page, year-long caching of hashed files, and that the files' origin is allowed by the
CSP's `img-src` (`'self'`, D-668). 12 checks; 12 of 12 passed on 2026-12-23 (release `72e35f3`,
from `main`).

**The founder's browser checks** at `https://ayoungvest.youngvest.net`, signed in as the admin:
1. **Upload:** change your profile photo. It shows. Then run the script again with
   `--file-url <that image address>`.
2. **Private files:** add an image to one of your projects; it shows (through a signed link). Then
   **Settings → Data export**: request an export and download it when the email arrives.
3. **Email:** sign out, then **Forgot password** with your own address. The email arrives (check
   spam). In Gmail: **⋮ → Show original**. SPF, DKIM and DMARC must each say **PASS** (done for
   `tester5` on 2026-12-22, D-683).
4. **Error tracking (D-172), once the DSN is in (§5):** **Admin → Audit log → Send a test error.**
   In Sentry, open the event "Test error sent by an admin (D-172 check)" and check `environment` =
   `production`, `release` = the deployed commit, the user shows **an ID only**, and there are no
   cookies, headers, request body, query string, email address or IP address anywhere in it.

**Send back:** a pass or fail for each, and screenshots without secrets or personal details.

## 7. Production's settings (D-592, D-683)

**On Yegara it's `.env`, not a PR (done 2026-12-22, D-683).** What production requires there, and
how each is met:

| Production rule (D-592, D-661) | On Yegara |
|---|---|
| No placeholder or local Docker value in any setting | The five secrets are 48 random characters each, made on the server (kept: a new `SESSION_SECRET` would sign everyone out, a new `PSEUDONYM_SECRET` would change deleted members' pseudonyms) |
| `https://` origins | `APP_ORIGIN` = `API_ORIGIN` = `https://ayoungvest.youngvest.net` |
| PostgreSQL over TLS with `verify-full`, unless on the same machine | `localhost` (D-678) |
| `SENTRY_DSN` | `off` until the account exists (§5); a warning at each start |
| SMTP with TLS and the login, at most 150 an hour | §4c: implicit TLS on 465, `no-reply@youngvest.net`, 120 an hour |
| (new) Sign-up closed until legal v1 | `SIGN_UP_OPEN=false`: the API's sign-up is a 404; the web's production build shows "Coming soon". Production refuses to start without the line, `true` or `false` (R1c-F2, D-688) |
| (new) A log that survives | `LOG_FILE` (lsnode drops stdout) |

The order that keeps the site up: activate the release first (old settings), then change `.env`,
check it (§4h step 4), and `touch ~/ayoungvest-api/tmp/restart.txt`. The old code refuses
`SENTRY_DSN=off`, and lsnode restarts the app on the next request after 5 idle minutes, so never
put the new settings under an older release. The start line in `~/logs/ayoungvest-api.log` says
`"appEnv":"production"`. Back: `cp .env.before-y10 .env` (staging) and restart.

## 8. Still open after this checklist

- **Legal documents v1:** production still serves version `0` of all four. The lawyer's work (R6);
  a Gate A item.
- **The web CSP is report-only (S02, D-595):** the 3 days count from 2026-12-22, when the API's
  log became a file (D-683). Over SSH, `grep 'csp violation' ~/logs/ayoungvest-api.log` (none by
  2026-12-23 12:00 UTC) gives the lines of the last 3 days. They hold the directive, the blocked origin and the page path (which
  may include a profile or project ID), no IP or cookie. When none is unexplained, Claude opens the
  one-line PR that enforces the policy.
- **Analytics (S07, D-600):** built and switched off. After the domain: create the Plausible Cloud
  site (EU; price approved first, D-616), Claude's one-line PR adds its endpoint to the CSP, then
  build the next release with `VITE_PLAUSIBLE_DOMAIN` set
  (`docs/launch/analytics.md`).
- **Web error reporting (S09, D-602):** built and switched off. To switch it on:
  1. In Sentry (the same account, EU region), create a second project: platform **Browser
     JavaScript**, name `ayoungvest-web`. In its settings, turn on **Prevent storing of IP
     addresses** and keep the data scrubber on (as in §5); under **Client Security**, set
     **Allowed Domains** to the site's domain.
  2. Send Claude the DSN's host (the part after `@`, like `o123.ingest.de.sentry.io`). Claude's
     one-line PR adds it to the CSP (`ERROR_REPORTING_SOURCES`); until then the web build refuses
     the DSN.
  3. After that PR is merged, build the next release with `VITE_SENTRY_DSN` = the DSN (public by
     design, but keep it in Bitwarden with the rest) and `VITE_APP_ENV` = `production` in the
     environment, and activate it.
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
`ops/monitor/README.md`. It checks the API's health and the web every 5 minutes, and alerts when no
good backup arrived for 24 hours (`BACKUP_HEARTBEAT_URL`). It runs outside Yegara on purpose, so it
can see the server down (D-616, D-617).

**Sentry's emails (free plan, one user):** the Sentry account uses one mailbox whose inbox forwards
Sentry's emails to the other person (a filter on the sender `sentry.io`).

## Notes from the D-239 review (2026-12-03)

- **Sentry (`@sentry/node` 11):** the reporter sets each personal-data option explicitly
  (`dataCollection` all off, no tracing, no local variables, scrubbing in `beforeSend`), so a
  changed default can't turn one back on. §6 step 4 checks the real event, and §5 step 3 adds
  Sentry's own scrubbing.

## Sources

- Sentry's EU data region and plan limits: read on sentry.io on the day (§5).
- Yegara's cPanel features and limits: read in the account on 2026-12-06 and 2026-12-17 (D-618,
  D-677 to D-679).
