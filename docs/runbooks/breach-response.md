# Personal data breach response (PRIV-03, LEG-01)

P1.14 R2 (D-606). PRIV-03: "A personal data breach is assessed within 24 hours and reported as
required by law." **Draft for counsel:** §4 quotes the Proclamation (Articles 43 and 44); counsel
confirms how we apply it before Gate A.

## 1. What counts

The Proclamation's definition (Art. 2(7)): a **personal data breach** "means breach of security
leading to the accidental or unlawful destruction, loss, alteration, unauthorized disclosure of, or
access to, personal data transmitted, stored or otherwise processed". Examples:

- a secret (database password, storage key, API key) seen by someone who shouldn't have it;
- a bug that shows one member's private data to another (a private project, an email address);
- a lost or stolen laptop with a backup, an export or a `.env` file;
- a provider telling us about an incident on their side (Yegara, Sentry, Cloudflare for the
  monitor, GitHub);
- a database dump or backup in the wrong place.

What personal data we hold, where, and why: `docs/privacy/data-inventory.md`. Where it is stored and
how it is encrypted: `docs/security/encryption.md`.

**When in doubt, start this runbook.** Starting it costs nothing; the clock in §3 runs from when we
first knew, not from when we decided it was a breach.

## 2. The first hour: contain and record

1. **Write it down** in a new entry in `docs/handoff.md` → "Security incidents": the time you
   found out (UTC and Addis Ababa), who found it, what was seen. Keep adding to it; it becomes the
   breach record (§6).
2. **Tell the incident lead** (§7). The lead decides; anyone can contain.
3. **Contain**, using the steps that fit:

| What leaked or broke | Containment |
|---|---|
| Database password | cPanel → PostgreSQL Databases → the login → Change Password, then over SSH in `~/ayoungvest-api`: for `youngvng_app` (the API's), the new password in `DATABASE_URL` in `.env` and `touch tmp/restart.txt`; for `youngvng_api` (the owner's), in `MIGRATION_DATABASE_URL` in `.env.owner` (D-692) |
| `STORAGE_URL_SECRET` (signs private file links) | A new random value in `.env`, restart: every open private link stops working, nothing else changes |
| Mailbox password (`no-reply@youngvest.net`) | cPanel → Email Accounts → Manage → new password; the same in `MAIL_SMTP_PASS`, restart |
| Sentry DSN | Revoke the key in Sentry; the new DSN in `SENTRY_DSN`, restart |
| SSH deploy key | cPanel → SSH Access → delete the key; make and authorize a new one |
| `IP_HASH_SALT`, `RATE_LIMIT_PEPPER` | Rotate in `.env`, restart; old IP hashes and counters just stop matching |
| `PSEUDONYM_SECRET` | **Don't rotate** without Claude: deleted people's pseudonymous IDs depend on it (D-517) |
| Sessions (a session cookie or the sessions table leaked) | A new `SESSION_SECRET` in `.env` and restart, or over SSH `psql` as the owner: `delete from sessions;` (everyone signs in again) |
| One member's account | Over SSH, `node --env-file=.env dist/scripts/account-password.js` in `~/ayoungvest-api` (asks for the email): a new password ends their sessions; or suspend through moderation |
| A bug exposing data | Roll back to the previous release (`deploy.md` §2), then fix in a PR |
| Backup private key or passphrase | A new key pair (`backup-keys.mjs`), the new public key in `BACKUP_PUBLIC_KEY`; old backups stay readable only with the old key (`production-services.md` §4f) |

4. **Keep the evidence:** don't delete logs, rows or files. Note the deploy (commit) that was live.
   The audit log is append-only and hash-chained (`docs/runbooks/audit-log.md`); check
   `GET /api/v1/admin/audit-events/verify`.

## 3. Within 24 hours: the assessment (PRIV-03)

The incident lead answers these and writes the answers in the record:

1. **What data?** Which tables and columns (use the inventory). Any passwords (hashes only),
   tokens, private projects, emails, IP hashes?
2. **Whose and how many?** Members, visitors, staff. A count, or a range if not known yet.
3. **What happened to it?** Seen, copied, changed, deleted, or only possibly exposed. Was it
   encrypted (`encryption.md`), and was the key exposed too?
4. **Since when, until when?** From the first possible exposure to containment.
5. **Who could have it?** A provider, one member, the public, unknown.
6. **Risk to people:** low (no realistic harm, such as an encrypted backup without the
   passphrase), or **high** (identity, email phishing, exposure of an unpublished idea, safety).
7. **Contained?** What was done (§2) and what remains.
8. **Decision:** notify the Authority (§4; required for every breach); tell the people affected,
   or which Art. 44(3) exception applies and why. Sign with name and time.

## 4. Notification (Proclamation No. 1321/2024, Articles 43 and 44)

**Source:** the Proclamation as published in the Federal Negarit Gazette No. 35, 24 July 2024
(English text of the bilingual Gazette, copy from africadataprotection.org, read 2026-12-05). The
authority is "the Ethiopian Communications Authority" (Art. 2(36)). Counsel confirms the channel and
our reading (counsel item C-8 in `docs/privacy/notice-check.md`).

