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
| Render Key Value (Redis) | Jobs, rate-limit counters, cache | **Plain `redis://` on Render's private network** | Free plan: memory only, no persistence | **Open (O-1)** |
| Supabase Postgres (Frankfurt) | All the data | 1.0 and 1.1 refused; 1.2, 1.3 accepted; we require `verify-full` | "encrypted at rest with AES-256" | OK |
| Cloudflare R2 (EU) | Photos, project files, exports | Endpoint accepts 1.0+; our clients use 1.2+ only | "AES-256", GCM | OK (buckets not created yet, S00b) |
| GitHub Actions (backups) | Nightly database dump | Uploaded over HTTPS by the runner | **We encrypt** (gpg AES-256) before upload; GitHub's own at-rest encryption not stated | OK; location **counsel item** |
| Sentry (EU, Frankfurt) | Scrubbed error reports | 1.0 and 1.1 refused; 1.2, 1.3 accepted | Not stated on its public pages | **Open (O-2)** |
| Resend | Names, emails, account emails | 1.0 and 1.1 refused; 1.2, 1.3 accepted | "AES-256"; **stored in the United States** | OK; location **counsel item** |
| Plausible (EU) | Page paths, no IDs (off until the domain) | Server accepts 1.0+; browsers use 1.2+ | "secured at rest"; backups AES-256 | Not on yet |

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

### Render Key Value (Redis, Frankfurt, free plan)

- "Data persistence is not available for free Key Value instances." ([Key Value](https://render.com/docs/key-value)).
  Nothing at rest.
- In transit: "External connections are TLS secured." Ours is internal (`fromService`
  `connectionString`, `ipAllowList: []`), and the page's internal URL is `redis://`, without TLS:
  "Connections using the internal URL are unauthenticated by default."
- What passes: BullMQ jobs (IDs; email jobs also carry the template values: a name, a one-time
  link), rate-limit counters (hashed keys), cache entries. **O-1** below.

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

## Open items

- **O-1 (Sabona decides; infrastructure):** API ↔ Redis is unencrypted on Render's private
  network. Options: accept it (private network, memory only, mostly IDs; the one-time links in
  email jobs expire), or ask Render whether internal Key Value connections can use TLS and switch.
- **O-2 (Claude, by email or Sentry's DPA):** Sentry's at-rest encryption isn't stated publicly;
  ask Sentry for its security documentation or read its DPA.
- **Re-measure** after the domain and the R2 buckets exist: the domain's zone (Minimum TLS 1.2) and
  the account's R2 endpoint.
