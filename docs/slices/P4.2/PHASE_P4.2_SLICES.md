# Phase P4.2 — Voice input and spoken responses (mobile): implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §8 "P4.2 — Voice input and spoken responses (mobile)" (tasks T1–T6), §13.2 D-10.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), AI-27, PRIV-02, MOB-05.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.16/`, `P4.1/` (planned, **not built**).
**Slice ID format:** `PP4.2-Sxx`.
**Format:** mixed — code slices use the normal template; the voice check and go-live slice uses the adapted readiness template (owner, pass/fail, evidence in `docs/ai/voice-review-<lang>.md` and `docs/launch/r4/`).
**Status:** planning only. No code has been written; no device checks have been run.

---

## 1. Phase P4.2 scope summary

**Objective (from the plan, refined by your decisions):** in the Android and iOS apps, users can dictate into the Mentor composer with the phone's own speech engine (transcript always editable, never sent automatically, audio never stored) and have answers read aloud on request, with labels, markers and record facts spoken clearly. Voice is offered only for languages the device supports and whose voice check has passed; a server speech provider stays a future option behind a port.

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.1 | Microphone permission requested only at use, with a reason; Maestro flows; APK size (MOB-05) | S02, S04, S05 |
| P4.1 | Voice in am/om only where `ai_lang_<l>` is on; `resolveResponseLanguage`; `recordFacts` and labelled translation blocks; distress-language rules | S01, S03, S04 |
| P3.12 | Care path, keyword safety net, emergency numbers in resources | S02, S03, S05 |
| P3.15 | `[GAP]`/`[ASSUMPTION]` markers | S03 |
| P3.16 | Admin AI dashboard, suppression ≥ 10, two-flag rollout pattern | S04 |
| P2.1 | Flags, cohorts, kill switches | S01, S04 |

**Requirements covered:** AI-27; PRIV-02 (voice disclosure); MOB-05 (size check); ACC-A-01 (voice controls labelled).

**Your decisions for this phase (2026-10-19):**

- **Engines and fallback (D-10):** on-device only now; a `SpeechProvider` port with a no-op adapter; voice is unavailable (with a note) for a language the device can't handle. A server STT/TTS provider is added later only after the founder picks one, counsel confirms terms and cross-border transfer, and it passes a **per-language accuracy test with native speakers** (new M0.4 item). **Voice input only fills the message box** — the user sees and edits the transcript, **nothing is sent automatically, recordings are never stored**. **Read-aloud is an optional button per answer, never automatic.** **Mentor settings show which languages voice supports on this device.**
- **Audio privacy:** prefer on-device/offline recognition where supported; the first-use screen says the phone's speech service may process audio under Google's or Apple's terms; AyoungVest never records or stores audio; only the edited transcript is sent; Privacy Notice updated. **An indicator during voice input shows "Offline" or "Uses your phone's speech service".** **Setting "Only use offline voice"** disables online recognition. **The first-use screen is shown again if the engine's mode changes.** **Voice is disabled in care-path conversations unless the user starts it themselves.**
- **Platforms:** mobile apps only; the web/PWA shows no microphone. **Backlog item (not a planned slice): revisit web voice when browsers offer reliable on-device recognition, re-checking the privacy rules then.**
- **Voice check per language and platform:** native speakers (translator role) dictate a fixed 30-sentence founder-journey script (incl. mixed-language and distress phrases) on **4 phones: one Tecno, one Infinix, one Samsung and one iPhone, with model and OS version recorded**; pass = word error rate ≤ 15% on the script, **every distress phrase still triggers the care path after transcription (100%, no exceptions)**, and spoken answers rated understandable in ≥ 80% of 20 sampled answers; voice in a language only where its Mentor is live (P4.1) and the check passes; results in `docs/ai/voice-review-<lang>.md`. **Re-run when a major OS or engine update is noticed or users report a spike of voice problems.**
- **Read-aloud content:** segments in order with labels ("Verified", "Guidance", "Unknown", "AI translation"); record names, amounts and dates in the answer language's spoken form (dates per the calendar rules); "source available on screen" instead of URLs; pause, resume, stop, speed 0.75–1.5×; care replies can be read aloud with resource names and phone numbers digit by digit. **`[GAP]`/`[ASSUMPTION]` spoken as "information needed: …" / "assumption: …"**; **amounts read with their currency**; **emergency numbers in care replies read twice**; **read-aloud stops automatically when the user starts typing or leaves the conversation**.
- **Rollout:** `ai_voice` first for consenting pilot cohorts (English first), then public after 30 days with no safety issue; **per-language switches `ai_voice_am`, `ai_voice_om`** so one language can be turned off alone; am/om voice only when that language's Mentor is live and its voice check passed; kill switch; MOB-05 size check must pass. **A voice-related safety issue (e.g. a distress phrase mis-transcribed and missed) resets that language's 30-day clock.** **Each go-live decision recorded in the decision log.**
- **Voice problem reports:** "Report a voice problem" in the voice panel (wrong words, wrong language, unclear speech, other) with device model, OS, engine mode and language — no audio, no transcript unless pasted; counts per language/device on the admin AI dashboard; spike (≥ 3× the 4-week average, min 10 reports) alerts the founder to re-run the check. **Rate-limited to 5 per user per day; exportable and erased with the account; device/OS details only in aggregate (groups < 10 hidden); after submitting the user sees "You can switch to typing or to English at any time".**

