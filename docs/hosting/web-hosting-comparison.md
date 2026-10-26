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
- [Render article with bandwidth figures (secondary)](https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses)
