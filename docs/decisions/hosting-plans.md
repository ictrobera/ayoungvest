---
title: Paid plans and cost limits (draft)
status: Decided (D-220, 2026-10-27); exact prices to be read in the Render dashboard (§8) before the upgrade
slice: PM0.4-S05 (SRS v0.3 A-2, AVL-01, AVL-02; D-178)
date: 2026-10-26
---

# Paid plans and cost limits (draft)

## 1. What's running now, and the deadline

- **API, PostgreSQL and Redis (Key Value)** run on Render's **free plan in Frankfurt**. There are no real users yet; the data is test data.
- **The free PostgreSQL was created 2026-10-25 and expires 2026-11-24.** Render then allows **14 days' grace** to upgrade; after that (about **2026-12-08**) it **deletes the database and all its data**. Only one free database per workspace. [Render docs: Free]
- **Free Key Value** keeps nothing on disk: a restart erases it, and upgrading also loses its data. [Render docs: Free]
- **Free web services** sleep after 15 minutes without traffic and take about a minute to wake. [Render docs: Free]

**What the date really forces:** since the data is test data, on 2026-11-24 you can either **upgrade** or **recreate a free database** (steps in `docs/runbooks/deploy.md`). **Before real users**, paid plans are needed anyway (D-178): sleeping servers, unpersisted queues and no backups aren't acceptable then.

## 2. Prices

| Item | Price | Source |
|---|---|---|
| Workspace: Hobby | $0 / month | Render (article, Jul 2026) |
| Workspace: Pro | $25 / month | Render (article, Jul 2026) |
| PostgreSQL storage | $0.30 per GB per month | Render (article, Jul 2026) |
| Outbound bandwidth above the workspace allowance | $0.15 per GB | Render (article, Jul 2026) |
| PostgreSQL point-in-time recovery | Hobby: past 3 days; Pro: past 7 days (not on free) | Render docs: backups |
| PostgreSQL logical backups | Kept 7 days on any paid plan (not on free) | Render docs: backups |
| Web service Starter (512 MB RAM, 0.5 CPU) | **$7 / month (unverified)** | Third-party guides agree |
| PostgreSQL Basic-256mb | **$6 or $7 / month (unverified)** | Third-party guides disagree |
| PostgreSQL Basic-1gb | **$19 or $20 / month (unverified)** | Third-party guides disagree |
| Key Value Starter (256 MB, persistent) | **$10 / month (unverified)** | One third-party guide |
| Background worker | Starts at the Starter price; no free tier | Render (article); our worker runs inside the API for now (D-178), so $0 |

## 3. Options (monthly, before bandwidth)

| | A. Minimum for a pilot | B. Recommended for the pilot | C. More headroom |
|---|---|---|---|
| Workspace | Hobby $0 | Hobby $0 | Pro $25 |
| API (web service, worker inside, D-178) | Starter ~$7 | Starter ~$7 | Starter ~$7 |
| PostgreSQL | Basic-256mb ~$6–7 + 5 GB ($1.50) | Basic-1gb ~$19–20 + 10 GB ($3) | Basic-1gb ~$19–20 + 10 GB ($3) |
| Key Value | Starter ~$10 | Starter ~$10 | Starter ~$10 |
| Point-in-time recovery | 3 days | 3 days | 7 days |
| **Estimated total** | **~$25 / month** | **~$40 / month** | **~$65 / month** |

Totals use the unverified compute prices; confirm them in the dashboard. Other services (Cloudflare R2, Resend, Sentry, Plausible, web hosting) start on free tiers or small plans and are priced when their accounts are set up (S04, S11).

## 4. Backups: a gap to close (AVL-02)

AVL-02 asks for **daily backups kept 30 days**, a recovery point under 24 hours and a recovery time under 8 hours, with a quarterly restore test. Render provides point-in-time recovery (3 or 7 days) and logical backups kept **7 days**, which **covers the recovery point but not the 30-day retention**.

**Proposal:** a nightly database export, encrypted, to private storage (Cloudflare R2, EU) and kept for 30 days, run by our worker, plus the quarterly restore test in the runbook. This is a small code task to plan before launch (P1.14), not an extra Render plan.

## 5. Preview environments

Render can create a separate environment per pull request. Previews never touch live data (D-189). **Proposal:** keep previews off on Render for now (CI minutes are tight; web previews are decided with web hosting, S04); revisit when real users arrive.

## 6. Recommendation

1. **For 2026-11-24:** if real users aren't expected before December, **recreate the free database** (test data only, about 15 minutes). Otherwise upgrade to option B now.
2. **Before the first real users:** option **B** (~$40/month): no sleeping server, a persistent queue, daily point-in-time recovery, plus the nightly 30-day export (§4).
3. **Billing alerts:** set a monthly spending alert in Render (for example $60) and on each other platform as accounts are created.