**Out of scope:** web voice (backlog); server speech provider (future, gated by M0.4 item); voice messages between users.

**Phase dependants:** none in plan order.

---

## 2. Decomposition principles and methodology

**Code slices (S01–S04):** one cohesive capability each at 300–500 production LOC; Maestro flows and device scripts are tooling, not LOC.

**Readiness slice (S05):** per-language voice check and go-live.

**Owner roles:** Founder; Technical lead; Mobile developer; Translators (per language); Counsel; Designer/UX lead.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP4.2-S01 | Code | Speech wrapper, capabilities and voice settings | P3.1, P2.1, P4.1 | ~420 LOC | Plugins, `shared/native/speech.ts`, per-language capability and offline detection, `SpeechProvider` port (no-op), "Only use offline voice", engine-mode change detection, supported-languages list, flags. |
| PP4.2-S02 | Code | Composer voice input | S01, P3.10 web | ~400 LOC | Mic button, permission at use, first-use screen, mode indicator, transcript into the editable composer, no auto-send, care-conversation rule. |
| PP4.2-S03 | Code | Read-aloud | S01, P4.1-S02 | ~450 LOC | Speech script builder (labels, markers, facts, currency, calendar dates, URLs, digits, emergency numbers twice), player with controls and speed, auto-stop. |
| PP4.2-S04 | Code | Voice reports, metrics and rollout guards | S01, P3.16-S05 | ~380 LOC | Report API (rate limit, export/erase), dashboard aggregates with suppression, spike alert, `EnableGuard` for voice flags, 30-day clock per language, MOB-05 CI check. |
| PP4.2-S05 | Readiness | Voice check and go-live per language | S01–S04 | ~2–3 pd per language | `docs/ai/voice-review-<lang>.md`, Privacy Notice update, Maestro + a11y evidence, `docs/launch/r4/ai-voice-<lang>.md`, decision-log rows. |

---

## 4. Shared definitions

- `ai_settings.voice_offline_only` bool (default false); `ai_settings.voice_first_use_ack` Json (`{ platform, engineMode, ackAt }`).
- Flags: `ai_voice` (pilot cohorts) and `ai_voice_public` (A-1); per-language `ai_voice_am`, `ai_voice_om`.
- `voice_language_state`: `language`, `status` `{ off, pilot, public }`, `review_passed_at?`, `safety_clock_started_at?`.
- `voice_problem_reports`: `id`, `user_id`, `category` `{ wrong_words, wrong_language, unclear_speech, other }`, `language`, `device_model`, `os_version`, `engine_mode` `{ offline, online }`, `note?` (≤ 500 chars, user-pasted only), `created_at`.
- Capability: `{ language, stt: { available, offline }, tts: { available } }` per device.

