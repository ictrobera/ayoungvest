# Encryption in transit and at rest (SEC-06)

P1.14 R2 (D-606). SEC-06: "Data is encrypted in transit (TLS 1.2+) and at rest (provider
encryption)." One row per provider that holds or carries personal data **today**, plus the two not
switched on yet. Provider pages read on **2026-12-05**; quotes are verbatim. TLS versions were
**measured** the same day with `openssl s_client` (OpenSSL 3.6.5), one handshake per version.

## Summary

| Provider | What it holds or carries | In transit (measured) | At rest (provider's words) | Status |
|---|---|---|---|---|
| Cloudflare Pages + Functions | The web app; relays `/api` requests | 1.0 and 1.1 refused; 1.2, 1.3 accepted | No personal data stored by us (static files; Functions keep nothing) | OK |
| Render (API) | Every API request | 1.0 and 1.1 refused; 1.2, 1.3 accepted | No disk: the free web service keeps nothing at rest | OK |
| Render Key Value (Redis) | Nothing since PP1.14-H2 (jobs, counters and the cache moved to the database) | — | — | **O-1 closed by removal** once H2 is deployed and the instance deleted |
| Supabase Postgres (Frankfurt) | All the data | 1.0 and 1.1 refused; 1.2, 1.3 accepted; we require `verify-full` | "encrypted at rest with AES-256" | OK |
| Cloudflare R2 (EU) | Photos, project files, exports | Endpoint accepts 1.0+; our clients use 1.2+ only | "AES-256", GCM | OK (buckets not created yet, S00b) |
| GitHub Actions (backups) | Nightly database dump | Uploaded over HTTPS by the runner | **We encrypt** (gpg AES-256) before upload; GitHub's own at-rest encryption not stated | OK; location **counsel item** |
| Sentry (EU, Frankfurt) | Scrubbed error reports | 1.0 and 1.1 refused; 1.2, 1.3 accepted | Not stated on its public pages | **Open (O-2)** |
| Resend | Names, emails, account emails | 1.0 and 1.1 refused; 1.2, 1.3 accepted | "AES-256"; **stored in the United States** | OK; location **counsel item** |
| Plausible (EU) | Page paths, no IDs (off until the domain) | Server accepts 1.0+; browsers use 1.2+ | "secured at rest"; backups AES-256 | Not on yet |
| **Yegara** shared hosting (site, API, PostgreSQL 13, files; live since 2026-12-17) | All the data, from the cut-over (Y7) | AutoSSL certificate on LiteSpeed; `ayoungvest.youngvest.net` accepts 1.2 and 1.3, refuses 1.0 and 1.1 (measured 2026-12-22, D-683); PostgreSQL on `localhost` only, no TLS needed on the same machine (D-678) | Not stated; taken as **not encrypted** (shared hosting) | **Open (O-3)** |
| **Yegara:** our backups and Robera's copies | Nightly `pg_dump` and files folder (30 days; copies five weeks) | `pg_dump` over `localhost`; downloaded over cPanel's HTTPS | **We encrypt** (AES-256-GCM, key wrapped with RSA-4096; private key off the server, D-672, D-681) | OK |
| **Yegara** mail server (since 2026-12-22, Y10) | Account emails: address, name, links | API → `zombie.hostns.io:465`, implicit TLS, certificate checked (D-661); the server accepts 1.2 and 1.3, refuses 1.0 and 1.1 (measured 2026-12-22); onward to the recipient as the host's mail server negotiates | The host's mail queue and logs; not stated, taken as not encrypted (O-3) | OK in transit; at rest **O-3** |

**Our clients never go below TLS 1.2.** The API runs on Node, whose default minimum is TLS 1.2
(`tls.DEFAULT_MIN_VERSION` is `TLSv1.2` on Node 24 and 26), so its connections to Supabase, R2,
Sentry and Resend are 1.2 or 1.3 whatever the server accepts. Current browsers have dropped TLS 1.0
and 1.1. So where a server still accepts 1.0 (R2's shared endpoint, Plausible), no connection of ours
uses it.

## Per provider

### Cloudflare Pages and Pages Functions (web app, `/api` relay)

- Measured on `ayoungvest.pages.dev`: TLS 1.0 and 1.1 refused (alert "protocol version"), 1.2 and
  1.3 accepted.
- "It is not possible to configure minimum TLS version for Cloudflare Pages hostnames."
  ([Minimum TLS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/minimum-tls/), modified 2026-08-14)
- **The custom domain needs a setting:** "TLS 1.0 is the version that Cloudflare sets by default for
  all customers using certificate-based encryption."
  ([Protocols](https://developers.cloudflare.com/ssl/reference/protocols/), modified 2026-04-17).
  So the domain's zone must be set to **Minimum TLS 1.2**; added to `production-services.md` §1.
- At rest: Pages serves the built files (no personal data). The Functions relay requests and keep
  nothing. Cloudflare's pages don't say whether request data is stored at rest; Workers Logs, if
  turned on, keep at most 7 days ([Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), modified 2026-12-03). We haven't turned them on.

### Render (API web service, Frankfurt)

- Measured on `ayoungvest-api.onrender.com`: 1.0 and 1.1 refused, 1.2 and 1.3 accepted. Render's
  [TLS page](https://render.com/docs/tls) states no version; it says "Render automatically redirects
  all `HTTP` requests to `HTTPS`".
- At rest: the free web service has no disk; the API writes nothing locally.

### Render Key Value (Redis, Frankfurt, free plan): removed

PP1.14-H2 (D-618) moved jobs, rate-limit counters and the cache into the database, so nothing
passes through Redis once H2 is deployed; the founder then deletes `ayoungvest-redis`. Before, the
internal connection was plain `redis://` on Render's private network (O-1).

### Supabase Postgres (Frankfurt)

- "All customer data is encrypted at rest with AES-256 and in transit via TLS."
  ([Security](https://supabase.com/security))
- Measured on the pooler (`aws-1-eu-central-1.pooler.supabase.com:5432`, Postgres STARTTLS): 1.0
  and 1.1 refused, 1.2 and 1.3 accepted.
- Supabase "supports connecting to the Postgres DB without SSL enabled" unless it is enforced
  ([SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)). Ours is: the
  founder turned on "Enforce SSL" (2026-11-17), and the API refuses to start in hosted environments
  unless `DATABASE_URL` says `sslmode=verify-full` (D-596).
- Backups: "We automatically back up all Pro, Team, and Enterprise Plan projects on a daily basis."
  ([Backups](https://supabase.com/docs/guides/platform/backups)). We're on the free plan, hence our
  own nightly backup (next row).

### GitHub Actions (nightly backup)

- `db-backup.yml` dumps the database, encrypts it with gpg (`--cipher-algo AES256`, a passphrase in
  GitHub secrets and the founder's password manager) and keeps it as a workflow artifact for 30
  days. Nothing unencrypted leaves the runner.
- GitHub's public pages read don't state at-rest encryption or where artifacts are stored. Its
  privacy statement: "GitHub stores and processes Personal Data in a variety of locations, including
  your local region, the United States"
  ([Privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement), effective 2026-04-27).
  The backup is encrypted by us, so its protection doesn't depend on GitHub; its **location** is a
  counsel item (`docs/privacy/notice-check.md`, C-5).

### Cloudflare R2 (EU jurisdiction)

- "All objects stored in R2, including their metadata, are encrypted at rest." "Objects are
  encrypted using AES-256" and "R2 uses GCM (Galois/Counter Mode) as its preferred mode."
  ([R2 data security](https://developers.cloudflare.com/r2/reference/data-security/), modified 2026-04-21)
- In transit: "secured using the same Transport Layer Security (TLS/SSL) supported on all Cloudflare
  domains". Measured on `r2.cloudflarestorage.com`: 1.0 to 1.3 all accepted. Our clients are the API
  (Node, 1.2+) and browsers following signed links (1.2+). Our buckets don't exist yet (S00b); when
  they do, re-measure the account's EU endpoint.

### Sentry (EU, Frankfurt; API on, web off until switched on)

- "Sentry's API, dashboard, and event submission require a minimum TLS version of 1.2"
  ([SSL/TLS](https://docs.sentry.io/security-legal-pii/security/ssl/), updated 2026-08-05).
  Measured on `de.sentry.io` and `o1.ingest.de.sentry.io`: 1.0 and 1.1 refused.
- Location: EU is "Frankfurt, Germany"; "Once selected, your data storage location can't be
  changed." ([Data storage location](https://docs.sentry.io/organization/data-storage-location/), updated 2026-10-22)
- At rest: not stated on [sentry.io/security](https://sentry.io/security/) or
  [sentry.io/trust](https://sentry.io/trust/) ("Sentry is hosted on Google Cloud Platform"). **O-2.**
- What we send is scrubbed (no cookies, headers, bodies, query strings, emails or IPs; an internal
  user ID only; D-172).

### Resend (email)

- "Resend uses TLS 1.3 or higher everywhere data is transmitted over potentially insecure networks."
  Measured on `api.resend.com`: 1.0 and 1.1 refused, **1.2 accepted** as well as 1.3; the claim is
  about Resend's own transfers, and ours is 1.2+ either way.
- "Resend provides industry-standard encryption at rest (AES-256) and in transit (HTTPS/TLS)."
  ([Security](https://resend.com/security))
- **Location:** "Stored data is held in the United States." The EU region only changes where email
  is sent from: "your Resend account data still resides in the US."
  ([Regions](https://resend.com/docs/dashboard/domains/regions)). Counsel item C-4.

### Plausible (EU; built, off until the domain, D-600)

- "In transit we use TLS 1.2 or newer, with TLS 1.3 preferred." "all data is encrypted in transit
  and secured at rest." "Backups are encrypted (AES-256), stored in the EU, retained for 30 days"
  ([Security](https://plausible.io/security), updated November 2026). Measured on `plausible.io`:
  the server still accepts 1.0; browsers use 1.2+.
- "The raw IP address and User-Agent are never stored in logs, databases or anywhere on disk."
  Servers in Falkenstein, Germany (Hetzner); database at UpCloud (Finland).

### Yegara shared hosting (live since 2026-12-17; PP1.14-Y7 to Y9)

- The site, the API (our own Node.js 24 behind LiteSpeed, D-679), the PostgreSQL 13 database
  (D-678) and the files folder are on one server. Browsers reach it over HTTPS with cPanel's
  AutoSSL certificate; Force HTTPS is on (`production-services.md` §4d). The API, the nightly
  `pg_dump` and a restore's `psql` reach PostgreSQL on `localhost` only, so no database traffic
  crosses a network; their password is in `.env` (600) and, for `pg_dump` and `psql`, in a
  password file of the account's own that lives only while they run (D-681). The API's own connections (Sentry, the mailbox's SMTP with
  the certificate checked, D-661) stay at TLS 1.2 or higher (Node's default).
- Email (since 2026-12-22, D-683): the API signs in to the account's own mailbox
  `no-reply@youngvest.net` on `zombie.hostns.io:465` (implicit TLS; `mail.youngvest.net` is behind
  Cloudflare's proxy and can't carry SMTP). The mailbox password is only in `.env` (600).
- The API's log (`~/logs/ayoungvest-api.log`, D-683) is a plain file, 600, in a 700 folder, at
  most 10 MB plus one older file; it holds account IDs and IPs with the last part zeroed, never
  emails, passwords, cookies or bodies (D-168).
- At rest: Yegara's pages read don't say whether the disks are encrypted; on shared hosting we
  assume they aren't (O-3). What protects the data there: the files folder outside `public_html`,
  private files only through signed links (D-646), `.env` readable by the account only (`600`),
  no remote database access, and backups encrypted before they are written (D-672).
- Backups: ours (`production-services.md` §4f, `pg_dump` since Y9) are encrypted on the server
  before they touch the disk (the dump streams through gzip and the cipher; only the encrypted
  `.part` file is written); the server holds only the public key, so neither the server nor a downloaded copy reveals
  anything without the private key and its passphrase (Bitwarden). Yegara's JetBackup copies are
  the host's and, like the live disk, taken as not encrypted.
- The private key: made 2026-12-21 on Sabona's computer (`~/.config/ayoungvest/backup-key/`,
  mode 600) for the first live backup; it moves into Bitwarden (**AyoungVest backup key**) and is
  then deleted there. Never on the server.
- Server location: not yet confirmed (counsel item C-7, `docs/privacy/notice-check.md`).

## Open items

- **O-1 (closing):** API ↔ Redis was unencrypted on Render's private network. Redis is removed in
  PP1.14-H2 (D-618; Yegara's shared hosting has none), so O-1 closes when H2 is deployed and the
  founder deletes `ayoungvest-redis`.
- **O-2 (Claude, by email or Sentry's DPA):** Sentry's at-rest encryption isn't stated publicly;
  ask Sentry for its security documentation or read its DPA.
- **O-3 (Robera, ask Yegara support):** whether the server's disks and JetBackup's copies are
  encrypted at rest, and where the server is (C-7). Until answered, SEC-06's "at rest" is met for
  the backups (ours) but not shown for the live data on Yegara.
- **Re-measured on Yegara (2026-12-22, D-683):** `ayoungvest.youngvest.net:443` and the mail
  server `zombie.hostns.io:465` refuse TLS 1.0 and 1.1 (protocol-version alert, measured from the
  server with the client allowing them) and accept 1.2 and 1.3. The Render stand-ins' items (the
  domain's zone on Cloudflare, Minimum TLS 1.2, and the R2 endpoint) lapse with the cut-over.
