# Email (Resend) and file storage (Cloudflare R2): setup checklist

For after the web hosting slice (D-414). The founder clicks; Claude never sees the keys. Facts below were read on the official pages on 2026-11-20 (sources at the end). **Both need the domain first**, so the order is: buy the domain (ask before the cost) → Resend → R2 → switch `APP_ENV`.

## 0. The domain (before the pilot, a cost: ask first)

- Buy it through Cloudflare (for example `ayoungvest.com`) in the same Cloudflare account as Pages, so its DNS is managed there.
- Claude will ask before this step, with the price shown on Cloudflare's page.

## 1. Resend (email): free plan

**What the free plan gives (resend.com/pricing):** $0 a month, 3,000 emails a month, at most 100 a day, 3 domains, no overage on the free plan. Sending needs a **verified domain you own**, so this waits for step 0.

1. Create an account at resend.com, on the Free plan.
2. **Domains → Add domain:** use a sending subdomain, for example `mail.ayoungvest.com`.
3. Resend shows DNS records (SPF, DKIM and others). Add each one in **Cloudflare → the domain → DNS**, exactly as shown. Then press **Verify** in Resend and wait until it says Verified.
4. **API Keys → Create API key:** permission "Sending access", limited to that domain. **Copy it once** into Bitwarden; Resend won't show it again.
5. **In Render → ayoungvest-api → Environment** (reveal each value before pasting, D-409), then save without deploying:

   | Key | Value |
   |---|---|
   | `MAIL_PROVIDER` | `resend` |
   | `RESEND_API_KEY` | the key from step 4 (secret) |
   | `MAIL_FROM` | `AyoungVest <no-reply@mail.ayoungvest.com>` (the verified domain) |

   `MAIL_SMTP_HOST` and `MAIL_SMTP_PORT` can keep their placeholders; they aren't used with Resend.

## 2. Cloudflare R2 (files): free tier

**What the free tier gives (R2 pricing page):** each month 10 GB of storage, 1 million Class A (write) and 10 million Class B (read) operations, and free egress. It applies to **Standard** storage only. **R2 must be "purchased" (subscribed) before API tokens can be made**, which may ask for a payment method even though use within the free tier costs $0. Claude will ask before this step.

1. **Cloudflare dashboard → R2 Object Storage →** subscribe (see the note above).
2. **Create two buckets**, Standard storage, location in the EU (Frankfurt is closest to the API):
   - `ayoungvest-public` (avatars and project images shown to everyone);
   - `ayoungvest-private` (files only members may download; never made public).
3. **Public access for the public bucket only:** bucket → **Settings → Custom Domains → Add**, for example `files.ayoungvest.com`. Cloudflare's own `r2.dev` address is rate-limited and meant for development only, so it isn't used.
4. **API token:** R2 → **Account Details → API Tokens → Manage → Create Account API token**, permission **Object Read & Write**, limited to the two buckets. Cloudflare shows an **Access Key ID** and a **Secret Access Key** once: copy both into Bitwarden. Note the endpoint `https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com` (EU buckets).
5. **In Render → ayoungvest-api → Environment** (reveal first, then paste), then save without deploying:

   | Key | Value |
   |---|---|
   | `S3_ENDPOINT` | `https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com` |
   | `S3_REGION` | `auto` |
   | `S3_ACCESS_KEY_ID` | from step 4 (secret) |
   | `S3_SECRET_ACCESS_KEY` | from step 4 (secret) |
   | `S3_BUCKET_PUBLIC` | `ayoungvest-public` |
   | `S3_BUCKET_PRIVATE` | `ayoungvest-private` |
   | `S3_PUBLIC_BASE_URL` | `https://files.ayoungvest.com` |
   | `S3_FORCE_PATH_STYLE` | `true` |

   Claude checks the bucket CORS rule the browser uploads need before this goes live, and gives it as a separate step.

## 3. Then

- Deploy once (Render → Manual Deploy), and Claude checks one upload, one download and one email (a password reset to the founder's own address).
- `APP_ENV` switches from `preview` to `production` only after both work, with the founder (D-189).

## Sources (read 2026-11-20)

- [Resend pricing](https://resend.com/pricing)
- [Resend domains](https://resend.com/docs/dashboard/domains/introduction)
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/)
- [R2 API tokens (S3 authentication)](https://developers.cloudflare.com/r2/api/s3/tokens/)