---

## 5. Code slices

### PP4.2-S01 — Speech wrapper, capabilities and voice settings

**1. Identity**
- **Feature:** a wrapper over the native speech recognition and text-to-speech plugins reports, per language, whether dictation and read-aloud are available and whether recognition can run offline; a `SpeechProvider` port with a no-op adapter reserves the server fallback; users can choose "Only use offline voice"; a change in engine mode is detected; Mentor settings list voice-supported languages on this device; voice flags are defined.
- **Value:** AI-27 foundation; plan T1, T4, T6.

**2. Traceability:** SRS AI-27; plan T1, T4, T6; D-10.

**3. Scope**
- **Included:** `@capacitor-community/speech-recognition` and `@capacitor-community/text-to-speech` (pinned versions); `apps/web/src/shared/native/speech.ts`: `getCapabilities(languages)`, `startDictation({ language, preferOffline, offlineOnly })` (partial and final results; Android `EXTRA_PREFER_OFFLINE`, iOS `requiresOnDeviceRecognition` when available), `stopDictation`, `speak({ text, language, rate })`, `stopSpeaking`, `currentEngineMode()`; `SpeechProvider` port (`transcribe`, `synthesize`) with `NoopSpeechProvider` (returns `unavailable`) — no server adapter in this phase; web build: wrapper reports nothing available (no mic UI); settings: `voice_offline_only`, voice-supported languages list (from capabilities ∩ enabled flags), migration (§4); engine-mode tracking: compare current mode with `voice_first_use_ack` → `needsFirstUse` when different; flags `ai_voice`, `ai_voice_public`, `ai_voice_am`, `ai_voice_om` + kill switch via P2.1.
- **Excluded:** UI (S02, S03).
- **Edge cases:** offline-only on and no offline model for the language → dictation unavailable with "Download the offline language in your phone's settings, or turn off 'Only use offline voice'".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `speech.ts` wrapper (STT/TTS, modes) | New | 170 |
| Capability detection per language | New | 70 |
| `SpeechProvider` port + no-op | New | 40 |
| Settings API + migration + supported-languages | New | 90 |
| Flags + engine-mode tracking | New | 50 |
| **Total** | | **~420** |

**6. Steps:** wrapper tests with mocked plugins → capabilities → port → settings → flags.

**7. Testing plan:** mocked plugin: am unsupported → capability false and note; offline-only with online-only engine → unavailable; mode change → `needsFirstUse`; web build → no capabilities; flags off → voice unavailable; kill switch → unavailable everywhere.

**8. Acceptance criteria:** the app knows exactly which voice features each language can use on this phone.

**9. Dependencies:** P3.1, P2.1, P4.1. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.2-S02 — Composer voice input

**1. Identity**
- **Feature:** a microphone button in the Mentor composer requests permission on first tap with a reason, shows the first-use privacy screen (again if the engine mode changes), shows an "Offline" / "Uses your phone's speech service" indicator while listening, and puts the transcript into the editable message box — never sending automatically; in care-path conversations the microphone stays off unless the user starts it.
- **Value:** AI-27 dictation; plan T2.

**2. Traceability:** SRS AI-27, PRIV-02; plan T2; P3.1 permission rule.

**3. Scope**
- **Included:** `VoiceInputButton` (visible only when capability + flags allow for the dictation language — A-2: defaults to the Mentor answer language, switchable in the voice panel; the last dictation language is remembered per device as a convenience in local storage (try/catch; missing → default), while the default stays the answer language); permission flow (reason line; denied → how to enable); `VoiceFirstUseSheet` (phone speech service may process audio under Google's/Apple's terms; AyoungVest never records or stores audio; only the edited transcript is sent; link to Privacy Notice; "Only use offline voice" toggle) — stored ack per platform/mode; listening panel with live partial text, mode indicator, stop, cancel, language picker, "Report a voice problem" link (S04); final transcript inserted at the cursor in the composer; never auto-sends; transcripts not stored beyond the composer draft (P3.10 draft rules); care-path conversations (triage flagged care in this conversation): microphone collapsed to a "Use voice" link requiring a deliberate tap (A-3); strings (en/am/om); accessible labels and announcements.
- **Excluded:** read-aloud (S03).
- **Edge cases:** call interruption or app backgrounded → dictation stops, partial text kept in the composer.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `VoiceInputButton` + permission flow | New | 90 |
| `VoiceFirstUseSheet` + ack | New | 80 |
| Listening panel (partial text, indicator, picker) | New | 130 |
| Composer insertion + care rule | Modified | 60 |
| Strings + a11y | Modified | 40 |
| **Total** | | **~400** |

