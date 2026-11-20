# Web hosting comparison (M0.3-S07, D-200)

Prepared 2026-10-26 for the founder's hosting decision (D-156 stays deferred until then). Prices exclude tax and come from the official pages listed under Sources, read on 2026-10-26. Where an official page doesn't state something, the cell says so.

| | Vercel Pro | Cloudflare Pages (Free) | Render static site (Hobby) |
|---|---|---|---|
| **Commercial use** | Hobby is "personal, non-commercial use" only, so a company needs **Pro**. | No restriction found on Cloudflare's pages. The Self-Serve Subscription Agreement should be checked (community readings say Free allows commercial use). | No restriction found. Our API already runs on Render's free Hobby workspace. |
| **Cost** | **$20 per developer seat per month** (1 seat for us), including a $20 usage credit. Then 1 TB transfer and 10M CDN requests per month; overages billed (e.g. $0.15/GB). Free Pro trial available. | **$0** for static files: unlimited sites, seats, requests and bandwidth; 500 builds/month. The `/api` proxy is a Pages Function, billed as Workers: **100,000 requests/day free**, then Workers Paid at **$5/month** for 10M requests. | **$0** to deploy static sites, but bandwidth counts against the workspace allowance. The Hobby figure isn't on the official page; a Render article says ~5 GB, then $0.15/GB. The Pro workspace is **$25/month** flat. |
| **PR previews** | Every PR gets a preview URL; `VERCEL_GIT_PULL_REQUEST_ID` is available, so each preview can call its own Render PR API (our S07 middleware does this). | Every branch gets a preview URL, but Cloudflare doesn't give the **PR number**, so mapping a web preview to its Render PR API (`…-pr-<n>`) needs extra work (a GitHub lookup or a naming convention). | PR previews exist for static sites and are free for a free base site. But **rewrite rules are fixed**, so a preview's `/api` would point to one API (production), not the PR's own API. |
| **Same-site `/api` proxy** | Routing Middleware (our S07 code) or a `vercel.json` external rewrite. Vercel forwards cookies and sets `x-forwarded-for`/`x-real-ip` to the visitor's IP. **Note:** external rewrites now honour upstream `Cache-Control` by default, so the API must send `no-store` (or caching must be disabled for `/api`). | A Pages Function (`functions/api/[[path]].js`) that forwards to the API. `_redirects` can't proxy to external domains. | A dashboard rewrite rule `/api/*` → the API's URL (external destinations are allowed). Cookie, header and client-IP forwarding aren't documented, so they must be tested. |
| **Effect on TRUST_PROXY (D-196)** | Adds a Vercel hop before Render's own chain, so proxied requests reach the API with more `X-Forwarded-For` entries than direct ones (expected 4 instead of 3, to be measured). | Same: an extra hop, with Cloudflare-to-Cloudflare forwarding that must be measured. | Same: an extra hop; behaviour not documented. |

## What this means for TRUST_PROXY (all three options)

- Once a web proxy exists, the API receives **two kinds of traffic**: proxied requests from the web app, and direct requests (health checks, future mobile app, anyone calling the API URL).
- They arrive with different numbers of proxy hops, so **no single hop count is both correct and spoof-proof for both**. A count high enough for proxied requests would let a direct caller insert a fake IP.
- **The usual fix:**
  1. The proxy adds a secret header on every forwarded request; Vercel documents this pattern, and Cloudflare and Render can do the same in a Function or rule.
  2. The API trusts the proxy's visitor-IP header only when that secret is present, and otherwise uses Render's normal chain.
- **This would change D-196's planned fix** ("TRUST_PROXY=3"). It's for the founder to decide when the TRUST_PROXY fix is taken up, after the web proxy is live (D-200).

## Summary

