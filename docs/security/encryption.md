# Encryption in transit and at rest (SEC-06)

P1.14 R2 (D-606). SEC-06: "Data is encrypted in transit (TLS 1.2+) and at rest (provider
encryption)." One row per provider that holds or carries personal data **today**, plus the two not
switched on yet. Provider pages read on **2026-12-05**; quotes are verbatim. TLS versions were
**measured** the same day with `openssl s_client` (OpenSSL 3.6.5), one handshake per version, and
on Yegara on 2026-12-22. Since Y11 (D-684) the site uses no other host: the rows for the earlier
free stand-ins (Cloudflare Pages and R2, Render and its Redis, Supabase, Resend) are in this file's
history.

## Summary

| Provider | What it holds or carries | In transit (measured) | At rest (provider's words) | Status |
|---|---|---|---|---|
| GitHub Actions (old backups of the stand-in database) | The last encrypted dumps, until they expire (by 2027-01-22) | Uploaded over HTTPS by the runner | **We encrypted** them (gpg AES-256) before upload | OK; nothing new since Y11 |
| Sentry (EU, Frankfurt) | Scrubbed error reports | 1.0 and 1.1 refused; 1.2, 1.3 accepted | Not stated on its public pages | **Open (O-2)** |
| Plausible (EU) | Page paths, no IDs (off until the domain) | Server accepts 1.0+; browsers use 1.2+ | "secured at rest"; backups AES-256 | Not on yet |
| **Yegara** shared hosting (site, API, PostgreSQL 13, files; live since 2026-12-17) | All the data | AutoSSL certificate on LiteSpeed; `ayoungvest.youngvest.net` accepts 1.2 and 1.3, refuses 1.0 and 1.1 (measured 2026-12-22, D-683); PostgreSQL on `localhost` only, no TLS needed on the same machine (D-678) | Not stated; taken as **not encrypted** (shared hosting) | **Open (O-3)** |
| **Yegara:** our backups and Robera's copies | Nightly `pg_dump` and files folder (30 days; copies five weeks) | `pg_dump` over `localhost`; downloaded over cPanel's HTTPS | **We encrypt** (AES-256-GCM, key wrapped with RSA-4096; private key off the server, D-672, D-681) | OK |
| **Yegara** mail server (since 2026-12-22, Y10) | Account emails: address, name, links | API → `zombie.hostns.io:465`, implicit TLS, certificate checked (D-661); the server accepts 1.2 and 1.3, refuses 1.0 and 1.1 (measured 2026-12-22); onward to the recipient as the host's mail server negotiates | The host's mail queue and logs; not stated, taken as not encrypted (O-3) | OK in transit; at rest **O-3** |

**Our clients never go below TLS 1.2.** The API runs on Node, whose default minimum is TLS 1.2
(`tls.DEFAULT_MIN_VERSION` is `TLSv1.2` on Node 24 and 26), so its connections to Sentry and the
mail server are 1.2 or 1.3 whatever the server accepts. Current browsers have dropped TLS 1.0 and
1.1. So where a server still accepts 1.0 (Plausible), no connection of ours uses it.

## Per provider

### GitHub Actions (the stand-in's old backups)

- Until Y11, `db-backup.yml` dumped the stand-in database, encrypted it with gpg (`--cipher-algo
  AES256`) and kept it as a workflow artifact for 30 days. The workflow is gone (D-684); the last
  artifacts (2026-12-23) expire by 2027-01-22.
- GitHub's public pages read don't state at-rest encryption or where artifacts are stored. Its
  privacy statement: "GitHub stores and processes Personal Data in a variety of locations, including
  your local region, the United States"
  ([Privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement), effective 2026-04-27).
  The backup is encrypted by us, so its protection doesn't depend on GitHub; its **location** is a
  counsel item (`docs/privacy/notice-check.md`, C-5).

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

### Plausible (EU; built, off until the domain, D-600)

- "In transit we use TLS 1.2 or newer, with TLS 1.3 preferred." "all data is encrypted in transit
  and secured at rest." "Backups are encrypted (AES-256), stored in the EU, retained for 30 days"
  ([Security](https://plausible.io/security), updated November 2026). Measured on `plausible.io`:
  the server still accepts 1.0; browsers use 1.2+.
- "The raw IP address and User-Agent are never stored in logs, databases or anywhere on disk."
  Servers in Falkenstein, Germany (Hetzner); database at UpCloud (Finland).

### Yegara shared hosting (live since 2026-12-17; PP1.14-Y7 to Y11)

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

- **O-1 (closed, D-684):** API ↔ Redis was unencrypted on Render's private network. Nothing has used
  Redis since PP1.14-H2 (D-618), the site runs only on Yegara, and Y11 removed the last stand-in code.
- **O-2 (Claude, by email or Sentry's DPA):** Sentry's at-rest encryption isn't stated publicly;
  ask Sentry for its security documentation or read its DPA.
- **O-3 (Robera, ask Yegara support):** whether the server's disks and JetBackup's copies are
  encrypted at rest, and where the server is (C-7). Until answered, SEC-06's "at rest" is met for
  the backups (ours) but not shown for the live data on Yegara.
- **Re-measured on Yegara (2026-12-22, D-683):** `ayoungvest.youngvest.net:443` and the mail
  server `zombie.hostns.io:465` refuse TLS 1.0 and 1.1 (protocol-version alert, measured from the
  server with the client allowing them) and accept 1.2 and 1.3.