- **To the Authority, within 72 hours** (Art. 43(1)): "the data controller shall within 72 hours
  after having become aware of it, notify the personal data breach to the Authority." Late: "the
  notification shall be accompanied by reasons for the delay" (43(2)). What it must contain
  (43(4)):
  - a) the nature of the breach, "where possible, the categories and approximate number of data
    subjects concerned and the categories and approximate number of personal data records";
  - b) the name and contact details of the data protection officer or another contact point;
  - c) the likely consequences;
  - d) the measures taken or proposed, including to mitigate adverse effects.
  "the information may be provided in phases without undue further delay" (43(5)).
- **To the people affected, also within 72 hours** (Art. 44(1)): "the controller shall communicate
  the personal data breach to the data subject within 72 hours after having become aware of it", in
  "clear language", with items b) to d) above (44(2)). **Not required** (44(3)) where: a) the data
  was protected so it is "unintelligible to any person who is not authorized to access it, such as
  encryption"; b) later measures make the high risk "no longer likely to materialize"; or c) it
  "would involve disproportionate effort" and a public communication informs people "in an equally
  effective manner". The Authority may still require it (44(4)). So the default is to tell them;
  §3.8 records which exception applies, if any.
- **Processors** (our providers) "shall notify the data controller without undue delay" (43(3)).
  If a provider caused it, ask for their incident report.
- **How:** the ECA's site lists no breach portal; its address is Bole Subcity, Woreda 03, House No.
  2483, Robel Plaza, Addis Ababa, and its consultation email consultation@eca.et. Counsel confirms
  the channel. To members: email from the account address, in plain words (voice-and-tone §2,
  "Safety": serious, precise): what happened, what data, what we did, what they should do. The text
  needs the founder's approval and counsel's review; for a drill, a draft only.
- **Timeline:** hour 0 found → hour 1 contained and recorded → hour 24 assessment signed →
  **hour 72** the Authority and the people affected notified (or the reason for an exception).

## 5. After

- Fix the cause in a PR (its own slice) with a test that would have caught it.
- Rotate anything that might still be exposed.
- Within two weeks: a short review in the record (what happened, timeline, what worked, what to
  change), and changes to this runbook.

## 6. The breach record

The Proclamation requires it (Art. 43(6)): "The data controller shall document any personal data
breaches, comprising the facts relating to the personal data breach, its effects and the remedial
action taken". Every breach, notified or not, stays in `docs/handoff.md` → "Security incidents" (or a file under
`docs/security/incidents/` if it is long): the times, the assessment (§3), the decision and its
reason, the notifications sent (date, to whom, a copy), and the review (§5). No personal data in the
record: counts and IDs only.

## 7. Contacts

| Role | Who | How to reach | Backup |
|---|---|---|---|
| Incident lead (decides, notifies) | Robera (founder) | `<phone>`, `<email>` | Sabona |
| Technical lead (contains, assesses) | Sabona | `<phone>`, `<email>` | Robera |
| Legal counsel | `<name, firm>` | `<phone>`, `<email>` | — |
| Authority | Ethiopian Communications Authority | consultation@eca.et (counsel to confirm the breach channel) | — |
| Yegara | support | my.yegara.com → Support | — |
| Sentry, Cloudflare (the monitor), GitHub | support | their dashboards | — |

The placeholders are filled by the founder; keep phone numbers out of Git if preferred (then the
table says "in Bitwarden").

## 8. Drill plan (run with Robera; one drill before Gate A)

**Goal:** practise §2–§4 end to end on a made-up breach, and time the 24-hour assessment. Nothing
real is rotated or sent.

- **When and who:** one session of about 90 minutes; Robera (incident lead), Sabona (technical
  lead), Claude as a note-taker if wanted. Counsel optional.
- **Scenario (read out at the start):** "Saturday 10:00. A member emails that a screenshot posted in
  a public Telegram group shows our server's `.env` open in cPanel's File Manager, with
  `STORAGE_URL_SECRET` and `DATABASE_URL` readable. The screenshot is from Thursday."
- **Steps and what to time:**
  1. Record the entry (§2.1). *Time to first record.*
  2. Say the containment steps for both secrets and in what order (§2.3), without doing them;
     check that each dashboard path in the table still exists. *Note any outdated step.*
  3. The assessment (§3): which data the key and the database URL reach (inventory); what the
     audit log and the server's logs could show; who might have seen it; risk; decision. *Time to a
     signed assessment.*
  4. Draft the Authority notification with items a) to d) (§4) and the members' email, or the
     exception that applies.
  5. Review: what was slow, what was missing, what to change.
- **Pass:** the assessment is signed within the session (well inside 24 hours), the containment
  steps are correct for today's setup, and the drafts have every item Art. 43(4) asks for.
- **Notes:** in `docs/launch/privacy.md` → "Breach drill": date, people, times, findings, changes to
  this runbook (each change in a PR).