## 7. Decision (founder, D-220, 2026-10-27)

1. **Before 2026-11-24:** recreate the free PostgreSQL (test data only), following the recreate steps in `docs/runbooks/deploy.md`.
2. **Before any real users:** upgrade to **option B** (~$40/month), but only after you've read the **exact prices in your Render dashboard** (§8) and they match or are close to this table.
3. **Pre-launch task:** the nightly encrypted EU database export kept 30 days, plus the quarterly restore test (§4, AVL-02).

## 8. Reading the exact prices in your Render dashboard (before upgrading)

Render's pricing tables don't appear in a plain page fetch, so the dashboard is the source of truth. Menu names can differ slightly; look for the instance or plan list.

1. **Web service (API):** dashboard → `ayoungvest-api` → **Settings** → **Instance Type**. Write down the monthly price shown for **Starter** (and Standard, for comparison).
2. **PostgreSQL:** dashboard → the database (`ayoungvest-db`) → **Info** or **Settings** → **instance type / plan** (for a free database, the upgrade option lists the paid types). Write down **Basic-256mb** and **Basic-1gb**, and the **storage** price per GB.
3. **Key Value (Redis):** dashboard → `ayoungvest-redis` → **Settings** → **Instance Type**. Write down **Starter**.
4. **Workspace:** **Workspace Settings** → **Billing** (or Plan). Confirm **Hobby** is $0 and note the **Pro** price.
5. **Bandwidth:** in Billing, note the included bandwidth for your workspace plan.
6. Send me the numbers. I'll put them into §2, replacing every "unverified" row, and recompute §3 before you upgrade.

**Nothing in these steps changes your plan;** it only reads prices. The upgrade itself is a separate step you confirm.

## 9. Update for the 2026-11-24 expiry (2026-11-13, for decision by 2026-11-17)

**What changed since D-220:**
- The free database rules are unchanged: it expires 30 days after creation, with 14 days' grace, and is then deleted with all its data. Free databases have no backups. [Render docs: Free]
- **A recreated free database also expires after 30 days.** Recreating it on 2026-11-24 means doing it again around 2026-12-24, and again each month after that. Each time we need a new database, a Blueprint sync, a redeploy, the `rolcreaterole` check (R-1), and a short outage.
- Since early November, Render Postgres no longer includes 1 GB of storage, so storage is billed from the first GB at $0.30 per GB a month. [third-party tracker]
- Key Value prices fell in October for 1 GB and larger. The 256 MB Starter we would use was not listed as changed. [third-party tracker]

**Costs (monthly; third-party figures, to confirm in your dashboard as in §8):**

| Choice | What it costs | What it gives |
|---|---|---|
| 1. Recreate the free database | $0 | Test data is lost. The same work is needed again every 30 days. No backups. |
| 2. **Upgrade only the database to Basic-256mb** | **about $6 + $0.30 per GB (about $6.30–7.50 a month for 1–5 GB)** | Keeps the current data and login. No monthly expiry. Daily backups and point-in-time recovery for the past 3 days on the Hobby workspace. API and Redis stay free. |
| 3. Option B now (API Starter, Basic-1gb, Key Value Starter) | about $7 + $19 + storage + $10 = **about $39–40 a month** | Everything needed for real users (§6). More than test data needs. |

**My recommendation: choice 2.** Upgrade only the database to Basic-256mb before 2026-11-24, for about $6–8 a month.
- It costs less than a cup of coffee a week. It ends the monthly recreate cycle and the outages and credential work that come with it.
- It adds backups, and keeps the live data and login we have tested against.
- It moves directly to option B later (Basic-1gb) without moving data.
- Choice 1 stays a valid zero-cost path if you prefer, but plan on repeating it every month.
- The API and Redis stay on free plans until real users (D-220 point 2 is unchanged).

**Before upgrading:**
- Read the exact Basic-256mb and storage prices in the dashboard (§8, step 2).
- Set a monthly spending alert (for example $20).
- The upgrade is your click in the Render dashboard; I don't change Render settings.
- After the upgrade I check that the health page shows the database OK.

## Sources

- Render docs, Free instance rules: https://render.com/docs/free
- Render docs, Postgres recovery and backups: https://render.com/docs/postgresql-backups
- Render article, "How much does cloud application hosting cost for small businesses" (July 8, 2026): https://render.com/articles/how-much-does-cloud-application-hosting-cost-for-small-businesses
- PricingSaaS tracker of Render price changes (read 2026-11-13; storage and Key Value changes, Basic-1gb $19): https://pricingsaas.com/companies/render
- Third-party price guides used only for the **unverified** rows: https://kuberns.com/blogs/render-postgres-pricing-setup-limits/, https://kuberns.com/blogs/render-pricing/, https://www.budgetforge.dev/tools/render-pricing-2026
