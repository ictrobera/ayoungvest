---
title: Brief for counsel — hosting Ethiopian users' personal data outside Ethiopia
slice: PM0.4-S03 (LEG-01; SRS v0.3 §2.5 A-3, §8.2)
status: Draft for the founder to review and send (2026-10-26)
prepared_by: Claude (product facts only; contains no legal conclusions)
---

# Brief for counsel: hosting Ethiopian users' personal data outside Ethiopia

> **Update, 2026-12-23 (PP1.14-Y11, D-684; the text below is unchanged as sent).** The §5 table
> and the 2026-12-05 corrections below are out of date: since 2026-12-17 the site, the database
> and the uploaded files are on **one Yegara shared hosting server** (chosen for cost and local
> billing, D-616; where the server is located is not yet confirmed, C-7), email goes out through that
> server's own mail service (since 2026-12-22), and the nightly backups are encrypted on that
> server. Render, Cloudflare Pages and R2, Supabase and Resend are no longer used. The other
> services: Sentry (EU, error reports scrubbed of personal data, once its account exists) and an
> uptime monitor on Cloudflare Workers (checks addresses, holds no personal data). Questions 4 and
> 5 lapse with Cloudflare Pages and Resend; question 1 (Article 22) now turns on the Yegara
> server's location.
>
> **Update, 2026-12-05 (P1.14 R2, D-606; the text below is unchanged as sent).** Corrections from
> the check against the code (`docs/privacy/notice-check.md`):
> - **§4, gender:** R1 has **no gender field**; it's a later (R2) backlog item. Question 7 still
>   applies to profile photos.
> - **§5, web hosting:** chosen and live: **Cloudflare Pages**, with a Cloudflare Function that
>   relays every API request. Question 4 stands.
> - **§5, Resend:** its stored data is **in the United States**, whatever the sending region
>   (Resend's security and regions pages, read 2026-12-05). Question 5 applies.
> - **§5, backups (missing from the table):** the nightly backup is encrypted by us (AES-256) and
>   kept 30 days on **GitHub** (Actions artifacts); GitHub doesn't state the location.
> - **§2, Article 22:** the Gazette text (No. 35, 24 July 2024) reads: "Every data controller or
>   data processor shall ensure the storage, on a server or data center located in Ethiopia, of
>   personal data collected or obtained locally." Question 1 is about this sentence.

## 1. Why we're asking

AyoungVest is a professional network and venture platform for young builders, starting in Ethiopia. Its users will mostly be people in Ethiopia. **Their personal data will be stored in Frankfurt, Germany (EU)**, with a cloud provider. Before we open the platform to the public, we need your written advice on whether this is lawful under **Ethiopia's Personal Data Protection Proclamation No. 1321/2024**, and on what conditions.

Your answer decides whether we can launch on the current hosting, need to add steps first, or must move the data. We'd like a short written conclusion we can record (the full opinion stays outside our code repository).

## 2. The law and the authority

- **Law:** **Personal Data Protection Proclamation No. 1321/2024** (Federal Democratic Republic of Ethiopia), published in the Federal Negarit Gazette in 2024. Sources differ on the exact dates (April and July 2024 are both cited); please confirm the Gazette issue and date.
- **Supervisory authority:** the **Ethiopian Communications Authority (ECA)**, designated as the data protection regulator. The commentaries describe it as keeping a register of data controllers and processors, which controllers must join.
- **What commentaries say about transfers abroad (to be confirmed against the official text):**
  - transfers are described as allowed where the ECA has found the destination's protection adequate, or with safeguards such as ECA-approved standard contract clauses or the person's explicit, informed consent;
  - **one commentary reports a rule that personal data collected in Ethiopia be stored in Ethiopia (cited as Article 22)**, while another describes no such rule. This point decides our hosting.
- **Implementing rules:** one analysis reports that the ECA had not yet issued the implementing directives or opened registration. Please confirm the current status.

**Sources:**
- text as published by Africa Data Protection: https://africadataprotection.org/lois/Ethiopia-Personal%20Data%20Protection.pdf (country page: https://www.africadataprotection.org/en/pays/ethiopie.html);
- 5A Law Firm LLP, *Business Compliance Guide* (Mondaq, 30 March 2026): https://www.mondaq.com/privacy-protection/1766200/ethiopian-personal-data-protection-law-proclamation-13212024-business-compliance-guide;
- CIPIT, Strathmore University (12 November 2024): https://cipit.strathmore.edu/ethiopias-personal-data-protection-proclamation-of-2024-and-its-budding-digital-identity-regime/;
- Law Lab Africa, enforcement analysis: https://www.lawlab.africa/analysis/ethiopia-enforcement-gap.html.

These are summaries for orientation; we rely on your reading of the official text.

## 3. What AyoungVest does (first release, "R1")

- People sign up with **name, email and password**, verify their email, and fill in a profile.
- They publish **projects** (startups, ideas, inventions, research, social innovations) and choose who can see each one: public summary, members only, invited collaborators, or private.
- They **connect** with and **follow** others, post short updates, comment and like.
- They search a curated list of **opportunities** (grants, competitions, programs) and save them.
- Moderators handle **reports** of abuse, scams or IP concerns; admins manage the platform.
- **Not in R1:** private messaging (R2), an AI mentor (R3, with its own consent), payments, and any investment or fundraising features (excluded until separate legal advice).

## 4. What personal data we collect (R1)

| Category | Examples | Why |
|---|---|---|
| Account | Name, email, password (stored only as a one-way hash), language and calendar preference | Sign-in, contacting the user |
| Profile | Photo, headline, short bio, city and country, languages, skills, interests, sectors, "looking for" and "can help with" tags, experience, education, research and publications, links | Showing the person to others; matching people and projects |
| Optional sensitive field | Gender (optional, used only for aggregate inclusion reporting) | Inclusion statistics |
| Visibility choice | "Everyone" or "members only" (members-only profiles are hidden from visitors and search engines) | User control |
| Projects | Title, summary, problem, solution, target users, location, evidence, files and images, team members and roles, progress updates | The project marketplace. Projects may describe unpublished ideas or inventions |
| Activity | Posts, comments, likes, connections, follows, saved opportunities, notifications | The network features |
| Safety | Reports (with reasons), blocks, moderation actions and reasons, appeals | Trust and safety |
| Legal records | Which version of the Terms, Privacy Notice and Code of Conduct each user accepted, and when; consent records | Proof of acceptance and consent |
| Technical | Sign-in sessions (stored on our servers); IP addresses for security and rate limiting (logs keep only a shortened form); error reports with personal details removed | Security, abuse prevention, fixing errors |

**Retention (planned, from our requirements):**
- Deleted accounts: personal data removed within 30 days.
- Closed opportunities: kept for 3 years.
- Moderation and audit records: 3 years, or longer if the law requires.
- Backups: daily, kept for 30 days.

**User rights we plan to support:** access, correction, deletion, data export (within 7 days), restriction and objection, all from account settings.

## 5. Where the data goes

| Service | What it holds or sees | Where | Status |
|---|---|---|---|
| **Render** (application server, database, cache) | All the data above | **Frankfurt, Germany** | Live (test stage, no real users yet) |
| **Web hosting** for the website (provider not yet chosen; Cloudflare Pages is being evaluated) | Serves the website. **Every request from a user's browser to our server passes through it**, so personal data is in transit there | Cloudflare runs a worldwide network; the request may pass through a location near the user | To be decided |
| **Cloudflare R2** (file storage) | Profile photos, project files and images | EU location requested | Planned |
| **Resend** (email delivery) | Name and email address, and the content of account emails (verification, password reset, notifications) | Check (possibly United States) | Planned |
| **Sentry** (error tracking) | Error reports with cookies, headers, request content, email and IP removed; an internal user ID only | EU region if available | Planned |
| **Plausible** (website analytics) | Anonymous page views, no cookies, no personal profiles | EU | Planned |

Users in Ethiopia reach these services over the internet. No data is stored on servers in Ethiopia.

## 6. How we plan to ask for consent

At sign-up, next to accepting the Terms, Privacy Notice and Code of Conduct, a **separate checkbox** would say, in one sentence, that the user agrees to their data being stored outside Ethiopia (in the EU), with a link to the relevant part of the Privacy Notice. We record the date and the wording version they agreed to. **The exact sentence is for you to approve.**

## 7. Questions we need answered

**A. Hosting outside Ethiopia**
1. Under Proclamation No. 1321/2024, may we store and process Ethiopian users' personal data in Germany (EU)? If so, on what legal basis? In particular, **is there a rule that personal data collected in Ethiopia must be stored in Ethiopia** (the "Article 22" point in §2), and if so, does it apply to us and are there exceptions?
2. Is the user's **explicit consent** at sign-up enough on its own? If not, what else is required: for example, an ECA adequacy finding for Germany or the EU, ECA-approved contract clauses with our providers, or an approval or notification?
3. If consent is the basis, what happens when a user **withdraws** it? Must we then delete the account, or offer something else?

**B. Other providers and data in transit**

4. Does data that only **passes through** a worldwide network (the web host, §4) count as a transfer that needs its own basis or consent?
5. Is using providers that may process data in the **United States** (for example, email delivery) acceptable, and on what conditions?

**C. Registration and roles**

6. Must AyoungVest **register with the ECA** as a controller before launch, and must our providers register as processors? How is that done if registration isn't open yet? Must we appoint a data protection officer or a local representative?

**D. The data itself**

7. Are any of our data categories (§3) "sensitive" under the Proclamation, needing extra conditions? For example the optional gender field, or profile photos.
8. Is there a **minimum age** for users, or are special rules needed for minors?

**E. Timelines and notices**

9. What is the legal deadline for answering data-subject requests (access, correction, deletion)? We plan 30 days or less.
10. What are the breach-notification duties: to whom, and how fast?
11. Are our retention periods (§3) acceptable?
12. What must the Privacy Notice say about the hosting location and the transfer?

**F. Wording to approve**

13. Please approve or rewrite the **consent sentence** for the sign-up checkbox (§5) and the **hosting paragraph** for the Privacy Notice.

## 8. What would change our hosting

We'd need to change course before launch if your advice says any of the following:

- **Personal data collected in Ethiopia must be stored in Ethiopia** (the Article 22 point). Then the platform's data moves to hosting in Ethiopia, or to whatever setup the rule allows.

- **Consent isn't enough**, and the other conditions (for example an authority approval) can't be met in time. Then we'd move to hosting in Ethiopia or to an approved location before launch. Our requirements already list this fallback (SRS assumption A-3).
- **Data passing through a worldwide network needs its own basis.** Then we'd choose a web host or a setup that keeps traffic within approved regions, or add it to the consent and notice.
- **A provider's country isn't acceptable** (for example, for email). Then we'd choose a provider in an acceptable location.

Our system is built so that hosting providers can be swapped, but a move takes time: please tell us as early as possible if any of these applies.

## 9. What we're asking you to deliver

1. A short written conclusion on questions 1–3: allowed or not allowed, and the conditions.
2. Answers to questions 4–12, or which of them need more time.
3. The approved consent sentence and Privacy Notice hosting paragraph (question 13).

**Contact:** the founder. Timing: we hope to launch after the first release is complete; this advice is the main item that could block it.

## 10. Fee request (for contacting firms)

> We'd like a **fixed-fee quote** for a short written opinion on the questions in this brief (sections 7 and 9), including approval of one consent sentence and one Privacy Notice paragraph. Please state the fee, what it includes (one round of follow-up questions), and the expected delivery time. Our budget is limited as an early-stage startup; if some questions need separate work, please quote them separately.