- **Vercel Pro:** costs $20/month, but has the best fit for per-PR previews and needs no further code (S07's middleware targets it).
- **Cloudflare Pages:** $0 to start (the proxy is free up to 100k API requests per day), but per-PR API mapping needs extra work.
- **Render static:** keeps everything on one provider, but its fixed rewrites can't follow PR previews, its proxy behaviour is undocumented, and Hobby bandwidth is small.

## Follow-up for Cloudflare Pages (founder leaning, 2026-10-26)

### Commercial use on the free plan: allowed (official terms)
- **Self-Serve Subscription Agreement** (last updated 2025-09-12) has no personal or non-commercial restriction. §2.6 offers free versions with no purpose limit.
- **Restrictions that remain:**
  - plan limits and usage quotas (§1, §2.2.1(c));
  - no reselling access (§2.2.1(a));
  - **no processing of personal or business credit-card data on a web property that receives Free Services (§2.2.1(h)).**
- **The card-data clause matters later:** before AyoungVest takes any payment on the site itself, the web property must move to a paid Cloudflare plan or card entry must happen on the payment provider's own pages.
- **Developer Platform service-specific terms** (last updated 2026-09-28) don't address commercial use or free plans. They cover usage limits, illegal or harmful content, volumetric attacks and phishing.

### Per-PR previews: estimated extra work
Cloudflare Pages gives each deployment its branch (`CF_PAGES_BRANCH`), commit and URL, but **no pull request number**. Render names PR API previews by number (`ayoungvest-api-pr-<n>`). So the web preview can't work out its API on its own.

| Option | Work | Ongoing cost | Notes |
|---|---|---|---|
| **1. Deploy previews from GitHub Actions (recommended)** | ~½ day: a `pull_request` workflow builds the web app and runs `wrangler pages deploy --branch pr-<n>`; at build time it writes the PR's API origin into the Pages Function. About 40–60 lines of workflow plus a small change to the proxy Function, and tests. | ~1–2 Actions minutes per PR push. A **Cloudflare API token** stored as a GitHub secret (the founder creates it, scoped to Pages). | Deterministic and matches Vercel's behaviour. Production deploys from `main` the same way, or through Cloudflare's Git integration. |
| 2. Look up the PR number at request time | ~½–1 day: the Pages Function asks GitHub's API for the open PR on its branch and caches the answer. | A GitHub token in Cloudflare (private repo), a GitHub API call per cold start, and rate limits. | More moving parts at runtime; a GitHub outage breaks previews. |
| 3. No per-PR mapping | ~1 hour | none | Previews call one shared API, i.e. production unless a staging API is added. Previews would then touch live data, which conflicts with D-189's "previews never touch live data". Not recommended. |

### TRUST_PROXY with Cloudflare
- A Pages Function's request to Render goes from Cloudflare to Cloudflare, because Render's edge is Cloudflare too. The forwarded-IP headers Render receives must be measured once the proxy is live.
- The planned fix (D-196, founder 2026-10-26) doesn't depend on that measurement: the Function adds a secret header, and the API trusts the visitor IP only when it's present.
## Sources

- [Vercel pricing](https://vercel.com/pricing)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel rewrites (external origins, forwarded headers, caching, origin secret)](https://vercel.com/docs/rewrites)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Pages product page](https://www.cloudflare.com/en-gb/developer-platform/products/pages/)
- [Cloudflare Pages redirects (`_redirects` can't proxy external domains)](https://developers.cloudflare.com/pages/configuration/redirects/)
- [Cloudflare Workers pricing (Pages Functions are billed as Workers)](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare community: commercial use on Free (user readings, not official)](https://community.cloudflare.com/t/is-commercial-use-allowed-on-the-free-plan-for-pages-functions-kv/971058)
- [Render static sites](https://render.com/docs/static-sites)
- [Render redirects and rewrites](https://render.com/docs/redirects-rewrites)
- [Render service previews](https://render.com/docs/service-previews)
- [Render plan features](https://render.com/docs/new-workspace-plans)
- [Render plan update (Pro $25/month flat, April 2026)](https://render.com/changelog/updated-plans-for-render-workspaces)
- [Cloudflare Self-Serve Subscription Agreement](https://www.cloudflare.com/terms/)
- [Cloudflare Developer Platform service-specific terms](https://www.cloudflare.com/service-specific-terms-developer-platform/)
- [Cloudflare Pages build configuration (deployment variables)](https://developers.cloudflare.com/pages/configuration/build-configuration/)
- [Render article with bandwidth figures (secondary)](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses)

## Decision proposal (2026-11-20)

Prices re-read on the official pages on 2026-11-20 (Cloudflare Workers pricing and Pages limits updated 2026-11-18/19; Vercel pricing shows no date). They match the 2026-10-26 figures above.

### Recommendation: Cloudflare Pages (Free), production only at first
- **Cost now: $0.** Static files are free and unlimited, with no bandwidth charge. The `/api` proxy is a Pages Function, billed as Workers: 100,000 requests a day free (10 ms CPU each). Workers Paid is $5 a month for the account, with 10 million requests included, then $0.30 per million.
- **Why not Vercel Pro:** $20 per seat per month, and Hobby is personal and non-commercial only (Vercel's Hobby docs, read 2026-10-26). Its one advantage, per-PR previews with no extra work, isn't needed for the pilot.
- **Why not Render static:** the fixed rewrites can't follow PR previews, the proxy behaviour isn't documented, and Hobby bandwidth is small.
- **Matches earlier choices:** SRS v0.3 (D-215) lists Cloudflare Pages as under evaluation and Vercel as not chosen. The founder leaned this way on 2026-10-26.
- **Previews later:** automatic preview deployments are switched off at first, so no preview can reach the live API (D-189). The GitHub Actions option (option 1 above, about ½ day) adds them when testers need them.

### Work before colleagues can open it (one ops slice, estimated 300–400 lines)
1. **A Pages Function for `/api`** to replace the Vercel middleware: it forwards to the API, keeps cookies first-party, sends `no-store`, and adds a secret header with the visitor's IP. The API trusts that IP only when the secret is present (D-196). Without this, every visitor would share Cloudflare's IP for the rate limits.
2. **The link-preview tags** for `/u/:id` and `/projects/:id` (SI-03), which the Vercel middleware does today.
3. **Settings:** Render's `APP_ORIGIN` becomes the Pages address, and the shared secret is set on both sides (the founder sets it in both dashboards).
4. **Build settings** for the monorepo (root directory, build command, output `apps/web/dist`, the Functions folder), tested on a first deploy.

### Not about hosting, but it also blocks a pilot (founder decisions)
- **Sign-up shows "Coming soon" in production builds** until counsel's data-hosting wording replaces the placeholder (D-229, D-245). Until then, accounts can be made with `db:remote -- account`; they are created already verified.
- **Email is a placeholder** until the Resend account exists (D-189): no verification, password reset or notification emails.
- **File storage is a placeholder** until the Cloudflare R2 account exists: avatar and project file uploads fail.
- **`APP_ENV` stays "preview"** until those accounts exist; switching it to production before go-live is in the plan.
- **The legal pages** show only in dev and test builds until their published versions exist.
