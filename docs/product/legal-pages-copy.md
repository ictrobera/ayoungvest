---
title: Legal pages copy (PP1.1-S01)
status: Approved (D-230, 2026-10-28): strings 1–6 and the footer rename; items 7–11 are dev-only and need no approval
rules: docs/product/voice-and-tone.md; v0 drafts render only in dev and test builds (D-229)
keys: legal:* (packages/shared/locales/en/legal.json)
---

# Legal pages copy (S01)

**How to approve:** reply "approve all" with any exceptions, or mark individual numbers.

## A. Shown in production (once real v1 documents exist)

| # | Key | Text | Note |
|---|---|---|---|
| 1 | `legal:title.terms` | Terms of Service | Page heading and tab title ("Terms of Service — AyoungVest", approved pattern) |
| 2 | `legal:title.privacy` | Privacy Notice | The SRS's name (LEG-04, LEG-01) |
| 3 | `legal:title.conduct` | Code of Conduct | |
| 4 | `legal:title.ip` | IP Notice | The SRS's name (LEG-04, PRJ-07) |
| 5 | `legal:version` | Version {{version}} | Under the heading |
| 6 | `legal:published` | Published {{date}} | The date uses the reader's calendar setting (S04 formatter) |

**Document names are capitalized** ("Terms of Service", "Privacy Notice"): they're the names of documents, like titles, so they aren't treated as sentence-case labels. The lawyer's final titles (M0.4-S01) replace these if they differ.

**Decision: align the footer labels.** The hidden footer links (D-197) say "Privacy Policy" and "IP Policy". **I propose renaming them "Privacy Notice" and "IP Notice"** to match the documents and the SRS. They're still hidden, so nobody has seen them.

Errors reuse approved text: an unknown document or version shows "Page not found"; a loading failure shows the standard error and "Try again".

## B. Dev and test builds only (never in production, D-229)

Like the gallery labels (D-209), these are developer-only, so I propose they **don't need approval**. They're listed so you can see them:

| # | Key or file | Text |
|---|---|---|
| 7 | `legal:draftBanner` | Draft placeholder — not legally binding. |
| 8 | `content/legal/terms/0.en.md` | A heading and one line: "This is a placeholder for the AyoungVest Terms of Service. The real text will be published after legal review." |
| 9 | `content/legal/privacy/0.en.md` | The same, for the Privacy Notice |
| 10 | `content/legal/conduct/0.en.md` | The same, for the Code of Conduct |
| 11 | `content/legal/ip/0.en.md` | The same, for the IP Notice |