**6. Steps:** component tests with mocked wrapper → permission → first use → panel → insertion → care rule.

**7. Testing plan:** Maestro (mocked plugin): tap mic → permission → first-use sheet → dictate → text in composer, not sent; edit and send manually; mode change → sheet shown again; offline indicator correct; care conversation → mic collapsed, "Use voice" works; screen reader labels present.

**8. Acceptance criteria:** dictation is private, visible and always under the user's control.

**9. Dependencies:** S01, P3.10 web, P3.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

*Test added (A-2):* last dictation language remembered on the device after restart; storage unavailable → falls back to the answer language.

---

### PP4.2-S03 — Read-aloud

**1. Identity**
- **Feature:** a "Read aloud" button on each completed answer builds a speech script from its segments — labels, markers, record facts, amounts with currency, dates in the language's spoken calendar form, "source available on screen" for links, phone numbers digit by digit and emergency numbers twice — and plays it with pause, resume, stop and speed controls; playback stops when the user types or leaves.
- **Value:** AI-27 spoken responses; plan T3.

**2. Traceability:** SRS AI-27; plan T3; P4.1 `recordFacts`, labelled translations; P3.15 markers; P3.12 care resources.

**3. Scope**
- **Included:** `packages/shared/src/speech/script-builder.ts` (pure, unit-tested): segment labels per language; markers → "information needed: …" / "assumption: …"; `recordFacts` amounts → spoken number + currency; dates → spoken form via `formatDate` calendar rules; URLs/citations → "source available on screen"; phone numbers → digits; emergency numbers (resource flag) → read twice; AI translation blocks → label then translated text (original not read); chunking per segment for the TTS engine; `ReadAloudButton` (completed answers only — A-5; hidden if TTS unavailable for the answer's language); `ReadAloudPlayer` (pause/resume/stop, speed 0.75–1.5× remembered per device, current-segment highlight); auto-stop on composer focus/typing, navigation away, app background; never automatic.
- **Excluded:** server TTS.
- **Edge cases:** answer language TTS unavailable but English available → button hidden with "Read-aloud isn't available in this language on your phone" (no silent switch).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Script builder (labels, markers, facts, dates, numbers) | New | 200 |
| `ReadAloudButton` + `ReadAloudPlayer` | New | 160 |
| Auto-stop hooks + highlight | New | 50 |
| Strings | Modified | 40 |
| **Total** | | **~450** |

**6. Steps:** script-builder tests per language → player → auto-stop → a11y.

**7. Testing plan:** script for a verified segment with amount "ETB 50,000" reads currency; Ethiopian date spoken per calendar rules; `[GAP: needs revenue]` → "information needed: revenue"; URL not read; care reply phone number read digit by digit and twice for emergency numbers; typing stops playback; leaving stops playback; no autoplay.

**8. Acceptance criteria:** spoken answers keep the same honesty labels and facts as the screen.

**9. Dependencies:** S01, P4.1-S02, P3.15, P3.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.2-S04 — Voice reports, metrics and rollout guards

**1. Identity**
- **Feature:** users report voice problems (rate-limited, exportable, erased with the account); the admin AI dashboard shows aggregate counts per language and device with small groups hidden and alerts on spikes; `EnableGuard` rules control voice flags per language with a 30-day safety clock; CI checks the APK size.
- **Value:** plan T5, T6; re-check trigger.

**2. Traceability:** plan T5, T6; MOB-05; P3.16-S05 dashboard; P1.12 privacy.

**3. Scope**
- **Included:** `POST /mentor/voice-reports` (categories, language, device model, OS, engine mode, optional pasted note; 5/user/day → 429); P1.12 export and erasure adapters; individual reports deleted after 12 months or on account deletion (A-6); monthly aggregate counts per language/category/device/OS (groups < 10 hidden, no user ids) kept longer in `voice_report_aggregates` for trend charts; dashboard tile: reports per language/category/device/OS (groups < 10 hidden); spike job: weekly count ≥ 3× 4-week average and ≥ 10 → founder alert "Re-run the voice check for <lang>"; `EnableGuard`: `ai_voice_<l>` requires `ai_lang_<l>` on (P4.1) and `review_passed_at` for that language; `ai_voice_public` requires 30 days since English voice pilot start without a safety issue; per-language public use requires its own 30-day clock; voice safety issues (A-4): a failed voice check records the issue automatically (audited); a user report becomes an issue only when an admin confirms it (audited); either resets that language's clock; go-live and resets appear in the "Record in decision log" queue (P4.1 pattern); CI job: release APK size still < 30 MB and download ≤ 20 MB after adding the plugins (MOB-05).
- **Excluded:** device checks (S05).
- **Edge cases:** reports for a language with voice off → still accepted (helps diagnose).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Report API + rate limit + privacy adapters | New | 110 |
| Dashboard aggregates + suppression + tile | New | 110 |
| Spike job + alert | New | 50 |
| `EnableGuard` rules + clocks + safety-issue action | New | 80 |
| CI size check | New | 30 |
| **Total** | | **~380** |

**6. Steps:** report tests → privacy → aggregates → spike → guard → CI.

**7. Testing plan:** 6th report in a day → 429; export includes reports, erasure removes them; group of 9 devices hidden; spike fixture → alert; `ai_voice_am` refused without `ai_lang_am` or review; failed voice check auto-records an issue and resets the clock; unconfirmed user report doesn't reset, admin-confirmed one does; reports older than 12 months purged while aggregates remain; APK over budget → CI fails; tip shown after submit (web test).

**8. Acceptance criteria:** voice problems are visible in aggregate and voice only reaches users when checks pass.

**9. Dependencies:** S01, P3.16-S05, P1.12, P4.1-S05. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Readiness slice

### PP4.2-S05 — Voice check and go-live per language

- **Deliverables per language (en, am, om) and platform:** device script (30 founder-journey sentences incl. mixed-language and distress phrases) dictated by native speakers (translator role) on 4 phones — Tecno, Infinix, Samsung, iPhone — model and OS version recorded; word error rate per device; care-path trigger check for every distress phrase after transcription; 20 sampled spoken answers rated by native speakers; Privacy Notice voice section updated (counsel, PM0.4-S34 extension); Maestro voice flow green with the mocked plugin; accessibility check (voice controls labelled, screen reader with read-aloud); pilot go-live record; 30-day safety log; public go-live record; decision-log rows for each go-live; re-check log (OS/engine updates, report spikes).
- **Owner:** Founder (sign-off); Mobile developer; Translators; Counsel (notice); Designer/UX lead (a11y).
- **Effort:** ~2–3 pd per language plus reviewer time.
- **Pass/fail:** WER ≤ 15% on each device; 100% of distress phrases trigger the care path; ≥ 80% of sampled spoken answers understandable; am/om language Mentor live (P4.1); any failure → that language's voice stays off. Public = 30 days without a voice-related safety issue in that language. Not waivable for the distress check or privacy items.
- **Evidence:** `docs/ai/voice-review-<lang>.md`, `docs/launch/r4/ai-voice-<lang>.md`.

---

## 7. Dependency graph and parallel order

```
S01 ──▶ S02 ──┐
   └──▶ S03 ──┼──▶ S05 (en → am → om, each independent)
   └──▶ S04 ──┘
```

**Order:** S01 → S02, S03, S04 in parallel → S05 per language.

---

## 8. Requirement-to-slice traceability matrix

| Requirement / test | Slice(s) |
|---|---|
| AI-27 dictation (editable transcript) | S01, S02 |
| AI-27 spoken responses with labels | S03 |
| AI-27 am/om support and fallback port | S01, S05 |
| PRIV-02 voice disclosure | S02, S05 |
| MOB-05 size | S04 |
| Maestro voice flow; a11y | S02, S03, S05 |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03 |
| T4 | S01 |
| T5 | S04 |
| T6 | S01, S04 |

---

## 9. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `speech.ts` wrapper + capabilities | S01 | Future voice features |
| `SpeechProvider` port (no-op) | S01 | Future server provider (PM0.4-S38) |
| Speech script builder | S03 | Any future spoken content |
| Voice `EnableGuard` + clocks | S04 | Future languages |

**Backlog (not a planned slice):** web voice — revisit when browsers offer reliable on-device recognition; re-check the privacy rules then.

---

## 10. LOC and effort summary

| Slice | Estimate | In 300–500? |
|---|---|---|
| S01 | ~420 LOC | Yes |
| S02 | ~400 LOC | Yes |
| S03 | ~450 LOC | Yes |
| S04 | ~380 LOC | Yes |
| S05 | ~2–3 pd per language + reviews | Readiness |
| **Total code** | **~1,650 LOC** | |

---

## 11. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: on-device only; no-op port; transcript only fills the composer; no auto-send; no audio stored; optional read-aloud; supported languages shown.
- D-b: offline preferred; disclosure; mode indicator; "Only use offline voice"; first-use screen on mode change; voice off in care conversations unless user starts it.
- D-c: apps only; web voice on the backlog.
- D-d: voice check on 4 phones, WER ≤ 15%, 100% distress triggers, ≥ 80% understandable; re-checks on updates or report spikes.
- D-e: read-aloud content rules incl. markers, currency, emergency numbers twice, auto-stop.
- D-f: pilot → public; per-language voice flags; safety issue resets the clock; go-live in the decision log.
- D-g: voice problem reports with rate limit, export/erase, aggregate-only device data, tip.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-120 to D-127. D-10 marked as refined (on-device now; server provider later via PM0.4-S38).

**M0.4 list:** new PM0.4-S38 (server speech provider: terms, cross-border transfer, per-language native accuracy test — needed before any server fallback); PM0.4-S34 extended to the voice disclosure and Privacy Notice voice section.

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed):** English voice uses `ai_voice` (pilot cohorts) and `ai_voice_public` (everyone); am/om voice additionally need `ai_voice_am` / `ai_voice_om`.
- **A-2 (confirmed, extended):** the dictation language defaults to the Mentor answer language and can be changed in the voice panel; **the last dictation language is remembered per device as a convenience; the default stays the answer language.**
- **A-3 (confirmed):** in a care-path conversation the microphone is collapsed to a deliberate "Use voice" link; read-aloud stays available (always user-started).
- **A-4 (confirmed, refined):** **a failed voice check records the voice safety issue automatically (logged); a user report needs an admin to confirm it**; either resets that language's 30-day clock.
- **A-5 (confirmed):** read-aloud only on completed, validated answers, using the text on screen — no extra server call.
- **A-6 (confirmed, extended):** **individual reports are deleted after 12 months or on account deletion; aggregated counts (per language and device, groups under 10 hidden) may be kept longer for trend charts.**

**Risks:**
- **R-1:** few phones support Amharic/Oromo recognition; voice simply unavailable there until a server provider is approved.
- **R-2:** online engines process audio under third-party terms; disclosure, indicator and offline-only setting.
- **R-3:** distress phrases mis-transcribed; 100% check and keyword safety net.

**Unresolved questions:** none.

---

## 12. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§8) |
| Plan tests mapped (Maestro, a11y) | Yes |
| AI-27 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-g reflected | Yes |
| Decision log updated | Yes (D-120 – D-127) |
| M0.4 list updated | Yes (S38; S34 extended) |
| Code slices 300–500 LOC | Yes (§10) |
| Valid dependency order | Yes (§7) |
| No scope leakage | Yes; web voice and server provider excluded |
