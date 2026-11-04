# Phase M0.4 — Non-code readiness (founder, design and legal tasks): readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §4 "M0.4 — Non-code readiness" (tasks T1–T7), with §0.3, §1.2, §1.6, §11.2, §12 and §13.2.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Related decompositions:** `docs/slices/M0.1/`, `M0.2/`, `M0.3/`, `P1.1/`. Their manual prerequisites and placeholders are collected here.
**Slice ID format:** `PM0.4-Sxx`.
**Format:** the second-prompt template **adapted for non-code work** (your decision). Production LOC, file plans and automated tests are replaced by deliverable specifications, effort estimates and verification checks. A "code slices unblocked" section is added to each slice.
**Status:** planning only. Nothing has been drafted, decided or set up yet.

---

## 1. Phase M0.4 scope summary

**Objective (from the plan):** complete the founder, design and legal work that later code phases depend on. None of it is code; each item either replaces a placeholder already planned in a code slice, or provides an account, decision or dataset that a code slice cannot invent.

**Requirements in scope** (Edited SRS IDs only; the plan's M0.4 row lists LEG-04, LEG-01, A-5, SI-09):

| SRS ID | Text (Edited SRS) | M0.4 part |
|---|---|---|
| LEG-04 | "Publish Terms of Service, Privacy Notice, Code of Conduct and an IP notice before R1; record each user's acceptance (TRS-08)." | Draft the four documents (S01, S02) and the re-acceptance policy (S13) |
| LEG-01 | "Comply with the Personal Data Protection Proclamation No. 1321/2024: consent, purpose limitation, data subject rights, security, breach reporting, and a lawful basis for hosting data outside Ethiopia (to confirm with counsel before R1 launch)." | Counsel opinion on hosting and the consent wording (S03); Privacy Notice content (S01) |
| A-5 | "Curators can maintain at least 150 accurate opportunity listings." | 150+ seed opportunities (S10) |
| SI-09 | "Error monitoring and analytics — error tracking and privacy-friendly product analytics, without selling or sharing personal data." | Sentry, Plausible and uptime accounts (S11) |
| COM-03 | "Emails are sent from an authenticated domain (SPF, DKIM, DMARC) …" | Domain and email authentication (S06; plan T2) |
| C-6, LEG-05 | "Opportunity data is collected only from sources that permit it." / "Collect opportunity data only under each source's terms; show summaries with links …" | Source terms register with the seed data (S10; plan T4) |
| AVL-01 | "Monthly uptime is 99.5% or better …" (uptime monitoring) | Uptime monitor account and checks (S11; plan T5) |
| NET-14 | Posting guidelines (plan: part of the Code of Conduct) | Code of Conduct content (S01) |
| PRJ-07 | IP disclosure notice on publish | IP notice and IP guidance (S02) |
| UI-04 | Visual style | Final tokens, logo and wireframes (S08; plan T3) |
| LEG-02, LEG-03 | No investment features; no startup-designation claims | Landing copy review checks (S09) |
| MNT-01 | Pull requests and preview deployments | Repository and CI setup (S07) |

**Your decisions for this phase (2026-10-17):**

- **Adapted template.** Same structure as the code phases; LOC, files and tests replaced by deliverables, effort and verification.
- **Split by deliverable.** T1 → sign-up documents (S01) and IP documents (S02). T2 → hosting decision and accounts (S04) and domain plus email authentication (S06). Other tasks stay one slice each.
- **IP notice and IP guidance are two documents:** a short, versioned legal IP notice at `/legal/ip` (P1.1's `ip_notice` type), and a longer plain-language, unversioned IP guidance page (`apps/web/src/content/legal/ip-guidance.md`, as plan P1.6 names it) linked from P1.6's publish modal.
- **Extra readiness slices** taken from earlier slice docs: repository and CI setup (S07), paid plans and cost limits (S05), content reviews (consent wording in S03, landing copy in S09), and the legal re-acceptance policy (S13).
- **Estimates:** effort in person-days (labelled estimates), owner role, and the code slice or phase that needs it, mapped to the plan's weeks 1–4. No calendar dates.

**Out of scope for M0.4:**

- Any code. Code changes that consume these deliverables happen in the code slices named in each slice's §9 (for example, replacing `tokens.css` values is part of PM0.3-S01's follow-up, not M0.4).
- Translations into Amharic and Afaan Oromoo (P2.11, P3.9).
- Decisions for later releases (AI provider D-4, payments D-6, imports D-8, …), which belong to their phases.
- Business registration, tax and payment licences (LEG-07, R3).

---

## 2. Decomposition principles and estimation methodology

**Principles applied:**

1. **One deliverable per slice.** Each slice ends with a concrete artifact or decision that a named code slice consumes.
2. **Delivered in the format the code needs.** Every deliverable states its exact format and location (file path, env var names, CSV columns, token names), so the code side does not have to reinterpret it.
3. **Placeholders first, real content later.** The code phases already run on placeholders (v0 legal texts, placeholder tokens and icons, drafted copy). M0.4 slices replace them; none of them blocks implementation, only staging, pilot or launch.
4. **External waits are separated from effort.** Counsel opinions, DNS propagation and account approvals take calendar time that is not work time.

**Estimation methodology (replaces LOC):**

- **Effort** = hands-on person-days for the owner role(s), labelled **estimate**. It excludes waiting for third parties.
- **Elapsed** = expected calendar time including external waits, also an estimate.
- **Needed by** = the earliest code slice or phase that is blocked or stuck on a placeholder without it, mapped to the plan's schedule (M0 = weeks 1–4; R1 starts in week 5).
- **Actual effort** is recorded in each slice when it is done.

**Owner roles** (A-1): Founder; Counsel (the "legal and privacy adviser" in SRS §8.3); Designer (appointed by the founder; the founder if none); Curators; Technical lead (account, DNS and CI configuration).

---

## 3. Slice overview

| Slice ID | Deliverable | Dependencies | Estimated effort | Main deliverable / needed by |
|---|---|---|---|---|
| PM0.4-S00 | SRS gap analysis and design-tool vetting (added 2026-10-26, D-203) | — | ~1–2 pd (Claude, founder review) | Docs only, no code. Gap analysis of `docs/product/design-references.md`, `docs/product/entrepreneurial-ux-context.md` against the SRS (matches / proposed SRS changes / legal, "informational until legal review"), plus the design-tool vetting report (design-references §2). **First M0.4 slice;** S44–S52 start only after the founder approves it. |
| PM0.4-S01 | Sign-up legal documents (Terms, Privacy Notice, Code of Conduct) | S03 (hosting section), S11 and S04 (processor list) | ~7–10 pd (counsel 5–8, founder 2) | `content/legal/{terms,privacy,conduct}/1.en.md` + seed values. Needed by P1.14 launch gate; placeholders until then (PP1.1-S01). |
| PM0.4-S02 | IP notice and IP guidance | — | ~3–4 pd (counsel 2, founder 1–2) | `content/legal/ip/1.en.md` (versioned) and `content/legal/ip-guidance.md`. Needed by P1.6 (staging placeholder allowed). |
| PM0.4-S03 | Data-hosting legal opinion and consent wording | — | ~2–4 pd counsel, 0.5 pd founder; elapsed 2–4 weeks | Counsel conclusion on D-1, confirmed region, consent checkbox text. Needed by P1.1 sign-up wording, public launch (P1.14 T23). |
| PM0.4-S04 | Hosting decision and provider accounts | S07 | ~1 pd technical lead, 0.5 pd founder | D-2 confirmed; Render, Vercel, Cloudflare (R2), Resend accounts; env var inventory. Needed by PM0.1-S07 previews (week 1–2). |
| PM0.4-S05 | Paid plans and cost limits | S04 | ~0.5 pd founder + technical lead | Instance plans, preview-environment policy, monthly cost estimate (M0.2 U-1). Needed by PM0.2-S12 merge (week 3–4). |
| PM0.4-S06 | Domain and email authentication | S04 | ~1 pd technical lead; elapsed 1–3 days (DNS) | Domain, `app.`/`api.` subdomains, Resend domain verified with SPF, DKIM, DMARC. Needed by P1.1 production email; staging can use Mailpit. |
| PM0.4-S07 | Repository and CI setup | — | ~0.5 pd technical lead | GitHub repository, branch protection, Dependabot alerts, repository secrets (incl. Vercel bypass). Needed by PM0.1-S05 (week 1). |
| PM0.4-S08 | Design system and R1 wireframes | — | ~10–15 pd designer, 2 pd founder review | Logo and PWA icons, wireframes (360 px first). **Palette, typography and component styling moved to S44–S46 (D-203).** Needed by PM0.3-S01/S09/S10 (placeholders allowed) and each R1 UI phase. |
| PM0.4-S09 | Landing copy sign-off | S08 (optional) | ~0.5 pd founder | **Merged into S52 (D-203).**  Approved `common:landing.*` strings (PM0.3-S10 draft). Needed before public launch; ideally at PM0.3-S10 merge. |
| PM0.4-S10 | Seed opportunities and source terms register | — | ~8–12 pd curators | ≥ 150 listings in the OPP-01 CSV format + a source register with terms. Needed by P1.10 T9. |
| PM0.4-S11 | Monitoring and analytics accounts | S04, S06 (domain for Plausible) | ~1 pd technical lead | Sentry (API and web projects, alert rules), Plausible site, uptime checks. Needed by PM0.2-S03 (DSN, optional), P1.14 T18. |
| PM0.4-S12 | Controlled vocabularies confirmation | — | ~1–2 pd founder | Confirmed code lists and English labels for roles, sectors, lookingFor, canHelpWith, impactTags, postCategories. Needed by P1.3 (week 6), P1.6, P1.8; the `canHelpWith` list is also the mentor expertise vocabulary, needed by P2.9 (added 2026-10-19). |
| PM0.4-S13 | Legal re-acceptance policy | S01 | ~1–2 pd counsel + founder | Policy for how existing users accept new versions (P1.1 G-3) and which phase implements it. Needed before v1 documents reach real users. |
| PM0.4-S14 | Partner submission terms (added 2026-10-19 from P2.8) | S01 | ~2.5–3.5 pd (counsel 2–3, founder 0.5 brief) | `content/legal/partner_submission_terms/1.en.md` (versioned, P1.1 `legal_documents` type `partner_submission_terms`). Founder brief for counsel: what partners submit, content rights, accuracy responsibility, removal, AyoungVest as host not endorser. Lead time 2–3 weeks. Needed by P2.8 (the `org_opportunity_submissions` flag stays off in production until published; staging placeholder allowed). |
| PM0.4-S15 | Mentorship record retention review (added 2026-10-19 from P2.9) | — | ~0.5–1 pd counsel | Counsel confirms or changes the 2-year retention of mentorship requests, notes and ratings after closing. Needed by P2.9 (config value; 2 years until answered). |
| PM0.4-S16 | Paid mentoring legal review (added 2026-10-19 from P2.9) | — | counsel, TBD | Legal review of any paid mentoring model. **Not before legal approval**: mentorship stays free; no payment features may be built until this is approved. Needed by: no phase yet (backlog). |
| PM0.4-S17 | Resource disclaimer wording (added 2026-10-19 from P2.10) | — | ~0.5 pd counsel | Approved "Not legal or financial advice" note and "Applies to: [country]" wording for legal, finance and IP resources, **and for policy news items (extended 2026-10-19 from P3.4)**. Needed by P2.10 and P3.4 (placeholder text in staging). |
| PM0.4-S18 | Retention of deleted-resource snapshots (added 2026-10-19 from P2.10) | — | ~0.5 pd counsel | Legal retention period for publish snapshots of deleted resources. Needed by P2.10 (kept until answered). |
| PM0.4-S19 | Amharic legal document versions (added 2026-10-19 from P2.11) | S01, S02, S14 | ~3–5 pd (translator 2–3, counsel review 1–2) | Amharic translations of Terms, Privacy Notice, Code of Conduct, IP notice and partner submission terms, reviewed by counsel, published as non-binding with "The English version is binding". Needed by P2.11 (until then Amharic users see the English text with a note). |
| PM0.4-S20 | R2 external penetration test (added 2026-10-19 from P2.12) | P1.14 test engagement | Founder (procurement); cost: record only real quotes | Ask the P1.14 pen-test vendor first for a follow-up quote covering R2 scope (realtime/messaging, attachments/ClamAV, Google OIDC, organization verification), then at least one alternative quote; record quotes, chosen vendor and booking date when known. Lead time typically 3–6 weeks to book. Needed by Gate R2-B, or earlier before expanding beyond pilot cohorts / `lang_am_public` / broad public org pages. If no budget by the booking date, record it in `r2-gate.md` as a blocker for R2-B and wider expansion. |
| PM0.4-S21 | Mobile store accounts, Firebase and app IDs (added 2026-10-19 from P3.1) | S04 | ~1–2 pd founder + technical lead; Apple enrolment can take 1–2 weeks | Apple Developer Program and Google Play Console accounts; Firebase project with the APNs key; **confirmed app IDs (e.g. `com.ayoungvest.app`) before the first upload — they can't be changed later**; signing setup (Play App Signing). Needed by P3.1. |
| PM0.4-S22 | Process for authority requests for private content (added 2026-10-19 from P3.2) | — | ~1 pd counsel + founder | Documented legal process for requests from authorities for Lab (and other private) content: who receives, verification of legal basis, what can be disclosed, user notification where lawful, logging. Moderators don't handle these. Needed by P3.2. |
| PM0.4-S23 | Lab content retention and contribution/IP ownership (added 2026-10-19 from P3.2) | S02 | ~1–2 pd counsel | Confirm retention of team content after a contributor deletes their account, and whether the P1.6 IP notice covers Lab contributions or a contribution clause is needed. Needed by P3.2. |
| PM0.4-S24 | Judge confidentiality notice and inclusive-targeting rule (added 2026-10-19 from P3.3) | S02 | ~1–1.5 pd counsel | Wording of the judge confidentiality notice (information only, P1.6 approach); review of the rule that organizers may state inclusive targeting as program information while the platform never filters by protected attributes and curators reject discriminatory exclusion. Needed by P3.3. |
| PM0.4-S25 | Challenge submission retention (added 2026-10-19 from P3.3) | — | ~0.5 pd counsel | Confirm the 2-year retention of challenge submissions, files and scores after results. Needed by P3.3 (config default until answered). |
| PM0.4-S26 | Approved import sources list (D-8) (added 2026-10-19 from P3.5) | S10 | ~2–4 pd curators + founder | Final list of opportunity sources approved for automated import, each with terms evidence or written permission, confirmation that automated access is allowed, permitted use (summary/full text) and preferred feed type (RSS/API/partner file). Needed to enable sources in production in P3.5 (code can ship before). |
| PM0.4-S27 | Identity badge wording and method (added 2026-10-19 from P3.6) | — | ~0.5–1 pd counsel | Review of the "Identity verified" wording and the video-call check (ID shown, never stored or recorded) under Proclamation 1321/2024. Needed by P3.6. |
| PM0.4-S28 | View tracking consent position (added 2026-10-19 from P3.6) | — | ~0.5 pd counsel | Confirm that cookie-less, daily-salted view counting (GPC/DNT respected, counts only) needs no consent banner. Needed by P3.6. |
| PM0.4-S29 | JaaS plan and data-processing terms (added 2026-10-19 from P3.6) | — | ~0.5–1 pd founder + counsel | Confirm the 8x8 Jitsi as a Service plan, pricing and data-processing terms (processor listing, data location, recording disabled); fallback is self-hosted Jitsi behind the same adapter. Needed by P3.6. |
| PM0.4-S30 | Ethiopian tax and invoice requirements (added 2026-10-19 from P3.7) | LEG-07 docs | Accountant/counsel ~2–3 pd; lead time 3–6 weeks | Confirm VAT rate and application, seller/buyer TIN rules, invoice numbering format, fiscal-device or e-invoicing obligations, credit notes, language and retention. Needed before building PP3.7-S06 (invoices) and before unlocking `payments`. |
| PM0.4-S31 | Paid sponsorship, pricing and refund terms (added 2026-10-19 from P3.7) | D-023 | Founder + counsel ~3–5 pd | Paid-sponsorship legal review incl. the founder-defined sponsorship offering (no ranking/personalization effect); subscription plan contents and prices; pricing page and billing terms; refund/credit policy. Needed before building PP3.7-S05/S07 and before unlocking `payments`. |
| PM0.4-S32 | Afaan Oromoo legal document versions (added 2026-10-19 from P3.9) | S01, S02, S14, S19 | ~3–5 pd (translator 2–3, counsel 1–2) | Oromo translations of Terms, Privacy Notice, Code of Conduct, IP notice and partner submission terms, counsel-reviewed, published as non-binding ("The English version is binding"). Needed by P3.9 before enabling `lang_om_public` (English with a note until then). |
| PM0.4-S33 | AI provider terms and cross-border transfer (D-4) (added 2026-10-19 from P3.10) | S03 | Counsel + founder ~2–3 pd; lead time 2–4 weeks | Confirm the AI provider's contractual no-training and retention terms, data location, and the lawful basis for processing user data outside Ethiopia under Proclamation 1321/2024 — **including the embedding provider (D-9, extended 2026-10-19 from P3.11)** and **the evaluation judge provider/model (same no-training and retention terms; extended 2026-10-19 from P3.16, D-108)**. Needed before enabling `ai_mentor` in production (P3.10/P3.11). |
| PM0.4-S34 | AI consent screens and Mentor privacy info (added 2026-10-19 from P3.10) | S01 | Counsel ~1–2 pd | Review of the AI processing and personalization consent texts (provider name, retention), withdrawal options, staff-access policy wording and the Privacy Notice section on the Mentor. Needed by P3.10. **Extended 2026-10-19 from P3.16:** the "Help improve the Mentor" opt-in wording (what is captured, anonymization, who reviews, withdrawal) — needed before Gate R3-A. **Extended 2026-10-19 from P4.2:** the voice first-use disclosure (phone speech services may process audio; AyoungVest never stores audio) and the Privacy Notice voice section — needed before `ai_voice` go-live. |
| PM0.4-S35 | Official sources allow-list review (added 2026-10-19 from P3.11) | — | ~0.5–1 pd counsel | Review the list of Ethiopian authorities and verified domains the Mentor may cite for laws and procedures (trade/business registration, revenue/tax, ECMA, EIPA, MInT for the Startup Proclamation, Federal Negarit Gazette, others); 12-month review cadence. Needed by P3.11. |
| PM0.4-S36 | Care path wording and support resources (Q-24) (added 2026-10-19 from P3.12) | — | Counsel + mental-health professional ~2–3 pd; qualified person for resources ~2–4 pd | Review of the care-path prompt and reply wording (no confidentiality promises, no helpline descriptions, "I'm not a therapist"), and the initial support-resources list per country/language with emergency numbers, verified and dated (6-month re-verification). Needed before enabling `ai_mentor` in production (P3.12). **Extended 2026-10-19 from P4.1:** Amharic and Afaan Oromoo care-path text, including pre-approved fixed care text used when AI care replies are switched off, reviewed by counsel and a mental-health professional fluent in each language; needed before each language's `ai_lang_<l>` go-live. |
| PM0.4-S37 | R3 external penetration test (added 2026-10-19 from P3.16) | S20 | Founder; external tester — per quote; lead time 3–6 weeks | Ask the P2.12 vendor first for a follow-up quote; record all quotes here. Scope: AI surfaces (multilingual and file-hidden prompt injection, approval-nonce bypass, cross-Lab/cross-user leakage through retrieval and embeddings), Lab files/ClamAV, verifier video-room flow, mobile apps and deep links. Needed before Gate R3-B (D-106). |
| PM0.4-S38 | Server speech provider (D-10) (added 2026-10-19 from P4.2) | S33 | Founder + counsel ~2–3 pd; translators for the accuracy test ~2 pd per language; lead time 3–6 weeks | Founder picks a server STT/TTS provider; counsel confirms no-training/retention terms, audio not stored, data location and cross-border transfer basis; per-language accuracy test with native speakers (same script and pass rules as the P4.2 voice check). Needed before enabling any server speech fallback (not needed for P4.2 on-device voice). |
| PM0.4-S39 | Google OAuth app verification for calendar scopes (added 2026-10-19 from P4.3) | P2.5 Google client | Founder + technical lead ~1–2 pd; Google review lead time 4–8 weeks (can be longer) | Submit the calendar connector's OAuth client (separate from sign-in) for verification of the chosen narrow scope; privacy policy, homepage and scope justification; demo video if requested. Needed before `connectors_public`; pilot stays under the test-user limit until approved. |
| PM0.4-S40 | R4 external security review of connectors (added 2026-10-19 from P4.3) | S37 | External tester — per quote; lead time 3–6 weeks | OAuth flow (PKCE, state), token vault, key rotation, log/error redaction, revoke paths, approval enforcement for external writes. Needed before `connectors_public`. |
| PM0.4-S41 | Investor introductions: legal advice and licensed partner (added 2026-10-19 from P4.4) | S01 (Terms) | Counsel ~3–5 pd; founder partner search; lead time months | Written advice on: whether connecting founders and investors without handling money needs ECMA authorization; licensed-partner options in Ethiopia; data-sharing limits; confidentiality notice wording; sharing misconduct reports with the partner. Readiness document reviewed every 6 months. Needed before any P4.4 build trigger (D-140). |
| PM0.4-S42 | Supabase hosting cross-border transfer review (added 2026-10-19 from P4.5) | S03 | Counsel ~1 pd | Data location of a Supabase project and the transfer basis under PDPP 1321/2024. Needed only before any real (non-synthetic) use of Supabase hosting; not needed for the P4.5 synthetic test. |
| PM0.4-S43 | Personal data in logs and log retention (added 2026-10-21 from PM0.2-S02) | S03 | Counsel ~0.5–1 pd | Confirm: email fields redacted, IPs shortened (IPv4 /24, IPv6 /48), user IDs logged, email-like strings scrubbed (D-168); 30-day log retention where logs are stored (D-170). Needed before P1.14 release (real users). |
| PM0.4-S44 | Final palette (M0.4 T3) (added 2026-10-26, D-203) | S00 | Tokens only (code slice) | New token values (forest green/emerald, charcoal, warm white, restrained gold/orange accent), contrast tests passing in both themes, swatches in the PR (design-references §3–4). |
| PM0.4-S45 | Typography and spacing (added 2026-10-26, D-203) | S44 | Small code slice | Type scale, spacing scale, `DESIGN.md` (tokens, type, spacing, components, do and don't). |
| PM0.4-S46 | Component polish (added 2026-10-26, D-203) | S45 | Code slice | Existing shadcn primitives restyled to the system; before/after screenshots. **Also (D-218):** the toast loading spinner stops with reduced motion (`motion-reduce:animate-none` in `sonner.tsx`), with a test. |
| PM0.4-S47 | Voice and tone guide (added 2026-10-26, D-203) | S00 | Docs only | Writing guide: encouraging, plain, never belittling employment; English first, ready for Amharic and Afaan Oromoo (entrepreneurial-ux §10). |
| PM0.4-S48 | Action-label glossary (added 2026-10-26, D-203) | S47 | Docs, then strings | Approved button labels, each with the action it must perform (public text, D-192). |
| PM0.4-S49 | Empty-state copy (added 2026-10-26, D-203) | S47 | Docs, then strings | Approved empty-state messages and their actions (entrepreneurial-ux §7). |
| PM0.4-S50 | Icon mapping (added 2026-10-26, D-203) | S00 | Docs only | Meaning-to-icon table; lucide only, one stroke style (entrepreneurial-ux §6). |
| PM0.4-S51 | Illustration style (added 2026-10-26, D-203) | S44 | Assets (code slice) | Original light SVG/CSS motifs (seeds to trees, sketches to prototypes, connected ideas); bundle budget applies. |
| PM0.4-S52 | Landing page (added 2026-10-26, D-203) | S44–S51, PM0.3-S10 | Code slice | Replaces the PM0.3-S10 interim page: hero, "You Can Build This", "From Problem to Impact", "Start Where You Are"; approved text and live destinations only. Includes the former S09 landing copy sign-off (D-203). |
| PM0.4-S53 | Architecture diagram redraw (added 2026-10-26, D-213) | S00 | Docs only (image) | Redraw the SRS v0.2 §2.1 system-context diagram without Supabase: web app (PWA), Express API `/api/v1`, PostgreSQL via Prisma, Redis/BullMQ worker, S3-compatible storage, email provider, R3 AI model via the API only; replace the image in the clean SRS (tracked change) and remove the v0.2 note under it. |
| | **Total** | | **~75–113 person-days (estimate, excl. S16, S20, S37, S38, S40, S42)** | |

---

## 4. Detailed slice specifications

### PM0.4-S01 — Sign-up legal documents (Terms, Privacy Notice, Code of Conduct)

**1. Identity**
- **Deliverable:** version 1 (English) of the Terms of Service, the Privacy Notice and the Code of Conduct (including the NET-14 posting guidelines), approved by counsel and the founder, delivered as Markdown files plus seed values that replace the v0 placeholders from PP1.1-S01.
- **Value:** LEG-04 and TRS-08 can only be met with real documents; the R1 launch gate requires them (plan P1.14 T20/T23).

**2. Traceability**
- **SRS:** LEG-04, TRS-08, LEG-01 (Privacy Notice content: consent, purpose limitation, data-subject rights, security, breach reporting, hosting basis), PRIV-01 (data minimization stated), PRIV-03 (breach handling stated), NET-14 (posting guidelines), LEG-02/LEG-03 (no investment or designation claims in the Terms).
- **Plan tasks:** M0.4 T1 (the three sign-up documents). Plan matrix: LEG-04 → M0.4 T1; P1.1; P1.14 T20.
- **Inherited acceptance:** plan T1 "in English, with version numbers (LEG-04). Owner: founder + counsel. Needed by: P1.1, P1.6, P1.14."

**3. Scope**
- **Included:**
  - **Terms of Service:** who may use AyoungVest; account rules; user content licence and responsibilities; prohibited conduct (by reference to the Code of Conduct); no investment, securities, escrow or fundraising-fee services (LEG-02); no startup designation, with a pointer to StartupET (LEG-03); suspension, bans and appeals (TRS-03–05, P1.11); termination and deletion (PRF-08); governing law; changes to the terms (aligned with S13).
  - **Privacy Notice** (A-9): data collected per feature and why (purpose limitation, PRIV-01); legal basis including consent; **where data is hosted (EU region) and the cross-border basis from S03**; retention periods (SRS §5.2 as planned in P1.12); data-subject rights and how to exercise them, with the timeline from D-7 (proposed 30 days); breach assessment and notification (PRIV-03); processors (Render, Vercel, Cloudflare, Resend, Sentry, Plausible, from S04 and S11); cookies (the `av_sid` session cookie only; Plausible is cookieless); contact details; AI processing marked as "from R3" (PRIV-02 handled in P3.10).
  - **Code of Conduct:** expected behaviour; prohibited content (harassment, scams, misinformation, IP infringement, spam); posting guidelines for NET-14 (relevance, post categories from S12, no fundraising solicitations); reporting and moderation (TRS-01–05); consequences.
  - Delivery format (§4).
- **Excluded:** the IP notice and guidance (S02); translations (P2.11, P3.9); cookie banner design (not needed: only a strictly necessary cookie and cookieless analytics).
- **Expected outcome:** three approved Markdown files at version 1 and the seed values, ready for a one-line seed change in code.
- **Risks and edge cases:** counsel may require changes to code behaviour (for example a minimum age, which would add a sign-up field). Any such requirement is raised as a change request against P1.1/P1.3, not absorbed silently.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Terms v1 | Markdown (no raw HTML), headings `##`/`###`, plain links | `apps/web/src/content/legal/terms/1.en.md` | PP1.1-S01 legal pages; PP1.1-S11 sign-up checkbox |
| Privacy Notice v1 | Same | `apps/web/src/content/legal/privacy/1.en.md` | Same |
| Code of Conduct v1 | Same | `apps/web/src/content/legal/conduct/1.en.md` | Same; P1.8 composer guidelines link |
| Seed values | `type`, `version: "1"`, `locale: "en"`, `url`, `publishedAt` | Added to `apps/api/prisma/seed/legal-documents.ts` (code change by a developer) | PP1.1-S01 seed |
| Approval record | Short Markdown note: versions, approvers (roles), date | `docs/decisions/legal-documents-v1.md` (A-2) | P1.14 T20 evidence |

**5. Effort estimate**

| Owner | Activity | Estimated effort |
|---|---|---|
| Founder | Brief counsel, supply product facts (data inventory from the plan, processor list), review drafts | 2 pd |
| Counsel | Draft and review three documents | 5–8 pd |
| **Total** | | **~7–10 pd**; elapsed 2–3 weeks |

**6. Steps**
1. Founder prepares a data inventory from the plan (§9 consolidated database changes and the R1 phases) and the processor list (S04, S11).
2. Counsel drafts the three documents; the Privacy Notice hosting section waits for S03's conclusion.
3. Founder reviews against the checklist in §3 (Included).
4. Counsel finalizes; both approve; write the approval record.
5. Hand the Markdown files to a developer, who adds them under `content/legal/…/1.en.md` and the v1 seed rows (PP1.1-S01 mechanism).

**7. Verification plan**
- PP1.1-S01's `legal-content.test.ts` passes with the v1 rows (every seeded version has its file).
- `/legal/terms`, `/legal/privacy` and `/legal/conduct` render v1 without the draft banner on the preview.
- `GET /legal/current` returns version `1` for all three; PP1.1-S11 sign-up shows v1 links.
- Checklist review (founder): each item in §3 is present.

**8. Acceptance criteria**
- Three v1 documents, approved by counsel and the founder, are published on the preview and returned by `GET /legal/current`.
- The Privacy Notice states the hosting location and the cross-border basis concluded in S03.
- The approval record exists.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S03 (hosting conclusion for the Privacy Notice section); S04 and S11 (final processor list). Drafting can start before them.
- **Replaces placeholders in:** PP1.1-S01 (v0 Markdown and seed).
- **Unblocks:** P1.14 T20/T23 (launch gate); P1.8 (guidelines link target is real).
- **Parallel:** with every other slice.
- **Unresolved:** none.

**10. Definition of done:** files delivered in the stated format and location; verification checks pass after the developer's seed change; approval recorded. Actual effort: _to record_.

---

### PM0.4-S02 — IP notice and IP guidance

**1. Identity**
- **Deliverable:** two documents (your decision): a short, versioned **IP notice** (legal text about what disclosing an idea publicly means, user responsibility, no confidentiality guarantee) at `/legal/ip`, and a longer, plain-language, unversioned **IP guidance** page for builders (what to share at each visibility level, basic protection options in Ethiopia, when to seek advice).
- **Value:** PRJ-07's publish notice needs real text; LEG-04 lists the IP notice.

**2. Traceability**
- **SRS:** LEG-04 (IP notice), PRJ-07 (IP disclosure notice on publish).
- **Plan tasks:** M0.4 T1 (IP notice / IP guidance page). Plan P1.6 file `apps/web/src/content/legal/ip-guidance.md` ("Content from M0.4 T1"; "a placeholder is allowed in staging").
- **Inherited acceptance:** plan T1 "with version numbers (LEG-04)" (applies to the IP notice).

**3. Scope**
- **Included:** IP notice v1 (versioned like the sign-up documents; it is **not** accepted at sign-up, A-6); IP guidance (unversioned content page, referencing the four project visibility levels from P1.6: private, invited, members, public summary).
- **Excluded:** legal advice to individual users; translations.
- **Expected outcome:** both files approved and delivered.
- **Risks:** the guidance must not read as legal advice; counsel checks the disclaimer.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| IP notice v1 | Markdown | `apps/web/src/content/legal/ip/1.en.md` + seed row (`ip_notice`, version `1`) | PP1.1-S01 legal pages; P1.6 publish modal |
| IP guidance | Markdown | `apps/web/src/content/legal/ip-guidance.md` | P1.6 (renders it and links it from the modal) |
| Approval record | Markdown note | `docs/decisions/legal-documents-v1.md` (shared with S01) | P1.14 |

**5. Effort estimate:** counsel ~2 pd; founder ~1–2 pd (guidance draft in plain language). **Total ~3–4 pd**; elapsed 1–2 weeks.

**6. Steps**
1. Founder drafts the guidance from the P1.6 visibility model.
2. Counsel drafts the IP notice and reviews the guidance (disclaimer, accuracy for Ethiopia).
3. Approve; record; hand over the files.

**7. Verification plan:** `/legal/ip` renders v1 on the preview; P1.6's modal link opens the guidance page (checked when P1.6 is implemented); `legal-content.test.ts` passes.

**8. Acceptance criteria:** both documents approved and delivered in the stated locations; the IP notice is versioned (v1) and the guidance is not.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** none.
- **Replaces placeholders in:** PP1.1-S01 (`ip/0.en.md`); P1.6 (`ip-guidance.md` placeholder).
- **Unblocks:** P1.6 production publish flow; P1.14 launch gate.
- **Parallel:** with all.
- **Note for P1.6:** the plan's single `ip-guidance.md` reference is kept for the guidance page; the publish modal should link both (notice and guidance). Recorded here so P1.6's decomposition picks it up.

**10. Definition of done:** files delivered and approved; checks pass after the developer's seed change. Actual effort: _to record_.

---

### PM0.4-S03 — Data-hosting legal opinion and consent wording

**1. Identity**
- **Deliverable:** counsel's written conclusion on D-1 (is hosting personal data in an EU region lawful with explicit consent under Proclamation No. 1321/2024, and under what conditions), the confirmed hosting region, and the final wording of the data-hosting consent checkbox (PP1.1 decision D-d, placeholder wording A-12).
- **Value:** LEG-01 is a public-launch blocker (plan T7, P1.14 T23); the consent checkbox at sign-up needs approved wording.

**2. Traceability**
- **SRS:** LEG-01; SRS §2.5 A-3 ("Cross-border hosting of personal data is lawful with consent and proper notices"; if wrong: "Move to local or approved hosting before launch"); SRS §8.2 TBD "Legal basis for hosting personal data outside Ethiopia".
- **Plan tasks:** M0.4 T7; plan §13.2 D-1; P1.12 "D-1 for the hosting consent wording". Content review (your decision): consent wording.
- **Inherited acceptance:** plan T7 "This is a public-launch blocker (LEG-01)".

**3. Scope**
- **Included:** the question to counsel (hosting location, consent as basis, notice requirements, any registration or authority notification, breach-reporting duties, data-subject-request timeline D-7 if counsel can answer it at the same time); counsel's conclusion; the consent checkbox text (short, one sentence, linking to the Privacy Notice section); the Privacy Notice hosting paragraph (handed to S01).
- **Excluded:** moving to local hosting (if the answer is negative, this triggers a re-plan of M0.2-S12/D-2 — recorded as a risk, not planned here).
- **Expected outcome:** a recorded decision: "EU hosting allowed with consent (conditions …)" or "not allowed → fallback".
- **Risks:** a negative or conditional answer (R-1); long counsel turnaround (R-2).

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Decision summary | Markdown: question, conclusion, conditions, date, adviser role | `docs/decisions/D-1-data-hosting.md` (the full opinion stays outside the repository, A-2) | P1.14 T23; PM0.2-S12 region |
| Consent checkbox text | One English sentence + link target | `packages/shared/locales/en/auth.json` key used by PP1.1-S11 (developer applies it) | PP1.1-S11 |
| Privacy Notice hosting paragraph | Markdown snippet | Handed to S01 | S01 |
| D-7 timeline (if answered) | One line | Same decision file | P1.12 `due_at` |

**5. Effort estimate:** counsel ~2–4 pd; founder ~0.5 pd. **Total ~2.5–4.5 pd**; elapsed 2–4 weeks.

**6. Steps**
1. Founder sends counsel the question set, the planned hosting (Render Frankfurt, Cloudflare R2 EU, Vercel), the data inventory and the planned consent flow.
2. Counsel answers in writing.
3. Founder records the decision summary; counsel approves the checkbox text and hosting paragraph.
4. If the answer is negative or conditional, open a change request for M0.2-S12 (region/provider) and PP1.1-S04/S11 (consent), and update the SRS A-3 status.

**7. Verification plan:** the decision file exists and names the conclusion and conditions; PP1.1-S11's sign-up page shows the approved text; the Privacy Notice (S01) contains the paragraph.

**8. Acceptance criteria:** D-1 is closed in writing with an explicit conclusion; the approved consent wording is in use; plan §13.2 D-1 and SRS §8.2 can be ticked.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** none.
- **Replaces placeholders in:** PP1.1-S11 (checkbox text, A-12).
- **Unblocks:** public launch (P1.14 T23); S01 (hosting section); possibly a region change in PM0.2-S12.
- **Parallel:** with all; start in week 1 because of the elapsed time.
- **Unresolved:** the answer itself.

**10. Definition of done:** decision recorded; wording delivered; follow-up change requests opened if needed. Actual effort: _to record_.

---

### PM0.4-S04 — Hosting decision and provider accounts

**1. Identity**
- **Deliverable:** D-2 confirmed (the plan default: Render for API and worker, Render PostgreSQL and Key Value, Cloudflare R2, Vercel for the web, Resend for email) and the accounts created under the company's ownership, connected to the GitHub repository, with an inventory of every environment variable each platform must hold.
- **Value:** previews (MNT-01) and deployments (PM0.1-S07, PM0.2-S12, PM0.3-S07) cannot run without accounts.

**2. Traceability**
- **SRS:** MNT-01 (preview deployments), SI-03 (storage), SI-05 (email), C-2 (secrets only in server env).
- **Plan tasks:** M0.4 T2 (hosting decision and accounts part); plan §13.2 D-2; M0.1 T8 "[BLOCKED BY DECISION D-2]".
- **Inherited acceptance:** plan T2 "Create the accounts and the domain" (domain in S06).

**3. Scope**
- **Included:** confirm D-2 in writing; create organization accounts (Render, Vercel, Cloudflare with R2 enabled, Resend), with the founder as owner and the technical lead as admin; connect Render and Vercel to the GitHub repository (S07); create R2 buckets `av-public` (public domain) and `av-private` and an API token scoped to them; produce the env var inventory (names from `.env.example`, M0.2/M0.3 slices) per environment (preview, production) and platform; store secret values in the platforms (never in the repository).
- **Excluded:** plan sizes and cost limits (S05); domain and DNS (S06); monitoring accounts (S11).
- **Expected outcome:** all accounts exist; PR previews can be enabled.
- **Risks:** account ownership tied to a personal email (bus factor) — use a company address and two admins.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| D-2 decision | Markdown | `docs/decisions/D-2-hosting.md` | PM0.1-S07, PM0.2-S12 |
| Env var inventory | Table: variable, platform, environment, secret yes/no, source | `docs/runbooks/deploy.md` (PM0.2-S12 runbook) | PM0.2-S12, PM0.3-S07 (`API_ORIGIN`, `API_PREVIEW_ORIGIN_TEMPLATE`), PP1.1-S03 (`IP_HASH_SALT`) |
| Accounts | Render, Vercel, Cloudflare (R2), Resend | Platforms | All deploy slices |

**5. Effort estimate:** technical lead ~1 pd; founder ~0.5 pd. **Total ~1.5 pd**; elapsed 1–2 days.

**6. Steps**
1. Founder confirms D-2 (or picks Railway; then only `render.yaml` changes, per PM0.1-S07).
2. Create accounts with a company email; add a second admin.
3. Connect Render (Blueprint from `render.yaml`) and Vercel (root `apps/web`) to the repository.
4. Create R2 buckets and the scoped token.
5. Write the env var inventory; set secret values in each platform.

**7. Verification plan:** a test PR shows a Vercel preview and a Render PR preview (PM0.1-S07 acceptance); R2 anonymous read works on `av-public` only; the inventory lists every variable in `.env.example`.

**8. Acceptance criteria:** D-2 recorded; accounts owned by the company with two admins; previews working; no secret value in the repository (gitleaks passes).

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S07 (repository exists).
- **Unblocks:** PM0.1-S07, PM0.2-S12, PM0.3-S07 (Vercel env vars), PM0.3-S09 (preview checks), S05, S06, S11.
- **Parallel:** with S01–S03, S08, S10, S12.
- **Unresolved:** none.

**10. Definition of done:** accounts live; previews proven; inventory written. Actual effort: _to record_.

---

### PM0.4-S05 — Paid plans and cost limits

**1. Identity**
- **Deliverable:** the chosen instance plans for the API, worker, PostgreSQL and Key Value; the preview-environment policy (whether each PR gets its own database, Key Value and worker, which plans, and auto-expiry); and a monthly cost estimate with a spending alert.
- **Value:** closes PM0.2 U-1, which blocks merging PM0.2-S12 (background workers and pre-deploy commands need paid instances on Render).

**2. Traceability**
- **SRS:** SRS §2.5 A-2 (managed services "available and affordable at pilot scale"); AVL-01/AVL-02 (plan tiers affect uptime and backups).
- **Plan tasks:** none in M0.4; added by your decision from PM0.2 U-1 and R-2.
- **Inherited acceptance:** PM0.2 U-1 "must be answered before this slice [PM0.2-S12] can merge".

**3. Scope**
- **Included:** plan choice per service (production); preview policy (proposed default from PM0.2: smallest paid plans, previews enabled, auto-expiry after 7 days of inactivity); backup capability check against AVL-02 (daily backups, restore tested quarterly — the plan tier must include backups); monthly cost estimate; billing alerts on each platform.
- **Excluded:** load-based sizing (P1.14 load tests may change plans).
- **Expected outcome:** a recorded plan table and budget.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Plan and cost decision | Markdown table: service, plan, monthly cost, backups included, preview policy | `docs/decisions/hosting-plans.md` | PM0.2-S12 (`plan:` fields in `render.yaml`) |
| Billing alerts | Platform settings | Render, Vercel, Cloudflare | Founder |

**5. Effort estimate:** ~0.5 pd (founder and technical lead together).

**6. Steps:** compare plan options; confirm backups for AVL-02; decide the preview policy; record; set billing alerts.

**7. Verification plan:** `render.yaml` in PM0.2-S12 uses the recorded plans and its preview settings; a PR preview environment matches the policy (and expires as configured).

**8. Acceptance criteria:** PM0.2 U-1 closed in writing; billing alerts active; the PostgreSQL plan includes daily backups.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S04.
- **Unblocks:** PM0.2-S12 merge.
- **Parallel:** with S06, S11.
- **Unresolved:** none.

**10. Definition of done:** decision recorded and applied. Actual effort: _to record_.

---

### PM0.4-S06 — Domain and email authentication

**1. Identity**
- **Deliverable:** the AyoungVest domain registered with DNS managed in one place; `app.<domain>` pointing at Vercel and `api.<domain>` at Render (plan §1.6); the Resend sending domain verified with SPF, DKIM and DMARC; `MAIL_FROM` decided.
- **Value:** COM-03; production verification and reset emails (P1.1) reach inboxes; the production URLs for cookies and CORS (`APP_ORIGIN`, `API_ORIGIN`).

**2. Traceability**
- **SRS:** COM-03; COM-01 (HTTPS on the custom domains); SRS §2.5 A-6 (email delivery works in Ethiopia).
- **Plan tasks:** M0.4 T2 (domain and email authentication part). Plan matrix: COM-03 → M0.4 T2 (SPF, DKIM, DMARC; DNS check).
- **Inherited acceptance:** plan T2 "Set up email domain authentication (SPF, DKIM, DMARC; COM-03). Needed by: … P1.1, P1.14."

**3. Scope**
- **Included:** register the domain (founder chooses the name); DNS on Cloudflare (A-8); `app.` and `api.` records with platform-managed TLS; Resend domain verification records; SPF including Resend; DKIM keys from Resend; DMARC record starting at `p=none` with reporting, moved to `quarantine` after two clean weeks; `MAIL_FROM` (e.g. `AyoungVest <no-reply@<domain>>`); an inbox-placement check including addresses at providers common in Ethiopia (A-6 risk).
- **Excluded:** marketing email domains; unsubscribe handling (P2.2).
- **Expected outcome:** authenticated mail from the production domain.
- **Risks:** DNS propagation delays; deliverability to some Ethiopian providers (R-4).

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Domain and DNS records | DNS zone | Cloudflare | Vercel, Render, Resend |
| `APP_ORIGIN`, `API_ORIGIN`, `MAIL_FROM` production values | Env values | Platforms (inventory in `docs/runbooks/deploy.md`) | PM0.2-S01 config, PM0.3-S07 middleware, PP1.1 cookies and email links |
| DNS check record | Screenshot or tool output summary (SPF/DKIM/DMARC pass) | `docs/decisions/email-domain.md` | P1.14 COM-03 evidence |

**5. Effort estimate:** technical lead ~1 pd; elapsed 1–3 days (DNS, verification).

**6. Steps:** register the domain; set up DNS; point `app.` and `api.`; verify the domain in Resend; add SPF, DKIM, DMARC; send test emails; check headers for `spf=pass`, `dkim=pass`, `dmarc=pass`; record.

**7. Verification plan:** a production test email shows SPF, DKIM and DMARC pass in the received headers; `https://app.<domain>` and `https://api.<domain>/api/v1/health` respond over TLS; test emails arrive (not spam) at Gmail, Outlook and at least one provider common in Ethiopia.

**8. Acceptance criteria:** COM-03's authenticated-domain part is verified by a DNS and header check; production origins are set in the platforms.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S04 (Vercel, Render, Resend accounts).
- **Unblocks:** P1.1 production email; PM0.2-S12 production env; S11 (Plausible site on the domain); P1.14.
- **Parallel:** with S05, S11.
- **Unresolved:** the domain name (founder's choice).

**10. Definition of done:** checks pass and are recorded. Actual effort: _to record_.

---

### PM0.4-S07 — Repository and CI setup

**1. Identity**
- **Deliverable:** the GitHub repository created under the company's account, with `main` protected (pull request required, required status checks from PM0.1-S05/S06 and PM0.3-S02), Dependabot alerts and security updates enabled, and the repository secrets the workflows need (including the Vercel protection-bypass secret for `lighthouse.yml`).
- **Value:** MNT-01 ("every change goes through a pull request"); the first code slices that run CI need the repository.

**2. Traceability**
- **SRS:** MNT-01, SEC-07 (Dependabot), SEC-02 (secret scanning runs in CI).
- **Plan tasks:** none in M0.4; added by your decision from PM0.1 D-e (repository does not exist), PM0.1-S07 (branch protection), PM0.3 R-3 (bypass secret). Plan M0.1 "Dependencies and blockers: GitHub repository creation."
- **Inherited acceptance:** PM0.1-S07 "Branch protection blocks direct pushes to `main` and merges with red checks."

**3. Scope**
- **Included:** repository creation (organization account; note that the gitleaks GitHub Action needs a licence for organizations, so PM0.1-S06 uses the CLI — no action needed here); initial push of the existing `docs/`; branch protection with required checks `lint`, `typecheck`, `depcruise`, `unit`, `integration`, `e2e`, `build`, `gitleaks`, `vite-env`, `size` (added as each check first runs); Dependabot alerts and security updates; repository secrets: `VERCEL_AUTOMATION_BYPASS_SECRET` (PM0.3-S09); two maintainers.
- **Excluded:** CI workflow content (PM0.1-S05/S06 code).
- **Expected outcome:** a protected repository ready for PM0.1.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Repository | GitHub, default branch `main` | GitHub organization | PM0.1-S01 onward |
| Branch protection and required checks | Repository settings | GitHub | PM0.1-S07 acceptance |
| Secrets | Repository secrets | GitHub | PM0.3-S09 `lighthouse.yml` |
| Setup note | Short section | `docs/runbooks/local-dev.md` "Repository settings" (PM0.1-S07 section) | Maintainers |

**5. Effort estimate:** technical lead ~0.5 pd.

**6. Steps:** create the organization and repository; push `docs/`; enable Dependabot; add branch protection (start with "PR required", add required checks as PM0.1-S05/S06 land); add the bypass secret once Vercel exists (S04).

**7. Verification plan:** a direct push to `main` is rejected; a PR with a failing required check cannot merge (PM0.1-S07 tests).

**8. Acceptance criteria:** repository exists with two maintainers; protections and Dependabot active; required checks listed match the CI job names.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** none. The bypass secret needs S04.
- **Unblocks:** PM0.1-S01 (git push target), PM0.1-S05–S07, PM0.3-S09, S04.
- **Parallel:** none needed; do it first (week 1, day 1).
- **Unresolved:** none.

**10. Definition of done:** checks above pass. Actual effort: _to record_.

---

### PM0.4-S08 — Design system and R1 wireframes

**1. Identity**
- **Deliverable:** final visual foundations (colour token values for light and dark, type scale, spacing, radius), the logo and PWA icon set, and wireframes for the R1 screens, mobile first at 360 px.
- **Value:** UI-04; replaces PM0.3's placeholder tokens, icons and layout guesses; gives each R1 UI phase screens to build from.

**2. Traceability**
- **SRS:** UI-04, UI-01/UI-02 (navigation design), UI-03 (state designs), UI-06 (layouts tolerate +40% text and Ethiopic), ACC-A-01 (contrast, focus, touch targets), USE-01 (first-time flow under 10 minutes informs the onboarding and project-create wireframes).
- **Plan tasks:** M0.4 T3 ("sign-up and onboarding, profile, project create/edit/view, feed, network, search, opportunities, admin. Mobile first at 360 px. Needed by: the UI tasks of each R1 phase. Phases can start with shadcn defaults."). M0.3 dependency: "Final visual design from M0.4 T3 (the tokens can be adjusted later without structural change)."
- **Inherited acceptance:** plan T3 as quoted.

**3. Scope**
- **Included:**
  - **Tokens:** values for every token name in PM0.3-S01's `tokens.css` (`--background`, `--foreground`, `--primary` (navy), `--accent` (teal), `--highlight` (gold), `--success`, `--warning`, `--danger`, `--muted`, `--border`, `--ring`, …) in both themes, meeting the PM0.3-S01 contrast pairs (4.5:1 text, 3:1 large text and UI).
  - **Typography and spacing:** confirm or adjust the PM0.3 type scale (12–36 px) and 4 px spacing; Latin font choice (system stack or a web font within the PERF-04 budget) and the Ethiopic font (PM0.3 uses Noto Sans Ethiopic).
  - **Logo and icons:** SVG logo (light and dark), PWA icons 192 px, 512 px and maskable 512 px, favicon, `apple-touch-icon`.
  - **Wireframes** (low to mid fidelity) for: landing; sign-up, check email, verify, sign-in, reset; onboarding; profile view and edit; project create, edit and view (incl. IP modal); home feed and composer; network; people and project search; opportunities list and detail; notifications; settings hub; admin (users, curation, moderation) — each with empty, loading and error states (UI-03) and at 360 px and desktop.
- **Excluded:** high-fidelity visual design of every screen; illustrations; marketing site.
- **Expected outcome:** a design file shared with the team and a token handoff table.
- **Risks:** late delivery (phases proceed with shadcn defaults, per the plan); a palette that fails contrast (caught by `tokens.test.ts`).

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Token handoff | Table: token name → light hex, dark hex | `docs/design/tokens.md` (developer copies into `apps/web/src/styles/tokens.css`) | PM0.3-S01 |
| Logo and icons | SVG master + PNGs (192, 512, maskable 512), favicon, `apple-touch-icon` | `apps/web/public/icons/` and `apps/web/public/logo.svg` (developer replaces placeholders) | PM0.3-S09 |
| Wireframes | Design tool file (e.g. Figma) with a link and an exported PDF | Link in `docs/design/README.md` | P1.1–P1.13 UI slices |

**5. Effort estimate:** designer ~10–15 pd; founder review ~2 pd. **Total ~12–17 pd**; elapsed 3–4 weeks (wireframes can be delivered in the order the R1 phases need them).

**6. Steps**
1. Tokens, typography, logo and icons first (they replace M0.3 placeholders).
2. Wireframes in phase order: P1.1 auth screens → P1.3 onboarding/profile → P1.6 projects → P1.8 feed → P1.5 network → P1.9 search → P1.10 opportunities → P1.4 notifications → admin.
3. Founder reviews each batch; designer exports and updates the README.

**7. Verification plan:** after a developer applies the token table, `tokens.test.ts` (PM0.3-S01) passes in both themes; the dev gallery (PM0.3-S11) shows the new palette; PM0.3-S09's installability check passes with the new icons; each wireframe batch includes 360 px views and the three UI-03 states.

**8. Acceptance criteria:** token values pass the contrast test; icons pass installability; wireframes exist for every listed R1 screen, mobile first, with state designs.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** none.
- **Replaces placeholders in:** PM0.3-S01 (tokens), PM0.3-S09 (icons), PM0.3-S10 (landing layout).
- **Unblocks (design input):** UI slices of P1.1–P1.13.
- **Parallel:** with all.
- **Unresolved:** designer appointment (A-1).

**10. Definition of done:** handoff files delivered; verification checks pass after developer changes. Actual effort: _to record_.

---

### PM0.4-S09 — Landing copy sign-off

**1. Identity**
- **Deliverable:** the founder's approved version of the landing page copy drafted in PM0.3-S10 (`common:landing.*` strings), checked against LEG-02, LEG-03 and C-4.
- **Value:** SRS §2.2 visitor landing with accurate, compliant messaging; content review (your decision).

**2. Traceability**
- **SRS:** SRS §2.2 (visitor needs), LEG-02 (no investment or fundraising offers), LEG-03 (no startup-designation claims), C-4.
- **Plan tasks:** none in M0.4; added by your decision from PM0.3-S10 ("the landing copy needs your review").
- **Inherited acceptance:** none.

**3. Scope**
- **Included:** review of hero, four pillars, explore section, CTA band and the page meta description; checks: no implied investment or fundraising services; no implied startup designation; the AI Mentor described as "coming later"; the opportunity hub described accurately (curated, links to sources).
- **Excluded:** translations; visual design (S08).
- **Expected outcome:** final English strings.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Approved copy | Edited `landing.*` keys | `packages/shared/locales/en/common.json` (developer applies, or the founder submits a PR) | PM0.3-S10 |

**5. Effort estimate:** founder ~0.5 pd.

**6. Steps:** read the drafted strings on the preview; edit; run the three compliance checks; hand over.

**7. Verification plan:** the preview landing shows the approved copy; PM0.3-S10's E2E test still passes (no layout overflow with the new text, `en-XA` check).

**8. Acceptance criteria:** founder-approved copy is live on the preview and passes the compliance checks.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** PM0.3-S10 (draft exists). S08 optional (layout context).
- **Replaces placeholders in:** PM0.3-S10.
- **Parallel:** with all.
- **Unresolved:** none.

**10. Definition of done:** approved copy applied. Actual effort: _to record_.

---

### PM0.4-S10 — Seed opportunities and source terms register

**1. Identity**
- **Deliverable:** at least 150 accurate, open opportunity listings in the OPP-01 field format, plus a register of every source with its terms of use, so P1.10 can import them.
- **Value:** A-5 (the hub launches with useful content); C-6 and LEG-05 (collected only where sources permit, summaries with links).

**2. Traceability**
- **SRS:** A-5, OPP-01 (required and optional fields), OPP-02 (last checked date), OPP-04 ("not stated by source"), C-6, LEG-05.
- **Plan tasks:** M0.4 T4 ("in the import template `apps/api/prisma/seed/opportunities.template.csv` (columns = OPP-01 fields, defined in P1.10 T1). Record each source's terms of use (C-6, LEG-05). Needed by: P1.10 T9."). P1.10 T1 ("multi-values separated by `|`"), T9 ("target ≥ 150 open listings").
- **Inherited acceptance:** P1.10 T9 "target ≥ 150 open listings (A-5)".

**3. Scope**
- **Included:**
  - **Listings** with the OPP-01 required fields (title, organization, type, source URL, eligible geography, sector(s), eligible stage(s), deadline or "rolling", verification status) and the optional fields where the source states them (description, eligibility, benefits, requirements, application URL, publication date), plus `last_checked` (OPP-02). Fields the source does not state are left empty and flagged as unconfirmed, never guessed (OPP-04). Descriptions are short summaries in the curator's own words with a link to the source (LEG-05), not copied text.
  - **Sector and stage codes** from the vocabularies confirmed in S12; multi-values separated by `|` (P1.10 T1).
  - **Source register:** source name, URL, type (website, partner, RSS), terms of use summary, permission basis, date terms confirmed, curator.
  - Curators can start in a spreadsheet with the OPP-01 columns before P1.10 T1 publishes the exact CSV header; the final export follows that header (A-5 note).
- **Excluded:** automated import (P3.5); listings from sources whose terms do not permit reuse.
- **Expected outcome:** a validated CSV with ≥ 150 open listings (deadline in the future or rolling at import time) and a complete source register.
- **Risks:** listings expire before launch (R-5) — collect with margin (target 200) and re-check close to import.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Listings | CSV, UTF-8, header = P1.10 T1 template, `|` for multi-values, ISO dates, ISO-3166 country codes | `apps/api/prisma/seed/opportunities.csv` (A-11 note: the template file is `opportunities.template.csv`; the filled file sits beside it) | P1.10 T9 import |
| Source register | CSV or sheet: source, URL, terms summary, permission basis, `terms_confirmed_at`, curator | `apps/api/prisma/seed/opportunity-sources.csv` | P1.10 (sources table), LEG-05 evidence |

**5. Effort estimate:** curators ~8–12 pd (about 15–20 minutes per listing for 150–200 listings, plus source terms review). Elapsed 3–5 weeks.

**6. Steps**
1. Agree the sector and stage codes (S12) and the column list (OPP-01; final header from P1.10 T1).
2. Build the source register first; drop sources whose terms do not allow use.
3. Collect listings; write summaries; record `last_checked`.
4. Second curator spot-checks 10% for accuracy.
5. Export to CSV in the final header; hand over.

**7. Verification plan:** P1.10's import script in dry-run mode accepts the file with no errors and reports ≥ 150 open listings; every listing's source appears in the register with `terms_confirmed_at`; the spot-check finds no copied full texts.

**8. Acceptance criteria:** ≥ 150 open listings import cleanly in staging (P1.10 T9); every source has recorded terms (C-6, LEG-05).

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S12 (codes); P1.10 T1 (final CSV header) for the final export.
- **Unblocks:** P1.10 T9.
- **Parallel:** with all.
- **Unresolved:** curator staffing (A-1).

**10. Definition of done:** dry-run import passes; register complete. Actual effort: _to record_.

---

### PM0.4-S11 — Monitoring and analytics accounts

**1. Identity**
- **Deliverable:** a Sentry organization with `api` and `web` projects and alert rules, a Plausible site for the production domain, and an uptime monitor checking the API health endpoint and the web app, with alerts to the founder and technical lead.
- **Checklist item added 2026-10-21 (D-172):** send one real test event from the API to the new `ayoungvest-api` project and confirm it shows `environment` = APP_ENV, the release/version, the user ID only, and no cookies, headers, body, query string, email or IP address.
- **Value:** SI-09 (error tracking and privacy-friendly analytics), MNT-02 ("errors are tracked **with alerts**", PM0.2 gap G-1), AVL-01 (uptime monitoring).

**2. Traceability**
- **SRS:** SI-09, MNT-02 (alerts), AVL-01.
- **Plan tasks:** M0.4 T5 ("Create the Sentry, Plausible and uptime-monitor accounts (SI-09, AVL-01). Needed by: P1.14."). Plan matrix SI-09 → M0.2 T3; M0.4 T5; P1.14 T18.
- **Inherited acceptance:** none beyond the task.

**3. Scope**
- **Included:** Sentry organization (EU data region, A-9 note), projects `ayoungvest-api` and `ayoungvest-web`, DSNs, data scrubbing on (in addition to PM0.2-S03's scrubbing), alert rules (new issue in production, error spike); Plausible site for `app.<domain>` (EU-hosted, cookieless); uptime monitor (Better Stack or UptimeRobot, plan §1.2) with 1-minute checks on `https://api.<domain>/api/v1/health` (expects 200; PM0.2-S07 returns 503 when degraded) and `https://app.<domain>/`; a status page is optional.
- **Excluded:** adding the Plausible script to the web app (P1.14 T18); performance tracing (PM0.2 A-3: errors only).
- **Expected outcome:** accounts and alerting live; DSNs in the env inventory.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| `SENTRY_DSN` (api), web DSN | Env values | Render, Vercel (inventory in `docs/runbooks/deploy.md`) | PM0.2-S03, PM0.2-S12; web Sentry in P1.14 |
| Alert rules | Sentry settings | Sentry | MNT-02 evidence |
| Plausible site | Plausible settings | Plausible | P1.14 T18 |
| Uptime checks | Monitor settings | Better Stack / UptimeRobot | AVL-01 evidence (P1.14) |

**5. Effort estimate:** technical lead ~1 pd.

**6. Steps:** create the three accounts with company ownership; configure projects, alerts, site and checks; add DSNs to the platforms; send a test error and confirm the alert; stop the API in staging and confirm the uptime alert.

**7. Verification plan:** a test exception from staging appears in Sentry and triggers an alert email; the uptime monitor alerts when the health endpoint returns 503 or is down; Plausible shows the site as configured (traffic arrives after P1.14 T18).

**8. Acceptance criteria:** errors from staging reach Sentry with alerts (closes PM0.2 G-1); uptime alerts work; Plausible site exists.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S04 (platforms for env values), S06 (production domain for Plausible and uptime URLs; staging URLs can be used first).
- **Unblocks:** PM0.2-S03 (real DSN), P1.14 T18, AVL-01 evidence.
- **Parallel:** with S05, S06.
- **Unresolved:** uptime vendor choice between the two named in the plan (founder).

**10. Definition of done:** test alerts received. Actual effort: _to record_.

---

### PM0.4-S12 — Controlled vocabularies confirmation

**1. Identity**
- **Deliverable:** confirmed code lists with English labels for the controlled vocabularies R1 needs: `roles`, `sectors`, `lookingFor` (including `co_founder`), `canHelpWith` (including `co_founding`), `impactTags`, `postCategories`, and opportunity `types` and `stages` if P1.10 needs them confirmed.
- **Value:** consistent profiles, projects, posts and opportunities (FD-5c "open to co-found"); codes are hard to change after data exists.

**2. Traceability**
- **SRS:** PRF-01 (profile tags), ACC-07 (onboarding fields), PRJ-04/PRJ-05 (impact tags, support needed), NET-14 (post categories), OPP-01 (sector and stage), FD-5c.
- **Plan tasks:** M0.4 T6 ("Confirm the initial controlled vocabularies: sectors, roles, 'looking for' and 'can help with' tags, impact tags and post categories (proposed lists in P1.3 T1 and P1.8 T1). Needed by: P1.3."). Proposed lists: plan P1.3 (roles, sectors, lookingFor, canHelpWith), P1.8 NET-14 (postCategories). Impact tags: plan P1.6 says only "SDG-aligned codes" (A-5).
- **Inherited acceptance:** P1.3 "vocab confirmation (M0.4 T6), non-blocking because the lists can change in code".

**3. Scope**
- **Included:** review of each proposed list (add, remove, rename codes; codes are lowercase snake_case and never reused); English labels; for `impactTags`, a proposal based on the 17 UN Sustainable Development Goals (`sdg_01_no_poverty` … `sdg_17_partnerships`) for confirmation (A-5); confirmation that `co_founder` and `co_founding` stay (FD-5c).
- **Excluded:** translations (P2.11, P3.9); skills (open text, P1.3).
- **Expected outcome:** final lists ready to paste into `packages/shared/src/vocab/*.ts` and `locales/en/vocab.json`.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Vocabulary lists | Markdown table per vocabulary: code, English label, notes | `docs/decisions/vocabularies-r1.md` | P1.3 T1, P1.6, P1.8 T1, P1.10 T1, S10 |

**5. Effort estimate:** founder ~1–2 pd.

**6. Steps:** review proposed lists; decide impact tags; check that onboarding stays skippable and short (USE-01); record; notify the P1.3, P1.6, P1.8 and P1.10 implementers.

**7. Verification plan:** P1.3's vocab tests use the confirmed codes; the seed data (S10) uses only confirmed sector and stage codes (import dry-run rejects unknown codes).

**8. Acceptance criteria:** every listed vocabulary has a confirmed code list with English labels, recorded before P1.3 starts.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** none.
- **Unblocks:** P1.3 T1, P1.6 (impact tags), P1.8 T1, P1.10 T1, S10.
- **Parallel:** with all; finish by week 4.
- **Unresolved:** A-5 (impact tag basis).

**10. Definition of done:** lists recorded and communicated. Actual effort: _to record_.

---

### PM0.4-S13 — Legal re-acceptance policy

**1. Identity**
- **Deliverable:** a written policy, agreed by the founder and counsel, for what happens when a new version of the Terms, Privacy Notice or Code of Conduct is published: which changes are "material", whether existing users must re-accept (for example, a blocking prompt at their next visit) or are only notified, how acceptance is recorded, and which code phase implements it.
- **Value:** closes PP1.1 G-3; keeps TRS-08's "record the accepted version and date" true after the first update (v0 → v1 for pilot users, and every later change).

**2. Traceability**
- **SRS:** TRS-08, LEG-04, LEG-01 (consent when the Privacy Notice changes).
- **Plan tasks:** none; added by your decision from PP1.1 G-3.
- **Inherited acceptance:** none.

**3. Scope**
- **Included:** definition of material change; required behaviour for existing users (re-accept vs notify); grace period; what a user who declines can do (export, delete — P1.12); how the data-hosting consent is handled if hosting changes; the target phase for implementation (proposed: P1.12, which owns consents, or P1.14 before launch) and the minimum code behaviour it requires (e.g. `GET /auth/session` flags `legalUpdateRequired`; a blocking acceptance page).
- **Excluded:** implementation (code phase decided here).
- **Expected outcome:** a policy the implementing phase can turn into requirements.

**4. Deliverable specification**

| Artifact | Format | Location | Consumed by |
|---|---|---|---|
| Re-acceptance policy | Markdown: rules, user flow, records, target phase | `docs/decisions/legal-reacceptance.md` | The implementing phase (P1.12 or P1.14); S01 Terms "changes to the terms" clause |

**5. Effort estimate:** counsel ~1 pd; founder ~0.5–1 pd. **Total ~1.5–2 pd**.

**6. Steps:** founder drafts the options; counsel advises; record the policy; add it as an input to the implementing phase's decomposition; align S01's "changes" clauses.

**7. Verification plan:** the policy names a target phase and the required code behaviour; S01's documents describe the same process.

**8. Acceptance criteria:** policy recorded, consistent with the published documents, with an owner phase for implementation.

**9. Dependencies and code slices unblocked**
- **Prerequisites:** S01 (in progress; the clause wording must match).
- **Unblocks:** the implementing phase's requirements (P1.12 or P1.14).
- **Parallel:** with all.
- **Unresolved:** the target phase (decided in this slice).

**10. Definition of done:** policy recorded and referenced by the implementing phase. Actual effort: _to record_.

---

### PM0.4-S00 — SRS gap analysis and design-tool vetting (added 2026-10-26, D-203)

- **Inputs (status: Proposed):** `docs/product/design-references.md`, `docs/product/entrepreneurial-ux-context.md`. Both must be read at the start of M0.4 and by every P1 UI slice.
- **Deliverable (docs only, no code):**
  - gap analysis: what the SRS already covers; proposed SRS changes, each with a short reason, for the founder to approve or reject; anything touching investment or funding, marked "informational until legal review";
  - flag internal-only claims, e.g. "AI-powered" in entrepreneurial-ux §1: internal vision, never public text until true (D-199/D-203);
  - design-tool vetting report for Impeccable or any design skill (design-references §2): repository and maintainer, latest release (7-day rule), licence, files added, code or network calls, and whether it is needed at all. **Nothing installed** without founder approval.
- **Gate:** S44–S52 start only after the founder approves this slice.
- **Founder decisions (2026-10-26, D-210):**
  - Output: `docs/product/srs-change-proposals.md` (reason; neutral options; then a labelled recommendation; target release; approve/reject column). After the founder decides: SRS v0.2 `.docx` with tracked changes by "Claude"; v0.1 unchanged.
  - Impeccable vetting: name, source, version and size reported first; tarball only, downloaded to a scratch folder outside the repo, read without executing anything, then deleted. Compared only with "no tool, just `DESIGN.md`".
  - Delivery: commit locally; a separate docs-only PR after the 2026-10-30 maintenance PR.
- **SRS proposals approved (D-212):** all of SCP-01–09 and SCP-F as recommended. **SRS v0.2** produced as a new `.docx` with tracked changes by "Claude" (60 revision marks: 45 insertions, 15 deletions), sent to the founder for review in Word; **not in the repo and not used by anything until approved**. v0.1 unchanged (same SHA-256 as before). Checks: XML well-formed; rejecting all changes gives v0.1's text exactly; every change authored "Claude". Not rendered visually (no renderer on this machine). The skill's validator needs `defusedxml`, which isn't installed, so the equivalent checks were done with the standard library. The §2.1 diagram (an image) still shows Supabase; v0.2 adds a tracked note under it.
- **SRS v0.2 approved (founder, 2026-10-26, D-213):** reviewed in Word, layout fine. The S00 docs PR adds the tracked-changes v0.2 (the record) and a clean copy with all changes accepted (the working version, **now the source of truth**). The clean copy was made with a stdlib script (LibreOffice's accept helper can't run here) and checked: no revision marks; text equals the tracked file's accepted view. New task **PM0.4-S53**: redraw the §2.1 diagram without Supabase.
- **Design-tool decision (founder, 2026-10-26, D-211):** don't install Impeccable (hooks that run during tool calls, an engine binary from an unnamed host, an API call per design, telemetry on by default). Use "no tool, just `DESIGN.md`" (S45, our own words). Decided from the README; nothing downloaded. Report: `docs/product/design-tool-vetting.md`.

### PM0.4-S44 to S52 — Design system, copy and landing (added 2026-10-26, D-203)

- **Source:** design-references §6 (palette, typography and spacing, component polish, landing) and entrepreneurial-ux §10 (voice and tone, action labels, empty states, icons, illustrations, landing). Design-tool vetting is part of S00; the landing page from both documents is one slice (S52).
- **Order:** S00 first. Then S47 → S48 → S49 (copy); S44 → S45 → S46 (visual); S50 and S51 alongside; S52 last.
- **Code slices (founder, D-203):** S44, S45, S46, S51 and S52 run as normal code slices under M0.4: one branch each, at most 500 lines, mobile and desktop screenshots, approval before merging.
- **Takes over from S08:** S44–S46 take over S08's palette, typography and component parts; S08 keeps logo, PWA icons and wireframes.
- **Landing:** PM0.3-S10 ships an interim landing page (route, metadata, approved text only: wordmark and default description). S52 later replaces it with the full design and merges S09's copy sign-off.
- **Rules (both documents):** SRS stays the source of truth; public text needs approval (D-192); no false claims; investment stays informational until legal review; no dead buttons; low-bandwidth first; WCAG AA and the 250 kB budget apply.
- **Detailed specs:** written at the start of each slice, after S00 is approved.
- **S44 requirement (founder, 2026-10-26):** the dark-mode primary must be readable as text on the dark background. Findings: the PM0.3-S10 landing heading and the PM0.3-S11 link button were navy (`#1e3a6e`) on `#0b1220` (1.68:1), so both currently fall back to the text colour in dark mode (`dark:text-foreground`). When S44 sets the palette, check the dark primary as text (≥ 4.5:1 for body text, 3:1 for large text) and remove those fallbacks if they're no longer needed.

### PM0.4-S53 — Architecture diagram redraw: notes (2026-10-26)

- **Done (docs only):** `docs/architecture/system-context.svg` (source) and `.png` (1336 × 790 px, the same size as the v0.1 image), rendered with Playwright's Chromium. Same layout, title, actors and external services as the v0.1 diagram; the backend box now reads "AyoungVest API and worker": REST API (/api/v1) with policy checks, background worker (BullMQ on Redis), PostgreSQL via Prisma, S3-compatible file storage, infrastructure behind interfaces. Native apps marked R3 (FD-5b). The SVG has a title and description for screen readers.
- **Done in SRS v0.3 (D-214, D-215):** the image inside the SRS replaced and the v0.2 note removed, as tracked changes; the founder approved v0.3. The clean v0.3 no longer contains the old image.

### PM0.4-S47 — Voice and tone guide: notes (2026-10-26)

- **Founder decisions (D-214):** sentence case for all labels; US English for all interface text; respectful, gender-neutral address in Amharic and Afaan Oromoo, decided by native-speaker reviewers; no Amharic or Afaan Oromoo text written by Claude.
- **Done (docs only):** `docs/product/voice-and-tone.md`: voice (encouraging, plain, practical, honest, respectful, calm; employment valued), tone by situation, mechanics, words we use and avoid, errors/warnings/empty states, honesty rules (no false claims, investment informational, no fake urgency, no invented progress), inclusive language, writing for translation, a pre-submit checklist, and open points for S48/S49. Examples are either already-approved strings or marked "illustration, not approved"; the guide approves no new text.
- **Status:** Proposed, for founder approval; committed locally on `slice/pm0.4-s47`, no PR yet (D-206/D-208).

### PM0.4-S48 — Action-label glossary: notes (2026-10-26)

- **Done (docs only), strings proposed for approval:** `docs/product/action-labels.md`: R1 member-facing labels by area (general, account, onboarding and profile, network, projects and teams, feed, search, opportunities, notifications, safety, account data), each with its key, the action it performs and its SRS requirement; confirmation buttons name the item; a "labels we don't use" list.
- **Full-stop fix proposed (D-215):** `common:comingSoon.text` gains a full stop; `common:routeError.title` loses one (it's a heading); `common:pwa.updateAvailable` gains one (toast sentence). Shipped in a small code PR with test updates after approval.
- **Not in this batch:** admin/curator/moderator labels (separate batch), the sign-up legal acceptance wording (from legal review, S01), R2+ actions.

### PM0.4-S49 — Empty-state copy: notes (2026-10-26)

- **Done (docs only), strings proposed for approval:** `docs/product/empty-states.md`: 16 R1 empty states (profile, network, feed, comments, project updates and join requests, saved opportunities, hub, search, notifications, blocked members), each with title, description, at most one working action, key and requirement; own vs someone else's views differ. Two new action labels for S48: "Find people", "Explore opportunities".
- **Not in this batch:** admin/curator/moderator queues; R2+ areas.

- **S52 input (D-217):** the main call to action is "Start building" → `/sign-up`, shown only once sign-up is live (disabled in the nav config until then). S52 proposes the short line under it for approval (no pricing claim unless approved).

### PM0.4-S50 — Icon mapping: notes (2026-10-26)

- **Done (docs only), proposed:** `docs/product/icon-mapping.md`: rules (lucide only, default 2 px stroke, icons support words, one meaning per icon, honesty), the icons already shipped, proposed meanings for R1 content (project types, opportunity status, actions, visibility), icons to avoid (money/growth on projects, unverified badges, AI sparkles before R3, streaks), and three decisions for the founder (D1 stroke width, D2 like icon, D3 research icon). All 57 icon names checked against lucide-react 1.59.0.
- **Approved (D-218):** as drafted; 2 px stroke, thumbs-up for like, microscope for research (flask stays for Lab).
- **Finding for S46:** the toast loading spinner (`sonner.tsx`) keeps spinning with reduced motion; ErrorState's already stops (`motion-reduce:animate-none`).

### PM0.4-S44 and S45 — notes (2026-10-27)

- **S44 (D-219):** final palette applied on `slice/pm0.4-s44` (code; details and checks in `docs/design/palette-proposal.md` §5 on that branch). PR after S10 and S11.
- **S45 (D-221):** on `slice/pm0.4-s45` (stacked on S44): system font stack kept; 48 px display size (`text-5xl`); Ethiopic line height 1.7 for `lang="am"`/`"ti"` (base layer, also under text-size classes; browser test, verified to fail without the rule); 8 px radius and 4 px spacing kept; `docs/design/DESIGN.md` written. Checks: lint, typecheck, unit 145, Playwright 61 + 7 skipped, build, bundle scan; first load 175.88 kB.
- **Logo concept:** recorded in DESIGN.md §9 as "logo concept, final files in S08". The two SVG files weren't found on this machine yet (asked the founder).

### PM0.4-S08 — inputs recorded (2026-10-27, D-223, D-224)

- **Logo A final set** in `docs/design/logo/` (8 SVGs; see `docs/design/DESIGN.md` §9 on the design branch stack). Done by the founder: clean Jost 500 wordmark, white mark, square app icon.
- **S08 still does:**
  - the trademark search;
  - wiring Logo A everywhere: the header (mark + "AyoungVest" live text, D-224), favicon and install icons from `ayoungvest-app-icon-square.svg`, the dark icon, the social avatar;
  - converting the wordmark's stroked "A" to an outline (D-224).

### PM0.4-S46 to S52 — notes (2026-10-27)

- **S46 (D-222):** 44 px defaults, one focus outline, flat buttons and inputs, toast spinner reduced-motion fix; `slice/pm0.4-s46`.
- **S51 (D-225):** three line illustrations (seed to tree, sketch to prototype, connected nodes) in Logo A colours, about 1.7 kB compressed in total; gallery section; `slice/pm0.4-s51`.
- **S52 (D-226, D-227):** the landing page replaces the S10 interim page on `slice/pm0.4-s52`:
  - **Hero:** headline, tagline, approved description, status line "AyoungVest is getting ready to open.".
  - **"Start building":** a disabled nav item (`landing` placement, hidden until P1.1); a unit test covers both states.
  - **Sections:** 3 informational cards, 4 stages, 4 starting points.
  - **Headline wrap:** balanced, 3 lines on a 360 px phone and on desktop.
  - **Checks:** unit 149, Playwright 61 + 7 skipped; first load 176.48 kB.
- **Design track complete locally.** Branch stack: `slice/pm0.3-s10` → `s11` → `pm0.4-s44` → `s45` → `s46` → `s51` → `s52`. PRs from 2026-11-01, in that order, each asking before merging.

## 5. Slice dependency graph

```
PM0.4-S07 (repo + CI) ──▶ PM0.4-S04 (hosting decision + accounts) ──┬──▶ PM0.4-S05 (plans + cost)
                                                                     ├──▶ PM0.4-S06 (domain + email auth) ──▶ PM0.4-S11 (monitoring) ◀── S04
                                                                     └────────────────────────────────────────┘
PM0.4-S03 (hosting opinion + consent wording) ──▶ PM0.4-S01 (Terms, Privacy, Conduct) ──▶ PM0.4-S13 (re-acceptance policy)
                                     S04 + S11 (processor list) ──▶ S01
PM0.4-S02 (IP notice + guidance)          independent
PM0.4-S08 (design + wireframes) ┄┄▶ PM0.4-S09 (landing copy sign-off)  (optional link)
PM0.4-S12 (vocabularies) ──▶ PM0.4-S10 (seed opportunities)
```

**Dependency list:**
- S01: S03 (hosting section), S04 + S11 (processor list); drafting can start earlier
- S02: none
- S03: none
- S04: S07
- S05: S04
- S06: S04
- S07: none
- S08: none
- S09: PM0.3-S10 draft; S08 optional
- S10: S12; P1.10 T1 (final header) for the export
- S11: S04, S06 (production URLs; staging first)
- S12: none
- S13: S01

There are no circular dependencies.

---

## 6. Parallelizable slices, execution order and timeline

**Recommended order:** S07 → S04 → S03 (start) → S12 → S08 (start) → S10 (start) → S05 → S06 → S11 → S02 → S01 → S09 → S13.

**Timeline against the plan's weeks 1–4 (estimates):**

| Week | Start or complete | Why then |
|---|---|---|
| 1 | **Complete S07, S04.** Start S03 (long counsel turnaround), S08 (tokens and icons first), S12, S01 drafting, S02 | PM0.1-S05/S07 need the repository and previews in week 1; counsel and design take weeks |
| 2 | Complete S12. Start S10 (needs codes). S08 tokens/logo delivered | P1.3 needs vocabularies by week 6; seed collection takes 3–5 weeks |
| 3 | Complete S05, S06, S11 | PM0.2-S12 merge needs S05; production email and monitoring before P1.1 |
| 4 | Complete S02, S09. S08 first wireframe batch (P1.1 auth screens) | P1.1 starts in week 5 |
| 5–8 (R1) | Complete S03, S01, S13; S08 remaining wireframes in phase order; S10 by P1.10 | Launch-gate items (P1.14) and phase-ordered design input |

**Parallel windows:** after S07 and S04, every other slice can run in parallel, limited only by owner capacity (counsel: S01, S02, S03, S13; founder: S05, S09, S12; designer: S08; curators: S10; technical lead: S04–S07, S11).

**Critical path for launch:** S03 → S01 → S13 (counsel-bound; public launch requires D-1 closed and v1 documents).

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs:**

| Requirement | Part | Slice(s) |
|---|---|---|
| LEG-04 | Terms, Privacy Notice, Code of Conduct | S01 |
| LEG-04 | IP notice | S02 |
| LEG-04 / TRS-08 | Acceptance stays recorded after document changes | S13 |
| LEG-01 | Lawful basis for hosting outside Ethiopia | S03 |
| LEG-01 | Consent, purpose limitation, rights, security, breach reporting (stated in the Privacy Notice) | S01 |
| A-5 | ≥ 150 accurate listings | S10 |
| SI-09 | Error tracking | S11 (Sentry); code in PM0.2-S03 |
| SI-09 | Privacy-friendly analytics | S11 (Plausible account); script in P1.14 T18 |
| MNT-02 | Errors tracked with alerts | S11 (alert rules) |
| AVL-01 | Uptime monitoring | S11 |
| AVL-02 | Daily backups available | S05 (plan includes backups); restore tests in P1.14 |
| COM-03 | Authenticated sending domain | S06; unsubscribe in P2.2 |
| COM-01 | HTTPS on production domains | S06 |
| C-6, LEG-05 | Sources permit use; summaries with links | S10 |
| NET-14 | Posting guidelines | S01 (Code of Conduct), S12 (post categories) |
| PRJ-07 | IP disclosure content | S02 |
| UI-04 | Visual style | S08 |
| LEG-02, LEG-03 | No investment or designation claims | S01 (Terms), S09 (landing) |
| MNT-01 | PR workflow and previews | S07, S04 |
| SEC-07 | Dependabot alerts enabled | S07 |
| SRS §2.5 A-2 | Managed services affordable | S05 |
| SRS §2.5 A-3 | Cross-border hosting lawful | S03 |
| SRS §2.5 A-6 | Email delivery in Ethiopia | S06 (inbox-placement check) |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| T1: Terms, Privacy Notice, Code of Conduct (+ NET-14 guidelines), IP notice / guidance | S01, S02 |
| T2: hosting decision, accounts, domain, email authentication | S04, S06 (plan sizes in S05) |
| T3: design system and R1 wireframes | S08 |
| T4: ≥ 150 seed opportunities, source terms | S10 |
| T5: Sentry, Plausible, uptime accounts | S11 |
| T6: controlled vocabularies | S12 |
| T7: counsel opinion on D-1 | S03 |

**Items added by your decision (from earlier slice docs):**

| Source | Item | Slice |
|---|---|---|
| PM0.1 D-e, S07; PM0.3 R-3 | Repository, branch protection, Dependabot, bypass secret | S07 |
| PM0.2 U-1, R-2 | Paid plans and preview policy | S05 |
| PP1.1 A-12, D-d | Data-hosting consent wording | S03 |
| PM0.3 S10 | Landing copy review | S09 |
| PP1.1 G-3 | Legal re-acceptance policy | S13 |

**Open decisions closed by M0.4:**

| Decision | Slice |
|---|---|
| Plan D-1 (hosting legal basis) / SRS §8.2 | S03 |
| Plan D-2 (hosting providers) | S04 |
| Plan D-7 (data-subject request timeline), if counsel answers it | S03 |
| PM0.2 U-1 (Render plans, previews) | S05 |
| PP1.1 A-12 (consent wording) | S03 |
| PP1.1 G-3 (re-acceptance) | S13 |
| PM0.3 D-h placeholders (tokens, icons, copy) | S08, S09 |

---

## 8. Handoff contracts to code (replaces "shared contracts")

| Deliverable | Exact format and location | Code slice that consumes it | What the developer does |
|---|---|---|---|
| Legal documents v1 | `apps/web/src/content/legal/{terms,privacy,conduct,ip}/1.en.md` | PP1.1-S01 | Add files; add v1 rows to `prisma/seed/legal-documents.ts` |
| IP guidance | `apps/web/src/content/legal/ip-guidance.md` | P1.6 | Render it; link it from the publish modal |
| Consent checkbox text | `auth.json` key used by PP1.1-S11 | PP1.1-S11 | Replace the placeholder string |
| Token values | `docs/design/tokens.md` (name → light/dark hex) | PM0.3-S01 | Copy into `tokens.css`; run `tokens.test.ts` |
| Logo and icons | `apps/web/public/logo.svg`, `apps/web/public/icons/*` | PM0.3-S09 | Replace files; run the installability check |
| Landing copy | `common.json` `landing.*` | PM0.3-S10 | Replace strings; run E2E |
| Env values (origins, DSNs, keys, salts) | Platform env settings; inventory in `docs/runbooks/deploy.md` | PM0.2-S01/S03/S12, PM0.3-S07, PP1.1-S03 | None (values are read from env) |
| Instance plans and preview policy | `docs/decisions/hosting-plans.md` | PM0.2-S12 | Set `plan:` and preview fields in `render.yaml` |
| Vocabularies | `docs/decisions/vocabularies-r1.md` | P1.3, P1.6, P1.8, P1.10 | Encode in `packages/shared/src/vocab/*.ts` and `locales/en/vocab.json` |
| Seed opportunities and sources | `apps/api/prisma/seed/opportunities.csv`, `opportunity-sources.csv` | P1.10 T9 | Run the import (dry-run, then staging) |
| Re-acceptance policy | `docs/decisions/legal-reacceptance.md` | P1.12 or P1.14 | Turn into requirements in that phase's decomposition |

---

## 9. Effort summary

| Slice | Owner(s) | Estimated effort | Elapsed | Needed by |
|---|---|---|---|---|
| S01 | Counsel, founder | 7–10 pd | 2–3 weeks | P1.14 launch gate |
| S02 | Counsel, founder | 3–4 pd | 1–2 weeks | P1.6 |
| S03 | Counsel, founder | 2.5–4.5 pd | 2–4 weeks | P1.1 wording; public launch |
| S04 | Technical lead, founder | 1.5 pd | 1–2 days | PM0.1-S07 (week 1–2) |
| S05 | Founder, technical lead | 0.5 pd | 1 day | PM0.2-S12 merge |
| S06 | Technical lead | 1 pd | 1–3 days | P1.1 production email |
| S07 | Technical lead | 0.5 pd | same day | PM0.1-S05 (week 1) |
| S08 | Designer, founder | 12–17 pd | 3–4 weeks + phase-ordered batches | PM0.3 placeholders; R1 UI phases |
| S09 | Founder | 0.5 pd | 1 day | Public launch |
| S10 | Curators | 8–12 pd | 3–5 weeks | P1.10 T9 |
| S11 | Technical lead | 1 pd | 1 day | P1.14 T18; PM0.2-S03 DSN |
| S12 | Founder | 1–2 pd | 1 week | P1.3 (week 6) |
| S13 | Counsel, founder | 1.5–2 pd | 1–2 weeks | Before v1 reaches real users |
| S14 | Counsel, founder | 2.5–3.5 pd | 2–3 weeks | P2.8 (org submissions flag) |
| S15 | Counsel | 0.5–1 pd | 1 week | P2.9 |
| S16 | Counsel | TBD | TBD | Not before legal approval (backlog) |
| S17 | Counsel | 0.5 pd | 1 week | P2.10 |
| S18 | Counsel | 0.5 pd | 1 week | P2.10 |
| S19 | Translator, counsel | 3–5 pd | 2–4 weeks | P2.11 |
| S20 | Founder, external tester | per quote | 3–6 weeks to book | Gate R2-B / wider expansion |
| S21 | Founder, technical lead | 1–2 pd | 1–2 weeks (Apple enrolment) | P3.1 |
| S22 | Counsel, founder | ~1 pd | 1–2 weeks | P3.2 |
| S23 | Counsel | 1–2 pd | 1–2 weeks | P3.2 |
| S24 | Counsel | 1–1.5 pd | 1–2 weeks | P3.3 |
| S25 | Counsel | 0.5 pd | 1 week | P3.3 |
| S26 | Curators, founder | 2–4 pd | 2–4 weeks (permissions) | P3.5 production enablement |
| S27 | Counsel | 0.5–1 pd | 1–2 weeks | P3.6 |
| S28 | Counsel | 0.5 pd | 1 week | P3.6 |
| S29 | Founder, counsel | 0.5–1 pd | 1–2 weeks | P3.6 |
| S30 | Accountant, counsel | 2–3 pd | 3–6 weeks | P3.7 invoices; `payments` unlock |
| S31 | Founder, counsel | 3–5 pd | 2–4 weeks | P3.7 sponsorship/subscriptions; `payments` unlock |
| S32 | Translator, counsel | 3–5 pd | 2–4 weeks | P3.9 (`lang_om_public`) |
| S33 | Counsel, founder | 2–3 pd | 2–4 weeks | P3.10 production (`ai_mentor`) |
| S34 | Counsel | 1–2 pd | 1–2 weeks | P3.10 |
| S35 | Counsel | 0.5–1 pd | 1 week | P3.11 |
| S36 | Counsel, mental-health professional, qualified resource reviewer | 4–7 pd | 3–4 weeks | P3.12 production (`ai_mentor`) |
| S37 | Founder, external tester | per quote | 3–6 weeks to book | Gate R3-B (P3.16) |
| S38 | Founder, counsel, translators | 2–3 pd + ~2 pd per language | 3–6 weeks | Any server speech fallback (after P4.2) |
| S39 | Founder, technical lead | 1–2 pd | 4–8 weeks (Google review) | P4.3 `connectors_public` |
| S40 | External tester | per quote | 3–6 weeks | P4.3 `connectors_public` |
| S41 | Counsel, founder | 3–5 pd | months | P4.4 build triggers |
| S42 | Counsel | 1 pd | 1–2 weeks | Only before real Supabase use (P4.5) |
| S43 | Counsel | 0.5–1 pd | 1–2 weeks | P1.14 release |
| **Total** | | **~75–113 pd (estimate, excl. S16, S20, S37, S38, S40, S42)** | | |

By role (estimates): counsel ~10–15 pd; founder ~8.5–11 pd; designer ~10–15 pd; curators ~8–12 pd; technical lead ~4 pd.


---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: the target phase is M0.4, decomposed with the adapted template.
- D-b: tasks are split by deliverable (T1 → S01, S02; T2 → S04, S06).
- D-c: the IP notice (versioned, `/legal/ip`) and the IP guidance (unversioned, `ip-guidance.md`) are two documents.
- D-d: manual prerequisites from earlier slice docs are tracked here (S05, S07, S09, S13; consent wording inside S03).
- D-e: estimates are person-days plus needed-by phase; no calendar dates.

**Assumptions (please confirm or correct):**
- **A-1:** owner roles are Founder, Counsel (SRS §8.3 "legal and privacy adviser"), Designer (appointed by the founder; the founder if none), Curators (founder or recruited volunteers) and Technical lead. The plan names owners only for T1 (founder + counsel).
- **A-2:** decisions are recorded as short Markdown notes in `docs/decisions/` (consistent with your rule that documents go under `docs/`); confidential documents such as the full counsel opinion stay outside the repository, and only the conclusion is recorded.
- **A-3:** effort excludes waiting time for third parties; elapsed time is listed separately.
- **A-4:** all M0.4 content is English for R1; Amharic and Afaan Oromoo versions come with P2.11 and P3.9.
- **A-5:** the plan gives no impact-tag list (only "SDG-aligned"); S12 proposes the 17 UN SDGs as codes for your confirmation.
- **A-6:** the IP notice is not accepted at sign-up; it is acknowledged when publishing (PRJ-07, P1.6).
- **A-7:** Resend is the email provider (the M0.2 `MAIL_PROVIDER=resend` default); its account is created in S04.
- **A-8:** the domain's DNS is managed on Cloudflare (R2 is already on Cloudflare).
- **A-9:** the Privacy Notice covers the items listed in S01 §3, and processors are chosen with EU data regions where offered (Sentry EU, Plausible EU).
- **A-10:** the Code of Conduct contains the NET-14 posting guidelines (plan T1).
- **A-11:** the filled seed file is `apps/api/prisma/seed/opportunities.csv` next to the plan's `opportunities.template.csv`, plus a separate `opportunity-sources.csv` register.

**Risks:**
- **R-1:** counsel concludes that EU hosting is not lawful (SRS A-3 "if wrong: move to local or approved hosting before launch"). Impact: PM0.2-S12 region/provider change and consent rework. Mitigation: start S03 in week 1; the infrastructure is behind ports (FD-3).
- **R-2:** counsel turnaround delays S01/S03/S13 and therefore the public launch. Mitigation: brief counsel in week 1 with a complete data inventory.
- **R-3:** design delays. Mitigation: phases proceed with shadcn defaults and placeholder tokens (plan T3); wireframes are delivered in phase order.
- **R-4:** emails from the new domain land in spam or are blocked by some Ethiopian providers (SRS A-6). Mitigation: S06 inbox-placement check; DMARC ramp-up; SMS fallback is D-3 (not in R1).
- **R-5:** seed listings expire before launch. Mitigation: collect ~200, re-check deadlines just before the P1.10 import; OPP-03 closes expired ones automatically.
- **R-6:** accounts owned by one person (bus factor, lockout). Mitigation: company email, two admins on every platform.
- **R-7:** monthly cost higher than expected (preview environments per PR). Mitigation: S05 preview policy and billing alerts.

**Gaps (known, not silently dropped):**
- **G-1:** USE-01's usability test with 5+ pilot users and ACC-A-01's manual screen-reader test are not M0.4 tasks; they belong to P1.14 (T15 and the USE-01 gate). S08 only designs for them.
- **G-2:** AVL-02 restore testing (quarterly) is operational and belongs to P1.14; S05 only confirms backups are included.
- **G-3:** SRS §8.3 approvals table (founder, technical lead, legal adviser sign-off of the SRS) is plan question Q-2 ("plan approval by the founder is sufficient to start M0"); not tracked as a slice.
- **G-4:** decision D-3 (SMS verification at R1) is answered "not in R1" by the plan's default; it is not re-opened here unless S06's inbox-placement check fails.

**Unresolved questions:** the domain name (S06) and the uptime vendor (S11) are founder choices inside their slices; neither blocks starting. A-1 to A-11 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase M0.4 requirement mapped to at least one slice | Yes: LEG-04, LEG-01, A-5, SI-09, plus COM-03, C-6/LEG-05, AVL-01, NET-14, PRJ-07, UI-04 named in the plan's M0.4 tasks (§7) |
| Every plan task T1–T7 mapped | Yes (§7); T1 and T2 split by deliverable per your decision |
| Manual prerequisites from earlier slice docs included | Yes, as chosen: S05, S07, S09, S13 and the consent wording in S03 (§7) |
| Each slice produces exactly one cohesive deliverable | Yes |
| Each slice has a clear scope boundary (included and excluded) | Yes, in §3 of each slice |
| Every deliverable has an exact format, location and consuming code slice | Yes (§4 of each slice; §8) |
| Effort estimates labelled as estimates and separated from elapsed time | Yes (§2, §9) |
| Dependencies form a valid order with no cycles | Yes (§5, §6) |
| No code is written or modified by M0.4 | Yes; developer actions to apply deliverables are listed under the consuming code slices (§8) |
| Verification checks and acceptance criteria are observable | Yes (each slice §7–§8) |
| No scope leakage into later releases | Yes; R2–R4 decisions (AI provider, payments, imports, SMS) are excluded |
